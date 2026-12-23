/** Distances and dates. No drawing here. */
import { BODIES, ORBITS, PLANET_IDS, type PlanetId } from './bodies'
import { orbitalPosition } from './orbital-model'
import { AU_KM } from './scale-model'

export type Vec = readonly [number, number, number]
const DAY = 86400000
export const J2000 = Date.UTC(2000, 0, 1, 12)
export const daysSince2000 = (time: number) => (time - J2000) / DAY
export const dateOf = (days: number) => new Date(J2000 + days * DAY)

export const gap = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const placeOf = (id: PlanetId, days: number): Vec => orbitalPosition(ORBITS[id], days)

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
export const rowRoom = EARTH_MOON_KM - BODIES.earth.km - BODIES.moon.km
/** Centre of each planet, in km from the centre of the Earth, with the spare room shared out. */
export function rowPlaces(): Record<PlanetId, number> {
  const widths = ROW.map(rowWidth), spare = (rowRoom - widths.reduce((a, b) => a + b, 0)) / (ROW.length + 1)
  const places = { earth: 0 } as Record<PlanetId, number>
  let at = BODIES.earth.km
  ROW.forEach((id, i) => { at += spare; places[id] = at + widths[i] / 2; at += widths[i] })
  return places
}

/** How long to watch from each planet, in years: long enough for its neighbours to come round several times. */
export const CENTRES = { earth: 8, mars: 15, jupiter: 60, neptune: 500 } as const
export type Centre = keyof typeof CENTRES
export const SAMPLES = 2880

export type Watch = {
  centre: Centre
  others: readonly PlanetId[]
  /** Running mean distance in AU after each sample, one row per neighbour. */
  mean: Float32Array[]
  /** Which neighbour is nearest at each sample. */
  nearest: Uint8Array
  /** Days on which each neighbour was nearest, counted up to each sample. */
  count: Uint16Array[]
}
/** Who is near? Counted from the orbits, not looked up. */
export function watch(centre: Centre, start: number): Watch {
  const others = PLANET_IDS.filter(id => id !== centre), step = CENTRES[centre] * 365.25 / SAMPLES
  const mean = others.map(() => new Float32Array(SAMPLES + 1)), count = others.map(() => new Uint16Array(SAMPLES + 1)), sum = others.map(() => 0)
  const nearest = new Uint8Array(SAMPLES + 1)
  for (let i = 0; i <= SAMPLES; i++) {
    const day = start + i * step, home = placeOf(centre, day)
    let best = 0, least = Infinity
    others.forEach((id, k) => {
      const d = gap(home, placeOf(id, day)); sum[k] += d; mean[k][i] = sum[k] / (i + 1)
      if (d < least) { least = d; best = k }
    })
    nearest[i] = best
    count.forEach((c, k) => { c[i] = (i ? c[i - 1] : 0) + (k === best ? 1 : 0) })
  }
  return { centre, others, mean, nearest, count }
}
export type Neighbour = { id: PlanetId; mean: number; share: number }
/** The neighbours after a share of the time, nearest on average first. */
export function ranking(w: Watch, at: number): Neighbour[] {
  const i = Math.round(Math.min(1, Math.max(0, at)) * SAMPLES)
  return w.others.map((id, k) => ({ id, mean: w.mean[k][i], share: w.count[k][i] / (i + 1) })).sort((a, b) => a.mean - b.mean)
}
