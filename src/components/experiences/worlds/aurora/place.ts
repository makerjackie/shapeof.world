/**
 * Where things are. Everything is drawn in one frame fixed to the Earth's magnetic field: kilometres from the
 * centre of the Earth, z toward the magnetic pole in the north (80.8°N 72.8°W), so field lines have a simple shape.
 */
import { Vector3 } from 'three'
import { clamp, mix } from './air'

export const EARTH = 6371
/** Height where field lines are followed down to; the brightest green sits here. */
export const FOOT = 110
const RAD = Math.PI / 180

/** Axes of the magnetic frame seen from the geographic one (IGRF field, May 2024). */
const axes = [new Vector3(0.29267, -0.942645, -0.160514), new Vector3(0.955028, 0.296515, 0), new Vector3(0.047595, -0.153295, 0.987034)] as const
/** Columns for the shaders: geographic = matrix * magnetic. */
export const toGeographic = axes.flatMap(a => [a.x, a.y, a.z])

export function fromGeographic(v: Vector3, out = new Vector3()) {
  const x = axes[0].dot(v), y = axes[1].dot(v), z = axes[2].dot(v)
  return out.set(x, y, z)
}
export function geographic(lat: number, lon: number, out = new Vector3()) {
  return out.set(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD))
}
/** Straight up at a place, in the magnetic frame. */
export const upAt = (lat: number, lon: number) => fromGeographic(geographic(lat, lon))
/** East and geographic north at a place, in the magnetic frame. */
export function frameOf(up: Vector3) {
  const pole = fromGeographic(new Vector3(0, 0, 1)), east = new Vector3().crossVectors(pole, up).normalize()
  return { up, east, north: new Vector3().crossVectors(up, east) }
}

/** Direction to the sun and the turn of the Earth, good to about a hundredth of a degree. */
export function sunAt(time: number) {
  const d = time / 86400000 - 10957.5
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = (23.439 - 3.6e-7 * d) * RAD
  const right = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)) / RAD, lat = Math.asin(Math.sin(tilt) * Math.sin(l)) / RAD
  /** Greenwich sidereal angle in degrees. */
  const turn = (((280.46062 + 360.98564737 * d) % 360) + 360) % 360
  const lon = ((((right - turn) % 360) + 540) % 360) - 180
  return { lat, lon, turn, way: upAt(lat, lon) }
}
/** Height of the sun above the horizon, in degrees. */
export function sunHeight(time: number, lat: number, lon: number) { return Math.asin(clamp(sunAt(time).way.dot(upAt(lat, lon)), -1, 1)) / RAD }

/** Magnetic longitude of midnight, in radians: the ring of light leans toward it. */
export function midnight(time: number) { const { way } = sunAt(time); return Math.atan2(-way.y, -way.x) }

/**
 * Edge of the ring nearest the equator, in degrees of magnetic latitude, at midnight.
 * NOAA: 66° when Kp is 0, two degrees less for each step, 48° at Kp 9.
 */
export const edgeAt = (kp: number) => 66 - 2 * kp
/** Kp at which the ring's edge stands overhead at this magnetic latitude. */
export const edgeFor = (magnetic: number) => (66 - magnetic) / 2
/** The ring is centred about 4° from the magnetic pole, toward midnight (measured on NOAA's OVATION map). */
export const lean = 4
/** Magnetic latitude of the ring's equator side at some hour angle from midnight. */
export const edgeToward = (kp: number, angle: number) => edgeAt(kp) + lean * (1 - Math.cos(angle))
export const ringWidth = (kp: number) => mix(8, 13, clamp(kp / 9))
/** The ring drawn over a place inside it. Its pole side hardly moves away when the wind picks up, so the north keeps its light. */
export const ringOver = (magnetic: number, kp: number) => Math.max(ringWidth(kp), (magnetic + 1 - edgeAt(kp)) / 0.79)

/**
 * How far in front of the Earth the magnetic field holds back the solar wind, in Earth radii. About ten and a half on a
 * quiet day; 5.04 when the May 2024 storm hit (Hayakawa and others 2024). In between it is simply blended.
 */
export const noseAt = (kp: number) => mix(10.5, 5.04, clamp(kp / 9) ** 1.4)

export type Sight = 'overhead' | 'low' | 'camera' | 'none'
/**
 * How high above the horizon light at this height reaches, seen from a place `away` degrees toward the equator.
 */
export function heightInSky(away: number, height: number) {
  if (away <= 0) return 90
  const a = away * RAD
  return Math.atan2(Math.cos(a) - EARTH / (EARTH + height), Math.sin(a)) / RAD
}
/** What a person at this magnetic latitude could see on a clear, dark night. Green near 110 km, red up to about 400 km. */
export function sightAt(magnetic: number, kp: number): Sight {
  const away = edgeAt(kp) - magnetic
  if (away <= 1.5) return 'overhead'
  if (heightInSky(away, 130) > 3) return 'low'
  return heightInSky(away, 400) > 1 ? 'camera' : 'none'
}
