/**
 * Where the Sun is, how long the day lasts and what the clocks say.
 *
 * The Sun follows the low-precision solution in Meeus, Astronomical Algorithms,
 * chapter 25 (the one behind NOAA's solar calculator), good to about 0.01°. The
 * tilt of the axis is a parameter, so the same sums answer "and if it stood up?".
 * `model.test.ts` checks it against the full ephemeris in astronomy-engine.
 */
export const HOUR = 3_600_000, DAY = 24 * HOUR
const J2000 = Date.UTC(2000, 0, 1, 12)
const RAD = Math.PI / 180
export const AU_KM = 149_597_870.7
/** Degrees. It shrinks by about 0.013° a century, too little to matter here. */
export const TILT = 23.44
const wrap = (deg: number) => ((deg % 360) + 360) % 360
/** To −180…180. */
export const swing = (deg: number) => wrap(deg + 180) - 180

export type Sun = {
  /** Ecliptic longitude: 0 at the March equinox, 90 at the June solstice. */
  lon: number
  ra: number
  /** The latitude where the Sun stands overhead, and the longitude (east positive). */
  dec: number
  subLon: number
  km: number
  /** Greenwich sidereal angle. */
  gst: number
}
export function sunAt(epoch: number, tilt?: number): Sun {
  const d = (epoch - J2000) / DAY, T = d / 36525
  const M = (357.52911 + 35999.05029 * T - .0001537 * T * T) * RAD
  const L = 280.46646 + 36000.76983 * T + .0003032 * T * T
  const C = (1.914602 - .004817 * T - .000014 * T * T) * Math.sin(M) + (.019993 - .000101 * T) * Math.sin(2 * M) + .000289 * Math.sin(3 * M)
  const node = (125.04 - 1934.136 * T) * RAD
  const lon = wrap(L + C - .00569 - .00478 * Math.sin(node))
  const e = .016708634 - .000042037 * T
  const km = AU_KM * 1.000001018 * (1 - e * e) / (1 + e * Math.cos(M + C * RAD))
  const eps = (tilt ?? 23.4392911 - .0130042 * T + .00256 * Math.cos(node)) * RAD
  const ra = wrap(Math.atan2(Math.cos(eps) * Math.sin(lon * RAD), Math.cos(lon * RAD)) / RAD)
  const dec = Math.asin(Math.sin(eps) * Math.sin(lon * RAD)) / RAD
  const gst = wrap(280.46061837 + 360.98564736629 * d + .000387933 * T * T)
  return { lon, ra, dec, km, gst, subLon: swing(ra - gst) }
}

/** Height of the Sun and its bearing clockwise from north, in degrees, without refraction. */
export function lookAtSun(lat: number, lon: number, sun: Pick<Sun, 'dec' | 'subLon'>) {
  const p = lat * RAD, d = sun.dec * RAD, h = (lon - sun.subLon) * RAD
  const up = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h)
  const east = -Math.cos(d) * Math.sin(h), north = Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(h)
  return { alt: Math.asin(Math.max(-1, Math.min(1, up))) / RAD, az: wrap(Math.atan2(east, north) / RAD) }
}

/** The upper edge of the Sun touches the horizon when its centre is this far below; the air bends the light. */
export const EDGE = -.833
/** Hours of daylight at a latitude when the Sun stands over `dec`. */
export function dayHours(lat: number, dec: number, edge = EDGE): number {
  const p = Math.min(89.999, Math.max(-89.999, lat)) * RAD, d = dec * RAD
  const c = (Math.sin(edge * RAD) - Math.sin(p) * Math.sin(d)) / (Math.cos(p) * Math.cos(d))
  return c >= 1 ? 0 : c <= -1 ? 24 : 2 * Math.acos(c) / RAD / 15
}
export const noonHeight = (lat: number, dec: number) => 90 - Math.abs(lat - dec)

/**
 * Sunlight reaching the top of the air above one level square metre, averaged over
 * the day, in watts. Berger 1978; 1361 W/m² at one astronomical unit (Kopp & Lean 2011).
 */
export function sunlight(lat: number, dec: number, km: number): number {
  const p = lat * RAD, d = dec * RAD, t = -Math.tan(p) * Math.tan(d)
  const h = t >= 1 ? 0 : t <= -1 ? Math.PI : Math.acos(t)
  return Math.max(0, 1361 / Math.PI * (AU_KM / km) ** 2 * (h * Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.sin(h)))
}

/** The moment the Sun's longitude reaches `lon` in a given year. */
function whenAt(year: number, lon: number): number {
  let t = Date.UTC(year, 2, 20) + lon / 360 * 365.2422 * DAY
  for (let i = 0; i < 8; i++) t -= swing(sunAt(t).lon - lon) / 360 * 365.2422 * DAY
  return t
}
export type Season = 'mar' | 'jun' | 'sep' | 'dec'
export function seasons(year: number): Record<Season, number> {
  return { mar: whenAt(year, 0), jun: whenAt(year, 90), sep: whenAt(year, 180), dec: whenAt(year, 270) }
}
/** Nearest (early January) and farthest (early July) to the nearest day. The Moon's tug moves the true moment by up to two days. */
export function extremes(year: number): { near: number; far: number } {
  const search = (from: number, sign: number) => {
    let best = from, value = Infinity
    for (let t = from; t < from + 40 * DAY; t += DAY / 4) { const v = sign * sunAt(t).km; if (v < value) { value = v; best = t } }
    return best
  }
  return { near: search(Date.UTC(year - 1, 11, 16), 1), far: search(Date.UTC(year, 5, 15), -1) }
}

export type Zone = { zone?: string; lon: number }
const formats = new Map<string, Intl.DateTimeFormat>()
/** Hours ahead of UTC on that day, daylight saving included. Without a known zone it is read off the longitude. */
export function offsetAt(epoch: number, { zone, lon }: Zone): number {
  if (!zone) return Math.round(lon / 15)
  let format = formats.get(zone)
  if (!format) { format = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }); formats.set(zone, format) }
  const name = format.formatToParts(epoch).find(p => p.type === 'timeZoneName')?.value ?? ''
  const m = /GMT([+−-])(\d{1,2}):(\d{2})/.exec(name)
  return m ? (m[1] === '+' ? 1 : -1) * (Number(m[2]) + Number(m[3]) / 60) : 0
}
/** The wall clock there, readable with getUTC…(). */
export const wallClock = (epoch: number, place: Zone) => new Date(epoch + offsetAt(epoch, place) * HOUR)
export const twoDigits = (n: number) => String(n).padStart(2, '0')
export const clockText = (date: Date) => `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`
/** The start of the local day, as an epoch. */
export function localMidnight(epoch: number, place: Zone): number {
  const w = wallClock(epoch, place), start = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate())
  return start - offsetAt(start - offsetAt(epoch, place) * HOUR, place) * HOUR
}

/** Every different clock running at this moment, and every date it is somewhere people live. */
export function clocksNow(epoch: number): { clocks: number; dates: number } {
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  const offsets = new Set<number>()
  for (const zone of zones) if (!/^(Etc|Antarctica)\/|^UTC$/.test(zone)) offsets.add(offsetAt(epoch, { zone, lon: 0 }))
  for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) offsets.add(offsetAt(epoch, { zone, lon: 0 }))
  return { clocks: offsets.size, dates: new Set([...offsets].map(o => new Date(epoch + o * HOUR).getUTCDate())).size }
}

/** When the Sun crosses the place's own noon line on that local day. */
export function solarNoon(epoch: number, place: Zone): number {
  let t = localMidnight(epoch, place) + 12 * HOUR
  for (let i = 0; i < 4; i++) t += swing(sunAt(t).subLon - place.lon) / 15 * HOUR
  return t
}
/** Sunrise and sunset on that local day; null when the Sun does not cross the horizon. */
export function riseAndSet(epoch: number, place: Zone & { lat: number }): { rise: number | null; set: number | null; up: boolean } {
  const start = localMidnight(epoch, place), height = (t: number) => lookAtSun(place.lat, place.lon, sunAt(t)).alt - EDGE
  const cross = (a: number, b: number) => { const rising = height(b) > 0; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (height(m) > 0 === rising) b = m; else a = m } return b }
  let rise: number | null = null, set: number | null = null, before = height(start)
  for (let t = start; t < start + DAY; t += DAY / 144) {
    const after = height(t + DAY / 144)
    if (before <= 0 && after > 0) rise ??= cross(t, t + DAY / 144)
    if (before > 0 && after <= 0) set ??= cross(t, t + DAY / 144)
    before = after
  }
  return { rise, set, up: height(start + DAY / 2) > 0 }
}

/** The part of a local day with a clear shadow: from three quarters of an hour after sunrise to as long before sunset. Closer to the horizon the land is dark and the shadow runs out of the picture. */
export function daylight(start: number, place: Zone & { lat: number }): [from: number, to: number] {
  const key = `${start}/${place.lat}/${place.lon}`, known = light.get(key); if (known) return known
  const { rise, set } = riseAndSet(start + DAY / 2, place), out: [number, number] = rise !== null && set !== null && set > rise ? [rise + .75 * HOUR, set - .75 * HOUR] : [start, start + DAY]
  if (light.size > 60) light.clear(); light.set(key, out); return out
}
const light = new Map<string, [number, number]>()

/** How far the ground at a latitude is carried in one turn, on the real, slightly flattened Earth (WGS 84). */
export function carriedKm(lat: number): number {
  const p = lat * RAD, e2 = .00669438
  return 2 * Math.PI * 6378.137 * Math.cos(p) / Math.sqrt(1 - e2 * Math.sin(p) ** 2)
}

/** One year of sunlight for a place, starting on 1 January, `n` + 1 samples. */
export function yearOfSun(year: number, lat: number, tilt: number, n = 146): number[] {
  const start = Date.UTC(year, 0, 1), span = Date.UTC(year + 1, 0, 1) - start
  return Array.from({ length: n + 1 }, (_, i) => { const s = sunAt(start + span * i / n, tilt); return sunlight(lat, s.dec, s.km) })
}

/** The Sun at the same clock time on each day of the year: the figure of eight. */
export function figureEight(year: number, place: { lat: number; lon: number }, utcHour: number, every = 5) {
  const days = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY), out: { day: number; alt: number; az: number }[] = []
  for (let day = 0; day < days; day += every) out.push({ day, ...lookAtSun(place.lat, place.lon, sunAt(Date.UTC(year, 0, 1) + day * DAY + utcHour * HOUR)) })
  return out
}
