import { acceleration, advance, clamp, G, hills, LIFT_SPEED, load, mix, OFFSETS, TRAIN, type Motion, type Rail } from './model'

export const FRONT = OFFSETS[0]
export const AXLE = 0.68
export const DETACH_LIMIT = 0.075
export const SLOW = 0.12

/** Speed at a selected point without lifting the moving train as the track changes. */
export function fromLift(rail: Rail, s: number): Motion {
  const n = Math.max(1, Math.ceil(s / 0.36))
  const step = s / n
  let v = LIFT_SPEED
  for (let i = 0; i < n; i++) {
    const a = acceleration(rail, i * step, v, TRAIN)
    const mid = Math.sqrt(Math.max(0, v * v + step * a))
    const b = acceleration(rail, (i + 0.5) * step, mid, TRAIN)
    v = Math.sqrt(Math.max(0, v * v + 2 * step * b))
  }
  return { s, v }
}

export function bendHill(t: number) {
  return hills(mix(18, 21, clamp(t)), mix(42, 11, clamp(t)))
}

/** In the cutaway the front axle is isolated. Once the rail would have to
 * pull it, an axle without upstops continues along the tangent in free fall.
 * Measure the first few centimetres normal to the rail, then stop the demo. */
export class AxleTest {
  gap = 0
  off = 0
  fixed = true
  running = false
  latched = false
  private flight?: { x: number; y: number; vx: number; vy: number; time: number }
  get active() {
    return this.off !== (this.fixed ? 0 : 1) || this.running
  }
  reset(fixed: boolean) {
    this.fixed = fixed
    this.running = true
    this.flight = undefined
    this.gap = 0
    this.latched = false
  }
  step(rail: Rail, train: Motion, dt: number, summit: number, calm = false) {
    const target = this.fixed ? 0 : 1
    if (this.off !== target) {
      this.off = calm ? target : clamp(this.off + dt * (this.fixed ? -2.56 : 2.56))
      return
    }
    if (!this.running) return
    const seconds = dt * SLOW
    const n = Math.max(1, Math.ceil(seconds * 360))
    for (let i = 0; i < n; i++) {
      const at = train.s + FRONT + AXLE
      const p = rail.at(at)
      if (load(p, train.v) < 0) {
        if (this.fixed) this.latched = true
        else this.flight ??= { x: p.x, y: p.y, vx: train.v * Math.cos(p.angle), vy: train.v * Math.sin(p.angle), time: 0 }
      }
      advance(rail, train, seconds / n)
      if (this.flight) {
        const { x, y, vx, vy } = this.flight
        const t = (this.flight.time += seconds / n)
        const q = rail.at(train.s + FRONT + AXLE)
        this.gap = clamp((y + vy * t - (G * t * t) / 2 - q.y) * Math.cos(q.angle) - (x + vx * t - q.x) * Math.sin(q.angle), 0, DETACH_LIMIT)
      }
      if (this.gap === DETACH_LIMIT || train.s + FRONT + AXLE >= summit + 0.48) {
        this.running = false
        return
      }
    }
  }
}
