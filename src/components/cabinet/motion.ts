import * as T from 'three'
import { smooth, clamp } from './model'
import type { Piece } from '~/lib/cabinet'

// Intrinsic YXZ rotations, looking at the obverse. The motion can be
// reversed at any point without going through a rest pose.
export const pose: Record<Piece, number[]> = {
  lock: [0.437, 0.136, -0.33],
  snowflake: [-0.126, 0.1, 0.105],
  'watch-movement': [-0.325, -0.427, 0.115],
  'qingming-scroll': [-0.151, 0.172, 0.022],
  'typhoon-eye': [0.097, 0.121, -0.113],
  'sewing-machine': [-0.17, 0.15, -0.624],
  ear: [-0.25, -0.335, -0.604],
  'car-teardown': [-0.114, 0.249, -0.337],
  'power-grid': [-0.11, -0.26, -0.335],
  'deep-dive': [0.125, 0.016, -0.18],
  'bee-swarm': [0.111, 0.197, -0.53],
  'earth-spin-orbit': [-0.25, 0.233, 0.031],
  campfire: [0.22, -0.43, 0.235],
  teeth: [0.32, -0.478, 0.063],
  'moon-voyage': [-0.134, 0.147, -0.24],
  rainbow: [0.213, -0.547, 0.134],
  'vegetation-atlas': [-0.146, 0.146, 0.245],
  'tshirt-world': [-0.202, 0.228, 0.104],
  volcano: [0.264, -0.456, -0.174],
  heartbeat: [0.327, -0.177, -0.149],
}

export function gesture(id: Piece, amount: number, pulse: number) {
  // Angular travel, change in apparent size, local translation of
  // the optical centre. Compensate for the mass of the open lid or tray.
  const a = amount,
    b = pulse
  let tilt = 0,
    turn = 0,
    roll = 0,
    ratio = 1,
    x = 0,
    y = 0
  switch (id) {
    case 'lock':
      tilt = a * 2.64
      break
    case 'snowflake':
      tilt = 0.318 * a
      turn = -0.32 * a
      roll = 0.013 * a
      ratio = 1 + 0.117 * a
      break
    case 'watch-movement':
      tilt = 0.29 * a
      turn = 0.341 * a
      ratio = 1 + 0.097 * a
      break
    case 'qingming-scroll':
      turn = a * Math.PI
      roll = -a * 0.055
      break
    case 'typhoon-eye':
      roll = -0.16 * b + 0.131 * a
      turn = 0.272 * a
      break
    case 'sewing-machine':
      roll = 0.297 * a
      turn = -a * 0.267
      ratio = 1 - 0.068 * a
      break
    case 'earth-spin-orbit':
      tilt = 0.452 * a
      turn = -0.535 * a
      ratio = 1 - 0.334 * smooth(a * 1.63) - 0.094 * Math.exp(-((a - 0.71) ** 2) / 0.022)
      y = -0.249 * a
      break
    case 'car-teardown':
      tilt = 0.087 * a
      turn = -0.176 * a
      roll = -0.371 * a
      ratio = 1 + 1.57 * a
      y = 0.391 * a
      break
    case 'power-grid':
      roll = b * 0.069
      break
    case 'tshirt-world':
      turn = 1.074 * a
      roll = -0.241 * a
      ratio = 1 + 0.06 * a
      break
    case 'bee-swarm':
      tilt = -0.061 * a
      turn = -0.292 * a
      roll = 0.325 * a
      ratio = 1 - 0.137 * a
      break
    case 'vegetation-atlas':
      turn = -0.405 * a
      roll = -0.467 * a
      tilt = 0.164 * a
      ratio = 1 + 0.053 * a
      break
    case 'moon-voyage':
      roll = 2.097 * a
      turn = -0.268 * a
      tilt = 0.229 * a
      break
    case 'deep-dive':
      roll = -0.976 * a
      turn = -0.324 * a
      tilt = -0.236 * a
      ratio = 1 - 0.065 * a
      break
    case 'campfire':
      turn = 0.197 * a
      ratio = 1 - 0.378 * a
      y = (23 / 71) * a
      break
    case 'teeth':
      turn = 0.403 * a
      tilt = -0.152 * a
      ratio = 1 - 0.274 * a
      break
    case 'ear':
      roll = 0.214 * a + 0.012 * b
      turn = 0.24 * a
      break
    case 'rainbow':
      tilt = -0.317 * a
      turn = 1.478 * a
      roll = -1.254 * a
      ratio = 1 - 0.183 * a
      x = -0.177 * a
      break
    case 'volcano':
      tilt = 0.214 * a
      turn = 0.438 * a
      roll = -0.084 * a
      break
    case 'heartbeat':
      tilt = -0.287 * a
      turn = 0.295 * a
      roll = 0.173 * a
      break
  }
  return { tilt, turn, roll, ratio, x, y }
}

// Pulse times are in seconds. Only the real fork tone runs at 440 Hz.
// Show a slower, larger displacement so the two prongs remain visible.
export function resonance(id: Piece, t: number, rest: number) {
  if (id === 'ear') return t < 3.4 ? Math.sin(22.4 * t) * Math.exp(-1.19 * t) : 0
  if (id === 'power-grid') return t < 1.95 ? Math.sin(26.7 * t) * Math.exp(-2.38 * t) : 0
  if (id === 'typhoon-eye') return t < 2.75 ? Math.sin(6.84 * t) * Math.exp(-1.39 * t) : 0
  return rest
}
export function duration(id: Piece) {
  return id === 'earth-spin-orbit' ? 1310 : id === 'sewing-machine' ? 710 : id === 'moon-voyage' ? 1470 : 956
}

// Simulate a narrow white beam entering the base of the equilateral
// prism near minimum deviation and leaving its inclined right face.
const incidence = Math.asin(1.62408 / 2)
const windowRay = new T.Vector3(Math.sin(incidence), Math.cos(incidence), 0).applyEuler(
  new T.Euler(-0.104, 0.931, -1.12, 'YXZ'),
)
const face = new T.Vector3(Math.sqrt(0.75), 0.5, 0)
const down = new T.Vector3(0, -1, 0)
function refract(ray: T.Vector3, n: T.Vector3, r: number) {
  const c = -n.dot(ray),
    k = 1 - r * r * (1 - c * c)
  if (k < 0 || c < 0) return
  return ray.multiplyScalar(r).addScaledVector(n, r * c - Math.sqrt(k))
}
export function wallRay(rotation: T.Quaternion, index: number) {
  const ray = windowRay.clone().applyQuaternion(rotation.clone().invert())
  const inside = refract(ray, down, 1 / index)
  if (!inside || inside.x <= 0) return
  // A central ray through the base can leave through the end instead.
  const travel = (5.4126588 + 10.8253175 * 0.5) / inside.dot(face)
  if (travel <= 0 || Math.abs(inside.z * travel) > 12.5) return
  return refract(inside, face.clone().negate(), index)?.applyQuaternion(rotation)
}
export function projection(q: T.Quaternion, out: T.Vector2) {
  const red = wallRay(q, 1.61503),
    blue = wallRay(q, 1.63208)
  if (!red || !blue || red.z >= -0.16) return out.set(0, 0)
  const y = red.y / -red.z
  const light = smooth((-red.z - 0.16) / 0.37) * smooth((0.93 - Math.abs(0.46 - y)) / 0.48)
  return out.set(light * clamp(red.angleTo(blue) / 0.024), clamp((y - 0.46) * 0.27, -0.34, 0.17))
}
