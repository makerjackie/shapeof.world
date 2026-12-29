/**
 * Numbers behind the last day: when each thing arrives, how the crater moves, how dark and cold it gets.
 * Every value taken from a paper names it; what is only fitted between published points says so. See SOURCE.md.
 */
export const EARTH_KM = 6371
const GM = 398600.4 // km³/s²

/** 14 km at 20 km/s makes a crater this size; 17 km at 12 km/s does too (Collins 2020; Johnson 2022). */
export const ROCK = { diameter: 14, speed: 20, angle: 60, air: 100 }
/** Seconds from the top of the air to the sea. */
export const AIR_SECONDS = ROCK.air / Math.sin(ROCK.angle * Math.PI / 180) / ROCK.speed

export type Spot = { lat: number; lon: number }
/** Positions 66 million years ago, PALEOMAP plate model (GPlates Web Service). */
export const CRATER: Spot = { lat: 25.39, lon: -71.08 }
export const PLACE_IDS = ['gulf', 'tanis', 'europe', 'india'] as const
export type PlaceId = (typeof PLACE_IDS)[number]
export const PLACES: Record<PlaceId, Spot> = {
  gulf: { lat: 33.9, lon: -75.9 }, tanis: { lat: 51.91, lon: -78.61 }, europe: { lat: 35.2, lon: 0.07 }, india: { lat: -23.5, lon: 56.74 },
}
/** The hour of day is unknown. The picture assumes late afternoon at the crater, on a day in northern spring. */
export const SUN: Spot = { lat: 14, lon: -153 }

const rad = Math.PI / 180
export type V3 = [number, number, number]
/** Unit vector, y through the north pole. */
export const toVector = ({ lat, lon }: Spot): V3 => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), -Math.cos(lat * rad) * Math.sin(lon * rad)]
export function degreesBetween(a: Spot, b: Spot) {
  const p = toVector(a), q = toVector(b)
  return Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) / rad
}
export const kmBetween = (a: Spot, b: Spot) => degreesBetween(a, b) * rad * EARTH_KM

const lerpTable = (table: readonly (readonly [number, number])[], x: number) => {
  let i = 1
  while (i < table.length - 1 && table[i][0] < x) i++
  const [a, va] = table[i - 1], [b, vb] = table[i]
  return va + (vb - va) * Math.min(1, Math.max(0, (x - a) / (b - a)))
}
/** Minutes to first P and S motion by distance in degrees, from scripts/last-day/seismic-times.py (iasp91, surface source).
 * Far away the wave has gone round or through the core: Pdiff then PKIKP, SKS then SKIKS. */
const P_TABLE = [[0, 0], [5, 1.27], [10, 2.41], [15, 3.55], [20, 4.57], [25, 5.42], [30, 6.17], [40, 7.6], [50, 8.93], [60, 10.14], [70, 11.22], [80, 12.19], [90, 13.02], [100, 13.78], [118, 15.11], [120, 18.87], [130, 19.19], [140, 19.5], [150, 19.78], [160, 20.01], [180, 20.2]] as const
const S_TABLE = [[0, 0], [5, 2.27], [10, 4.32], [15, 6.36], [20, 8.35], [25, 9.86], [30, 11.17], [40, 13.73], [50, 16.14], [60, 18.38], [70, 20.43], [80, 22.28], [90, 23.55], [100, 24.45], [110, 25.2], [120, 25.83], [130, 26.36], [140, 26.69], [150, 26.93], [180, 27.27]] as const
/** The slow, strong wave along the surface: 3,050 km in 13 minutes (DePalma 2019). Elsewhere the same speed is an estimate. */
export const SURFACE_WAVE_KM_S = 3050 / (13 * 60)
export const seismic = (degrees: number) => ({ p: lerpTable(P_TABLE, degrees), s: lerpTable(S_TABLE, degrees), surface: degrees * rad * EARTH_KM / SURFACE_WAVE_KM_S / 60 })
/** The other way round: how far each wave has come after some minutes. */
export function seismicReach(minutes: number) {
  const back = (t: typeof P_TABLE | typeof S_TABLE) => lerpTable(t.map(([d, m]) => [m, d] as const), minutes)
  return { p: back(P_TABLE), s: back(S_TABLE), surface: Math.min(180, minutes * 60 * SURFACE_WAVE_KM_S / EARTH_KM / rad) }
}

/** Minutes in flight for a grain thrown out at `launch` degrees and landing `degrees` away: half an ellipse round a still Earth. */
export function flightMinutes(degrees: number, launch: number) {
  const s = Math.sin(launch * rad), c = Math.cos(launch * rad), t = Math.tan(degrees * rad / 2)
  const q = t / (s * c + t * c * c)
  if (q >= 1.999) return Infinity
  const a = EARTH_KM / (2 - q), e = Math.sqrt(Math.max(1e-9, 1 - q * c * c * (2 - q)))
  const E = Math.acos(Math.min(1, Math.max(-1, (q - 1) / e)))
  return 2 * (Math.PI - E + e * Math.sin(E)) * Math.sqrt(a ** 3 / GM) / 60
}
/** First grains: launched low, at 30° (the 30–60° range is DePalma 2019's). */
export const firstGrains = (degrees: number) => flightMinutes(Math.min(degrees, 174), 30)
/** At Tanis the first grains reach the top of the air after 13 minutes; most were thrown at 45–50° and begin to fall about 15 minutes after the impact (DePalma 2019). */
export const TANIS_BEADS = 15
/** The pressure wave in the air at about 315 m/s, measured after the 2022 Hunga eruption (Matoza 2022). For the impact it is an estimate. */
export const airWave = (km: number) => km / 0.315 / 60

/** First arrival over the 66 Ma sea floor at √(g·depth), from scripts/last-day/build-paleo.py, minutes. */
export const TSUNAMI: Partial<Record<PlaceId, number>> = { gulf: 138, europe: 823, india: 1607 }

export type EventId = 'flash' | 'p' | 's' | 'surface' | 'stones' | 'surge' | 'boom' | 'tsunami' | 'dark'
/** Arrivals worked out with a speed borrowed from another place or event. */
export const isEstimate = (place: PlaceId, id: EventId) => id === 'boom' || id === 'surface' && place !== 'tanis'
export type Arrival = { id: EventId; at: number }
/** What reaches a place, in order, in minutes after the impact. */
export function arrivals(place: PlaceId): Arrival[] {
  const km = kmBetween(PLACES[place], CRATER), degrees = degreesBetween(PLACES[place], CRATER), wave = seismic(degrees), sea = TSUNAMI[place]
  const list: Arrival[] = [{ id: 'p', at: wave.p }, { id: 's', at: wave.s }, { id: 'surface', at: wave.surface }, { id: 'stones', at: place === 'tanis' ? TANIS_BEADS : firstGrains(degrees) }, { id: 'boom', at: airWave(km) }]
  if (place === 'gulf') list.push({ id: 'flash', at: 0 })
  if (place === 'tanis') list.push({ id: 'surge', at: wave.surface + 7 })
  // The place in India lies some 200 km inland, beyond the wave's reach.
  if (sea && place !== 'india') list.push({ id: 'tsunami', at: sea })
  list.sort((a, b) => a.at - b.at)
  // The first daylight hours after everything else, when the sun should be up.
  let dark = Math.max(list[list.length - 1].at + 60, 20 * 60)
  while (sunAt(place, dark)[1] < .42) dark += 15
  return [...list, { id: 'dark', at: dark }]
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a || 1)); return t * t * (3 - 2 * t) }
const pulse = (t: number, start: number, rise: number, fall: number) => t < start ? 0 : (1 - Math.exp(-(t - start) / rise)) * Math.exp(-Math.max(0, t - start - rise * 2) / fall)

/** What the visitor sees standing there, 0 to 1 each, except the water in metres. */
export type Weather = { shake: number; stones: number; heat: number; dark: number; glow: number; wind: number; water: number }
export function weather(place: PlaceId, minutes: number): Weather {
  const at = Object.fromEntries(arrivals(place).map(a => [a.id, a.at])) as Record<EventId, number>
  const strong = { gulf: 1, tanis: .75, europe: .45, india: .4 }[place]
  const shake = strong * Math.max(.28 * pulse(minutes, at.p, .15, 1.2), .5 * pulse(minutes, at.s, .2, 2), pulse(minutes, at.surface, .4, 6))
  // At Tanis the high air starts to glow with the first grains, before most of them come down.
  const high = place === 'tanis' ? firstGrains(degreesBetween(PLACES.tanis, CRATER)) : at.stones
  const stones = pulse(minutes, high, place === 'tanis' ? 2.4 : 4, 45), heat = place === 'tanis' ? pulse(minutes, high, 3, 26) : pulse(minutes, at.stones + 1.5, 6, 26)
  let water = 0
  // Two pushes, each lasting tens of minutes, at least 10 m up the river bank (DePalma 2019).
  if (place === 'tanis') { const u = minutes - at.surge; if (u > 0) water = 10.5 * smooth(0, 7, u) * (1 - .72 * smooth(16, 26, u) + .62 * smooth(27, 36, u) - .9 * smooth(46, 80, u)) }
  if (place === 'gulf' || place === 'europe') {
    const top = place === 'gulf' ? 100 : 11, u = minutes - at.tsunami, slow = place === 'gulf' ? 1 : 1.4
    water = -Math.min(5, top * .16) * smooth(-14, -4, u) * (1 - smooth(-2, 0, u)) + top * smooth(-1, 7 * slow, u) * (1 - .93 * smooth(16, 60, u))
  }
  return { shake, stones, heat, water, wind: strong * pulse(minutes, at.boom, 1, 12), glow: place === 'gulf' ? smooth(0, .4, minutes) * (1 - .8 * smooth(4, 40, minutes)) : 0, dark: smooth(at.stones + 20, at.stones + 60 * 9, minutes) }
}

/** How the triceratops at Tanis holds itself: angles in radians, `lean` a share of its length, `lid` 0 open to 1 shut. Nobody knows how they reacted; this is imagined. */
export type Mood = { calm: number; lift: number; turn: number; roll: number; jaw: number; lid: number; gaze: number; lean: number }
const MOODS = (() => {
  const at = Object.fromEntries(arrivals('tanis').map(a => [a.id, a.at])) as Record<EventId, number>
  const row = (calm: number, lift: number, turn: number, roll: number, jaw: number, lid: number, gaze: number, lean: number): Mood => ({ calm, lift, turn, roll, jaw, lid, gaze, lean })
  const feeding = row(1, -.13, .05, 0, .02, .24, .06, -.02), alert = row(0, .13, -.06, 0, 0, 0, .12, .02), recoil = row(0, .05, .15, .05, .07, 0, .22, .10), braced = row(0, -.05, .04, -.07, .16, .06, .05, .13)
  const upward = row(0, .24, .10, .04, .13, 0, .10, .06), ducked = row(0, -.27, -.05, .05, 0, .80, 0, .12), fleeing = row(0, .27, -.16, 0, .18, 0, .20, .08)
  return [[-9, feeding], [at.p, feeding], [at.p + .15, alert], [at.s, alert], [at.s + .2, recoil], [at.surface, recoil], [at.surface + .2, braced], [at.stones - .7, braced], [at.stones, upward], [at.stones + .9, upward], [at.stones + 2, ducked], [at.surge, ducked], [at.surge + .5, fleeing]] as const
})()
export function mood(minutes: number): Mood {
  let i = 1; while (i < MOODS.length - 1 && MOODS[i][0] < minutes) i++
  const [from, a] = MOODS[i - 1], [to, b] = MOODS[i], t = smooth(from, to, minutes), out = { ...a }
  for (const k of Object.keys(out) as (keyof Mood)[]) out[k] = a[k] + (b[k] - a[k]) * t
  return out
}
/** How far the flood has carried it, 0 to 1, by minutes since the water began to rise. */
export const drift = (minutes: number) => smooth(1.9, 8.5, minutes) ** 1.5

/** After the last day. Light for plants: gone within two weeks, back from day 620, normal after about four years (Senel 2023). Curves between are fitted. */
export const DARK_DAYS = 620
export const lightForPlants = (years: number) => clamp(1 - smooth(0, 14 / 365, years) + smooth(DARK_DAYS / 365 - .12, 4.2, years))
/** Cooling of the yearly global mean, °C: dust alone up to 15 (Senel 2023); sulfur 26, below freezing for 3 years, more than 30 years to recover (Brugger 2017). */
export const cooling = (years: number) => {
  const shape = (peak: number, recover: number) => smooth(0, 1.4, years) * Math.exp(-((Math.max(0, years - peak) / recover) ** .9))
  return { dust: 15 * shape(2, 5), sulfur: 26.8 * shape(2.6, 7) }
}
/** Global mean before the impact in Brugger 2017's standard run. */
export const MEAN_BEFORE = 22

/** Slider position 0–1 to seconds, minutes or years, with more room where more happens. */
export const spread = (u: number, max: number, power = 3) => max * clamp(u) ** power
export const unspread = (t: number, max: number, power = 3) => clamp(t / max) ** (1 / power)

// --- The crater -------------------------------------------------------------
/**
 * Height of the ground (km) by distance from the middle, at moments after the impact. Drawn after the simulations in
 * Morgan 2016 and Collins 2020 (depth: Christeson 2009): a hole about 30 km deep and 100 km across in the first minute, a floor that
 * rebounds higher than Everest, and a wide, nearly flat basin with a ring of hills after ten. Heights between are fitted.
 */
export const CRATER_R = [0, 9, 18, 28, 38, 48, 56, 70, 88, 110, 145] as const
const FRAMES: readonly [number, readonly number[]][] = [
  [60, [-30, -29.2, -26, -19.5, -10.5, 1.5, 4.2, 1.9, .6, .15, 0]],
  [100, [-20, -21, -21.5, -18.5, -11.5, -3, .8, 1.1, .4, .12, 0]],
  [140, [-1.5, -5, -11, -14, -11.8, -6.4, -2.4, -.1, .25, .1, 0]],
  [180, [11.5, 6.8, -1.2, -7.4, -8.2, -5.8, -3.4, -1.1, 0, .1, 0]],
  [205, [14.6, 9.6, 2, -4.6, -6.4, -5, -3.2, -1.4, -.2, .1, 0]],
  [250, [7.6, 6.9, 4.4, .6, -2.8, -3.6, -2.8, -1.6, -.5, .1, 0]],
  [310, [-.4, .7, 2, 2.4, 1, -1.4, -2, -1.5, -.7, .1, 0]],
  [390, [-1.7, -1.4, -.6, .5, 1, -.4, -1.4, -1.2, -.7, .1, 0]],
  [600, [-1.4, -1.35, -1, -.3, .55, -.6, -1.2, -1.1, -.6, .08, 0]],
]
export const CRATER_SECONDS = 600
function alongRadius(values: readonly number[], r: number) {
  let i = 0
  while (i < CRATER_R.length - 2 && CRATER_R[i + 1] < r) i++
  const x0 = CRATER_R[i], x1 = CRATER_R[i + 1], h = x1 - x0, t = clamp((r - x0) / h)
  const slope = (k: number) => k <= 0 || k >= values.length - 1 ? 0 : (values[k + 1] - values[k - 1]) / (CRATER_R[k + 1] - CRATER_R[k - 1])
  const t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * values[i] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * values[i + 1] + (t3 - t2) * h * slope(i + 1)
}
export function ground(r: number, seconds: number): number {
  if (seconds <= 0) return 0
  // Opening: the same bowl, growing as time to the power 0.4.
  if (seconds < 60) { const k = (seconds / 60) ** .4; return alongRadius(FRAMES[0][1], r / k) * k }
  let i = 0
  while (i < FRAMES.length - 2 && FRAMES[i + 1][0] < seconds) i++
  const at = (k: number) => alongRadius(FRAMES[Math.min(FRAMES.length - 1, Math.max(0, k))][1], r), time = (k: number) => FRAMES[Math.min(FRAMES.length - 1, Math.max(0, k))][0]
  const h = time(i + 1) - time(i), t = clamp((seconds - time(i)) / h), t2 = t * t, t3 = t2 * t
  const slope = (k: number) => k <= 0 || k >= FRAMES.length - 1 ? 0 : (at(k + 1) - at(k - 1)) / (time(k + 1) - time(k - 1))
  return (2 * t3 - 3 * t2 + 1) * at(i) + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * at(i + 1) + (t3 - t2) * h * slope(i + 1)
}
/** Layers under the ground at one distance: melt thickness, rock lying on the sediments, the sediments, and the base of the crust. */
export function layers(r: number, seconds: number) {
  const open = seconds < 60 ? Math.max(.001, (Math.max(0, seconds) / 60) ** .4) : 1, late = smooth(200, 420, seconds)
  const edge = seconds < 60 ? 47 * open : 47 - 11 * smooth(60, 330, seconds)
  const sediment = 3 * smooth(edge - 2, edge + 7, r), cover = 2.4 * late * smooth(33, 39, r) * (1 - smooth(47, 58, r))
  const melt = seconds <= 0 ? 0 : (1 - late) * 1.5 * smooth(edge * .97, edge * .5, r) + late * 2.9 * smooth(37, 27, r)
  const moho = -33 - 6.5 * open * Math.exp(-((r / 34) ** 2)) * (seconds < 60 ? 1 : 1 - 1.24 * smooth(60, 240, seconds)) * (seconds <= 0 ? 0 : 1)
  return { sediment, cover, melt, moho }
}
/** Radius (km) of the edge of the hole while it opens. */
export const holeRadius = (seconds: number) => 50 * clamp(seconds / 60) ** .4

/** Where the sun stands at a place some minutes after the impact: unit vector, x east, y up, z south. */
export function sunAt(place: PlaceId, minutes: number): V3 {
  return fromPlace(PLACES[place], toVector({ lat: SUN.lat, lon: SUN.lon - minutes / 4 }))
}
/** A direction in the planet's frame, as seen by someone standing at a place. */
export function fromPlace({ lat, lon }: Spot, v: V3): V3 {
  const up = toVector({ lat, lon }), east: V3 = [-Math.sin(lon * rad), 0, -Math.cos(lon * rad)], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const north: V3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]]
  return [dot(v, east), dot(v, up), -dot(v, north)]
}
/** Compass bearing (radians, 0 north, clockwise) from a place to the crater. */
export function bearingToCrater(place: PlaceId) { const v = fromPlace(PLACES[place], toVector(CRATER)); return Math.atan2(v[0], -v[2]) }
