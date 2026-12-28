import type { PerspectiveCamera } from 'three'
import { bound, lerp, smooth } from './model'
import type { P } from './plan'
import type { StepId } from './story'

/** Centre, azimuth, elevation, the height and width to keep in view (metres).
 * An azimuth of 0 looks north, so the south fronts face the viewer. */
export type View = [number, number, number, number, number, number, number]
export const blend = (a: View, b: View, f: number) => a.map((v, i) => lerp(v, b[i], f)) as View

const wide: Record<StepId, View> = {
  home: [8, 24, -8, .56, .30, 122, 196],
  water: [8, 38, 2, .36, .13, 104, 112],
  lift: [4.4, 4.1, -7.4, .34, .07, 10.4, 14.4],
  garden: [6, 16, -8, .52, .50, 132, 210],
  parcel: [-5.9, 1.5, 28.2, .30, .15, 5.6, 9.8],
  waste: [-28.3, 1.5, 30, .16, .12, 4.8, 9.4],
  storm: [-33.4, .8, 25, -.42, .46, 23, 37],
  evening: [6, 24, -8, .5, .3, 118, 200],
  windows: [8, 31, -8, .36, .12, 104, 176],
  night: [6, 26, -10, .56, .34, 128, 204],
}
const tall: Record<StepId, View> = {
  home: [8, 30, -4, .50, .27, 150, 94],
  water: [8, 34, 2, .34, .11, 108, 52],
  lift: [3.9, 3.9, -7.4, .26, .07, 14, 7.8],
  garden: [4, 17, 0, .46, .50, 176, 112],
  parcel: [-5.8, 1.95, 28.2, .24, .13, 8, 4.9],
  waste: [-28.3, 2.25, 30, .12, .11, 8.6, 6.7],
  storm: [-33.4, .8, 25.4, -.40, .5, 36, 20],
  evening: [6, 30, -8, .5, .3, 150, 100],
  windows: [6, 34, -6, .34, .13, 134, 74],
  night: [8, 30, -4, .52, .32, 156, 100],
}
/** Where the rain is watched from. */
export const spotViews: Record<'site' | 'ramp' | 'sump', [View, View]> = {
  site: [wide.storm, tall.storm],
  ramp: [[-40, -1.2, 32, .62, .62, 21, 30], [-40, -1.2, 32, .5, .66, 30, 17]],
  sump: [[-36, -5.1, 8.6, 2.1, .60, 6.2, 9], [-36, -5.1, 8.6, 2.1, .66, 9, 5.4]],
}
/** The pit is only in the picture once the lawn is off. */
export const lifted: [View, View] = [[7, 13, 8, .42, .36, 86, 142], [8, 13, 10, .40, .42, 128, 84]]

/** The whole shaft with the front of the tower taken away. */
const shaft: [View, View] = [[5.4, 34.5, -7.4, .20, .05, 108, 70], [5, 43, -7.4, .17, .05, 122, 46]]
/** The lift waits close by. Once it is called the picture steps back until both ends of the rope are in it. */
export const rideView = (aspect: number, action: number) =>
  travel(viewFor('lift', aspect), pick(shaft, aspect), smooth(action, .01, .19))

const pick = (pair: [View, View], aspect: number) => blend(pair[1], pair[0], smooth(aspect, .8, 1.12))
export const viewFor = (step: StepId, aspect: number) => pick([wide[step], tall[step]], aspect)
export const spotView = (spot: keyof typeof spotViews, aspect: number) => pick(spotViews[spot], aspect)
export const liftedView = (aspect: number) => pick(lifted, aspect)

/** Pull back a little on a long move, so the way there can be followed. */
export function travel(from: View, to: View, f: number): View {
  const at = blend(from, to, f)
  const far = Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2])
  const rise = Math.sin(Math.PI * f) * Math.min(.34, far / Math.max(60, from[5] + to[5]) * .4)
  // Scale changes by a constant ratio, otherwise the last metres rush past.
  at[5] = Math.exp(lerp(Math.log(from[5]), Math.log(to[5]), f)) * (1 + rise)
  at[6] = Math.exp(lerp(Math.log(from[6]), Math.log(to[6]), f)) * (1 + rise)
  return at
}
export const nearest = (from: number, to: number) => {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return from + d
}

export const LENS = 30
/** Where the picture starts. Trees and lamps between the viewer and a small subject are left out. */
export function nearFor(r: number, yaw: number, step?: StepId) {
  const all = bound(r * .02, .05, 5)
  if (step === 'parcel' || step === 'waste') return Math.max(all, Math.min(r * .55, 9))
  // The tower is open at the front, so the garden before it would only be in the way.
  if (step === 'lift' && Math.abs(yaw - .3) < .6) return lerp(Math.max(all, r - 4.6), all, smooth(r, 30, 90))
  return all
}
/** Words stand on the left of a wide screen and above an upright one. */
export function aim(camera: PerspectiveCamera, shot: View, w: number, h: number, first = false, step?: StepId) {
  const [x, y, z, yaw, pitch, span, extent] = shot
  const aspect = w / h, upright = aspect < .96
  const side = upright ? 0 : (first ? 1.5 : 1) * lerp(.05, .105, smooth(aspect, .96, 1.59))
  const low = upright ? first ? -.09 : -.02 : h <= 510 ? .01 : .02
  camera.fov = LENS
  const height = Math.max(span, extent / aspect)
  const r = height / (2 * Math.tan(Math.PI * LENS / 360))
  camera.setViewOffset(w, h, -w * side, h * low, w, h)
  camera.near = nearFor(r, yaw, step)
  camera.far = 1800
  camera.position.set(x + r * Math.sin(yaw) * Math.cos(pitch), y + r * Math.sin(pitch), z + r * Math.cos(yaw) * Math.cos(pitch))
  camera.lookAt(x, y, z)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return r
}
/** Shots from inside a car, a corridor or a room are given as an eye and a target. */
export function look(camera: PerspectiveCamera, { eye, target, fov, aside }: { eye: P; target: P; fov: number; aside: boolean }, w: number, h: number) {
  const aspect = w / h
  camera.fov = aspect < .9 && !aside ? Math.min(84, fov * 1.22) : fov
  if (aside && aspect >= .96) camera.setViewOffset(w, h, -w * .1, h * .01, w, h)
  else camera.setViewOffset(w, h, 0, aspect < .96 ? h * -.03 : 0, w, h)
  camera.near = .05
  camera.far = 1800
  camera.position.fromArray(eye)
  camera.lookAt(...target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2])
}
