import { BUILD_ORDER, type BuildLayer } from './sky130'

/** Camera moments of the opening scene. Coordinates are micrometres in the layout
 * window (origin at Caravel x = 2948 µm, y = 0; the die corner is at x = 640, y = 0). */
export const SHOTS = ['corner', 'cells', 'scan'] as const
export type Shot = typeof SHOTS[number]

export type ShotPose = {
  /** Look-at point: layout x, y (µm) and true height (µm). */
  target: [number, number, number]
  /** Camera distance from the target (µm), elevation and azimuth (degrees).
   * The camera looks along (sin azimuth, cos azimuth) in the layout plane:
   * 0 looks north (+y), 90 east (+x), -90 west. */
  distance: number
  elevation: number
  azimuth: number
  fov: number
  /** Vertical exaggeration applied to every height. */
  exag: number
  /** Slow drift: azimuth swing (degrees) and its period (seconds). */
  swing: number
  period: number
}

export const POSES: Record<Shot, ShotPose> = {
  corner: { target: [360, 250, 0], distance: 600, elevation: 29, azimuth: -16, fov: 30, exag: 5, swing: 6, period: 48 },
  cells: { target: [290.2, 514.8, 0.45], distance: 13, elevation: 33, azimuth: -24, fov: 36, exag: 1, swing: 9, period: 40 },
  scan: { target: [300, 545, 1.5], distance: 115, elevation: 34, azimuth: -20, fov: 32, exag: 3, swing: 5, period: 44 },
}

/** Portrait screens see less width: back off and look down a little more. */
export function fitPose(pose: ShotPose, aspect: number): ShotPose {
  if (aspect >= 1) return pose
  const widen = Math.min(2.2, 1 / Math.max(aspect, 0.3)) ** 0.62
  return { ...pose, distance: pose.distance * widen, elevation: Math.min(62, pose.elevation + 10 * (1 - aspect)), fov: Math.min(46, pose.fov + 8) }
}

/** Where the slit is (layout x, µm) at time t into a sweep, and which layer is growing.
 * The scan builds the wiring bottom-up: li1, met1 … met5, one sweep each. */
export const SCAN = { x0: 232, x1: 372, seconds: 6.5, hold: 2.2 }

export function scanState(elapsed: number, start: BuildLayer = 'met3', reduced = false) {
  const per = SCAN.seconds + SCAN.hold
  const first = BUILD_ORDER.indexOf(start)
  const round = Math.floor(elapsed / per)
  const layer = BUILD_ORDER[(first + round) % BUILD_ORDER.length]
  const into = elapsed - round * per
  let t = Math.min(1, into / SCAN.seconds)
  // Reduced motion: no travelling slit, three still frames per layer.
  if (reduced) t = t < 0.34 ? 0.18 : t < 0.67 ? 0.55 : 1
  const eased = reduced ? t : t * t * (3 - 2 * t)
  // The slit light fades once the layer is complete.
  const power = into < SCAN.seconds ? 1 : Math.max(0, 1 - (into - SCAN.seconds) * 1.6)
  return { layer, progress: t, x: SCAN.x0 + (SCAN.x1 - SCAN.x0 + 24) * eased - 12, done: t >= 1, power }
}

export function exagLabel(exag: number) {
  return exag < 1.05 ? '1' : exag < 10 ? exag.toFixed(exag % 1 ? 1 : 0) : Math.round(exag).toString()
}
