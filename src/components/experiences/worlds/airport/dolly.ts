/** Metres along +X. The eye is the yellow drawbar's pin, not the deck edge. */
export const DOLLY = { tractorPin: 1.574, eye: 1.926, spacing: 3.2, count: 3 } as const

/** Centre of a dolly in the tractor frame. Angles are individual yaws relative
 * to the tractor, never accumulated joint angles. Each front eye stays on the
 * preceding rear pin regardless of travel direction, speed or seek order. */
export function dollyPose(angles: readonly number[], index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= DOLLY.count) throw new RangeError('Invalid dolly index')
  let x: number = -DOLLY.tractorPin, z = 0, yaw = 0
  for (let i = 0; i <= index; i++) {
    yaw = Number.isFinite(angles[i]) ? angles[i] : 0
    const length = i === index ? DOLLY.eye : DOLLY.spacing
    x -= length * Math.cos(yaw)
    z += length * Math.sin(yaw)
  }
  return { x, z, yaw }
}
