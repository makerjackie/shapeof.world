import { WATER_DROPS } from './gl'
import { randomFrom } from './hearth'

/** Water thrown from a bucket at the visitor's side. Drops fall freely and end where they meet the pile. */
export class Water {
  /** Six numbers a drop: position, velocity. */
  private readonly drops = new Float32Array(WATER_DROPS * 6)
  private readonly random = randomFrom(97)
  private count = 0
  private owed = 0

  advance(dt: number, pouring: boolean) {
    const { drops, random } = this
    if (pouring) {
      this.owed += dt * 1500
      while (this.owed >= 1 && this.count < WATER_DROPS) {
        this.owed--
        // From above the visitor's right hand toward the middle of the coals.
        const i = this.count++ * 6, spread = () => (random() + random() - 1)
        drops[i] = -.42 + spread() * .10
        drops[i + 1] = 1.32 + spread() * .10
        drops[i + 2] = -.62 + spread() * .08
        drops[i + 3] = .98 + spread() * .55
        drops[i + 4] = .25 + spread() * .45
        drops[i + 5] = 1.42 + spread() * .55
      }
      this.owed %= 1
    }
    let live = 0
    for (let j = 0; j < this.count; j++) {
      const i = j * 6
      drops[i + 4] -= 9.81 * dt
      for (let k = 0; k < 3; k++) drops[i + k] += drops[i + 3 + k] * dt
      const r = Math.hypot(drops[i], drops[i + 2]), top = Math.max(.02, .33 - r * .62)
      if (drops[i + 1] < top) continue
      if (live !== j) drops.copyWithin(live * 6, i, i + 6)
      live++
    }
    this.count = live
    return drops.subarray(0, live * 6)
  }
}
