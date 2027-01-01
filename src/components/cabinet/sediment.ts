import { Vector3, Vector4 } from 'three'

// The inside of the straight portion of the vial spans y=-25.34…13.16.
// Integrate vertical slices of a disc, then solve for the height which
// retains the same fraction of the cylinder under an inclined plane.
const radius = 12.453,
  half = 19.25,
  middle = -6.09
const sections = Array.from({ length: 64 }, (_, i) => {
  const x = (i + 0.5) / 32 - 1
  return { x: radius * x, weight: Math.sqrt(1 - x * x) }
})
const whole = sections.reduce((sum, s) => sum + s.weight, 0)
export function volumeFraction(normal: Vector3, offset: number) {
  const span = Math.max(1e-7, Math.abs(normal.y) * half)
  const slope = Math.hypot(normal.x, normal.z)
  const limit = offset - middle * normal.y
  if (span < 0.061) {
    const f = Math.max(-1, Math.min(1, limit / radius))
    return 0.5 + (Math.asin(f) + f * Math.sqrt(1 - f * f)) / Math.PI
  }
  let sum = 0
  for (const { x, weight } of sections)
    sum += weight * Math.min(1, Math.max(0, 0.5 + (0.5 * (limit - x * slope)) / span))
  return sum / whole
}
export function level(normal: Vector3, fraction: number, plane = new Vector4()) {
  let low = -37,
    high = 37
  for (let i = 0; i < 20; i++) {
    const h = (low + high) / 2
    if (volumeFraction(normal, h) < fraction) low = h
    else high = h
  }
  return plane.set(normal.x, normal.y, normal.z, (low + high) / 2)
}

export class Sediment {
  private mud = new Vector3(0, 1, 0)
  private wet = this.mud.clone()
  readonly top = { value: level(this.wet, 0.784) }
  readonly bottom = { value: level(this.mud, 0.346) }
  readonly floaters = { value: 0 }
  readonly motion = { value: 0 }
  uniforms = { uWater: this.top, uMud: this.bottom, uCloud: this.floaters, uSlip: this.motion }
  update(up: Vector3, seconds: number, snap: boolean) {
    const tilt = (n: Vector3, t: number) => {
      const a = n.angleTo(up)
      if (snap || a < 0.0021) {
        n.copy(up)
        return false
      }
      const axis = new Vector3().crossVectors(n, up)
      if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0)
      n.applyAxisAngle(axis.normalize(), (1 - Math.exp(-t * seconds)) * a).normalize()
      return true
    }
    tilt(this.wet, 17.1)
    const drifting = tilt(this.mud, 3.41)
    level(this.wet, 0.784, this.top.value)
    level(this.mud, 0.346, this.bottom.value)
    this.floaters.value = Math.max(
      snap ? 0 : this.floaters.value * Math.exp(-2.31 * seconds),
      Math.min(1, 0.842 * this.mud.angleTo(this.wet)),
    )
    this.motion.value += seconds
    return drifting || this.floaters.value > 0.008
  }
}
