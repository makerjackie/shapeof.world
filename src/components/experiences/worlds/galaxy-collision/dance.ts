/**
 * How the two galaxies move, from today until long after they have become one.
 *
 * Far apart they follow orbit.ts. Once they are close, points are no longer good enough: the halos pass through each
 * other, so the pull is softer and the drag stronger. That part uses numbers fitted to our own N-body runs (SOURCE.md).
 */
import { G, group, KMS, run, seen, type Run, type Seen, type V3 } from './orbit'
import { galaxies, pull } from './galaxies'

/** Time between two places on the path, in billions of years. One step of the stars takes the same time. */
export const STEP = 0.002
export const END = 10
/** From where on the close-up path takes over. */
const NEAR = 260
export type Fit = { soft: number; drag: number; reach: number; slow: number; fall: number }
/** One set for each of our N-body runs, by sideways speed; speeds in between get a mixture. */
export const fits: [number, Fit][] = [
  [19.4, { soft: 26.61, drag: 239.7, reach: 76.68, slow: 160.5, fall: 3.858 }],
  [40, { soft: 47.9, drag: 255.5, reach: 56.7, slow: 227.9, fall: 4.02 }],
  [55, { soft: 43.12, drag: 196.2, reach: 38.56, slow: 73.13, fall: 2.855 }],
]
const names = ['soft', 'drag', 'reach', 'slow', 'fall'] as const
export function fitAt(across: number): Fit { let i = 0; while (i < fits.length - 2 && across > fits[i + 1][0]) i++; const a = fits[i], b = fits[Math.min(fits.length - 1, i + 1)], k = a === b ? 0 : Math.max(0, Math.min(1, (across - a[0]) / (b[0] - a[0]))); return Object.fromEntries(names.map(n => [n, a[1][n] ** (1 - k) * b[1][n] ** k])) as Fit }

export type Dance = {
  /** Sideways speed today, km/s. */
  across: number
  outer: Run
  /** Places of us and Andromeda, six numbers a step, seen from the middle between them. */
  path: Float32Array
  /** Closest points, in billions of years from now. */
  passes: { time: number; apart: number; speed: number }[]
  /** When the two cores have settled into one, or null when they never do. */
  merged: number | null
  /** First moment worth following star by star. */
  from: number
}

/** Motion on the sky with which Andromeda would come straight at us, and the way the measurements lean from there. */
const STRAIGHT = [38.8, -21.4] as const, LEAN = [19 - STRAIGHT[0], -68 - STRAIGHT[1]] as const, LONG = Math.hypot(...LEAN)
/** Microarcseconds a year that make 1 km/s at the distance of Andromeda. */
export const perSpeed = 1 / (4.740471 * 10 ** (seen.andromeda.modulus / 5 - 2) / 1000)
export const sideways = (across: number): Seen => { const k = across * perSpeed / LONG; return { ...seen.andromeda, east: STRAIGHT[0] + LEAN[0] * k, north: STRAIGHT[1] + LEAN[1] * k } }

export function dance(across: number, fit = fitAt(across)): Dance {
  const outer = run(group(sideways(across)), { step: 0.001, until: END, soft: 20, drag: 1, meet: 20 }, 2), steps = Math.round(END / STEP) + 1, path = new Float32Array(steps * 6), n = 4
  const at = (i: number, b: number): V3 => [outer.track[(i * n + b) * 3], outer.track[(i * n + b) * 3 + 1], outer.track[(i * n + b) * 3 + 2]]
  const m0 = 1.15e12, m1 = 1.3e12, sum = m0 + m1, passes: Dance['passes'] = []
  let i = 0
  const put = (i: number, d: V3) => { for (let k = 0; k < 3; k++) { path[i * 6 + k] = -d[k] * m1 / sum; path[i * 6 + 3 + k] = d[k] * m0 / sum } }
  const gap = (i: number): V3 => { const a = at(i, 0), b = at(i, 1); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }
  while (i < steps && !(outer.apart[i] < NEAR)) { put(i, gap(i)); i++ }
  if (i >= steps) return { across, outer, path, passes: [outer.nearest], merged: null, from: Math.max(0.5, outer.nearest.time - 0.6) }
  // Close up: one body around the other, with soft halos and drag that sets in where they overlap.
  const start = i, d = gap(i), e = gap(i - 4), v = d.map((x, k) => (x - e[k]) / (4 * STEP) / KMS) as V3
  let merged: number | null = null, last = 1e9, falling = true, calm = 0, late = 0
  const small = 4, h = STEP / small
  for (; i < steps; i++) {
    put(i, d)
    const r = Math.hypot(...d), speed = Math.hypot(...v)
    if (r > last && falling) { passes.push({ time: (i - 1) * STEP, apart: last, speed }); falling = false } else if (r < last) falling = true
    last = r; calm = r < 3 ? calm + 1 : 0
    if (calm > 60 && merged === null) merged = (i - 60) * STEP
    // After the second pass both sink into one shared halo, as in the run with the slowest drift, which we followed to the end.
    late = passes.length > 1 ? Math.min(1, late + STEP / 0.25) : 0
    const f0 = fits[0][1], use = late > 0 ? { soft: fit.soft + (Math.min(fit.soft, f0.soft) - fit.soft) * late, drag: fit.drag + (f0.drag - fit.drag) * late, reach: fit.reach + (f0.reach - fit.reach) * late, slow: fit.slow + (f0.slow - fit.slow) * late, fall: fit.fall + (f0.fall - fit.fall) * late } : fit
    for (let s = 0; s < small; s++) {
      const q = Math.hypot(...d), w = Math.hypot(...v), f = -G * sum / (q * q + use.soft ** 2) ** 1.5 * KMS, rub = drag(use, q, w) * KMS
      for (let k = 0; k < 3; k++) v[k] += (d[k] * f - v[k] * rub) * h
      for (let k = 0; k < 3; k++) d[k] += v[k] * KMS * h
    }
  }
  return { across, outer, path, passes, merged, from: Math.max((start) * STEP, (passes[0]?.time ?? 5) - 0.45) }
}
/** Drag on a pair `r` apart moving at `w`: strong where the halos are dense, weak at high speed. */
function drag(fit: Fit, r: number, w: number) { return fit.drag * 1e6 / (1 + (r / fit.reach) ** 2) ** (fit.fall / 2) / (w ** 3 + fit.slow ** 3) }

const spare: V3 = [0, 0, 0]
/** Pull on a star at `x` when the path is at step `i`. */
export function pullAt(path: Float32Array, i: number, x: V3, melt: number, out: V3) {
  out[0] = out[1] = out[2] = 0
  for (let g = 0; g < 2; g++) { for (let k = 0; k < 3; k++) spare[k] = x[k] - path[i * 6 + g * 3 + k]; pull(galaxies[g], spare, melt, out) }
}
