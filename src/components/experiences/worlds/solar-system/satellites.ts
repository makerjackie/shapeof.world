/**
 * A compact orbit laboratory. Mean distances, sidereal periods and inclinations
 * from JPL / NSSDC; see SOURCES.md. Circular paths, no precession. These phases
 * show a transit, not a prediction. Angles are measured from +X towards −Z.
 */
import { Quaternion, Vector3 } from 'three'
import { BODIES, moonsOf, type MoonId } from './bodies'
import { UNIT_KM } from './model'

export const ORBIT_SECONDS = 14
export const SYSTEMS = ['earth', 'jupiter', 'saturn', 'neptune'] as const
export type SystemId = typeof SYSTEMS[number]
export const hasMoons = (id: string): id is SystemId => (SYSTEMS as readonly string[]).includes(id)
const TAU = 2 * Math.PI
type Satellite = {
  days: number
  incline: number
  phase: number
  marker: number
}
const io = -.77, europa = -2.07
export const TRACKS: Record<MoonId, Satellite> = {
  moon: { days: 27.322, incline: 5.16, phase: -.4, marker: 1 },
  io: { days: 1.769138, incline: .04, phase: io, marker: 8 },
  europa: { days: 3.551181, incline: .47, phase: europa, marker: 8 },
  // Start with the Laplace angle λIo − 3λEuropa + 2λGanymede = 180°.
  ganymede: { days: 7.154553, incline: .2, phase: (Math.PI - io + 3 * europa) / 2 + Math.PI, marker: 8 },
  callisto: { days: 16.689019, incline: .28, phase: 2.7, marker: 8 },
  enceladus: { days: 1.370218, incline: .0, phase: .62, marker: 28 },
  titan: { days: 15.945448, incline: .3, phase: 3.08, marker: 5 },
  triton: { days: 5.8792, incline: 157.3, phase: .8, marker: 2 },
}
export const revolution = (id: SystemId) => TRACKS[{ earth: 'moon', jupiter: 'ganymede', saturn: 'titan', neptune: 'triton' }[id] as MoonId].days
/** One stretch of time for all the tails of a system: most of a lap for the quickest moon, never a whole one. */
export const wakeDays = (id: SystemId) => Math.min(.3 * revolution(id), .86 * Math.min(...moonsOf(id).map(m => TRACKS[m].days)))
export const outerDistance = (id: SystemId) => Math.max(...moonsOf(id).map(m => BODIES[m].away!)) / UNIT_KM

const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1)
const plane = new Quaternion(), tilt = new Quaternion()
export function moonPlane(out: Quaternion, id: MoonId) {
  const parent = BODIES[id].parent!
  const obliquity = parent === 'earth' ? 0 : BODIES[parent].tilt
  return out.setFromAxisAngle(Z, -obliquity * Math.PI / 180)
    .multiply(tilt.setFromAxisAngle(X, TRACKS[id].incline * Math.PI / 180))
}

export function moonPoint(out: Vector3, id: MoonId, days: number) {
  const track = TRACKS[id], phase = track.phase + TAU * days / track.days
  return out.set(Math.cos(phase), 0, -Math.sin(phase))
    .applyQuaternion(moonPlane(plane, id)).multiplyScalar(BODIES[id].away! / UNIT_KM)
}

/** Perpendicular shadow distance in parent radii. A negative depth puts the moon behind the parent. */
export function occultation(at: Vector3, light: Vector3, parentRadius: number) {
  const depth = at.dot(light) / parentRadius
  return { depth, offset: Math.sqrt(Math.max(0, at.lengthSq() / parentRadius ** 2 - depth * depth)) }
}
