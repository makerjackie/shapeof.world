/**
 * The tide at Anchorage, Alaska, as a sum of circles. Sizes and lags are NOAA's harmonic constants for station 9455920;
 * the speeds and starting angles come from where the Moon and the Sun are on average (Schureman 1958).
 */
import type { Turner } from './circles'

const RAD = Math.PI / 180, DAY = 86400000, J2000 = Date.UTC(2000, 0, 1, 12)
/** Name, metres, lag in degrees, then how often T, s, h, p, p1 enter the angle, a fixed part, and which lunar wobble applies. */
type Row = readonly [name: string, metres: number, lag: number, T: number, s: number, h: number, p: number, p1: number, fixed: number, node: string]
export const ANCHORAGE: readonly Row[] = [
  ['M2', 3.505, 105.2, 2, -2, 2, 0, 0, 0, 'M'],
  ['S2', 0.977, 147.4, 2, 0, 0, 0, 0, 0, ''],
  ['K1', 0.671, 342.1, 1, 0, 1, 0, 0, -90, 'K1'],
  ['N2', 0.597, 79.2, 2, -3, 2, 1, 0, 0, 'M'],
  ['O1', 0.371, 325.0, 1, -2, 1, 0, 0, 90, 'O1'],
  ['K2', 0.271, 138.1, 2, 0, 2, 0, 0, 0, 'K2'],
  ['M4', 0.271, 80.7, 4, -4, 4, 0, 0, 0, 'MM'],
  ['MU2', 0.212, 234.0, 2, -4, 4, 0, 0, 0, 'M'],
  ['L2', 0.211, 125.2, 2, -1, 2, -1, 0, 180, 'M'],
  ['P1', 0.176, 340.9, 1, 0, -1, 0, 0, 90, ''],
  ['MS4', 0.175, 128.2, 4, -2, 2, 0, 0, 0, 'M'],
  ['NU2', 0.172, 82.3, 2, -3, 4, -1, 0, 0, 'M'],
  ['M6', 0.154, 18.2, 6, -6, 6, 0, 0, 0, 'MMM'],
  ['2MS6', 0.144, 59.4, 6, -4, 4, 0, 0, 0, 'MM'],
  ['MSF', 0.135, 39.6, 0, 2, -2, 0, 0, 0, ''],
  ['2MK3', 0.099, 21.2, 3, -4, 3, 0, 0, 90, 'MM'],
  ['MN4', 0.096, 60.0, 4, -5, 4, 1, 0, 0, 'MM'],
  ['SA', 0.096, 217.4, 0, 0, 1, 0, 0, 0, ''],
  ['LAM2', 0.093, 111.1, 2, -1, 0, 1, 0, 180, 'M'],
  ['MK3', 0.082, 8.8, 3, -2, 3, 0, 0, -90, 'M'],
  ['2MN6', 0.081, 352.7, 6, -7, 6, 1, 0, 0, 'MMM'],
  ['2MK5', 0.061, 256.3, 5, -4, 5, 0, 0, -90, 'MM'],
  ['Q1', 0.06, 330.6, 1, -3, 1, 1, 0, 90, 'O1'],
  ['2N2', 0.057, 48.1, 2, -4, 2, 2, 0, 0, 'M'],
  ['2SM2', 0.057, 348.6, 2, 2, -2, 0, 0, 0, 'M'],
  ['T2', 0.054, 128.7, 2, 0, -1, 0, 1, 0, ''],
  ['MM', 0.051, 36.1, 0, 1, 0, -1, 0, 0, ''],
  ['MSN2', 0.05, 335.1, 2, 1, 0, -1, 0, 0, 'M'],
]
/** Mean places of the Moon, the Sun, the Moon's near point and node, and the Sun's near point, in degrees. */
export function sky(ms: number) {
  const c = (ms - J2000) / (36525 * DAY)
  return { T: (((ms / DAY) % 1) * 360 + 180) % 360, s: 218.3164477 + 481267.88123421 * c, h: 280.46646 + 36000.76983 * c, p: 83.3532465 + 4069.0137287 * c, N: 125.04452 - 1934.136261 * c, p1: 282.93735 + 1.71946 * c }
}
/** The Moon's path tips back and forth over 18.6 years; each circle grows, shrinks and shifts a little with it. */
function wobble(kind: string, N: number): [f: number, u: number] {
  const c = Math.cos(N * RAD), s = Math.sin(N * RAD), m = 1 - 0.037 * c, mu = -2.1 * s
  if (kind === 'M') return [m, mu]
  if (kind === 'MM') return [m * m, 2 * mu]
  if (kind === 'MMM') return [m * m * m, 3 * mu]
  if (kind === 'K1') return [1.006 + 0.115 * c, -8.9 * s]
  if (kind === 'O1') return [1.009 + 0.187 * c, 10.8 * s]
  if (kind === 'K2') return [1.024 + 0.286 * c, -17.7 * s]
  return [1, 0]
}
/** Circles whose summed height, in metres above mean sea level, is the tide `t` days after `start`. Largest first. */
export function tide(start: number): Turner[] {
  const a = sky(start), b = sky(start + DAY)
  return ANCHORAGE.map(([name, metres, lag, T, s, h, p, p1, fixed, node]) => {
    const angle = (q: typeof a) => T * q.T + s * q.s + h * q.h + p * q.p + p1 * q.p1 + fixed, [f, u] = wobble(node, a.N)
    // T comes back to the same value after a day, so its whole turns are added by hand.
    const perDay = (angle(b) - angle(a)) / 360 + T
    return { name, w: perDay, r: metres * f, a: (((angle(a) + u - lag + 90) % 360) * RAD) }
  }).sort((x, y) => y.r - x.r)
}
