/**
 * Newton's gravity between the suns, and on planets too light to pull back. Lengths in AU, time in days, masses in suns.
 *
 * Tiny differences grow here, so two browsers have to agree to the last bit. Only + - * / and Math.sqrt are used:
 * those are exact by standard everywhere, while Math.pow or Math.hypot may round differently from one browser to the next.
 */

/** Gaussian gravitational constant squared: AU³ per solar mass per day². */
export const G = 2.959122082855911e-4
export const AU_KM = 149597870.7

/** Positions x, y, z of every body, then velocities in the same order. The first bodies have mass, the rest only follow. */
export type State = Float64Array

/** Pull on every body. */
export function pull(at: Float64Array, masses: ArrayLike<number>, bodies: number, out: Float64Array) {
  const heavy = masses.length
  for (let i = 0; i < bodies * 3; i++) out[i] = 0
  for (let i = 0; i < heavy; i++) for (let j = i + 1; j < bodies; j++) {
    const a = i * 3, b = j * 3, x = at[b] - at[a], y = at[b + 1] - at[a + 1], z = at[b + 2] - at[a + 2], r2 = x * x + y * y + z * z, k = G / (r2 * Math.sqrt(r2)), mi = k * masses[i]
    out[b] -= x * mi; out[b + 1] -= y * mi; out[b + 2] -= z * mi
    if (j < heavy) { const mj = k * masses[j]; out[a] += x * mj; out[a + 1] += y * mj; out[a + 2] += z * mj }
  }
}

const ROWS = 9
/**
 * Bulirsch–Stoer: crosses one stretch of time with 1, 2, 3 … leapfrog hops and works out what infinitely many would give.
 * The error of leapfrog has only even powers of the hop, so every extra row gains two orders.
 */
export class Integrator {
  /** Stretch that worked last time, in days. */
  hop: number
  private n: number
  private from: Float64Array
  private pulled: Float64Array
  private q: Float64Array
  private v: Float64Array
  private a: Float64Array
  private rows: Float64Array[]
  private masses: ArrayLike<number>
  private bodies: number
  private tolerance: number

  constructor(masses: ArrayLike<number>, bodies: number, tolerance = 1e-13, hop = 0.5) {
    this.masses = masses; this.bodies = bodies; this.tolerance = tolerance; this.hop = hop; this.n = bodies * 3
    const n = this.n; this.from = new Float64Array(n * 2); this.pulled = new Float64Array(n); this.q = new Float64Array(n); this.v = new Float64Array(n); this.a = new Float64Array(n)
    this.rows = Array.from({ length: ROWS }, () => new Float64Array(n * 2))
  }

  /** Moves the state on by exactly `days`. */
  advance(state: State, days: number) {
    let left = days
    while (left > 0) {
      // A last crumb of time would only add rounding.
      const h = this.hop >= left * 0.999999 ? left : this.hop, rows = this.cross(state, h)
      if (rows === 0) { this.hop = h * 0.4; if (this.hop < 1e-9) throw new Error('two bodies meet'); continue }
      left = h === left ? 0 : left - h
      if (rows <= 5) { if (h >= this.hop) this.hop = h * 1.5 } else if (rows >= 8) this.hop = h * 0.7
    }
  }

  /** One stretch. Returns how many rows it took, or 0 when it did not settle; then the state is untouched. */
  private cross(state: State, h: number) {
    const { n, from, pulled, q, v, a, rows, masses, bodies } = this
    from.set(state); pull(from, masses, bodies, pulled)
    let before = Infinity
    for (let row = 0; row < ROWS; row++) {
      const hops = row + 1, step = h / hops, half = step / 2
      for (let i = 0; i < n; i++) { q[i] = from[i]; v[i] = from[n + i] + pulled[i] * half }
      for (let k = 1; k <= hops; k++) { for (let i = 0; i < n; i++) q[i] += v[i] * step; pull(q, masses, bodies, a); const w = k === hops ? half : step; for (let i = 0; i < n; i++) v[i] += a[i] * w }
      // rows[0] holds the newest guess; older columns move down (Aitken–Neville in hops²).
      let error = 0
      for (let i = 0; i < n * 2; i++) {
        let now = i < n ? q[i] : v[i - n], gap = 0
        for (let c = 0; c < row; c++) { const old = rows[c][i], less = row - c; rows[c][i] = now; gap = (now - old) * (less * less) / (hops * hops - less * less); now += gap }
        rows[row][i] = now
        // Distances against 1 AU, speeds against 1 AU in a month.
        const size = (gap < 0 ? -gap : gap) * (i < n ? 1 : 30); if (size > error) error = size
      }
      if (!(error < 1e6) && row > 0) return 0
      if (row > 0 && error < this.tolerance) { state.set(rows[row]); return hops }
      if (row > 3 && error > before * 0.6) { if (error < this.tolerance * 60) { state.set(rows[row]); return ROWS }; return 0 }
      before = error
    }
    return 0
  }
}

/** Energy of the bodies that have mass. It must not change. */
export function energy(state: State, masses: ArrayLike<number>) {
  const n = state.length / 2; let sum = 0
  for (let i = 0; i < masses.length; i++) {
    const a = i * 3, x = state[n + a], y = state[n + a + 1], z = state[n + a + 2]; sum += 0.5 * masses[i] * (x * x + y * y + z * z)
    for (let j = i + 1; j < masses.length; j++) { const b = j * 3, p = state[b] - state[a], q = state[b + 1] - state[a + 1], r = state[b + 2] - state[a + 2]; sum -= (G * masses[i] * masses[j]) / Math.sqrt(p * p + q * q + r * r) }
  }
  return sum
}

/** Turning momentum of the bodies that have mass; also fixed. */
export function spin(state: State, masses: ArrayLike<number>): [number, number, number] {
  const n = state.length / 2, out: [number, number, number] = [0, 0, 0]
  for (let i = 0; i < masses.length; i++) { const a = i * 3, [x, y, z] = state.subarray(a, a + 3), [u, v, w] = state.subarray(n + a, n + a + 3), m = masses[i]; out[0] += m * (y * w - z * v); out[1] += m * (z * u - x * w); out[2] += m * (x * v - y * u) }
  return out
}
