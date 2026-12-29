import { Quaternion, Vector3 } from 'three'
import { clamp, SPEED_MM_S } from './model'

export const DRUM_AREA = 55,
  FOOT_AREA = 3.2
export const AREA_RATIO = DRUM_AREA / FOOT_AREA
export const FOOT_RX = 1.4,
  FOOT_RY = FOOT_AREA / (Math.PI * FOOT_RX)
export const DRUM_RY = 4.38,
  DRUM_RX = DRUM_AREA / (Math.PI * DRUM_RY)
// Normal incidence, flat air/fresh-water interface. A comparison case, not an ear without surgery.
export const AIR_Z = (1.2 * SPEED_MM_S) / 1000,
  WATER_Z = 1000 * 1480
export const REFLECTED = ((WATER_Z - AIR_Z) / (WATER_Z + AIR_Z)) ** 2

// ZETA coordinates after the same frame change and uniform scale as scripts/ear/ossicles.mjs.
// +Z faces out of the middle ear. The low-frequency approximation treats the two larger
// bones as a single lever and lets the distal joint rock on the head of the stapes.
export const point = (x: number, y: number, z: number) => new Vector3(0.9 * x, 0.9 * y, 0.9 * z)
export const ANVIL = point(-2.42, 3.04, 2.06)
export const NECK = point(2.49, 1.16, 1.76)
export const JOINT = point(0, -1.42, 0)
export const PLATE = point(0.02, -1.38, -3.9)
export const HANDLE = point(2.2, -4.02, 1.1)
const axis = NECK.clone().sub(ANVIL).normalize()
const stapesAxis = JOINT.clone().sub(PLATE).normalize()

export function chain(drive: number) {
  // Stay inside the clearance of the segmented incudostapedial joint at both extremes.
  const rotate = new Quaternion().setFromAxisAngle(axis, clamp(drive, -1, 1) * 0.12)
  const offset = NECK.clone().sub(NECK.clone().applyQuaternion(rotate))
  const carry = (p: Vector3) => p.clone().applyQuaternion(rotate).add(offset)
  const end = carry(JOINT)
  const foot = PLATE.clone()
  // For a fixed stapes length and a footplate moving along Z, find the medial solution.
  const length = JOINT.distanceToSquared(PLATE)
  foot.z = end.z - Math.sqrt(length - (foot.x - end.x) ** 2 - (foot.y - end.y) ** 2)
  const tilt = new Quaternion().setFromUnitVectors(stapesAxis, end.clone().sub(foot).normalize())
  const shift = foot.clone().sub(PLATE.clone().applyQuaternion(tilt))
  return { rotate, offset, tilt, shift, foot, handle: carry(HANDLE), end }
}
