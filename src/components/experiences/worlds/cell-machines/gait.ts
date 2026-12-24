/** How the walker walks, worked out without any picture. Lengths are nanometres, times seconds. */

/** From one tubulin to the next: the length of a step (6DPV; 8.2 to 8.3 in measurements). */
export const STEP = 8.166
/** Steps in a second when there is plenty of ATP: about 800 nm a second. */
export const FULL_RATE = 100
/** The pull that stops it, in piconewtons. Measured values run from about 5 to 8. */
export const STALL = 7
/** Pulling harder than this drags it backwards. */
export const MOST_PULL = 9

/** Steps a second against a pull: a straight line from full speed down to nothing, and slowly backwards beyond it. */
export function rateAgainst(pull: number, free = FULL_RATE) { return pull <= STALL ? free * (1 - pull / STALL) : -free * 0.04 * Math.min(1, (pull - STALL) / (MOST_PULL - STALL)) }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
export type Foot = { x: number; lift: number; side: number; /** 0 flat on the road, 1 in the middle of its swing. */ air: number }
/** Where the two feet and the neck are after `walked` steps; the fraction is how far the next one has got. */
export function stand(walked: number): { feet: [Foot, Foot]; neck: number; swing: number; back: 0 | 1 } {
  const n = Math.floor(walked), f = walked - n, back = (((n % 2) + 2) % 2) as 0 | 1, go = soft(f), air = Math.sin(Math.PI * go)
  const planted: Foot = { x: n * STEP, lift: 0, side: 0, air: 0 }, moving: Foot = { x: (n - 1 + 2 * go) * STEP, lift: 3.6 * air, side: (back ? -1 : 1) * 5 * air, air }
  return { feet: back ? [planted, moving] : [moving, planted], neck: (n - 0.5 + soft(f * 1.25)) * STEP, swing: f, back }
}

/** Eats, waits and steps. `walked` counts steps; whole numbers are both feet on the road. */
export class Walk {
  walked = 0; fuel = 0; eaten = 0
  /** Steps a second it takes by itself; 0 waits to be fed. */
  rate = 0
  /** 0 to 1: the ATP on its way into the front foot. */
  bite = 0
  private rest = 0
  /** Seconds one swing takes in the picture. The real one is over in some ten millionths of a second. */
  constructor(private swing = 0.46, private chew = 0.42) {}
  feed() { this.fuel = Math.min(this.fuel + 1, 6) }
  step(dt: number) {
    let left = dt
    if (this.rate < 0) { this.walked += this.rate * dt; this.bite = 0; return }
    const whole = this.rate > 0 ? 1 / this.rate : 0, chew = whole ? Math.min(this.chew, whole * 0.36) : this.chew, swing = whole ? Math.min(this.swing, whole * 0.6) : this.swing, wait = Math.max(0, whole - chew - swing)
    for (let guard = 0; left > 1e-9 && guard < 60; guard++) {
      const f = this.walked - Math.floor(this.walked)
      if (f > 1e-9) { const need = (1 - f) * swing, use = Math.min(need, left); left -= use; if (use >= need - 1e-12) { this.walked = Math.floor(this.walked) + 1; this.bite = 0; this.rest = 0 } else this.walked += use / swing; continue }
      if (this.bite > 0) { const need = (1 - this.bite) * chew, use = Math.min(need, left); left -= use; if (use >= need - 1e-12) { this.eaten++; this.bite = 1; this.walked += 1e-6 } else this.bite += use / chew; continue }
      if (this.rate > 0) { const need = wait - this.rest, use = Math.min(Math.max(need, 0), left); left -= use; this.rest += use; if (this.rest >= wait - 1e-12) this.bite = 1e-6; continue }
      if (this.fuel > 0) { this.fuel--; this.bite = 1e-6; continue }
      return
    }
  }
}
