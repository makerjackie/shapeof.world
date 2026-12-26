/** Distances and dates. No drawing here. */
import { BODIES, PLANET_IDS, type PlanetId } from './bodies'
import { elementsAt, longSpan } from './elements'
import { orbitalPosition } from './orbital-model'
import { AU_KM } from './scale-model'

export type Vec = readonly [number, number, number]
const DAY = 86400000
export const J2000 = Date.UTC(2000, 0, 1, 12)
export const daysSince2000 = (time: number) => (time - J2000) / DAY
export const dateOf = (days: number) => new Date(J2000 + days * DAY)

export const gap = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const placeOf = (id: PlanetId, days: number, long?: boolean): Vec => orbitalPosition(elementsAt(id, days, long), 0)

/** Scene unit in the portrait, the tour and the true-distance mode: one Earth radius. */
export const UNIT_KM = BODIES.earth.km
export const AU = AU_KM / UNIT_KM
export const LIGHT = 299792.458 / UNIT_KM

/**
 * The seven other planets in the space between the Earth and the Moon. Each
 * stands upright, except Saturn: its axis lies along the row, so its rings face
 * its neighbours and take no room.
 */
export const ROW: readonly PlanetId[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
export const EARTH_MOON_KM = 384400
export const rowWidth = (id: PlanetId) => 2 * BODIES[id].km * (id === 'saturn' ? 1 - BODIES.saturn.flat : 1)
// Typical distances, not the extrema of any particular lunation. NASA: Supermoons.
export const PERIGEE = 363300, APOGEE = 405500
export const moonDistance = (fraction: number) => PERIGEE + (APOGEE - PERIGEE) * fraction
export const rowRoom = EARTH_MOON_KM - BODIES.earth.km - BODIES.moon.km
export const rowLength = ROW.reduce((sum, id) => sum + rowWidth(id), 0)
export const spareRoom = (distance: number) => distance - BODIES.earth.km - BODIES.moon.km - rowLength
/** Centre of each planet, in km from the centre of the Earth, with the spare room shared out. */
export function rowPlaces(distance = EARTH_MOON_KM): Record<PlanetId, number> {
  const widths = ROW.map(rowWidth), spare = Math.max(0, spareRoom(distance)) / (ROW.length + 1)
  const places = { earth: 0 } as Record<PlanetId, number>
  let at = BODIES.earth.km
  ROW.forEach((id, i) => { at += spare; places[id] = at + widths[i] / 2; at += widths[i] })
  return places
}

/** How long to watch from each planet, in years: long enough for its neighbours to come round several times. */
export const CENTRES = { earth: 8, mars: 15, jupiter: 60, neptune: 500 } as const
export type Centre = keyof typeof CENTRES
/** Equally spaced geometric samples, both endpoints included. Longer runs thin out the sampling. */
export const CADENCE = { earth: 1, mars: 1, jupiter: 5, neptune: 15 } as const
export const samplesFor = (centre: Centre) => Math.round(CENTRES[centre] * 365.25 / CADENCE[centre])
export const spanFor = (centre: Centre) => samplesFor(centre) * CADENCE[centre]
export const sampleAt = (centre: Centre, at: number) => Math.round(Math.min(1, Math.max(0, at)) * samplesFor(centre))
export const dayAt = (centre: Centre, start: number, at: number) => start + sampleAt(centre, at) * CADENCE[centre]

export type Watch = ReturnType<typeof watch>
/**
 * Build the running measurements incrementally. A 500-year run needs nearly
 * 100,000 Kepler solves. Starting it should only cost its first eight solves.
 * Backtracking and switching metrics then reuse the measured prefix.
 */
export function watch(centre: Centre, start: number) {
  const others = PLANET_IDS.filter(id => id !== centre)
  const n = samplesFor(centre) + 1, step = CADENCE[centre], long = longSpan(start, spanFor(centre))
  const floats = () => others.map(() => new Float32Array(n))
  const mean = floats(), distance = floats(), closestAt = others.map(() => new Uint16Array(n))
  const count = others.map(() => new Uint16Array(n)), sum = others.map(() => 0)
  const nearest = new Uint8Array(n)
  let measured = 0
  function measure(at: number) {
    const index = sampleAt(centre, at)
    for (; measured <= index; measured++) {
      const i = measured
      const day = start + i * step, home = placeOf(centre, day, long)
      let best = 0, least = Infinity
      for (let k = 0; k < others.length; k++) {
        const d = gap(home, placeOf(others[k], day, long))
        sum[k] += d; mean[k][i] = sum[k] / (i + 1); distance[k][i] = d
        const prev = i ? closestAt[k][i - 1] : 0
        closestAt[k][i] = d < distance[k][prev] ? i : prev
        if (d < least) { least = d; best = k }
      }
      nearest[i] = best
      for (let k = 0; k < count.length; k++) count[k][i] = (i ? count[k][i - 1] : 0) + (k === best ? 1 : 0)
    }
    return index
  }
  return {
    centre, start, samples: n,
    current(at: number) {
      const i = measure(at), k = nearest[i]
      return { id: others[k], distance: distance[k][i], index: i }
    },
    rows(at: number): Neighbour[] {
      const i = measure(at)
      return others.map((id, k) => ({
        id, mean: mean[k][i], share: count[k][i] / (i + 1), count: count[k][i],
        closest: distance[k][closestAt[k][i]], closestAt: closestAt[k][i], distance: distance[k][i],
      }))
    },
  }
}
export const METRICS = ['mean', 'closest', 'share'] as const
export type Metric = typeof METRICS[number]
export type Neighbour = { id: PlanetId; mean: number; share: number; closest: number; closestAt: number; distance: number; count: number }
export function ranking(w: Watch, at: number, metric: Metric = 'mean'): Neighbour[] {
  return w.rows(at).sort((a, b) => metric === 'share' ? b.share - a.share || a.mean - b.mean : a[metric] - b[metric])
}
