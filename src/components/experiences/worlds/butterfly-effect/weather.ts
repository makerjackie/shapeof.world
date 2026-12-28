/**
 * What the paper shows. The start, the runs made from shortened copies of it, and the bundle of forecasts.
 * Everything here is worked out from the 1963 equations in `lorenz.ts`; the reasons for the numbers are in SOURCE.md.
 */
import { decimal, solve, STEP, type Run } from './lorenz'

/** What the computer held, .506127, and ten further places that are ours: nobody recorded any. */
export const START = '0.5061274634245835', KNOWN = 6
const Y0 = '1.4', Z0 = '16.0'
/** How fast a small difference grows: it multiplies by e this many times in one unit of model time. */
export const LYAPUNOV = .9056
const doubling = Math.LN2 / LYAPUNOV
/** Lorenz wrote that the differences doubled "every four days or so". That sets how long a day of this model is. */
export const DAYS = 4 / doubling
/** For the bundle of forecasts the measure is his later one for the real atmosphere: large errors double in about three days. */
export const FORECAST_DAYS = 3 / doubling

export const FEWEST = 3, MOST = 12
/** Days in view: when three places are copied, and when many are. */
export const NEAR = 75, LONG = 176
const UNITS = 36
/** The two lines count as parted when they are this far from each other, on a scale where the weather swings by forty. */
const APART = 2

const runs = new Map<number, Run>()
/** The weather from a start copied to `places` decimals; all of them when `places` is left out. */
export function copied(places = 0): Run {
  let run = runs.get(places)
  if (!run) runs.set(places, run = solve(decimal(places ? START.slice(0, 2 + places) : START), decimal(Y0), decimal(Z0), UNITS))
  return run
}

const days = new Map<number, number>()
/** The day on which the copy no longer matches. */
export function partsOn(places: number) {
  let day = days.get(places)
  if (day === undefined) {
    const a = copied(), b = copied(places)
    let i = 0
    while (i < a.length && Math.abs(a[i] - b[i]) <= APART) i += 3
    days.set(places, day = Math.round(i / 3 * STEP * DAYS))
  }
  return day
}

/** Goes on from the end of a run, in ordinary numbers: enough for drawing the shape, where no two lines are compared. */
export function goOn(x: number, y: number, z: number, units: number, step = STEP): Run {
  const count = Math.round(units / step) + 1, out = new Float32Array(count * 3), fine = step / 4
  const slope = (a: number, b: number, c: number) => [10 * (b - a), a * (28 - c) - b, a * b - 8 / 3 * c]
  for (let i = 0; i < count; i += 1) {
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z
    for (let k = 0; k < 4; k += 1) {
      const [a1, b1, c1] = slope(x, y, z), h = fine / 2
      const [a2, b2, c2] = slope(x + h * a1, y + h * b1, z + h * c1)
      const [a3, b3, c3] = slope(x + h * a2, y + h * b2, z + h * c2)
      const [a4, b4, c4] = slope(x + fine * a3, y + fine * b3, z + fine * c3)
      x += fine / 6 * (a1 + 2 * a2 + 2 * a3 + a4); y += fine / 6 * (b1 + 2 * b2 + 2 * b3 + b4); z += fine / 6 * (c1 + 2 * c2 + 2 * c3 + c4)
    }
  }
  return out
}

export function join(first: Run, then: Run): Run {
  const out = new Float32Array(first.length + then.length - 3)
  out.set(first); out.set(then.subarray(3), first.length)
  return out
}

/* ---------------------------------------------------------------- forecasts */
/** ECMWF runs its ensemble 51 times, 15 days ahead. */
export const MEMBERS = 51, AHEAD = 15
/** How far off a measured start may be, in the model's own units: about a hundredth of the swing. */
const NOISE = .22

/** Days to forecast from, as places along the first run: a steady one, a wild one, and so on. */
export const MORNINGS = [18, 20, 9, 14.5, 26, 4.5] as const

function dice(seed: number) {
  let a = seed >>> 0
  const next = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
}

export type Forecast = { runs: Run[]; /** Until this day most of the lines still agree. */ sure: number }
/** The same day forecast 51 times, each from a start moved a little. `from` says where along the first run that day lies. */
export function forecast(from: number): Forecast {
  const base = copied(), at = Math.round(from / STEP) * 3, bell = dice(Math.round(from * 100) + 7), step = STEP / 2
  const runs = Array.from({ length: MEMBERS }, (_, i) => {
    const off = () => i ? bell() * NOISE : 0
    return goOn(base[at] + off(), base[at + 1] + off(), base[at + 2] + off(), AHEAD / FORECAST_DAYS, step)
  })
  let i = 0
  for (; i < runs[0].length; i += 3) {
    // The middle two thirds of the bundle, so that one stray line does not decide it.
    const row = runs.map(run => run[i]).sort((a, b) => a - b)
    if (row[MEMBERS - 9] - row[8] > 6) break
  }
  return { runs, sure: Math.min(AHEAD, i / 3 * step * FORECAST_DAYS) }
}
