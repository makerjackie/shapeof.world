/** What happens when: the climb from the shore to the space station, a sudden brightening, the storm of May 2024. */
import { airAt, clamp, mix, smooth, survives, waits } from './air'

/** Stops of the climb: place on the slider, height in km, how far the eye has backed off toward the equator, gaze. */
const stops = [
  { at: 0, height: 0.003, back: 0, azimuth: 282, tilt: 19, fov: 72 },
  { at: 0.07, height: 0.25, back: 0, azimuth: 284, tilt: 10, fov: 72 },
  { at: 0.17, height: 3, back: 0, azimuth: 290, tilt: 0, fov: 72 },
  { at: 0.27, height: 10, back: 0, azimuth: 298, tilt: -5, fov: 72 },
  { at: 0.4, height: 45, back: 40, azimuth: 318, tilt: 3, fov: 70 },
  { at: 0.52, height: 92, back: 120, azimuth: 338, tilt: 5, fov: 66 },
  { at: 0.64, height: 130, back: 230, azimuth: 350, tilt: 0, fov: 62 },
  { at: 0.76, height: 220, back: 420, azimuth: 356, tilt: -6, fov: 60 },
  { at: 0.88, height: 320, back: 640, azimuth: 358, tilt: -11, fov: 58 },
  { at: 1, height: 420, back: 820, azimuth: 360, tilt: -14, fov: 58 },
] as const
export const climbSeconds = 46

export function climbAt(t: number) {
  const s = clamp(t); let i = 0; while (i < stops.length - 2 && stops[i + 1].at < s) i++
  const a = stops[i], b = stops[i + 1], raw = (s - a.at) / (b.at - a.at)
  // Smooth through the stops: the pace on both sides of a stop is the same.
  const slope = (j: number, get: (x: (typeof stops)[number]) => number) => { const p = stops[Math.max(0, j - 1)], q = stops[Math.min(stops.length - 1, j + 1)]; return (get(q) - get(p)) / (q.at - p.at) }
  const curve = (get: (x: (typeof stops)[number]) => number) => { const w = b.at - a.at, r2 = raw * raw, r3 = r2 * raw; return (2 * r3 - 3 * r2 + 1) * get(a) + (r3 - 2 * r2 + raw) * w * slope(i, get) + (3 * r2 - 2 * r3) * get(b) + (r3 - r2) * w * slope(i + 1, get) }
  const height = i < 5 ? Math.exp(mix(Math.log(a.height), Math.log(b.height), raw)) : mix(a.height, b.height, raw)
  return { height, back: Math.max(0, curve(x => x.back)), azimuth: curve(x => x.azimuth), tilt: curve(x => x.tilt), fov: curve(x => x.fov) }
}
/** Slider place for a height. */
export function climbTo(height: number) { let low = 0, high = 1; for (let i = 0; i < 40; i++) { const m = (low + high) / 2; if (climbAt(m).height < height) low = m; else high = m } return (low + high) / 2 }

export const levels = ['shore', 'plane', 'edge', 'green', 'red', 'station'] as const
export type Level = (typeof levels)[number]
export const levelFrom: Record<Level, number> = { shore: 0, plane: 4, edge: 70, green: 104, red: 200, station: 395 }
export const levelStop: Record<Level, number> = { shore: 0.003, plane: 10, edge: 95, green: 130, red: 250, station: 420 }
export const levelAt = (height: number): Level => [...levels].reverse().find(l => height >= levelFrom[l]) ?? 'shore'

/** How many times thinner the air is than at sea level. U.S. Standard Atmosphere 1976 up to 80 km, then the model in air.ts. */
const thin = [[0, 1], [5, 0.6012], [10, 0.3376], [20, 0.07258], [30, 0.01503], [40, 0.003262], [50, 8.383e-4], [60, 2.528e-4], [70, 6.761e-5], [80, 1.507e-5]] as const
export function thinner(height: number) {
  if (height >= 80) return 1.225e-3 / airAt(height).density
  let i = 0; while (i < thin.length - 2 && thin[i + 1][0] < height) i++
  const [a, x] = thin[i], [b, y] = thin[i + 1]; return 1 / Math.exp(mix(Math.log(x), Math.log(y), clamp((height - a) / (b - a))))
}
/** Seconds until something bumps into an oxygen atom that is waiting to shine red and takes the energy away. Null below 80 km. */
export function untilBump(height: number) { if (height < 80) return null; const { red } = survives(height); return waits.red * (red / Math.max(1e-12, 1 - red)) }

/** Seconds a sudden brightening lasts here; real ones take ten minutes to an hour. */
export const burstSeconds = 26
export function burstAt(t: number) {
  if (t < 0 || t > burstSeconds) return { power: 0, wild: 0, pace: 1, part: null }
  const up = smooth(0, 3.2, t), down = 1 - smooth(13, burstSeconds, t)
  return { power: up * down, wild: smooth(0.5, 5, t) * (1 - smooth(16, burstSeconds, t)), pace: 1 + 2.2 * up * (1 - smooth(12, 22, t)), part: t < 5 ? 'start' : t < 16 ? 'dance' : 'fade' } as const
}

/** Kp every three hours from 10 May 2024, 09:00 UT. GFZ Helmholtz Centre for Geosciences, CC BY 4.0. */
const stormKp = [2, 3.667, 7.667, 8.667, 8.667, 9, 8.333, 8.333, 9, 8.667, 8.333, 7.667, 7.667, 6.333, 7]
export const storm = { from: Date.UTC(2024, 4, 10, 9), to: Date.UTC(2024, 4, 12, 3), seconds: 44, /** The shock reached the Earth. */ hit: Date.UTC(2024, 4, 10, 17, 5), /** The field at the ground was weakest: Dst −412 nT. */ deepest: Date.UTC(2024, 4, 11, 2) }
export const stormTime = (at: number) => mix(storm.from, storm.to, clamp(at))
export function stormKpAt(time: number) {
  const x = (time - storm.from) / 10800000 - 0.5, i = Math.floor(x), f = x - i, pick = (j: number) => stormKp[Math.min(stormKp.length - 1, Math.max(0, j))]
  // The jump at 17:05 was sudden.
  if (time < storm.hit) return mix(2, 3.3, clamp((time - storm.from) / 2.4e7))
  return mix(Math.max(pick(i), time - storm.hit < 5400000 ? 7.2 : 0), pick(i + 1), f * f * (3 - 2 * f))
}

/** Speed of an electron in kilometres per second, for an energy in keV. */
export function electronSpeed(energy: number) { const g = 1 + energy / 510.999; return 299792.458 * Math.sqrt(1 - 1 / (g * g)) }
