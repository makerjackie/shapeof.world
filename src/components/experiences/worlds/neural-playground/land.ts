/** The mountain of errors: every place on it is a whole network, and its height is the mean square error of that network, the very thing that learning brings down. See tools/hill.mjs. */
import type { Engine } from './engine'
import { count, off, parts, WIDTH } from './net'

const P = count(WIDTH), PLACES = 1024, WIDE = 189, HIGH = 224
/** a and b: how far along the two directions of the cut. */
export type Spot = { a: number; b: number }
export type Land = {
  size: number; reach: number; middle: Spot
  /** Mean square error at size x size places; black for white would be 1. */
  heights: Float32Array
  /** Three networks that learned the painting, and where they stand. */
  nets: Float32Array[]; valleys: Spot[]
  /** One place plus two directions of equal length at a right angle. */
  from: Float32Array; along: Float32Array; across: Float32Array
  /** What the painting looks like at the places used for measuring. */
  places: Float32Array; colours: Float32Array
}
export function openLand(data: ArrayBuffer): Land {
  const head = new Float32Array(data, 0, 8), scales = new Float32Array(data, 32, 24), small = new Int16Array(data, 128, 3 * P), size = head[0], o = parts(WIDTH), cuts = [o.A, o.a, o.B, o.b, o.C, o.c, o.D, o.d, P]
  const nets = [0, 1, 2].map(k => { const n = new Float32Array(P); for (let c = 0; c < 8; c++) for (let i = cuts[c]; i < cuts[c + 1]; i++) n[i] = small[k * P + i] * scales[8 * k + c]; return n })
  const at = 128 + 6 * P, bytes = new Uint8Array(data, at, PLACES * 3), top = at + PLACES * 3 + ((PLACES * 3) & 1), heights = Float32Array.from(new Uint16Array(data, top, size * size), v => (v / 65535) ** 2)
  const places = new Float32Array(PLACES * 2); for (let i = 0; i < PLACES; i++) { places[2 * i] = (Math.floor(((0.7548776662 * i) % 1) * WIDE) + 0.5 - WIDE / 2) * (2 / HIGH); places[2 * i + 1] = (Math.floor(((0.569840291 * i) % 1) * HIGH) + 0.5) * (2 / HIGH) - 1 }
  const from = nets[0], along = nets[1].map((v, i) => v - from[i]), l = dot(along, along), to = nets[2].map((v, i) => v - from[i]), x = dot(along, to) / l, side = to.map((v, i) => v - x * along[i]), y = Math.sqrt(dot(side, side) / l)
  return { size, reach: head[1], middle: { a: head[2], b: head[3] }, heights, nets, valleys: [{ a: 0, b: 0 }, { a: 1, b: 0 }, { a: x, b: y }], from, along, across: side.map(v => v / y), places, colours: Float32Array.from(bytes, v => v / 127.5 - 1) }
}
function dot(a: Float32Array, b: Float32Array) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }

/** All 8707 numbers at a place on the cut. */
export function numbersAt(land: Land, s: Spot, into = new Float32Array(P)) { const { from, along, across } = land; for (let i = 0; i < P; i++) into[i] = from[i] + s.a * along[i] + s.b * across[i]; return into }
/** Height of the ground between the measured places, -1 to 1 on both sides of the middle; past the edge it stays level. */
export function ground(land: Land, x: number, y: number) {
  const n = land.size - 1, u = Math.max(0, Math.min(n - 1e-6, ((x + 1) / 2) * n)), v = Math.max(0, Math.min(n - 1e-6, ((y + 1) / 2) * n)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, h = land.heights, at = (p: number, q: number) => h[Math.min(n, Math.max(0, q)) * (n + 1) + Math.min(n, Math.max(0, p))]
  const c = (a: number, b: number, d: number, e: number, t: number) => b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
  return c(...([-1, 0, 1, 2].map(k => c(at(i - 1, j + k), at(i, j + k), at(i + 1, j + k), at(i + 2, j + k), f)) as [number, number, number, number]), g)
}
/** Places on the cut in the measure of `ground`. */
export const inside = (land: Land, s: Spot) => ({ x: (s.a - land.middle.a) / land.reach, y: (s.b - land.middle.b) / land.reach })
export const outside = (land: Land, x: number, y: number): Spot => ({ a: land.middle.a + x * land.reach, b: land.middle.b + y * land.reach })

export type Fate = 'walking' | 'arrived' | 'stuck' | 'gone' | 'tired'
export const START: Spot = { a: 0.479, b: 1.272 }
/** Step sizes to try: too small, right, too large. The number is the learning rate of plain gradient descent. */
export const STRIDES = { small: 0.001, right: 0.012, large: 0.16 } as const
const PATIENCE = 90
/** Someone who feels the slope under their feet and takes one step straight downhill. */
export class Walker {
  spot: Spot = { ...START }
  start: Spot = { ...START }
  error = 0
  fate: Fate = 'walking'
  trail: { spot: Spot; error: number }[] = []
  private slope = { a: 0, b: 0 }
  private n = new Float32Array(P)
  constructor(readonly land: Land, private engine: Engine) { engine.begin(WIDTH, 1); this.set(START) }
  private feel() { const { engine: e, land } = this; e.fix(land.places, land.colours); e.numbers.set(numbersAt(land, this.spot, this.n)); this.error = off(e.measure(PLACES, true)); const g = e.slopes; this.slope = { a: dot(g, land.along), b: dot(g, land.across) } }
  set(s: Spot) { this.start = { ...s }; this.spot = { ...s }; this.fate = 'walking'; this.feel(); this.trail = [{ spot: { ...s }, error: this.error }] }
  /** One step. The longer the stride and the steeper the slope, the further it goes. */
  step(rate: number) {
    if (this.fate !== 'walking') return
    const da = -rate * this.slope.a, db = -rate * this.slope.b; this.spot = { a: this.spot.a + da, b: this.spot.b + db }; const p = inside(this.land, this.spot)
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || !Number.isFinite(p.x + p.y)) { this.fate = 'gone'; this.trail.push({ spot: { ...this.spot }, error: this.trail.at(-1)!.error }); return }
    this.feel(); this.trail.push({ spot: { ...this.spot }, error: this.error }); const far = Math.hypot(da, db), n = this.trail.length - 1
    if (this.error < 0.034 && far < 0.02) this.fate = 'arrived'; else if (n > 12 && far < 0.0012 && rate >= 0.004) this.fate = this.error < 0.05 ? 'arrived' : 'stuck'; else if (n >= PATIENCE) this.fate = this.error < 0.045 ? 'arrived' : 'tired'
  }
  /** True when the last steps went back and forth instead of down. */
  get jumping() { const t = this.trail.slice(-7); if (t.length < 5) return false; let ups = 0; for (let i = 1; i < t.length; i++) if (t[i].error > t[i - 1].error + 0.004) ups++; return ups >= 2 }
}
