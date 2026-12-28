import { drivePose } from './campus/drive'
import { bound, lerp, smooth } from './model'
import { atHome, B1, centres, floorY, HOME, LEVELS, type P, type Place } from './plan'
import { walkPose } from './walk'

/** Starts of the eleven parts of the way home, as fractions of the whole. */
export const stepsEvening = [0, .215, .265, .415, .663, .704, .747, .79, .835, .895, .945]
/** Seconds from the ramp to the sofa when it plays by itself. */
export const EVENING = 80

/** Doors, rider and height of the car for one ride. Rounded trapezoid: a steady speed in the
 * middle, and it slows down before the doors open. */
export function liftMotion(floor: number, t: number, from = B1) {
  const doors = (1 - smooth(t, .08, .165)) + smooth(t, .846, .93)
  const rider = smooth(t, 0, .08) * (1 - smooth(t, .93, 1))
  const u = bound((t - .17) / .67), a = .16
  const progress = (u < a ? .5 * u * u / a : u > 1 - a ? 1 - a - .5 * (1 - u) ** 2 / a : u - .5 * a) / (1 - a)
  return { doors, rider, liftY: lerp(from, floorY(floor), progress) }
}
/** The ride in the lift step goes from the lobby to the top floor. */
export const topRide = (t: number) => liftMotion(LEVELS, t, floorY(1))

export function evening(t: number) {
  const drive = bound(t / .215)
  const lift = liftMotion(HOME, bound((t - .415) / .248))
  const state = stepsEvening.reduce((last, start, i) => t >= start ? i : last, 0)
  const place: Place = state === 0 ? 'drive' : state < 3 ? 'garage' : state < 6 ? 'core' : 'flat'
  const focus = ['drive', 'ev', 'walk', 'lift', 'hall', 'door', 'living', 'living', 'bath', 'kitchen', 'tv'][state]
  return { drive, place, focus, state, lift, homeDoor: smooth(t, .705, .720) * (1 - smooth(t, .742, .756)) }
}

/** `aside` keeps the subject clear of the words; shots from inside a car or a corridor fill the frame. */
export type Shot = { eye: P; target: P; fov: number; aside: boolean }
function lens(at: P, [x, y, z]: P, width: number, height: number, fov: number, aspect: number): Shot {
  const wide = aspect < .96 ? width : width * 1.28
  const r = Math.max(height, wide / aspect) / (2 * Math.tan(fov * Math.PI / 360)) / Math.hypot(x, y, z)
  return { eye: [at[0] + x * r, at[1] + y * r, at[2] + z * r], target: at, fov, aside: true }
}
/** One camera for each part of the way. */
export function homeShot(t: number, aspect: number): Shot {
  const { state, drive, lift } = evening(t)
  const at = (x: number, y: number, z: number) => atHome([x, y, z])
  if (state === 0) return { ...drivePose(drive), fov: 70, aside: false }
  if (state < 3 || state === 4 || state === 5) return { ...walkPose(t), aside: false }
  if (state === 3) return lens([3.55, lift.liftY + 1.35, -8.8], [-.24, .21, 1], 5.97, 4.45, 37, aspect)
  if (state === 6) return lens(at(.783, .90, -.56), [.18, .61, 1], 3.84, 3.03, 39, aspect)
  if (state === 7) return lens(at(-.176, 1.204, 1.225), [.49, .64, 1], 4.88, 3.38, 39, aspect)
  if (state === 8) return lens(atHome(centres.bath), [-.51, 1.35, 1], 6.15, 5.38, 39, aspect)
  if (state === 9) return lens(at(-4.29, 1.087, -3.538), [1, 1.54, .55], 2.834, 2.425, 39, aspect)
  return lens(at(-.374, .96, 1.792), [1, .443, .616], 4.61, 3.42, 42, aspect)
}
