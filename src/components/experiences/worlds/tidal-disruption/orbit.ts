/**
 * Numbers and orbits for a sunlike star that passes a black hole. Lengths in radii of the Sun, masses in Suns,
 * G = 1: one unit of time is 1593 seconds. Sources for every number are in SOURCE.md.
 */
import { inside, type V3 } from './tide'

export const SUN_KM = 695_700, GM_SUN = 1.32712440018e11, LIGHT = 299_792.458, AU = 149_597_870.7
/** Seconds in one unit of time: √(R³/GM) of the Sun. */
export const UNIT = Math.sqrt(SUN_KM ** 3 / GM_SUN), DAY = 86_400 / UNIT
/** Radius of a hole that does not spin, in radii of the Sun. */
export const holeRadius = (suns: number) => (2 * GM_SUN * suns) / (LIGHT * LIGHT * SUN_KM)
/** Where the tide beats the gravity at the surface of a sunlike star (Hills 1975, Rees 1988). */
export const tearRadius = (suns: number) => Math.cbrt(suns)
/** From here on the tearing line lies inside a hole that does not spin. */
export const EVEN = (1 / holeRadius(1)) ** 1.5
/** When the first pieces come back, in days, for a sunlike star (Rees 1988; Gezari 2021, eq. 4). */
export const firstBack = (suns: number) => (Math.PI * Math.sqrt(suns / 2)) / DAY

/** Share of its mass a sunlike star loses, by how deep it dives: β = tearing radius / closest distance. Fit to gas simulations, Guillochon and Ramirez-Ruiz (2013), eq. A10. */
export function lost(beta: number) {
  if (beta <= 0.6) return 0; if (beta >= 1.85) return 1
  return Math.min(1, Math.exp((12.996 - 31.149 * beta + 12.865 * beta * beta) / (1 - 5.3232 * beta + 6.4262 * beta * beta)))
}
/** Radius that holds a share m of the star's mass. */
export function holds(m: number, core: number) { const all = inside(1, core); let a = 0, b = 1; for (let i = 0; i < 24; i++) { const x = (a + b) / 2; if (inside(x, core) < m * all) a = x; else b = x } return (a + b) / 2 }

/** Falls round a hole at the origin, in the pull of Paczyński and Wiita (1980): g = GM/(r − rs)². */
export class Orbit {
  p: V3 = [0, 0, 0]
  v: V3 = [0, 0, 0]
  time = 0
  constructor(public pull: number, public rs: number) {}
  get r() { return Math.hypot(...this.p) }
  get out() { return this.p[0] * this.v[0] + this.p[2] * this.v[2] > 0 }
  /** At `from`, on its way in from very far away, so that it will pass at `near`. It goes round from the front (+z) by the right (+x). Nearer than 2 rs nothing comes back. */
  launch(from: V3, near: number) {
    const { pull, rs } = this, r = Math.hypot(...from), v = Math.sqrt((2 * pull) / (r - rs)), turn = near * Math.sqrt((2 * pull) / (near > 2 * rs ? near - rs : rs)), s = Math.min(1, turn / (r * v)), c = Math.sqrt(1 - s * s)
    this.p = [...from]; this.v = [(v * (s * from[2] - c * from[0])) / r, 0, (v * (-s * from[0] - c * from[2])) / r]; this.time = 0; return this
  }
  private pullOn(k: number) { const r = this.r, near = Math.max(r - this.rs, 0.2 * this.rs), g = this.pull / (near * near * r); for (let i = 0; i < 3; i++) this.v[i] -= this.p[i] * g * k }
  step(span: number) {
    let left = span
    for (let n = 0; n < 400 && left > 0; n++) { const r = this.r, h = Math.min(left, 0.02 * Math.sqrt(Math.max(r - this.rs, 0.2 * this.rs) ** 3 / this.pull)); this.pullOn(h / 2); for (let i = 0; i < 3; i++) this.p[i] += this.v[i] * h; this.pullOn(h / 2); left -= h; if (this.r < this.rs) break }
    this.time += span - left
  }
}

/** The whole way of a throw, for the line on the page: points, the closest one, and whether it ends in the hole. */
export function wayOf(pull: number, rs: number, from: V3, near: number, end: number) {
  const o = new Orbit(pull, rs).launch(from, near), points: V3[] = [[...o.p]]; let closest = o.r, best: V3 = [...o.p], when = 0
  for (let n = 0; n < 900; n++) { o.step(0.05 * Math.sqrt(o.r ** 3 / pull)); if (o.r < closest) { closest = o.r; best = [...o.p]; when = o.time } points.push([...o.p]); if (o.r < 1.02 * rs || (o.out && o.r > end)) break }
  return { points, closest, best, when, falls: closest < 1.2 * rs }
}

/** One Kepler step of any length round a pull at the origin, in place (universal variables; Vallado, algorithm 8). */
export function coast(p: V3, v: V3, pull: number, span: number) {
  const r0 = Math.hypot(...p), k = Math.sqrt(pull / r0 ** 3), w = v.map(x => x / (r0 * k)) as V3, t = span * k, a = 2 - (w[0] ** 2 + w[1] ** 2 + w[2] ** 2), d = (p[0] * w[0] + p[1] * w[1] + p[2] * w[2]) / r0
  let s = a > 0.01 ? Math.min(t, Math.max(t * a, 0.5 * Math.cbrt(t))) : t / (1 + Math.cbrt(t) ** 2), low = 0, high = Infinity, c2 = 0.5, c3 = 1 / 6, r = 1
  for (let i = 0; i < 90; i++) {
    const z = a * s * s; if (z > 1e-3) { const q = Math.sqrt(z); c2 = (1 - Math.cos(q)) / z; c3 = (q - Math.sin(q)) / q ** 3 } else if (z < -1e-3) { const q = Math.sqrt(-z); c2 = (Math.cosh(q) - 1) / -z; c3 = (Math.sinh(q) - q) / q ** 3 } else { c2 = 0.5 - z / 24; c3 = 1 / 6 - z / 120 }
    const f = s * (1 - z * c3) + d * s * s * c2 + s ** 3 * c3 - t; r = 1 - z * c2 + d * s * (1 - z * c3) + s * s * c2; if (f > 0) high = s; else low = s; let next = s - f / r; if (!(next > low && next < high)) next = high < Infinity ? (low + high) / 2 : s * 2; const h = next - s; s = next; if (Math.abs(h) < 1e-12 * Math.max(1, s)) break
  }
  const f = 1 - s * s * c2, g = t - s ** 3 * c3, z = a * s * s, fd = (s * (z * c3 - 1)) / r, gd = 1 - (s * s * c2) / r
  for (let i = 0; i < 3; i++) { const P = p[i], W = w[i] * r0; p[i] = f * P + g * W; v[i] = (fd * P + gd * W) * k }
}

/** Brightness of AT2019qiz, t days after its brightest, in erg each second: the two curves fitted in Nicholl et al. (2020), section 5.1. */
export const PEAK = 3.6e43, BEFORE = 30.6, SUNLIGHT = 3.828e33
export const bright = (t: number) => { const x = (t + BEFORE) / BEFORE; return x <= 0 ? 0 : PEAK * (x < 1 ? x * x : x ** -2.54) }
