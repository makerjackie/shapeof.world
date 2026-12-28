/**
 * Shapes named by links from before this world was redrawn: `?attractor=rossler`, `?attractor=lorenz&p=rho:40`,
 * `?seed=42&adj=3:0.5`. Nothing on the page makes these any more, but a link that was shared still opens its own shape.
 * The seeds must go on giving the same systems, so the order and the number of dice rolls here cannot change.
 */
import { STEP, type Run } from './lorenz'

export type Point = { x: number; y: number; z: number }
type Slope = (p: Point, out: Point) => void
/** A flow, how it is stepped, how fast it ran and how large it was drawn. */
export type Shape = { slope: Slope; dt: number; pace: number; scale: number; seed: Point; apart: number }

const O: Point = { x: 0, y: 0, z: 0 }
type Named = { params: Record<string, number>; range: Record<string, [number, number]>; make: (p: Record<string, number>) => Slope } & Omit<Shape, 'slope'>
const NAMED: Record<string, Named> = {
  lorenz: {
    params: { sigma: 10, rho: 28, beta: 8 / 3 }, range: { sigma: [4, 20], rho: [2, 99], beta: [1, 4] },
    make: k => (p, d) => { d.x = k.sigma * (p.y - p.x); d.y = p.x * (k.rho - p.z) - p.y; d.z = p.x * p.y - k.beta * p.z },
    dt: .004, pace: 3, scale: .15, seed: { x: 1, y: 1, z: 1 }, apart: 1e-6,
  },
  rossler: {
    params: { a: .2, b: .2, c: 5.7 }, range: { a: [.05, .4], b: [.05, .5], c: [2, 10] },
    make: k => (p, d) => { d.x = -p.y - p.z; d.y = p.x + k.a * p.y; d.z = k.b + p.z * (p.x - k.c) },
    dt: .02, pace: 12, scale: .24, seed: { x: 5, y: 5, z: 0 }, apart: 1e-6,
  },
  aizawa: {
    params: { a: .95, b: .7, c: .6, d: 3.5, e: .25, f: .1 }, range: { c: [.2, 1.2], d: [2, 5], f: [.02, .3] },
    make: k => (p, d) => {
      const { x, y, z } = p
      d.x = (z - k.b) * x - k.d * y; d.y = k.d * x + (z - k.b) * y
      d.z = k.c + k.a * z - z * z * z / 3 - (x * x + y * y) * (1 + k.e * z) + k.f * z * x * x * x
    },
    dt: .008, pace: 10, scale: 1.8, seed: { x: .1, y: 0, z: 0 }, apart: 1e-6,
  },
  thomas: {
    params: { b: .208186 }, range: { b: [.1, .35] },
    make: k => (p, d) => { d.x = Math.sin(p.y) - k.b * p.x; d.y = Math.sin(p.z) - k.b * p.y; d.z = Math.sin(p.x) - k.b * p.z },
    dt: .04, pace: 30, scale: .85, seed: { x: 1.1, y: 1.1, z: -.01 }, apart: 1e-6,
  },
}

const k1 = { ...O }, k2 = { ...O }, k3 = { ...O }, k4 = { ...O }, tmp = { ...O }
export function step(slope: Slope, p: Point, dt: number) {
  slope(p, k1)
  tmp.x = p.x + (k1.x * dt) / 2; tmp.y = p.y + (k1.y * dt) / 2; tmp.z = p.z + (k1.z * dt) / 2
  slope(tmp, k2)
  tmp.x = p.x + (k2.x * dt) / 2; tmp.y = p.y + (k2.y * dt) / 2; tmp.z = p.z + (k2.z * dt) / 2
  slope(tmp, k3)
  tmp.x = p.x + k3.x * dt; tmp.y = p.y + k3.y * dt; tmp.z = p.z + k3.z * dt
  slope(tmp, k4)
  p.x += (dt / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x); p.y += (dt / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y); p.z += (dt / 6) * (k1.z + 2 * k2.z + 2 * k3.z + k4.z)
}
const inside = (p: Point, bound = 1e3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Math.abs(p.x) < bound && Math.abs(p.y) < bound && Math.abs(p.z) < bound
const speed = (slope: Slope, p: Point) => { slope(p, tmp); return Math.hypot(tmp.x, tmp.y, tmp.z) }

export function dice(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Thirty coefficients: ten terms (x y z x² xy xz y² yz z² 1) for each of the three directions. */
function polynomial(c: Float64Array): Slope {
  return ({ x, y, z }, d) => {
    const t = [x, y, z, x * x, x * y, x * z, y * y, y * z, z * z, 1]
    let a = 0, b = 0, e = 0
    for (let i = 0; i < 10; i += 1) { a += c[i] * t[i]; b += c[10 + i] * t[i]; e += c[20 + i] * t[i] }
    d.x = a; d.y = b; d.z = e
  }
}

/** The chaotic system behind a seed, after Sprott's search: throw thirty numbers until one set stays in bounds and keeps pulling neighbours apart. */
export function thrown(seedNumber: number): (Shape & { numbers: Float64Array; lyapunov: number }) | null {
  const roll = dice(seedNumber * 2654435761 + 1)
  for (let attempt = 0; attempt < 4000; attempt += 1) {
    const numbers = new Float64Array(30)
    for (let i = 0; i < 30; i += 1) numbers[i] = roll() < 0.52 ? 0 : (roll() * 2 - 1) * 1.4
    const slope = polynomial(numbers), p = { x: roll() - 0.5, y: roll() - 0.5, z: roll() - 0.5 }
    let alive = true
    for (let i = 0; i < 500 && alive; i += 1) { step(slope, p, 0.01); alive = inside(p) }
    if (!alive) continue
    const speeds: number[] = []
    for (let i = 0; i < 1000 && alive; i += 1) { step(slope, p, 0.01); alive = inside(p); if (alive) speeds.push(speed(slope, p)) }
    if (!alive) continue
    speeds.sort((a, b) => a - b)
    const usual = speeds[Math.floor(speeds.length / 2)]
    if (usual < 1e-4) continue
    const dt = Math.min(Math.max(0.8 / usual, 0.0005), 0.03)
    p.x = roll() - 0.5; p.y = roll() - 0.5; p.z = roll() - 0.5
    for (let i = 0; i < 2000 && alive; i += 1) { step(slope, p, dt); alive = inside(p) }
    if (!alive) continue

    const q = { ...p }; q.x += 1e-9
    let sum = 0
    for (let i = 0; i < 9000; i += 1) {
      step(slope, p, dt); step(slope, q, dt)
      if (!inside(p) || !inside(q)) { alive = false; break }
      const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)
      if (d <= 0) continue
      sum += Math.log(d / 1e-9)
      const pull = 1e-9 / d
      q.x = p.x + (q.x - p.x) * pull; q.y = p.y + (q.y - p.y) * pull; q.z = p.z + (q.z - p.z) * pull
    }
    if (!alive) continue
    const lyapunov = sum / (9000 * dt)
    if (lyapunov < 0.04) continue

    const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity }, shown: number[] = []
    for (let i = 0; i < 24000; i += 1) {
      step(slope, p, dt)
      if (!inside(p)) { alive = false; break }
      for (const key of ['x', 'y', 'z'] as const) { if (p[key] < min[key]) min[key] = p[key]; if (p[key] > max[key]) max[key] = p[key] }
      if (i % 4 === 0) shown.push(speed(slope, p))
    }
    if (!alive) continue
    const sides = [max.x - min.x, max.y - min.y, max.z - min.z], big = Math.max(...sides), small = Math.min(...sides)
    if (!(big > 0.3 && big < 800) || small / big < 0.12 || (lyapunov * big) / usual < 0.12) continue
    shown.sort((a, b) => a - b)
    if (shown[Math.floor(shown.length * 0.96)] / Math.max(shown[Math.floor(shown.length * 0.06)], 1e-9) > 80) continue
    const scale = 4.5 / big
    return { slope, numbers, lyapunov, dt, scale, pace: Math.min(Math.max(5 / Math.max(usual * scale, 1e-6), 0.5), 40), seed: { ...p }, apart: 1e-5 }
  }
  return null
}

/** The shape an address names, or null when it names none. Values from the address are kept within the old sliders. */
export function shapeIn(search: URLSearchParams): Shape | null {
  const pairs = (text: string | null) => (text ?? '').split(',').slice(0, 30).map(pair => pair.split(':')).map(([key, value]) => [key, value?.trim() ? Number(value) : NaN] as const).filter(([, value]) => Number.isFinite(value))
  const raw = search.get('seed'), seed = raw?.trim() ? Number(raw) : NaN
  if (Number.isInteger(seed) && seed >= 0 && seed <= 9999) {
    const found = thrown(seed)
    if (found) {
      for (const [key, value] of pairs(search.get('adj'))) { const i = Number(key); if (key !== '' && Number.isInteger(i) && i >= 0 && i < 30) found.numbers[i] = Math.min(2, Math.max(-2, value)) }
      return found
    }
  }
  const name = search.get('attractor')
  if (!name && !search.has('p')) return null
  const { params, range, make, ...rest } = Object.hasOwn(NAMED, name ?? '') ? NAMED[name!] : NAMED.lorenz, own = { ...params }
  for (const [key, value] of pairs(search.get('p'))) if (Object.hasOwn(range, key)) own[key] = Math.min(range[key][1], Math.max(range[key][0], value))
  return { slope: make(own), ...rest }
}

/** Two runs of a shape from starts a hair apart, placed and sized like the butterfly so that the same pen can draw them. */
export function drawn(shape: Shape, units = 150, slower = 1): [Run, Run] {
  const { slope, seed, pace } = shape, stride = STEP * pace / 3 / slower, parts = Math.max(1, Math.ceil(stride / shape.dt)), dt = stride / parts
  const p = { ...seed }
  for (let i = 0; i < 8 / STEP * parts; i += 1) step(slope, p, dt)
  if (!inside(p)) Object.assign(p, seed)
  const run = (from: Point) => {
    const count = Math.round(units / STEP) + 1, out = new Float32Array(count * 3), at = { ...from }
    for (let i = 0; i < count; i += 1) {
      out[i * 3] = at.x; out[i * 3 + 1] = at.y; out[i * 3 + 2] = at.z
      for (let j = 0; j < parts; j += 1) step(slope, at, dt)
      if (!inside(at)) Object.assign(at, seed)
    }
    return out
  }
  const runs: [Run, Run] = [run(p), run({ ...p, x: p.x + shape.apart })]
  // Old links may carry other numbers than the shape was first measured with, so it is measured again here.
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < runs[0].length; i += 1) { const k = i % 3, v = runs[0][i]; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v }
  const usual = shape.scale / .15, fit = Math.min(...[38, 48, 40].map((room, k) => room / Math.max(high[k] - low[k], 1e-6)))
  const size = Math.min(usual * 3, fit), middle = [0, 0, 25]
  // A shape that runs too fast would be drawn in straight pieces: draw less of it, with more points to a turn.
  let way = 0
  for (let i = 3; i < runs[0].length; i += 3) way += Math.hypot(runs[0][i] - runs[0][i - 3], runs[0][i + 1] - runs[0][i - 2], runs[0][i + 2] - runs[0][i - 1])
  const piece = way * size / (runs[0].length / 3)
  if (slower === 1 && piece > .6) return drawn(shape, units, piece / .45)
  for (const out of runs) for (let i = 0; i < out.length; i += 1) { const k = i % 3; out[i] = (out[i] - (low[k] + high[k]) / 2) * size + middle[k] }
  return runs
}

export function oldShape(search: URLSearchParams): [Run, Run] | null {
  const shape = shapeIn(search)
  return shape && drawn(shape)
}
