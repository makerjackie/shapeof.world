/**
 * Turning a pole round, and how much snow that clears.
 *
 * The pole is one unit long and, for the sums, has no width. Areas are given as shares of the circle it
 * clears when it turns on its middle (π/4): that circle counts as ten parts of snow.
 */
export type Vec = { x: number; y: number }
/** Middle of the pole and the way it points. */
export type Pose = Vec & { a: number }

export const CIRCLE = Math.PI / 4
/** The three-pointed shape: π/8, exactly half of the circle. */
export const THREE_POINTS = Math.PI / 8

export const ends = ({ x, y, a }: Pose): [Vec, Vec] => {
  const dx = Math.cos(a) / 2, dy = Math.sin(a) / 2
  return [{ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy }]
}

/** Half a turn on its own middle; u runs from 0 to 1. */
export const onTheSpot = (u: number): Pose => ({ x: 0, y: 0, a: Math.PI * u })

/**
 * Half a turn along the three-pointed curve (a deltoid: a circle of radius 1/4 rolling inside one of 3/4).
 * A tangent to it is always cut to exactly one pole length, with both tips on the curve.
 */
export function alongTheCurve(u: number): Pose {
  const s = Math.PI * (u - 0.5)
  return { x: Math.sin(2 * s) / 4, y: Math.cos(2 * s) / 4, a: s + Math.PI / 2 }
}
/** The curve itself, one point pointing up. */
export const curveAt = (t: number): Vec => ({ x: -(2 * Math.sin(t) - Math.sin(2 * t)) / 4, y: (2 * Math.cos(t) + Math.cos(2 * t)) / 4 })

/* ---- Strips: a Perron tree ----------------------------------------------------------------- */

/** A strip of the triangle, one pole length high: its foot from `low` to `high`, its tip at `tip`. */
export type Strip = { low: number; high: number; tip: number }

const HALF = 1 / Math.sqrt(3)

/**
 * Cuts an equilateral triangle, one pole high, into 2^cuts strips from the tip and slides them over one
 * another (Besicovitch's idea, with Schoenberg's choice of steps). Neighbours stay parallel where they
 * touched, so every direction the pole had in the triangle is still there.
 */
export function strips(cuts: number): Strip[] {
  const kept = made.get(cuts)
  if (kept) return kept
  const count = 2 ** cuts, width = (2 * HALF) / count, shift = new Float64Array(count)
  const size = (step: number) => 1 - step / (cuts + 2)
  let left = Array.from({ length: count }, (_, i) => -HALF + i * width)
  for (let step = 1; step <= cuts; step++) {
    const half = 2 ** (step - 1), base = 2 * half * width, next: number[] = []
    for (let pair = 0; pair < left.length / 2; pair++) {
      const move = left[2 * pair] + size(step) * base - (size(step - 1) * base) / 2 - left[2 * pair + 1]
      for (let i = (2 * pair + 1) * half; i < (2 * pair + 2) * half; i++) shift[i] += move
      next.push(left[2 * pair])
    }
    left = next
  }
  const middle = left[0] + size(cuts) * HALF
  const list = Array.from({ length: count }, (_, i) => {
    const low = -HALF + i * width + shift[i] - middle
    return { low, high: low + width, tip: shift[i] - middle }
  })
  made.set(cuts, list)
  return list
}
const made = new Map<number, Strip[]>()

/** Snow under one heap of strips. For these steps it is exactly 2 / (cuts + 2) of the triangle. */
export const heapArea = (cuts: number) => (HALF * 2) / (cuts + 2)

/** Three heaps, turned by a third of a half turn each, cover every direction. They cross here. */
export const CROSSING = 0.45
export const HEAPS = 3

/** The corners of a strip in heap `heap`, on the snow. */
export function corners({ low, high, tip }: Strip, heap: number): [Vec, Vec, Vec] {
  const a = (heap * Math.PI) / HEAPS, c = Math.cos(a), s = Math.sin(a)
  const put = (x: number, y: number): Vec => ({ x: x * c - (y - CROSSING) * s, y: x * s + (y - CROSSING) * c })
  return [put(low, 0), put(high, 0), put(tip, 1)]
}

/**
 * Snow cleared by all three heaps, in tenths of the circle, for 2^cuts strips a heap. Overlaps between the
 * heaps count once. Measured with `unionArea`; needle.test.ts measures them again.
 */
export const STRIP_TENTHS = [11.37, 8.2, 7.18, 6.6, 5.81, 5.15, 4.63, 4.23, 3.84, 3.55, 3.27] as const

/** Area covered by triangles, overlaps counted once, by cutting along `lines` straight lines. */
export function unionArea(triangles: ReadonlyArray<readonly [Vec, Vec, Vec]>, lines = 600): number {
  let bottom = Infinity, top = -Infinity
  for (const triangle of triangles) for (const { y } of triangle) { bottom = Math.min(bottom, y); top = Math.max(top, y) }
  const step = (top - bottom) / lines
  let total = 0
  for (let i = 0; i < lines; i++) {
    const y = bottom + (i + 0.5) * step, spans: Array<[number, number]> = []
    for (const triangle of triangles) {
      let from = Infinity, to = -Infinity
      for (let k = 0; k < 3; k++) {
        const p = triangle[k], q = triangle[(k + 1) % 3]
        if (p.y > y === q.y > y) continue
        const x = p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x)
        from = Math.min(from, x)
        to = Math.max(to, x)
      }
      if (to > from) spans.push([from, to])
    }
    spans.sort((p, q) => p[0] - q[0])
    let reached = -Infinity
    for (const [from, to] of spans) if (to > reached) { total += (to - Math.max(from, reached)) * step; reached = to }
  }
  return total
}

/* ---- Measuring what the pole has cleared ----------------------------------------------------- */

const CELLS = 640
const REACH = 2
const CELL = (2 * REACH) / CELLS

/** A chart of the snow that is ticked off as the pole passes. Good to about one part in a hundred. */
export class Chart {
  private cells = new Uint8Array(CELLS * CELLS)
  private count = 0

  clear() { this.cells.fill(0); this.count = 0 }
  get tenths() { return (this.count * CELL * CELL * 10) / CIRCLE }

  /** The pole went from one pose to the next, a small step on. */
  sweep(from: Pose, to: Pose) {
    const [a, b] = ends(from), [c, d] = ends(to)
    this.fill(a, b, d)
    this.fill(a, d, c)
  }

  private fill(p: Vec, q: Vec, r: Vec) {
    const at = (v: number) => (v + REACH) / CELL
    const ys = [at(p.y), at(q.y), at(r.y)], xs = [at(p.x), at(q.x), at(r.x)]
    const first = Math.max(0, Math.ceil(Math.min(...ys) - 0.5)), last = Math.min(CELLS - 1, Math.floor(Math.max(...ys) - 0.5))
    for (let row = first; row <= last; row++) {
      const y = row + 0.5
      let from = Infinity, to = -Infinity
      for (let k = 0; k < 3; k++) {
        const n = (k + 1) % 3
        if (ys[k] > y === ys[n] > y) continue
        const x = xs[k] + ((y - ys[k]) / (ys[n] - ys[k])) * (xs[n] - xs[k])
        from = Math.min(from, x)
        to = Math.max(to, x)
      }
      const start = Math.max(0, Math.ceil(from - 0.5)), end = Math.min(CELLS - 1, Math.floor(to - 0.5))
      for (let i = row * CELLS + start; i <= row * CELLS + end; i++) if (!this.cells[i]) { this.cells[i] = 1; this.count++ }
    }
  }
}

/* ---- Pulling the pole by hand ---------------------------------------------------------------- */

/**
 * Pull the pole at `grip` (-0.5 at its tail, 0.5 at its head) by (dx, dy). The rest of it follows the way a
 * pole lying on the ground does, with as little movement as possible: held in the middle it slides along
 * without turning, held at a tip it swings round.
 */
export function pull(pose: Pose, grip: number, dx: number, dy: number): Pose {
  const c = Math.cos(pose.a), s = Math.sin(pose.a), across = -dx * s + dy * c
  const turn = (across * grip) / (1 / 12 + grip * grip)
  const a = pose.a + turn
  // The gripped point goes exactly where the hand goes.
  return { x: pose.x + c * grip + dx - Math.cos(a) * grip, y: pose.y + s * grip + dy - Math.sin(a) * grip, a }
}

/** Splits a pull into steps small enough for `Chart`. */
export function pullInSteps(pose: Pose, grip: number, dx: number, dy: number): Pose[] {
  const count = Math.min(60, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.012))), path: Pose[] = []
  for (let i = 0; i < count; i++) path.push((pose = pull(pose, grip, dx / count, dy / count)))
  return path
}
