import { BUILD_ORDER, type BuildLayer } from './sky130'

/** Camera moments of the opening scene. Coordinates are micrometres in the layout
 * window (origin at Caravel x = 2948 µm, y = 0; the die corner is at x = 640, y = 0;
 * the whole die spans x −2948 … 640, y 0 … 5188). */
export const SHOTS = ['die', 'corner', 'cells', 'scan'] as const
export type Shot = typeof SHOTS[number]
/** The shot the world opens on: the corner of the die (the power ring's 45° chamfer and the
 * “Sailing The ICs” artwork). The whole die is the wide view, one scroll out or its button. */
export const OPENING_SHOT: Shot = 'corner'
/** The opening's camera move: it starts this far off the shot's own pose (degrees of azimuth and
 * elevation, log of the distance) and glides onto it over this many seconds, then stands still. The
 * first frame of the move is the poster. */
export const OPENING_MOVE = { seconds: 7, azimuth: 10, elevation: 1, zoom: 0.06 }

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
  /** Slow drift: azimuth swing (degrees) and its period (seconds). Unused since pass 5 (the camera
   * stands still once it has arrived; the light moves instead): kept so old poses still type-check. */
  swing: number
  period: number
}

/** The scanned field (x0, y0, x1, y1): inside the patch that has every front-end layer
 * (the `cells` file, x 200–324, y 460–590), so every level has real geometry under the slit. */
export const FIELD: [number, number, number, number] = [200, 460, 324, 590]

/** Look-at point for the whole die: its centre (−1154, 2594 in the window frame) moved a little
 * toward the camera, so the die sits higher than the bar. */
export const DIE_TARGET: [number, number, number] = [-950, 2400, 0]

export const POSES: Record<Shot, ShotPose> = {
  die: { target: DIE_TARGET, distance: 10200, elevation: 25, azimuth: -48, fov: 26, exag: 10, swing: 0, period: 80 },
  // The opening: the power ring's 45° chamfer on the right third with the glint on it, “Sailing The
  // ICs” and a pad on the left, the die's own edge leading in from the front.
  corner: { target: [400, 170, 0], distance: 640, elevation: 30, azimuth: -34, fov: 30, exag: 5, swing: 0, period: 54 },
  // Low and close along the labelled gate finger: about 3 × 2 µm in view, the cut steps above it.
  cells: { target: [288.5, 513.4, 0.4], distance: 5.2, elevation: 46, azimuth: 0, fov: 37, exag: 1, swing: 0, period: 40 },
  // Aimed at the field's near edge: the finished wiring outside the field stays in the foreground.
  scan: { target: [262, 474, 1.5], distance: 120, elevation: 34, azimuth: -22, fov: 32, exag: 3, swing: 0, period: 44 },
}

/** Phones held upright get their own framing, not a crop of the landscape one. */
export const PORTRAIT_POSES: Record<Shot, ShotPose> = {
  die: { target: [-1154, 2400, 0], distance: 15400, elevation: 47, azimuth: -12, fov: 40, exag: 10, swing: 0, period: 64 },
  corner: { target: [380, 105, 0], distance: 820, elevation: 34, azimuth: -78, fov: 40, exag: 5, swing: 0, period: 54 },
  cells: { target: [288.5, 513.1, 0.4], distance: 6.0, elevation: 36, azimuth: 0, fov: 44, exag: 1, swing: 0, period: 40 },
  scan: { target: [262, 480, 1.5], distance: 170, elevation: 44, azimuth: -14, fov: 44, exag: 3, swing: 0, period: 44 },
}

export function poseFor(shot: Shot, aspect: number): ShotPose {
  if (aspect < 0.8) return PORTRAIT_POSES[shot]
  // The opening matches its poster at any aspect (see coverFov), so it is not refitted.
  if (shot === OPENING_SHOT) return POSES[OPENING_SHOT]
  return fitPose(POSES[shot], aspect)
}

/** The opening's poster images (rendered from this scene) and their aspect ratios. */
export const POSTER_ASPECT = { landscape: 1.6, portrait: 1170 / 2532 }
/** The poster is shown with object-fit: cover before the first frame. A window wider than the
 * poster crops its top and bottom, so the live camera narrows its vertical field of view to
 * frame exactly that crop; a narrower window crops the sides, which a fixed vertical field of
 * view already matches. The cross-fade from poster to live frame then lines up. */
export function coverFov(fov: number, aspect: number) {
  const poster = aspect < 0.8 ? POSTER_ASPECT.portrait : POSTER_ASPECT.landscape
  if (aspect <= poster) return fov
  return (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (poster / aspect)) * 180) / Math.PI
}

/** Squarish windows see less width: back off and look down a little more. */
export function fitPose(pose: ShotPose, aspect: number): ShotPose {
  if (aspect >= 1.3) return pose
  const widen = Math.min(1.8, 1.3 / Math.max(aspect, 0.5)) ** 0.7
  return { ...pose, distance: pose.distance * widen, elevation: Math.min(60, pose.elevation + 6 * (1.3 - aspect)) }
}

/** Camera limits while the user drags or zooms: never down onto the wafer, never under it. */
export const LIMITS = { minElevation: 16, maxElevation: 74, minZoom: 0.5, maxZoom: 1.9 }
/** Zoom range per shot (multiples of the shot's distance). Zooming on past either end moves
 * along the chain: the whole die, its corner, a standard cell. */
export const ZOOM: Record<Shot, [number, number]> = { die: [0.42, 1.15], corner: [0.35, 2.2], cells: [0.8, 1.9], scan: [0.5, 1.9] }
export const ZOOM_CHAIN: Shot[] = ['die', 'corner', 'cells']
export function zoomNeighbour(shot: Shot, direction: 1 | -1): Shot | null {
  const i = ZOOM_CHAIN.indexOf(shot)
  if (i < 0) return null
  return ZOOM_CHAIN[i + direction] ?? null
}
/** How far the real 3D window is opened (0 = the whole-die picture only), from the camera distance. */
export function windowOpen(distance: number) {
  const t = Math.min(1, Math.max(0, (3400 - distance) / 1700))
  return t * t * (3 - 2 * t)
}

/** A camera path from one pose to another. The view width changes at an even rate in log scale
 * (a push in never backs off first), and the look-at point slides toward the destination as if
 * zooming toward it: the next subject is on screen from the start and drifts to the middle as it
 * grows. Elevation, azimuth, field of view and exaggeration follow the zoom. `lift` raises the
 * elevation in the middle (degrees): a descent into the stack comes from above, never through the
 * upper levels. A path out is the exact reverse of the path in. `length` sets the flight time. */
export type CameraPath = { length: number; at: (s: number) => ShotPose }
/** How quickly the destination drifts to the middle of the view while zooming toward it (> 1). */
const TOWARD = 1.6
export function cameraPath(a: ShotPose, b: ShotPose, lift = 0): CameraPath {
  const half = (fov: number) => Math.tan((fov * Math.PI) / 360)
  const w0 = a.distance * half(a.fov), w1 = b.distance * half(b.fov)
  const dx = b.target[0] - a.target[0], dy = b.target[1] - a.target[1]
  const logW = Math.log(w1 / w0)
  const zooming = Math.abs(logW) > 0.05
  const length = Math.abs(logW) + Math.hypot(dx, dy) / Math.max(w0, w1)
  const zoom = (s: number): [number, number] => {
    if (!zooming) { const e = s * s * (3 - 2 * s); return [e, w0 * Math.exp(logW * s)] }
    const w = w0 * Math.exp(logW * s)
    // In: the remaining offset shrinks faster than the view. Out: the same path, run backwards.
    const f = (x: number) => Math.min(1, Math.max(0, x)) ** TOWARD
    const u = w1 < w0 ? 1 - f((w - w1) / (w0 - w1)) : f((w - w0) / (w1 - w0))
    return [Math.min(1, Math.max(0, u)), w]
  }
  const turn = ((((b.azimuth - a.azimuth) % 360) + 540) % 360) - 180
  return {
    length,
    at: (s) => {
      const t = Math.min(1, Math.max(0, s))
      const [u, w] = zoom(t)
      // How far the zoom has gone (0–1); the angles follow it, eased at both ends.
      const z = zooming ? t : u
      const e = z * z * (3 - 2 * z)
      const fov = a.fov + (b.fov - a.fov) * e
      return {
        target: [a.target[0] + dx * u, a.target[1] + dy * u, a.target[2] + (b.target[2] - a.target[2]) * e],
        distance: w / half(fov),
        elevation: a.elevation + (b.elevation - a.elevation) * e + lift * Math.sin(Math.PI * z),
        azimuth: a.azimuth + turn * e,
        fov,
        exag: Math.exp(Math.log(a.exag) + (Math.log(b.exag) - Math.log(a.exag)) * z),
        swing: a.swing + (b.swing - a.swing) * e,
        period: b.period,
      }
    },
  }
}
/** Seconds for a flight along a path of this length (a long descent takes longer, never a jump). */
export function flightSeconds(length: number) {
  return Math.min(3.2, Math.max(1.3, 0.9 + 0.32 * length))
}
/** Elevation added in the middle of a path into or out of the standard cells (see cameraPath). */
export function pathLift(from: Shot, to: Shot) {
  if (from === 'cells' || to === 'cells') return from === 'cells' && to === 'cells' ? 0 : 30
  if (from === 'scan' || to === 'scan') return 12
  return 0
}

/** The scan: one subtractive patterning cycle per conductor, bottom-up.
 * Per level (seconds): the contacts or vias below it are already finished (made by an earlier,
 * separate lithography step; they only light up briefly); the whole field is covered with the
 * conductor (deposit) and then with photoresist (coat); then the slit sweeps, always left to right.
 * Behind the slit the steps that really happen one after another on the whole wafer follow it
 * as fronts, so one frame shows them in order: exposed (latent image), developed, etched,
 * stripped. Distances behind the slit in µm. */
export const SCAN = {
  rise: 0.25, deposit: 0.45, coat: 0.5, sweep: 3.6, card: 1,
  /** After the top level: back off a little to see the whole stack, then rewind to the bottom. */
  pull: 1.6, rewind: 1.0,
  fronts: { develop: 10, etch: 20, strip: 30 },
}
/** The camera follows the slit and comes closer for the fine levels, so the narrowest lines
 * stay a few pixels wide (distance in µm; met1 lines are 0.14 µm). */
export const SCAN_DISTANCE: Record<BuildLayer, number> = { li1: 92, met1: 96, met2: 102, met3: 112, met4: 124, met5: 136 }
/** The mask strip above the slit: half width (µm) and height above the layer top (µm, true scale). */
export const MASK = { half: 5, height: 3.5 }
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

/** Slit travel: from just before the field to where the last front has left it.
 * (The scan always runs left to right; `dir` stays for the fronts' arithmetic.) */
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
    const pull = smooth(clamp01(after / 0.9))
    const rewind = after < SCAN.pull ? 0 : clamp01((after - SCAN.pull) / SCAN.rewind)
    return { layer: 'met5', phase: after < SCAN.pull ? 'pull' : 'rewind', progress: 1, rise: 1, deposit: 1, coat: 1, x: 1e9, dir: 1, power: 0, pull, rewind }
  }
  const index = Math.floor(t / SCAN_LAYER)
  const layer = BUILD_ORDER[index]
  const into = t - index * SCAN_LAYER
  const dir: 1 | -1 = 1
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
