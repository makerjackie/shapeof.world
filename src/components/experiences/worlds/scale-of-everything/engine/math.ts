/**
 * Small double-precision vector / rotation helpers for the scale engine.
 *
 * Everything here runs in JS doubles (IEEE-754 binary64, ε ≈ 1.1e-16). Nothing in
 * this folder imports three.js: the React layer copies the numbers it needs.
 *
 * Conventions
 * - `Vec3` is a plain `[x, y, z]` tuple.
 * - `Quat` is `[x, y, z, w]` (same order as three.js `Quaternion`).
 * - `Mat3` is a 3×3 rotation stored ROW-major: `m[r * 3 + c]`.
 *   `mat3MulVec(m, v)` returns `m · v`.
 */

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]
export type Mat3 = [number, number, number, number, number, number, number, number, number]

export const ZERO3: Readonly<Vec3> = [0, 0, 0]
export const IDENTITY_QUAT: Readonly<Quat> = [0, 0, 0, 1]

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return [x, y, z]
}

export function add3(a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function sub3(a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

export function scale3(a: Readonly<Vec3>, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k]
}

export function dot3(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function cross3(a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/** Euclidean length computed with hypot, so 1e20-sized components never overflow when squared. */
export function length3(a: Readonly<Vec3>): number {
  return Math.hypot(a[0], a[1], a[2])
}

/** `a + (b - a)·w`, the plain linear interpolation (used for focus pans, never for opacity). */
export function lerp3(a: Readonly<Vec3>, b: Readonly<Vec3>, w: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w]
}

export function mat3Identity(): Mat3 {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1]
}

/** `a · b` (apply b first, then a). */
export function mat3Mul(a: Readonly<Mat3>, b: Readonly<Mat3>): Mat3 {
  const out = new Array(9).fill(0) as Mat3
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
    }
  }
  return out
}

/** Transpose = inverse for a rotation. */
export function mat3Transpose(m: Readonly<Mat3>): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
}

export function mat3MulVec(m: Readonly<Mat3>, v: Readonly<Vec3>): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ]
}

/** `mᵀ · v` without building the transpose. */
export function mat3TMulVec(m: Readonly<Mat3>, v: Readonly<Vec3>): Vec3 {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ]
}

/** Rotation matrix of a unit quaternion `[x, y, z, w]` (normalised defensively). */
export function mat3FromQuat(q: Readonly<Quat>): Mat3 {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  const x = q[0] / n, y = q[1] / n, z = q[2] / n, w = q[3] / n
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ]
}

/** Unit quaternion for a right-handed rotation of `angle` radians about `axis`. */
export function quatFromAxisAngle(axis: Readonly<Vec3>, angle: number): Quat {
  const n = length3(axis) || 1
  const s = Math.sin(angle / 2) / n
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

/** Quaternion of a rotation matrix (Shepperd's method). */
export function quatFromMat3(m: Readonly<Mat3>): Quat {
  const t = m[0] + m[4] + m[8]
  let x: number, y: number, z: number, w: number
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    w = 0.25 * s; x = (m[7] - m[5]) / s; y = (m[2] - m[6]) / s; z = (m[3] - m[1]) / s
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2
    w = (m[7] - m[5]) / s; x = 0.25 * s; y = (m[1] + m[3]) / s; z = (m[2] + m[6]) / s
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2
    w = (m[2] - m[6]) / s; x = (m[1] + m[3]) / s; y = 0.25 * s; z = (m[5] + m[7]) / s
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2
    w = (m[3] - m[1]) / s; x = (m[2] + m[6]) / s; y = (m[5] + m[7]) / s; z = 0.25 * s
  }
  return [x, y, z, w]
}

export function mat3RotX(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a)
  return [1, 0, 0, 0, c, -s, 0, s, c]
}

export function mat3RotZ(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a)
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}

/** Matrix whose COLUMNS are the given basis vectors (local x, y, z expressed in the parent). */
export function mat3FromColumns(x: Readonly<Vec3>, y: Readonly<Vec3>, z: Readonly<Vec3>): Mat3 {
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
}

/** Largest |a_ij - b_ij|. */
export function mat3MaxDiff(a: Readonly<Mat3>, b: Readonly<Mat3>): number {
  let d = 0
  for (let i = 0; i < 9; i++) d = Math.max(d, Math.abs(a[i] - b[i]))
  return d
}

/** Cubic smoothstep on [e0, e1], clamped: 0 below, 1 above, C¹ at both ends. */
export function smoothstep(e0: number, e1: number, x: number): number {
  if (x <= e0) return 0
  if (x >= e1) return 1
  const t = (x - e0) / (e1 - e0)
  return t * t * (3 - 2 * t)
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x
}

/** Degrees → radians. */
export const DEG = Math.PI / 180
