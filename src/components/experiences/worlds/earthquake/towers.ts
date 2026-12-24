/**
 * Three buildings on one shaking table. Every floor is a weight, every storey a spring; the first period follows the
 * rule of thumb of a tenth of a second for each floor. Real sizes in metres, solved a thousand times a second.
 */
export const STOREY = 3.3
export type Extra = 'none' | 'ball' | 'pads' | 'both'
/** Damping of an ordinary building, as a share of critical. */
const CALM = 0.04
/** The table moves at this top speed whatever the beat, in metres a second. */
export const TABLE = 0.06
/** The hanging ball: its share of the building's moving weight and the best spring and damping for that weight (Den Hartog 1956). */
export const BALL = 0.02, TUNE = 1 / (1 + BALL), BRAKE = Math.sqrt((3 * BALL) / (8 * (1 + BALL) ** 3))
/** Rubber pads let the whole building glide with a period of 2.6 s and take out much of the motion. */
export const PADS = { period: 2.6, damping: 0.2 }

export class Tower {
  /** Movement of each floor against the table, the pads included; floor 0 is the ground floor slab. */
  readonly x: Float64Array
  readonly v: Float64Array
  readonly period: number
  /** The ball against its floor. */
  ball = 0
  private ballSpeed = 0
  hasBall = false
  hasPads = false
  private k: number
  private c: number
  private a: Float64Array
  constructor(readonly floors: number) {
    this.x = new Float64Array(floors + 1); this.v = new Float64Array(floors + 1); this.a = new Float64Array(floors + 1); this.period = floors / 10
    const w = 6.283185 / this.period; this.k = (w / (2 * Math.sin(Math.PI / (2 * (2 * floors + 1))))) ** 2; this.c = (2 * CALM * this.k) / w
  }
  /** `push` is the acceleration of the table. */
  step(push: number, h: number) {
    const { x, v, a, floors: n, k, c } = this, slab = 1.6
    for (let i = 1; i <= n; i++) { let f = -k * (x[i] - x[i - 1]) - c * (v[i] - v[i - 1]); if (i < n) f += k * (x[i + 1] - x[i]) + c * (v[i + 1] - v[i]); a[i] = f - push }
    if (this.hasPads) { const m = n + slab, w = 6.283185 / PADS.period; a[0] = (k * (x[1] - x[0]) + c * (v[1] - v[0]) - m * (w * w * x[0] + 2 * PADS.damping * w * v[0])) / slab - push }
    if (this.hasBall) {
      // For its first way of swaying a building counts for half its weight.
      const m = BALL * (n / 2), w = (6.283185 / this.period) * TUNE, f = m * (w * w * this.ball + 2 * BRAKE * w * this.ballSpeed); a[n] += f; const free = -(w * w * this.ball + 2 * BRAKE * w * this.ballSpeed) - push - a[n]; this.ballSpeed += free * h; this.ball += this.ballSpeed * h
    } else { this.ball *= 1 - 3 * h; this.ballSpeed = 0 }
    for (let i = this.hasPads ? 0 : 1; i <= n; i++) { v[i] += a[i] * h; x[i] += v[i] * h }
    if (!this.hasPads) { x[0] *= 1 - 4 * h; v[0] = 0 }
  }
  /** Lean of a storey: how far its ceiling is from being above its floor, as a share of its height. */
  lean(i: number) { return (this.x[i] - this.x[i - 1]) / STOREY }
  get worst() { let m = 0; for (let i = 1; i <= this.floors; i++) m = Math.max(m, Math.abs(this.lean(i))); return m }
  still() { this.x.fill(0); this.v.fill(0); this.ball = this.ballSpeed = 0 }
}

/** The table: a steady beat, or whatever the hand does. */
export class Table {
  readonly towers = [new Tower(4), new Tower(10), new Tower(24)]
  x = 0
  v = 0
  period = 0.4
  on = true
  /** Where the hand holds the table, in metres, or null. */
  hold: number | null = null
  private angle = 0
  private strength = 0
  private left = 0
  /** The worst lean of each building in the last seconds. */
  readonly peak = [0, 0, 0]
  step(delta: number) {
    const h = 0.001; this.left = Math.min(0.05, this.left + delta)
    while (this.left >= h) {
      this.left -= h; const w = 6.283185 / this.period; this.strength += ((this.on && this.hold === null ? 1 : 0) - this.strength) * h * 2.5; this.angle += w * h
      const goal = this.hold ?? (TABLE / w) * this.strength * Math.sin(this.angle), stiff = this.hold === null ? 4e4 : 700, before = this.v
      this.v += (stiff * (goal - this.x) - 2 * Math.sqrt(stiff) * 0.8 * (this.v - (this.hold === null ? TABLE * this.strength * Math.cos(this.angle) : 0))) * h; this.x += this.v * h; const push = (this.v - before) / h
      for (const t of this.towers) t.step(push, h)
    }
    this.towers.forEach((t, i) => { this.peak[i] = Math.max(t.worst, this.peak[i] * Math.exp(-delta / 1.3)) })
  }
}
