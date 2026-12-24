/** A crowd of planets too light to matter, let loose among three suns: who is still there after some years? */
import { G } from './gravity.ts'
import { Course, masses, suns, type Start } from './course.ts'

export type Kind = 'jumble' | 'pair'
export const CROWD = 300, YEARS = 10, YEAR = 365.25
const STEP = 0.25

function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** The same three suns, put in order: white and orange close together, red far out. All on circles in one plane. */
export function pairStart(): Start {
  const [a, b, c] = masses, near = 0.14, far = 9, vn = Math.sqrt((G * (a + b)) / near), vf = Math.sqrt((G * (a + b + c)) / far), whole = a + b + c
  const x = [-(near * b) / (a + b) - (far * c) / whole, (near * a) / (a + b) - (far * c) / whole, (far * (a + b)) / whole], v = [-(vn * b) / (a + b) - (vf * c) / whole, (vn * a) / (a + b) - (vf * c) / whole, (vf * (a + b)) / whole]
  return [x[0], 0, 0, x[1], 0, 0, x[2], 0, 0, 500, 0, 0, 0, v[0], 0, 0, v[1], 0, 0, v[2], 0, 0, 0, 0]
}

/** Where the light of all three suns together is between two and a half times and two thirds of what the Earth gets, AU. */
export const NEAREST = 0.5, FARTHEST = 1
/** Planets start on circles in that belt round the middle of the suns, all going the same way, tilted by up to six degrees. */
export class Crowd {
  readonly at: Float64Array
  readonly speed: Float64Array
  /** 0 while alive, 1 thrown out, 2 fallen into a sun. */
  readonly lot: Uint8Array
  readonly lostOn: Float64Array
  readonly count: number
  day = 0
  alive: number
  readonly course: Course
  private a = new Float64Array(24)
  private b = new Float64Array(24)
  private c = new Float64Array(24)
  private d = new Float64Array(24)

  constructor(course: Course, count = CROWD, seed = 4, around: 'all' | 'pair' = 'all') {
    this.course = course; this.count = count; this.alive = count; this.at = new Float64Array(count * 3); this.speed = new Float64Array(count * 3); this.lot = new Uint8Array(count); this.lostOn = new Float64Array(count).fill(Infinity)
    const s = course.at(0, this.a), roll = dice(seed), held = around === 'all' ? masses : masses.slice(0, 2), whole = held.reduce((p, m) => p + m, 0), mid = [0, 1, 2].map(k => held.reduce((p, m, i) => p + m * s[i * 3 + k], 0) / whole), go = [0, 1, 2].map(k => held.reduce((p, m, i) => p + m * s[12 + i * 3 + k], 0) / whole)
    for (let i = 0; i < count; i++) {
      const r = NEAREST + roll() * (FARTHEST - NEAREST), turn = roll() * 2 * Math.PI, tilt = (roll() - 0.5) * 0.2, node = roll() * 2 * Math.PI, v = Math.sqrt((G * whole) / r), c = Math.cos(turn), q = Math.sin(turn), n = Math.sin(turn - node) * tilt
      this.at.set([mid[0] + r * c, mid[1] + r * q, mid[2] + r * n], i * 3); this.speed.set([go[0] - v * q, go[1] + v * c, go[2] + v * Math.cos(turn - node) * tilt], i * 3)
    }
  }

  private pull(s: Float64Array, x: number, y: number, z: number, out: number[]) {
    out[0] = out[1] = out[2] = 0
    for (let i = 0; i < 3; i++) { const p = s[i * 3] - x, q = s[i * 3 + 1] - y, r = s[i * 3 + 2] - z, r2 = p * p + q * q + r * r, k = (G * masses[i]) / (r2 * Math.sqrt(r2)); out[0] += p * k; out[1] += q * k; out[2] += r * k }
  }

  /** Runs every planet on to a day, or as far as it gets in some milliseconds. The suns do not feel the planets. */
  runTo(day: number, patience = Infinity) {
    const stop = patience === Infinity ? Infinity : performance.now() + patience
    const { a, b, c, d, course, at, speed } = this, k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0]
    while (this.day + STEP <= Math.min(day, course.last) + 1e-9 && (stop === Infinity || performance.now() < stop)) {
      const t = this.day, h0 = STEP; course.at(t, a); course.at(t + h0 / 2, b); course.at(t + h0, c)
      for (let i = 0; i < this.count; i++) {
        if (this.lot[i]) continue
        const o = i * 3; let x = at[o], y = at[o + 1], z = at[o + 2], u = speed[o], v = speed[o + 1], w = speed[o + 2], near = Infinity
        for (let j = 0; j < 3; j++) { const p = a[j * 3] - x, q = a[j * 3 + 1] - y, r = a[j * 3 + 2] - z, t2 = ((p * p + q * q + r * r) * Math.sqrt(p * p + q * q + r * r)) / (G * masses[j]); if (t2 < near) near = t2 }
        // Close to a sun the step is cut up.
        const parts = Math.min(256, Math.max(1, Math.ceil(h0 / (0.09 * Math.sqrt(near))))), h = h0 / parts; let s0: Float64Array = a, s1: Float64Array = b, s2: Float64Array = c, hit = false
        for (let n = 0; n < parts && !hit; n++) {
          if (parts > 1) { s0 = n ? s2 : a; s1 = course.at(t + (n + 0.5) * h, b); s2 = course.at(t + (n + 1) * h, n % 2 ? c : d) }
          this.pull(s0, x, y, z, k1); this.pull(s1, x + (u * h) / 2, y + (v * h) / 2, z + (w * h) / 2, k2)
          this.pull(s1, x + (u * h) / 2 + (k1[0] * h * h) / 4, y + (v * h) / 2 + (k1[1] * h * h) / 4, z + (w * h) / 2 + (k1[2] * h * h) / 4, k3)
          this.pull(s2, x + u * h + (k2[0] * h * h) / 2, y + v * h + (k2[1] * h * h) / 2, z + w * h + (k2[2] * h * h) / 2, k4)
          x += u * h + ((k1[0] + k2[0] + k3[0]) * h * h) / 6; y += v * h + ((k1[1] + k2[1] + k3[1]) * h * h) / 6; z += w * h + ((k1[2] + k2[2] + k3[2]) * h * h) / 6
          u += ((k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) * h) / 6; v += ((k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) * h) / 6; w += ((k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]) * h) / 6
          for (let j = 0; j < 3; j++) { const p = s2[j * 3] - x, q = s2[j * 3 + 1] - y, r = s2[j * 3 + 2] - z; if (p * p + q * q + r * r < suns[j].radius * suns[j].radius) hit = true }
        }
        if (parts > 1) { course.at(t + h0 / 2, b); course.at(t + h0, c) }
        at[o] = x; at[o + 1] = y; at[o + 2] = z; speed[o] = u; speed[o + 1] = v; speed[o + 2] = w
        if (hit) this.lose(i, 2, t + h0)
        else {
          // Gone for good: far from every sun and faster than all of them together could hold.
          let hold = 0, close = Infinity; for (let j = 0; j < 3; j++) { const p = c[j * 3] - x, q = c[j * 3 + 1] - y, r = c[j * 3 + 2] - z, l = Math.sqrt(p * p + q * q + r * r); hold += (G * masses[j]) / l; close = Math.min(close, l) }
          if (close > 3 && (u * u + v * v + w * w) / 2 > hold) this.lose(i, 1, t + h0)
        }
      }
      this.day = t + h0
    }
  }
  private lose(i: number, how: number, day: number) { this.lot[i] = how; this.lostOn[i] = day; this.alive-- }
  /** Day by which half of them were lost, or null. */
  get half() { const s = [...this.lostOn].sort((p, q) => p - q)[Math.ceil(this.count / 2) - 1]; return Number.isFinite(s) ? s : null }
}

/** Alpha Centauri. A and B: Akeson and others 2021; Proxima's orbit: Kervella, Thévenin and Lovis 2017 (see SOURCE.md). */
export const realTriple = { masses: [1.0788, 0.9092, 0.1221], size: 23.3, shape: 0.5195, years: 79.76, farSize: 8700, farShape: 0.5, farYears: 547000 } as const
/** A point of an ellipse with the pull at the origin, for a share of one round. */
export function ellipse(size: number, shape: number, share: number): [number, number] {
  const m = share * 2 * Math.PI; let e = m; for (let i = 0; i < 12; i++) e -= (e - shape * Math.sin(e) - m) / (1 - shape * Math.cos(e))
  return [size * (Math.cos(e) - shape), size * Math.sqrt(1 - shape * shape) * Math.sin(e)]
}
