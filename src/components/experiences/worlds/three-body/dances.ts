/** Orbits that repeat for ever, from published starting numbers. Loaded only when somebody opens them. */
import { G, Integrator } from './gravity.ts'
import type { Vec } from './moment.ts'
import { SPATIAL_ORBITS, UNEQUAL_ORBITS, EQUAL_ORBITS, getOrbit, starsForOrbit, type PeriodicOrbit } from './three-body-orbits'

/** The papers count in units where the pull is 1; the machine counts in days, AU and suns. */
const RATE = Math.sqrt(G)
/** A push: the third star gets this much more speed. */
export const PUSH = 0.004
export const ROUNDS = 12

export class Dance {
  readonly orbit: PeriodicOrbit
  readonly masses: number[]
  readonly count: number
  /** x, y, z of each star, evenly spaced in time over one round. */
  readonly path: Float32Array[]
  readonly size: number
  readonly flat: boolean
  /** How far from its start the last point of the round lies, as a share of the size. */
  readonly miss: number
  private start: Float64Array
  private pushed: { machine: Integrator; state: Float64Array; rows: Float32Array[]; n: number; brokenAt: number | null; met: boolean } | null = null

  constructor(readonly id: string) {
    const orbit = this.orbit = getOrbit(id), stars = starsForOrbit(orbit), whole = stars.reduce((s, b) => s + b.m, 0); this.masses = stars.map(s => s.m)
    // The middle of the three stays where it is.
    const mid = (k: 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz') => stars.reduce((s, b) => s + b.m * b[k], 0) / whole
    this.start = Float64Array.from([...stars.flatMap(s => [s.x - mid('x'), s.y - mid('y'), s.z - mid('z')]), ...stars.flatMap(s => [s.vx - mid('vx'), s.vy - mid('vy'), s.vz - mid('vz')].map(v => v * RATE))])
    const n = this.count = Math.min(4096, Math.max(900, Math.ceil(orbit.period * 90))), state = this.start.slice(), machine = new Integrator(this.masses, 3, 1e-13); this.path = [0, 1, 2].map(() => new Float32Array(n * 3)); let size = 0, high = 0
    for (let i = 0; i < n; i++) { if (i) machine.advance(state, orbit.period / RATE / (n - 1)); for (let k = 0; k < 3; k++) { const x = state[k * 3], y = state[k * 3 + 1], z = state[k * 3 + 2]; this.path[k].set([x, y, z], i * 3); size = Math.max(size, Math.sqrt(x * x + y * y + z * z)); high = Math.max(high, Math.abs(z)) } }
    this.size = size; this.flat = high < 1e-6; let miss = 0; for (let k = 0; k < 9; k++) miss = Math.max(miss, Math.abs(state[k] - this.start[k])); this.miss = miss / size
  }

  /** Share of the round after some seconds of film. */
  time(seconds: number) { return (seconds / Math.min(75, Math.max(8, this.orbit.period * 1.5))) % 1 }
  at(turn: number): Vec[] {
    const f = Math.min(this.count - 1, Math.max(0, turn * (this.count - 1))), i = Math.min(this.count - 2, Math.floor(f)), t = f - i
    return this.path.map(p => [0, 1, 2].map(c => p[i * 3 + c] * (1 - t) + p[i * 3 + 3 + c] * t) as Vec)
  }

  /** After a push the round is no longer known beforehand, so it is worked out as it goes. */
  private follow(rounds: number) {
    const n = this.count - 1
    if (!this.pushed || rounds * n < this.pushed.n - 2 * n) { const state = this.start.slice(); state[15] *= 1 + PUSH; state[16] *= 1 + PUSH; state[17] *= 1 + PUSH; if (state[15] === 0 && state[16] === 0) state[15] = PUSH * RATE; this.pushed = { machine: new Integrator(this.masses, 3, 1e-12), state, rows: [], n: 0, brokenAt: null, met: false } }
    const p = this.pushed
    while (p.n <= Math.min(rounds, ROUNDS) * n + 1 && !p.met) {
      const row = new Float32Array(9); for (let i = 0; i < 9; i++) row[i] = p.state[i]; p.rows.push(row); p.n++
      // Two stars that run into each other end the dance.
      try { p.machine.advance(p.state, this.orbit.period / RATE / n) } catch { p.met = true; p.brokenAt ??= p.n / n }
      if (p.brokenAt === null && p.n % Math.ceil(n / 48) === 0 && this.off(p.state) > 0.25) p.brokenAt = p.n / n
    }
    return p
  }
  /** How far a star has strayed from the line it should follow, as a share of the size. */
  private off(s: Float64Array) { let far = 0; for (let k = 0; k < 3; k++) { const p = this.path[k]; let near = Infinity; for (let i = 0; i < this.count; i += 3) near = Math.min(near, (s[k * 3] - p[i * 3]) ** 2 + (s[k * 3 + 1] - p[i * 3 + 1]) ** 2 + (s[k * 3 + 2] - p[i * 3 + 2]) ** 2); far = Math.max(far, near) } return Math.sqrt(far) / this.size }
  pushedAt(rounds: number): Vec[] { const p = this.follow(rounds), f = Math.min(p.n - 1, Math.min(rounds, ROUNDS) * (this.count - 1)), i = Math.floor(f), t = f - i, a = p.rows[i], b = p.rows[i + 1] ?? a; this.follow(Math.min(ROUNDS, p.n / (this.count - 1) + 0.25)); return [0, 1, 2].map(k => [0, 1, 2].map(c => a[k * 3 + c] * (1 - t) + b[k * 3 + c] * t) as Vec) }
  private trail = new Float32Array(4096 * 4)
  pushedTrail(k: number, rounds: number) {
    const p = this.follow(rounds), end = Math.min(p.n - 1, Math.floor(Math.min(rounds, ROUNDS) * (this.count - 1))), count = Math.min(end + 1, 4095)
    for (let i = 0; i < count; i++) { const row = p.rows[end - i]; this.trail.set([row[k * 3], row[k * 3 + 1], row[k * 3 + 2], (1 - i / this.count > 0 ? (1 - i / this.count) ** 2 : 0) + 0.12], i * 4) }
    return { data: this.trail, count }
  }
  /** Rounds after which the pushed dance no longer follows the path; known a little before the picture gets there. */
  get brokenAt() { return this.pushed?.brokenAt ?? null }
  /** Still close to the path after all the rounds that are worked out. */
  get holds() { const p = this.pushed; return !!p && p.brokenAt === null && p.n > ROUNDS * (this.count - 1) }
  forget() { this.pushed = null }
}

const kept = new Map<string, Dance>()
export function danceOf(id: string) { let d = kept.get(id); if (!d) { d = new Dance(id); if (kept.size > 40) kept.clear(); kept.set(id, d) } return d }
/** The most beautiful ones first. */
export const shelf = ['named-figure-eight', 'uneq-IA-1-m0.75', 'named-moth-i', 'named-dragonfly', 'uneq-IIC-1-m5', 'uneq-IA-4-m0.5', 'named-yin-yang-ii', 'uneq-IA-2-m0.5', 'sp-O9-m1', 'sp-O1-m1.7', 'uneq-IA-1-m4', 'named-yarn'] as const
export function anyDance(roll: number) { const all = [...SPATIAL_ORBITS, ...UNEQUAL_ORBITS, ...EQUAL_ORBITS].filter(o => o.period < 45); return all[Math.floor(roll * all.length) % all.length].id }
export { getOrbit }
