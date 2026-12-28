/** A stationary, centre-to-centre light-time ruler. See SOURCES.md for the
 * mean lunar distance and the SI definition of c. Time is always in seconds.
 * Only the prediction and the two readouts are rounded to milliseconds. */
import { EARTH_MOON_KM, LIGHT, UNIT_KM } from './model'

export const SIGNAL_TIME = EARTH_MOON_KM / (UNIT_KM * LIGHT)
export const MIN_GUESS = .4, MAX_GUESS = 1.6
export const MARKER_SCALE = 10
export const freshSignal = () => ({ estimate: 1, progress: 0, large: true, demo: false })

export const guessSeconds = (value: number) => Math.round(Math.min(MAX_GUESS, Math.max(MIN_GUESS, value)) * 1000) / 1000
export const errorMs = (estimate: number) => Math.round(estimate * 1000) - Math.round(SIGNAL_TIME * 1000)
export const advancePulse = (progress: number, dt: number) => Math.min(1, progress + dt / SIGNAL_TIME)

/** The measuring line stays parallel to the screen so distance along it is
 * linear in time. Both sizes, the latest possible guess and labels have room
 * without dollying the camera when the illustration changes scale. */
export function signalFrame(width: number, height: number, focal: number, moonRadius: number) {
  // A continuously varying angle prevents a sudden turn near square windows.
  const norm = Math.hypot(width ** 2, height ** 2), x = width ** 2 / norm, y = height ** 2 / norm
  const end = MAX_GUESS * LIGHT, moon = SIGNAL_TIME * LIGHT
  // Frustum plane clearance for a sphere, including wide-angle projections.
  const rx = MARKER_SCALE * Math.hypot(1, width / (2 * focal))
  const ry = MARKER_SCALE * Math.hypot(1, height / (2 * focal))
  const left = -rx, bottom = -ry
  const right = Math.max(rx, moon * x + rx * moonRadius, end * x)
  const top = Math.max(ry, moon * y + ry * moonRadius, end * y)
  const pixels = .88 * Math.min(width / (right - left), height / (top - bottom))
  return { x, y, cx: (left + right) / 2, cy: (bottom + top) / 2, pixels }
}

/** Project a pointer on the same baseline the shader uses. The transverse
 * component is ignored so a thumb can move clear of its own marker. */
export function estimateAt(x: number, y: number, moonX: number, moonY: number) {
  const span2 = moonX * moonX + moonY * moonY
  return span2 < 1 ? null : guessSeconds((x * moonX + y * moonY) / span2 * SIGNAL_TIME)
}
