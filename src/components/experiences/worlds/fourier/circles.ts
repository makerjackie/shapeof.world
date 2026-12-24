/**
 * Lines and circles. A closed line is a sum of circles that each turn at one steady speed: take a line apart into
 * its circles, or put some of the circles back together and see which line the pen would draw.
 */
const TAU = Math.PI * 2
export type Point = readonly [x: number, y: number]
/** A circle of radius `r` that turns `k` times while the pen goes round once (minus: the other way), from angle `a`. */
export type Circle = { k: number; r: number; a: number }
export type Chain = { x: number; y: number; circles: Circle[] }

/** Radix-2 Fourier transform in place; `sign` -1 takes apart, +1 puts together. Neither divides by the length. */
export function fft(re: Float64Array, im: Float64Array, sign: 1 | -1) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, wr = Math.cos(TAU / size), wi = sign * Math.sin(TAU / size)
    for (let start = 0; start < n; start += size) {
      let cr = 1, ci = 0
      for (let j = 0; j < half; j++) {
        const a = start + j, b = a + half, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti
        const next = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = next
      }
    }
  }
}

/** Every circle of a closed line given as points at equal pen times; the number of points is a power of two. Largest first. */
export function takeApart(points: readonly Point[]): Chain {
  const n = points.length, re = new Float64Array(n), im = new Float64Array(n)
  points.forEach(([x, y], i) => { re[i] = x / n; im[i] = y / n })
  fft(re, im, -1)
  const circles: Circle[] = []
  for (let i = 1; i < n; i++) { const k = i < n / 2 ? i : i - n; circles.push({ k, r: Math.hypot(re[i], im[i]), a: Math.atan2(im[i], re[i]) }) }
  circles.sort((a, b) => b.r - a.r || Math.abs(a.k) - Math.abs(b.k))
  return { x: re[0], y: im[0], circles }
}

/** The whole line the pen draws in one round, as `count` + 1 points (x, y, x, y …). `amount` says how much of each circle is in use, 0 to 1. */
export function putTogether(chain: Chain, amount: (index: number) => number, out: Float32Array, count: number, work = { re: new Float64Array(count), im: new Float64Array(count) }) {
  const { re, im } = work; re.fill(0); im.fill(0); re[0] = chain.x; im[0] = chain.y
  chain.circles.forEach(({ k, r, a }, i) => { const w = amount(i) * r; if (!w) return; const at = ((k % count) + count) % count; re[at] += w * Math.cos(a); im[at] += w * Math.sin(a) })
  fft(re, im, 1)
  for (let i = 0; i <= count; i++) { out[i * 2] = re[i % count]; out[i * 2 + 1] = im[i % count] }
  return out
}

/** Where the pen is at time `t` (one round is 1). */
export function penAt(chain: Chain, t: number, amount: (index: number) => number = () => 1): Point {
  let { x, y } = chain
  chain.circles.forEach(({ k, r, a }, i) => { const w = amount(i) * r, q = TAU * k * t + a; x += w * Math.cos(q); y += w * Math.sin(q) })
  return [x, y]
}

/**
 * A hand-drawn stroke as a closed line. If the ends nearly meet it is closed; if not, the pen walks the same way back,
 * so that no straight line appears that nobody drew. It slows down at bends, where most of the shape is.
 */
export function closeUp(stroke: readonly Point[], count = 1024): { points: Point[]; back: boolean } | null {
  const clean: Point[] = []
  for (const p of stroke) { const q = clean.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004) clean.push(p) }
  if (clean.length < 4) return null
  // A light hand: each point drifts towards its neighbours, which takes out the steps of a finger on glass.
  let line = clean.map(p => [p[0], p[1]] as [number, number])
  for (let pass = 0; pass < 2; pass++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + 2 * p[0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * p[1] + line[i + 1][1]) / 4] : p))
  const first = line[0], last = line.at(-1)!, wide = Math.max(...line.map(p => p[0])) - Math.min(...line.map(p => p[0])), tall = Math.max(...line.map(p => p[1])) - Math.min(...line.map(p => p[1]))
  const size = Math.hypot(wide, tall); if (size < 0.05) return null
  const back = Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.14 * size
  const round: Point[] = back ? [...line, ...line.slice(1, -1).reverse()] : line, n = round.length
  // Time spent on each piece: its length, and more where the direction changes.
  const cost: number[] = []
  for (let i = 0; i < n; i++) {
    const a = round[(i + n - 1) % n], b = round[i], c = round[(i + 1) % n], d = round[(i + 2) % n], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(d[1] - c[1], d[0] - c[0])
    const turn = Math.abs(((v - u + 3 * Math.PI) % TAU) - Math.PI)
    cost.push(Math.hypot(c[0] - b[0], c[1] - b[1]) + 0.012 * size * Math.min(turn, 2))
  }
  const total = cost.reduce((s, c) => s + c, 0), points: Point[] = []
  for (let i = 0, j = 0, done = 0; i < count; i++) {
    const want = (i / count) * total
    while (done + cost[j] < want && j < n - 1) done += cost[j++]
    const t = cost[j] ? (want - done) / cost[j] : 0, a = round[j], b = round[(j + 1) % n]
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return { points, back }
}

/** A wave made of circles: only the height of each pin counts. `w` is turns per unit of time. */
export type Turner = { w: number; r: number; a: number; name?: string }
export const height = (turners: readonly Turner[], t: number, amount: (index: number) => number = () => 1) => turners.reduce((s, c, i) => s + amount(i) * c.r * Math.sin(TAU * c.w * t + c.a), 0)
/** Heights at `count` + 1 even moments between two times, written into every second place of `out` from place 1. */
export function wave(turners: readonly Turner[], amount: (index: number) => number, from: number, to: number, count: number, out: Float32Array) {
  for (let i = 0; i <= count; i++) out[i * 2 + 1] = 0
  const step = (to - from) / count
  turners.forEach((c, j) => {
    const w = amount(j) * c.r; if (!w) return
    let s = Math.sin(TAU * c.w * from + c.a) * w, o = Math.cos(TAU * c.w * from + c.a) * w; const ds = Math.sin(TAU * c.w * step), dc = Math.cos(TAU * c.w * step)
    for (let i = 0; i <= count; i++) { out[i * 2 + 1] += s; const n = s * dc + o * ds; o = o * dc - s * ds; s = n }
  })
  return out
}

/** The top of a city wall: up for half a turn, down for half a turn, straight walls. The n-th circle turns 2n - 1 times. */
export const battlements = (count: number, half: number): Turner[] => Array.from({ length: count }, (_, i) => ({ w: 2 * i + 1, r: ((4 / Math.PI) * half) / (2 * i + 1), a: 0 }))
/** How far the first peak beside a jump sticks out, as a share of the jump, with `n` circles. It never goes below 8.95 %. */
export const overshoot = (n: number) => { const t = 1 / (4 * n); return (height(battlements(n, 1), t) - 1) / 2 }
