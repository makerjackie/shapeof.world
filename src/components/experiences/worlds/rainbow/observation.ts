import { rainbowAngleDeg, waterRefractiveIndex } from './rainbow-optics'
import { bowPointOnCurtain, bowTopElevationDeg, clamp, type Camera, type Vec3 } from './rainbow-scene'

/** Sightline in the plane of the Sun and the observer. Angles here are
 * elevations above the horizon; the optics functions use antisolar radii. */
export const SIGHT_DEG = 20
export const START_SUN = 12
export const MAX_SUN = 55
export const SHORT_NM = 430
export const LONG_NM = 660

function radii(order: 1 | 2) {
  return {
    short: rainbowAngleDeg(waterRefractiveIndex(SHORT_NM), order),
    long: rainbowAngleDeg(waterRefractiveIndex(LONG_NM), order),
  }
}
const inner = radii(1), outer = radii(2)

function sample(sun: number, angles: typeof inner) {
  const short = bowTopElevationDeg(sun, angles.short)
  const long = bowTopElevationDeg(sun, angles.long)
  const low = Math.min(short, long), high = Math.max(short, long)
  // Signed elevation of the nearest point in the interval, relative to
  // the reticle. Zero means the sightline is between these two caustics.
  const offset = clamp(SIGHT_DEG, low, high) - SIGHT_DEG
  return { short, long, low, high, offset }
}

/** Two samples of a continuous spectrum; neither the width nor the
 * brightness of a rendered pixel determines whether they straddle 20°. */
export function sighting(sun: number) {
  const primary = sample(sun, inner)
  const secondary = sample(sun, outer)
  const order = Math.abs(primary.offset) <= Math.abs(secondary.offset) ? 1 : 2
  const band = order === 1 ? primary : secondary
  const between = primary.high < SIGHT_DEG && secondary.low > SIGHT_DEG
  return { primary, secondary, order, band, between, crossing: band.offset === 0 }
}

export function sunSetting(deg: number) {
  return Math.round(clamp(deg, 0, MAX_SUN) * 10) / 10
}

/** Vertical gestures move the bow with the finger. Taking the angle of each
 * ray (instead of scaling a pixel delta) respects the perspective camera. */
export function dragSun(camera: Camera, startSun: number, fromY: number, toY: number) {
  function elevation(y: number) {
    const [x, up] = camera.ray(camera.width / 2, y)
    return Math.atan2(up, x) * 180 / Math.PI
  }
  return sunSetting(startSun + elevation(fromY) - elevation(toY))
}

export function sightHeight(camera: Camera, eye: Vec3, elevation: number) {
  // A zero sun with this radius is simply a direction at this elevation.
  const point = bowPointOnCurtain(eye, 0, elevation, 0)
  return point ? camera.project(point)?.[1] : undefined
}
