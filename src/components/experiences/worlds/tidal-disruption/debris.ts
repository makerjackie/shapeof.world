import { orbitOf, PASS_SUNS, LIMIT } from './pass'
import { PARCELS, POINTS } from './tide'

/**
 * What becomes of the gas once the star is past the tidal radius. The star is drawn 32 times its size, and its gas
 * is let go across that whole width with the speed of its centre. Every parcel then falls round the hole by itself.
 * Which half returns and which half gets away is the same for the real star. Its loops are far longer: see SOURCE.md.
 * Units: R☉, M☉, G = 1. The hole is at the origin, periapsis on +x, the star flies towards +y.
 */
export const ENLARGE = 32
/** The parcels that wear a label: near the two ends, not at the very tip. */
export const MARKED = 116
const SPREAD = .97 * ENLARGE

export type Spot = { x: number; y: number; r: number; theta: number }
/** Barker's equation: a place on the parabola, t units of time after periapsis. */
export function parabola(rp: number, t: number): Spot {
  const d = 2 * Math.sinh(Math.asinh(1.5 * t / Math.sqrt(2 * rp ** 3 / PASS_SUNS)) / 3)
  const r = rp * (1 + d * d), theta = 2 * Math.atan(d)
  return { x: r * Math.cos(theta), y: r * Math.sin(theta), r, theta }
}
/** Time from periapsis to the distance r, or 0 when the orbit never comes that near. */
export function timeTo(rp: number, r: number) {
  const d = Math.sqrt(Math.max(0, r / rp - 1))
  return Math.sqrt(2 * rp ** 3 / PASS_SUNS) * (d + d ** 3 / 3)
}

const STEP = .01
/** Both halves of the star from its centre to its two ends: 0 is the side towards the hole, 1 the side away from it. */
export class Debris {
  /** Time since the star crossed the tidal radius. */
  t = 0
  readonly x = new Float64Array(2 * POINTS)
  readonly y = new Float64Array(2 * POINTS)
  private readonly u = new Float64Array(2 * POINTS)
  private readonly v = new Float64Array(2 * POINTS)
  /** Angle swept round the hole by the two marked parcels, without jumps. */
  readonly swept: [number, number] = [0, 0]

  constructor(readonly rp: number) { this.reset() }

  static offset(side: 0 | 1, i: number) { return (side ? 1 : -1) * SPREAD * i / PARCELS }

  reset() {
    const { release } = orbitOf(this.rp), c = Math.cos(release), s = Math.sin(release)
    const around = Math.sqrt(2 * this.rp * PASS_SUNS) / LIMIT
    const fall = -Math.sqrt(Math.max(0, 2 * PASS_SUNS / LIMIT - around * around))
    this.t = 0
    this.swept[0] = this.swept[1] = release
    for (const side of [0, 1] as const) for (let i = 0; i < POINTS; i++) {
      const k = side * POINTS + i, r = LIMIT + Debris.offset(side, i)
      this.x[k] = r * c; this.y[k] = r * s
      this.u[k] = fall * c - around * s; this.v[k] = fall * s + around * c
    }
  }

  /** Runs on to a moment, or starts again when it lies in the past. Velocity Verlet. */
  to(t: number) {
    if (t < this.t) this.reset()
    const n = Math.ceil((t - this.t) / STEP - 1e-9)
    if (n < 1) return
    const h = (t - this.t) / n, { x, y, u, v } = this
    const was = this.marks()
    for (let k = 0; k < x.length; k++) {
      let px = x[k], py = y[k], a = -PASS_SUNS / (px * px + py * py) ** 1.5
      let vx = u[k] + px * a * h / 2, vy = v[k] + py * a * h / 2
      for (let j = 0; j < n; j++) {
        px += vx * h; py += vy * h
        a = -PASS_SUNS / (px * px + py * py) ** 1.5
        const kick = j === n - 1 ? h / 2 : h
        vx += px * a * kick; vy += py * a * kick
      }
      x[k] = px; y[k] = py; u[k] = vx; v[k] = vy
    }
    this.marks().forEach((angle, side) => { this.swept[side as 0 | 1] += turn(angle - was[side]) })
    this.t = t
  }
  private marks() { return [0, 1].map(side => { const k = side * POINTS + MARKED; return Math.atan2(this.y[k], this.x[k]) }) }

  /** Energy of one parcel for each unit of its mass: below zero it must come back. */
  energy(side: 0 | 1, i: number) {
    const k = side * POINTS + i
    return (this.u[k] ** 2 + this.v[k] ** 2) / 2 - PASS_SUNS / Math.hypot(this.x[k], this.y[k])
  }
  /** How many times longer the middle of the star has become. */
  get stretch() {
    const a = 6, b = POINTS + 6
    return Math.hypot(this.x[a] - this.x[b], this.y[a] - this.y[b]) / (2 * SPREAD * 6 / PARCELS)
  }
}
/** The same angle between −π and π. */
const turn = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
