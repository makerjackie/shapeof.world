import * as T from 'three'
import { BODIES, type BodyId } from '../bodies'
import type { Frame } from '../frame'
import { kmToUnits, UNITS_PER_AU } from '../scale-model'
import { bodyPosition, craftPosition, worldPosition, type Ephemeris } from './ephemeris'
import type { Chapter, sampleJourney } from './journey'
import { DETAILS } from './probe'

export type CameraMode = 'cinema' | 'observer' | 'ship' | 'free'
export type OrbitPose = { yaw: number; pitch: number; zoom: number }
export type Sample = ReturnType<typeof sampleJourney>
export const isLocal = (chapter: Chapter) => chapter.target !== 'overview' && chapter.target !== 'future'
const d = new T.Vector3(), e = new T.Vector3(), axis = new T.Vector3(0, 1, 0)
const radians = Math.PI / 180
export const perspective = (fov: number, height: number) => .5 * height / Math.tan(fov * .5 * radians)

/** Prepare each encounter's orbital plane only once. Pick the lit side of the arc. */
export function encounterNormal(data: Ephemeris, chapter: Chapter) {
  const t = chapter.at, id = chapter.target
  if (!t || !isLocal(chapter)) return null
  const position = (time: number) => new T.Vector3(...worldPosition(craftPosition(data, time)))
    .sub(e.set(...worldPosition(bodyPosition(data, id, time))))
  const n = position(t - 60).cross(position(t + 60)).normalize()
  return n.dot(e) > 0 ? n.negate() : n
}

/** One camera in the current local frame. Distances stay double-precision until projection. */
export function shot() {
  const target = new T.Vector3(), direction = new T.Vector3(), light = new T.Vector3()
  const read = (sample: Sample, origin: T.Vector3, ship: T.Vector3, normal: T.Vector3 | null, mode: CameraMode,
    detail: number, room: Frame, height: number) => {
    const { chapter, progress } = sample
    const fov = mode === 'observer' ? 61 : 43, focal = perspective(fov, height)
    const w = room.w, h = room.h, size = Math.min(w, h)
    let distance = 1, radius = 0
    target.set(0, 0, 0)
    light.copy(origin).normalize().negate()
    if (mode === 'ship') {
      const view = DETAILS[detail]
      target.fromArray(view.target); direction.fromArray(view.eye).normalize()
      distance = focal * Math.max(view.span / w, view.height / h) * 1.095
    } else if (mode === 'observer') {
      direction.copy(ship).normalize(); distance = ship.length()
      if (isLocal(chapter)) {
        const radius = kmToUnits(BODIES[chapter.target as BodyId].km)
        const angle = Math.asin(Math.min(1, radius / distance))
        // At Neptune the night hemisphere alone fills a centrally aimed camera.
        // Keep the archived viewpoint, but pan towards the sunlit horizon.
        const inset = .22 - .17 * T.MathUtils.smoothstep(angle, .65, 1.0)
        const limit = Math.atan2(size * inset, focal), shift = Math.max(0, angle - limit)
        const along = direction.dot(light)
        d.copy(light).addScaledVector(direction, -along)
        if (d.lengthSq() > 1e-9) target.copy(ship).addScaledVector(direction, -distance * Math.cos(shift))
          .addScaledVector(d.normalize(), distance * Math.sin(shift))
      }
    } else if (isLocal(chapter)) {
      const body = chapter.target as BodyId
      radius = kmToUnits(BODIES[body].km)
      // A close planet fills the frame on approach. At periapsis pull back
      // far enough for the visitor to see both the limb and the actual turn.
      const geometric = body === 'saturn' ? Math.min(w * .178, h * .206)
        : body === 'uranus' ? Math.min(w * .243, h * .218) : size * .402
      const pass = chapter.at ? T.MathUtils.smoothstep(progress, .08, .38) * (1 - T.MathUtils.smoothstep(progress, .68, .94)) : 0
      const gap = ship.length() / radius
      const reach = Math.min(gap, 12) * pass
      target.copy(ship).multiplyScalar(.42 * pass * Math.min(1, 12 / Math.max(.001, gap)))
      const base = radius * Math.hypot(1, focal / geometric)
      const arc = radius * Math.hypot(1, focal * (1.25 + .58 * reach) / (.45 * size))
      distance = Math.max(base, arc)
      if (normal) {
        direction.copy(normal).multiplyScalar(.85).addScaledVector(light, .52).normalize()
        if (body === 'saturn') {
          // Preserve a clear view across the ring plane and round to the crescent.
          const toward = light.clone().applyAxisAngle(axis, .87 + progress * .97)
          toward.y += .57
          direction.lerp(toward.normalize(), .86 - .42 * pass).normalize()
        } else if (body === 'triton') {
          direction.y = -.47; direction.normalize()
        } else if (body === 'uranus') {
          direction.y += .24; direction.normalize()
        }
        direction.applyAxisAngle(axis, (progress - .5) * .34)
      } else {
        direction.copy(light).applyAxisAngle(axis, -.75 + progress * .58)
        direction.y += .25; direction.normalize()
      }
    } else {
      direction.set(.13, .91, .43).normalize()
      target.copy(ship).multiplyScalar(.43)
      // Include the Sun and the route even while the probe is still near Earth.
      distance = Math.max(UNITS_PER_AU * 1.32, ship.length() * .77) * Math.hypot(1, focal / (size * .467))
    }
    return { direction, target, distance, radius, fov, focal }
  }
  return { read }
}
export const orbitPose = (camera: T.Camera, centre: T.Vector3, distance: number): OrbitPose => {
  d.copy(camera.position).sub(centre)
  const r = Math.max(1e-12, d.length())
  return { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(T.MathUtils.clamp(d.y / r, -1, 1)), zoom: r / distance }
}
export function restorePose(offset: T.Vector3, saved: OrbitPose, distance: number) {
  return offset.setFromSphericalCoords(distance * saved.zoom, Math.PI / 2 - saved.pitch, saved.yaw)
}
