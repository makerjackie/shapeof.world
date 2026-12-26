import type { Vector3 } from 'three'
import type { Flight } from './flight'
import { AU, EARTH_MOON_KM, UNIT_KM } from './model'

export const WIDTH = 300, HEIGHT = 158
type Point = Pick<Vector3, 'x' | 'z'>

/** North ecliptic view. During the demonstration rotate the chart to align the ray with the page. */
export function projection(flight: Flight, eye: Vector3, following: boolean) {
  const { target, at } = flight, focus = target ? at[target] : eye
  const local = (target === 'moon' || target === 'earth') && eye.distanceTo(at.earth) < 2 * EARTH_MOON_KM / UNIT_KM
  const reach = local ? Math.max(EARTH_MOON_KM / UNIT_KM, eye.distanceTo(at.earth)) * 1.12
    : Math.max(1.24 * AU, eye.length() * 1.15, focus.length() * 1.1)
  const dx = focus.x - at.earth.x, dz = focus.z - at.earth.z
  const track = following && Math.hypot(dx, dz) > 1
  const rotation = track ? Math.atan2(dz, dx) : 0
  const c = Math.cos(rotation), s = Math.sin(rotation)
  const k = track ? 202 / Math.hypot(dx, dz) : 65 / reach
  const x = track ? at.earth.x + dx * .5 : local ? at.earth.x : 0
  const z = track ? at.earth.z + dz * .5 : local ? at.earth.z : 0
  const px = (p: Point) => WIDTH * .5 + ((p.x - x) * c + (p.z - z) * s) * k
  const py = (p: Point) => HEIGHT * .5 + ((p.z - z) * c - (p.x - x) * s) * k
  const scale = k * (local ? 1 / UNIT_KM : AU)
  return { local, rotation, scale, focus, px, py, origin: local ? at.earth : at.sun, reach }
}
