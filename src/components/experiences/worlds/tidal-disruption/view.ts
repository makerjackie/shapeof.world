/** Where the eye stands and what it looks at. The frame turns with the star: the hole at the origin, the star at (a, 0, 0), flying towards +y. */
import { norm, type V3 } from './sky'
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** yaw: how far round the star, away from the line hole–star, towards the way it flies. pitch: above the plane. far: distance to the star. fov: field of view from top to bottom, in degrees. at: where the star stands on the picture, −1 to 1. roll: tilt of the horizon. */
export type Eye = { yaw: number; pitch: number; far: number; fov: number; at: [number, number]; roll: number }
export type View = { eye: V3; from: V3; cam: number[]; tan: [number, number]; right: V3; up: V3; ahead: V3 }

export function viewOf(e: Eye, target: V3, shape: number): View {
  const off: V3 = [e.far * Math.cos(e.pitch) * Math.cos(e.yaw), e.far * Math.cos(e.pitch) * Math.sin(e.yaw), e.far * Math.sin(e.pitch)], eye: V3 = [target[0] + off[0], target[1] + off[1], target[2] + off[2]], want = norm([-off[0], -off[1], -off[2]])
  const t = Math.tan((e.fov * Math.PI) / 720), tan: [number, number] = [t * shape, t], s = [e.at[0] * tan[0], e.at[1] * tan[1]], k = s[0] ** 2 + s[1] ** 2, there: V3 = [(2 * s[0]) / (1 + k), (2 * s[1]) / (1 + k), (1 - k) / (1 + k)]
  let ahead = want, right: V3 = [1, 0, 0], up: V3 = [0, 0, 1]
  // Turns the eye until the star stands where it should.
  for (let i = 0; i < 24; i++) {
    const flat = norm(cross(ahead, [0, 0, 1])), high = cross(flat, ahead), c = Math.cos(e.roll), q = Math.sin(e.roll); right = [0, 1, 2].map(j => flat[j] * c + high[j] * q) as V3; up = [0, 1, 2].map(j => high[j] * c - flat[j] * q) as V3
    const now: V3 = [dot(want, right), dot(want, up), dot(want, ahead)], dx = now[0] - there[0], dy = now[1] - there[1]; if (Math.abs(dx) + Math.abs(dy) < 1e-7) break
    ahead = norm([0, 1, 2].map(j => ahead[j] + (right[j] * dx + up[j] * dy) * 0.9) as V3)
  }
  return { eye, from: off, cam: [...right, ...up, ...ahead], tan, right, up, ahead }
}
/** Place on the picture, −1 to 1, or null behind the eye. */
export function placeOf(v: View, p: V3): [number, number] | null { const d = norm([p[0] - v.eye[0], p[1] - v.eye[1], p[2] - v.eye[2]]), z = 1 + dot(d, v.ahead); return z < 0.35 ? null : [dot(d, v.right) / z / v.tan[0], dot(d, v.up) / z / v.tan[1]] }
/** The way from the eye to a place on the picture. */
export function wayAt(v: View, at: [number, number]): V3 { const x = at[0] * v.tan[0], y = at[1] * v.tan[1], k = x * x + y * y, a = (2 * x) / (1 + k), b = (2 * y) / (1 + k), c = (1 - k) / (1 + k); return [0, 1, 2].map(i => a * v.right[i] + b * v.up[i] + c * v.ahead[i]) as V3 }
/** The same picture with the eye moved sideways, so that what stands at `target` is seen at `at` while everything far away stays where it is. */
export function shifted(v: View, target: V3, far: number, at: [number, number]): View { const d = wayAt(v, at), from = d.map(x => -x * far) as V3; return { ...v, from, eye: [0, 1, 2].map(i => target[i] + from[i]) as V3 } }
/** One view turning into another. */
export function between(a: View, b: View, k: number): View {
  if (k <= 0) return a; if (k >= 1) return b
  // Outwards the eye goes in equal steps of size, not of length.
  const ra = Math.hypot(...a.eye), rb = Math.hypot(...b.eye), way = norm([0, 1, 2].map(i => (a.eye[i] / ra) * (1 - k) + (b.eye[i] / rb) * k)), r = ra * (rb / ra) ** k, eye = way.map(x => x * r) as V3
  const ahead = norm([0, 1, 2].map(i => a.ahead[i] * (1 - k) + b.ahead[i] * k)), lean = [0, 1, 2].map(i => a.up[i] * (1 - k) + b.up[i] * k) as V3, right = norm(cross(ahead, lean)), up = cross(right, ahead)
  return { eye, from: [0, 1, 2].map(i => a.from[i] + eye[i] - a.eye[i]) as V3, cam: [...right, ...up, ...ahead], tan: [a.tan[0] + (b.tan[0] - a.tan[0]) * k, a.tan[1] + (b.tan[1] - a.tan[1]) * k], right, up, ahead }
}
