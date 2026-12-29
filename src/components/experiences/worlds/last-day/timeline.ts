import { arrivals, CRATER_SECONDS, spread, unspread, type PlaceId } from './model'

/** [slider position, value]: more slider for the parts where more happens. */
export type Track = readonly (readonly [number, number])[]
export function along(track: Track, u: number) {
  let i = 1
  while (i < track.length - 1 && track[i][0] < u) i++
  const [a, x] = track[i - 1], [b, y] = track[i]
  return x + (y - x) * Math.min(1, Math.max(0, (u - a) / (b - a || 1)))
}
export function whereIs(track: Track, value: number) {
  let i = 1
  while (i < track.length - 1 && track[i][1] < value) i++
  const [a, x] = track[i - 1], [b, y] = track[i]
  return a + (b - a) * Math.min(1, Math.max(0, (value - x) / (y - x || 1)))
}
/** Seconds before and after the impact. */
export const FALL: Track = [[0, -60], [.14, -9], [.36, 0], [.44, 2.5], [.64, 14], [.9, 60], [1, 75]]
export const FALL_SECONDS = 27
export const HOLE: Track = [[0, 0], [.24, 60], [.6, 205], [.8, 330], [1, CRATER_SECONDS]]
export const HOLE_SECONDS = 21
export const LAYERS = ['rock', 'stones', 'sea'] as const
export type LayerId = (typeof LAYERS)[number]
/** Minutes shown by each layer of the globe. */
export const SPAN: Record<LayerId, number> = { rock: 87, stones: 150, sea: 48 * 60 }
export const SPAN_SECONDS = 17
export const YEARS = 30
export const YEAR_SECONDS = 24
export const yearsAt = (u: number) => spread(u, YEARS, 2)
export const yearsTo = (years: number) => unspread(years, YEARS, 2)

/** For one place: the clock runs through the empty stretches and slows down when something arrives. */
export function dayTrack(place: PlaceId): Track {
  const list = arrivals(place), points: [number, number][] = [[0, -.4]]
  list.forEach(({ at, id }, i) => {
    const next = list[i + 1]?.at ?? Infinity, u = (i + .55) / list.length
    // The river takes seven minutes to rise: watch that first, then let the next hour go by.
    if (id === 'surge') points.push([u, at], [u + .5 / list.length, at + 7.5])
    const stay = Math.min(id === 'surge' ? 32 : id === 'tsunami' ? 26 : id === 'stones' ? 16 : id === 'boom' ? 6 : id === 'dark' ? 45 : 1.4, (next - at) * .62)
    if (id !== 'surge') points.push([u, Math.max(points[points.length - 1][1] + .01, at)])
    points.push([u + (id === 'surge' ? .78 : .62) / list.length, at + Math.max(.02, stay)])
  })
  const end = points[points.length - 1]
  return points.map(([u, m]) => [Math.min(1, u / end[0]), m] as const)
}
export const DAY_SECONDS_EACH = 6.5
