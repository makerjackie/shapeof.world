/** Where the eye stands. All angles in degrees; distances in black-hole radii. */
import type { GasView, V3 } from './engine'

export type Pose = {
  /** Distance to the centre, height above the disc plane, and position around the hole. */
  R: number; el: number; az: number
  /** How far the gaze is turned away from the hole, right and up, and tilted. */
  yaw: number; pitch: number; roll: number
  fov: number
  exposure: number
}

const DEG = Math.PI / 180
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const turn = (v: V3, axis: V3, angle: number): V3 => {
  const c = Math.cos(angle), s = Math.sin(angle), d = dot(v, axis) * (1 - c), x = cross(axis, v)
  return [v[0] * c + x[0] * s + axis[0] * d, v[1] * c + x[1] * s + axis[1] * d, v[2] * c + x[2] * s + axis[2] * d]
}
export const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (from: number, to: number, x: number) => { const t = clamp((x - from) / (to - from), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10) }

export function place(R: number, el: number, az: number): V3 {
  const e = el * DEG, a = az * DEG
  return [Math.cos(a) * Math.cos(e) * R, Math.sin(a) * Math.cos(e) * R, Math.sin(e) * R]
}

/** Eye at `p`, looking at the hole and then turned by yaw and pitch. */
export function gaze(p: V3, yaw: number, pitch: number, roll: number): { f: V3; r: V3; u: V3 } {
  const to = unit([-p[0], -p[1], -p[2]]), flat = unit([to[0], to[1], 0]), pit = Math.asin(clamp(to[2], -1, 1)) + pitch * DEG
  let f: V3 = [flat[0] * Math.cos(pit), flat[1] * Math.cos(pit), Math.sin(pit)]
  // past straight up or down the side vector would flip, so build it from the heading
  const side: V3 = turn(cross(flat, [0, 0, 1]), [0, 0, 1], -yaw * DEG)
  f = turn(f, [0, 0, 1], -yaw * DEG)
  const r = turn(side, f, roll * DEG), u = turn(cross(side, f), f, roll * DEG)
  return { f, r, u }
}

/** The turn (in degrees) that makes an eye at `p` look along `dir`. */
export function aim(p: V3, dir: V3) {
  const to = unit([-p[0], -p[1], -p[2]]), d = unit(dir)
  let yaw = (Math.atan2(to[1], to[0]) - Math.atan2(d[1], d[0])) / DEG
  yaw = ((yaw + 540) % 360) - 180
  return { yaw, pitch: (Math.asin(clamp(d[2], -1, 1)) - Math.asin(clamp(to[2], -1, 1))) / DEG }
}

/** Where a moving eye sees something that a hovering eye sees in direction d: everything crowds towards where it is going. */
export function seen(d: V3, beta: V3): V3 {
  const g = 1 / Math.sqrt(1 - dot(beta, beta)), k = dot(beta, d), a = 1 + g / (g + 1) * k, q = 1 + k
  return [(d[0] / g + beta[0] * a) / q, (d[1] / g + beta[1] * a) / q, (d[2] / g + beta[2] * a) / q]
}

/** The same angle, counted so that it lies within half a turn of `near`. */
export const closest = (angle: number, near: number) => near + ((((angle - near) % 360) + 540) % 360) - 180

export function blend(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Pose
  for (const key of Object.keys(a) as (keyof Pose)[]) out[key] = key === 'R' || key === 'exposure' ? Math.exp(mix(Math.log(a[key]), Math.log(b[key]), t)) : mix(a[key], b[key], t)
  return out
}

export const still: Omit<GasView, 'p' | 'f' | 'r' | 'u' | 'tanY' | 'exposure'> = {
  shift: [0, 0], beta: [0, 0, 0], mass: 1, smear: 0, photo: 0, photoExposure: 1, tint: 0, colourShift: 1, stars: 1, cloud: 0, fade: 1, ship: 0,
}

export function viewFrom(pose: Pose, rest: Partial<GasView> = {}): GasView {
  const p = place(pose.R, pose.el, pose.az)
  return { ...still, p, ...gaze(p, pose.yaw, pose.pitch, pose.roll), tanY: Math.tan(pose.fov * DEG / 2), exposure: pose.exposure, ...rest }
}
