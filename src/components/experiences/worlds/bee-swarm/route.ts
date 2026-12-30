import { clamp, mix, smooth } from './model.ts'

/** A continuous Hermite track in metres. The path bends to the left of
 * the hedge at z = -24 m and rises to an entrance in the old oak. */
export const HOLLOW_Y = 3.36,
  HOLLOW_Z = -34.2
export const LANDED = 11.8
const keys = [
  [0, 0.24, 1.56, 0.37],
  [1.48, -0.15, 0.65, -4.5],
  [2.45, -0.46, 0.47, -8.2],
  [3.62, 0.25, 0.462, -12.8],
  [4.55, 0.55, 0.97, -16.3],
  [5.38, -0.27, 1.23, -19.4],
  [6.57, -2.96, 1.16, -24.1],
  [7.35, -2.39, 1.81, -26.9],
  [8.44, -0.74, 2.78, -30.1],
  [9.57, -0.12, 3.26, -32.52],
  [10.36, 0, HOLLOW_Y, -33.74],
  [11.12, 0.004, HOLLOW_Y, HOLLOW_Z + 0.122],
  [LANDED, 0, HOLLOW_Y, HOLLOW_Z + 0.102],
]
function track(t: number, channel: number) {
  t = clamp(t, 0, LANDED)
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++
  const before = keys[Math.max(0, i - 1)],
    from = keys[i],
    to = keys[i + 1],
    after = keys[Math.min(keys.length - 1, i + 2)]
  const span = to[0] - from[0],
    s = (t - from[0]) / span
  // Match the velocities at the keys. On descent or braking, the harmonic
  // mean of adjacent slopes caps the tangent and prevents overshooting.
  const tangent = (a: number[], p: number[], b: number[]) => {
    if (p === a) return (b[channel] - p[channel]) / (b[0] - p[0])
    if (p === b) return 0
    if (channel === 1) return (b[channel] - a[channel]) / (b[0] - a[0])
    const left = (p[channel] - a[channel]) / (p[0] - a[0])
    const right = (b[channel] - p[channel]) / (b[0] - p[0])
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  const a = tangent(before, from, to) * span
  const b = tangent(from, to, after) * span
  return mix(from[channel], to[channel], smooth(s)) + s * (1 - s) * ((1 - s) * a - s * b)
}
export function flightPath(seconds: number, steer = 0) {
  const wind = 1 - smooth((seconds - 7.45) / 2.74)
  const shift = wind * clamp(steer, -1, 1) * 0.53
  return {
    x: track(seconds, 1) + shift,
    y: track(seconds, 2) + wind * (0.052 * Math.sin(seconds * 3.1) + 0.023 * Math.sin(seconds * 6.24)),
    z: track(seconds, 3),
  }
}

export function vector(seconds: number, steer = 0) {
  const p = flightPath(seconds, steer),
    q = flightPath(seconds + 0.385, steer)
  const dx = q.x - p.x,
    dy = q.y - p.y,
    dz = Math.max(0.008, p.z - q.z)
  const speed = clamp(Math.hypot(dx, dy, dz) / 1.66)
  const straighten = 1 - smooth((seconds - 8.72) / 1.97)
  const yaw = Math.atan2(dx, dz) * (0.78 + 0.22 * straighten) * straighten
  const pitch = Math.atan2(dy, Math.hypot(dx, dz)) * 0.86 * straighten
  const wing = 1 - smooth((seconds - 10.91) / 0.84)
  return { p, yaw, pitch, speed, wing }
}
