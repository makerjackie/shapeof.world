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

/** The scanned field (x0, y0, x1, y1): inside the patch that has every front-end layer
 * (the `cells` file, x 200–324, y 460–590), so every level has real geometry under the slit. */
export const FIELD: [number, number, number, number] = [200, 460, 324, 590]

export const POSES: Record<Shot, ShotPose> = {
  corner: { target: [400, 245, 0], distance: 880, elevation: 31, azimuth: 12, fov: 24, exag: 5, swing: 5, period: 54 },
  cells: { target: [288.5, 512.75, 0.42], distance: 8.2, elevation: 41, azimuth: 0, fov: 34, exag: 1, swing: 3, period: 40 },
  scan: { target: [262, 525, 2], distance: 135, elevation: 36, azimuth: -22, fov: 32, exag: 3, swing: 4, period: 44 },
}

/** Phones held upright get their own framing, not a crop of the landscape one. */
export const PORTRAIT_POSES: Record<Shot, ShotPose> = {
  corner: { target: [500, 236, 0], distance: 900, elevation: 38, azimuth: -4, fov: 38, exag: 5, swing: 4, period: 54 },
  cells: { target: [288.5, 512.9, 0.42], distance: 10.5, elevation: 47, azimuth: 0, fov: 44, exag: 1, swing: 2, period: 40 },
  scan: { target: [262, 528, 2], distance: 200, elevation: 46, azimuth: -14, fov: 44, exag: 3, swing: 3, period: 44 },
}

export function poseFor(shot: Shot, aspect: number): ShotPose {
  if (aspect < 0.8) return PORTRAIT_POSES[shot]
  return fitPose(POSES[shot], aspect)
}

/** Squarish windows see less width: back off and look down a little more. */
export function fitPose(pose: ShotPose, aspect: number): ShotPose {
  if (aspect >= 1.3) return pose
  const widen = Math.min(1.8, 1.3 / Math.max(aspect, 0.5)) ** 0.7
  return { ...pose, distance: pose.distance * widen, elevation: Math.min(60, pose.elevation + 6 * (1.3 - aspect)) }
}

/** Camera limits while the user drags or zooms: never down onto the wafer, never under it. */
export const LIMITS = { minElevation: 16, maxElevation: 74, minZoom: 0.5, maxZoom: 1.9 }

/** The scan: one subtractive patterning cycle per conductor, bottom-up.
 * Per level (seconds): the contacts or vias below it are finished (rise); the whole field is
 * covered with the conductor (deposit) and then with photoresist (coat); then the slit sweeps.
 * Behind the slit the steps that really happen one after another on the whole wafer follow it
 * as fronts, so one frame shows them in order: exposed (latent image), developed, etched,
 * stripped. Distances behind the slit in µm. */
export const SCAN = {
  rise: 0.3, deposit: 0.35, coat: 0.35, sweep: 4, card: 1,
  /** After the top level: pull back to see the whole stack, then rewind to the bottom. */
  pull: 2.6, rewind: 1.2,
  fronts: { develop: 10, etch: 20, strip: 30 },
}
export const SCAN_PREP = SCAN.rise + SCAN.deposit + SCAN.coat
export const SCAN_LAYER = SCAN_PREP + SCAN.sweep + SCAN.card
export const SCAN_CYCLE = SCAN_LAYER * BUILD_ORDER.length + SCAN.pull + SCAN.rewind

export type ScanPhase = 'rise' | 'deposit' | 'coat' | 'sweep' | 'card' | 'pull' | 'rewind'
export type ScanState = {
  layer: BuildLayer
  phase: ScanPhase
  /** 0–1 inside the current level (shared links store this). */
  progress: number
  rise: number
  deposit: number
  coat: number
  /** Slit position (layout x, µm) and direction of travel. */
  x: number
  dir: 1 | -1
  /** Slit light 0–1. */
  power: number
  /** Camera pull-back and rewind of the whole stack, 0–1. */
  pull: number
  rewind: number
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** Slit travel: from just before the field to where the last front has left it. */
export function slitRange(dir: 1 | -1): [number, number] {
  const [x0, , x1] = FIELD
  const tail = SCAN.fronts.strip + 2
  return dir > 0 ? [x0 - 2, x1 + tail] : [x1 + 2, x0 - tail]
}

/** Where the scan is `elapsed` seconds after it started at `start`. */
export function scanState(elapsed: number, start: BuildLayer = 'li1'): ScanState {
  const first = BUILD_ORDER.indexOf(start)
  // Time from the beginning of a full li1 → met5 cycle.
  const t = ((elapsed + first * SCAN_LAYER) % SCAN_CYCLE + SCAN_CYCLE) % SCAN_CYCLE
  const built = SCAN_LAYER * BUILD_ORDER.length
  if (t >= built) {
    const after = t - built
    // The camera backs off and stays back while the stack rewinds; it eases in again with li1.
    const pull = smooth(clamp01(after / 1.2))
    const rewind = after < SCAN.pull ? 0 : clamp01((after - SCAN.pull) / SCAN.rewind)
    return { layer: 'met5', phase: after < SCAN.pull ? 'pull' : 'rewind', progress: 1, rise: 1, deposit: 1, coat: 1, x: 1e9, dir: 1, power: 0, pull, rewind }
  }
  const index = Math.floor(t / SCAN_LAYER)
  const layer = BUILD_ORDER[index]
  const into = t - index * SCAN_LAYER
  const dir: 1 | -1 = index % 2 === 0 ? 1 : -1
  const rise = smooth(clamp01(into / SCAN.rise))
  const deposit = smooth(clamp01((into - SCAN.rise) / SCAN.deposit))
  const coat = clamp01((into - SCAN.rise - SCAN.deposit) / SCAN.coat)
  const s = clamp01((into - SCAN_PREP) / SCAN.sweep)
  // Constant speed with 0.3 s of easing at both ends.
  const e = 0.3 / SCAN.sweep
  const eased = s < e ? (s * s) / (2 * e * (1 - e)) : s > 1 - e ? 1 - ((1 - s) * (1 - s)) / (2 * e * (1 - e)) : (s - e / 2) / (1 - e)
  const [a, b] = slitRange(dir)
  const x = into < SCAN_PREP ? a : a + (b - a) * eased
  const phase: ScanPhase = into < SCAN.rise ? 'rise' : into < SCAN.rise + SCAN.deposit ? 'deposit' : into < SCAN_PREP ? 'coat' : into < SCAN_PREP + SCAN.sweep ? 'sweep' : 'card'
  const power = phase === 'sweep' ? Math.min(1, s / 0.04, (1 - s) / 0.12) : 0
  return { layer, phase, progress: into / SCAN_LAYER, rise, deposit, coat, x, dir, power: Math.max(0, power), pull: 0, rewind: 0 }
}

/** Reduced motion: a still frame per level with every step visible at once. */
export const SCAN_STILL = SCAN_PREP + SCAN.sweep * 0.5

export function exagLabel(exag: number) {
  return exag < 1.05 ? '1' : exag < 10 ? exag.toFixed(exag % 1 ? 1 : 0) : Math.round(exag).toString()
}
