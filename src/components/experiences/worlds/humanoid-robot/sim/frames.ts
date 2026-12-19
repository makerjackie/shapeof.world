/** Small rotation helpers. Quaternions are MuJoCo order (w, x, y, z). */

export function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function yawOf(qw: number, qx: number, qy: number, qz: number) {
  return Math.atan2(2 * (qw * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz))
}

/** Roll, pitch, yaw (x-y-z intrinsic, the convention of legged_gym get_euler_xyz), in [-pi, pi]. */
export function rollPitchYaw(qw: number, qx: number, qy: number, qz: number, out: Float64Array) {
  out[0] = Math.atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qx * qx + qy * qy))
  const s = 2 * (qw * qy - qz * qx)
  out[1] = Math.abs(s) >= 1 ? Math.sign(s) * (Math.PI / 2) : Math.asin(s)
  out[2] = yawOf(qw, qx, qy, qz)
  return out
}

/** Angle between the pelvis up axis and world up, degrees. */
export function tiltDegrees(gravityZ: number) {
  return (Math.acos(Math.max(-1, Math.min(1, -gravityZ))) * 180) / Math.PI
}
