/**
 * The fault is a wall of small patches, each held by friction (Burridge and Knopoff 1967, in the simplified form of
 * Olami, Feder and Christensen 1992). Pushing loads all of them alike. A patch that gives way hands part of its load
 * to its neighbours, and those may give way too. One patch is a tremor; the whole wall is a magnitude 7.
 * Our additions: a loaded neighbour gives way a little early, because a running crack weakens what lies ahead of it,
 * and the wall sticks again differently after every break.
 */
export const LONG = 48, TALL = 12, CELLS = LONG * TALL
/** Square kilometres per patch: the wall is 72 km long and 15 km deep. */
export const PATCH = (72 / LONG) * (15 / TALL)
/** Share of its load that a patch passes to each neighbour, and how much earlier a loaded neighbour gives way. */
const PASS = 0.24, WEAK = 0.75
/** Metres of bending for one unit of load, and years of plate motion at 1 cm a year. */
export const METRES = 8, YEARS = METRES * 100
/** Moment magnitude from area and slip, with a stiffness of 30 GPa (Hanks and Kanamori 1979). */
export const magnitude = (patches: number, metres: number) => (2 / 3) * Math.log10(3e10 * patches * PATCH * 1e6 * Math.max(metres, 0.004)) - 6.07
export type Break = {
  /** Patches that gave way. */
  size: number
  magnitude: number
  /** Load let go, on average over the wall. */
  drop: number
  /** The step in which each patch went, or -1. */
  when: Int16Array
  steps: number
  start: number
}

export class Fault {
  readonly load = new Float32Array(CELLS)
  readonly strength = new Float32Array(CELLS)
  private chance: () => number
  constructor(chance: () => number = Math.random) { this.chance = chance; this.settle() }
  /** A fault with a past: every patch is loaded differently. */
  settle() { this.strength.set(this.grips()); for (let i = 0; i < CELLS; i++) this.load[i] = this.strength[i] * this.chance() * 0.2 }
  /** Strong and weak stretches some 12 km across, with a few poorly stuck patches where breaks begin. */
  private grips() {
    const n = 7, m = 4, whole = 1 + 1.3 * (this.chance() - 0.5), knots = Array.from({ length: n * m }, () => whole + 0.7 * (this.chance() - 0.5)), all = new Float32Array(CELLS)
    for (let i = 0; i < CELLS; i++) {
      const x = ((i % LONG) / (LONG - 1)) * (n - 1.001), y = (Math.floor(i / LONG) / (TALL - 1)) * (m - 1.001), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, at = (p: number, q: number) => knots[(b + q) * n + a + p]
      all[i] = Math.max(0.12, (at(0, 0) * (1 - u) * (1 - v) + at(1, 0) * u * (1 - v) + at(0, 1) * (1 - u) * v + at(1, 1) * u * v) * (0.9 + 0.2 * this.chance()) * (this.chance() < 0.01 ? 1 - 0.6 * this.chance() : 1))
    }
    return all
  }
  get mean() { let s = 0; for (const v of this.load) s += v; return s / CELLS }
  /** Adds load everywhere, up to the moment the weakest patch gives way. Returns the break, if any, and what is left of the push. */
  push(amount: number): { left: number; broke: Break | null } {
    let room = Infinity, first = 0
    for (let i = 0; i < CELLS; i++) { const r = this.strength[i] - this.load[i]; if (r < room) { room = r; first = i } }
    const step = Math.min(amount, Math.max(0, room)); for (let i = 0; i < CELLS; i++) this.load[i] += step
    return amount < room ? { left: 0, broke: null } : { left: amount - step, broke: this.slip(first) }
  }
  private slip(first: number): Break {
    const before = this.mean, fresh = this.grips(), when = new Int16Array(CELLS).fill(-1); let now = [first], steps = 0, size = 0
    while (now.length && steps < 400) {
      const add = new Float32Array(CELLS), next: number[] = []
      for (const i of now) {
        if (when[i] < 0) { when[i] = steps; size++ }
        const gives = this.load[i] - this.strength[i] * 0.2 * this.chance(), x = i % LONG, y = (i - x) / LONG; this.load[i] -= gives; this.strength[i] = fresh[i]
        if (x > 0) add[i - 1] += gives * PASS
        if (x < LONG - 1) add[i + 1] += gives * PASS
        if (y > 0) add[i - LONG] += gives * PASS
        if (y < TALL - 1) add[i + LONG] += gives * PASS
      }
      for (let i = 0; i < CELLS; i++) { this.load[i] += add[i]; if (this.load[i] >= this.strength[i] * (add[i] ? WEAK : 1)) next.push(i) }
      now = next; steps++
    }
    const drop = before - this.mean
    return { size, magnitude: magnitude(size, (drop * METRES * CELLS) / size), drop, when, steps, start: first }
  }
}
