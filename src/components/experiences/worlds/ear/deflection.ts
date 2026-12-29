import { HALF, PITCH } from './bundles'

// Time is illustrative. Coherent pivoting at the roots, not a free bend
// along each actin core. Use the exact solution for constant input between
// pointer events so the rebound is independent of the display refresh rate.
export const LEAN = 0.39
const omega = 23
const decay = 14.7
const damped = Math.sqrt(omega * omega - decay * decay)

export class Deflection {
  readonly tilt = new Float32Array(2 * HALF + 1)
  private velocity = new Float32Array(this.tilt.length)
  moving = false

  update(dt: number, contact: number | null, still: boolean) {
    const r = Math.exp(-decay * dt)
    const cos = Math.cos(damped * dt)
    const sin = Math.sin(damped * dt) / damped
    this.moving = false
    for (let i = 0; i < this.tilt.length; i++) {
      const x = (i - HALF) * PITCH
      const target = contact == null ? 0 : Math.exp(-(((x - contact) * 0.92) ** 2))
      const delta = this.tilt[i] - target
      const v = this.velocity[i]
      const offset = r * (delta * cos + (v + decay * delta) * sin)
      const speed = r * (v * cos - (omega * omega * delta + decay * v) * sin)
      if (still || (Math.abs(offset) < 0.0005 && Math.abs(speed) < 0.008)) {
        this.tilt[i] = target
        this.velocity[i] = 0
      } else {
        this.tilt[i] = target + offset
        this.velocity[i] = speed
        this.moving = true
      }
    }
  }
}
