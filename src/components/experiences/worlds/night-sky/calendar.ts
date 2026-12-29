import { Body } from 'astronomy-engine'
import { bodyAt, clamp, lunarLight, RAD, skyAt, sunRadius } from './model'

export const MIN_YEAR = -2999,
  MAX_YEAR = 5000 // astronomical year 0 is 1 BCE
export const DAY = 86_400_000,
  MINUTE = 60_000
export type Site = { lat: number; lon: number; zone: string; zh: string; en: string }
export type Civil = { year: number; month: number; day: number }
export function dayNumber({ year, month, day }: Civil) {
  const d = new Date(0)
  d.setUTCFullYear(year, month - 1, day)
  return d.getTime() / DAY
}
export function civil(day: number): Civil {
  const d = new Date(day * DAY)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}
export const lastDay = (year: number, month: number) => civil(dayNumber({ year, month: month + 1, day: 0 })).day
export const historical = (year: number) => (year > 0 ? year : 1 - year)

const formats = new Map<string, Intl.DateTimeFormat>()
function format(zone: string) {
  if (!formats.has(zone))
    formats.set(zone, new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' }))
  return formats.get(zone)!
}
export function validZone(name: string) {
  if (name.length > 50 || !/^[A-Za-z_+\d/-]+$/.test(name)) return ''
  try {
    format(name)
    return name
  } catch {
    return ''
  }
}

export function offsetAt(site: Site, ms: number) {
  if (!site.zone) return clamp(Math.round(site.lon / 15), -12, 12) * 60
  // Avoid extrapolating present-day DST rules for thousands of years.
  const year = new Date(ms).getUTCFullYear()
  const zone = format(site.zone)
  const minutes = (t: number) => {
    const gmt = zone.formatToParts(t).find(p => p.type === 'timeZoneName')?.value
    const m = gmt?.match(/^GMT([+-])(\d+):(\d+)/)
    return m ? (m[1] === '+' ? 1 : -1) * (60 * +m[2] + +m[3]) : 0
  }
  if (year < 1900 || year > 2100) return Math.min(minutes(Date.UTC(2026, 0, 1)), minutes(Date.UTC(2026, 6, 1)))
  return minutes(ms)
}

export function local(site: Site, ms: number) {
  const t = ms + MINUTE * offsetAt(site, ms)
  const day = Math.floor(t / DAY)
  return { day, minute: (t - day * DAY) / MINUTE }
}
export function instant(site: Site, day: number, minute = 0) {
  const wall = day * DAY + minute * MINUTE
  // Prefer the earlier occurrence on repeated hours. For a nonexistent
  // clock reading use the same minute just beyond the spring gap.
  const early = wall - offsetAt(site, wall - 15 * 3600000) * MINUTE
  const late = wall - offsetAt(site, wall + 15 * 3600000) * MINUTE
  if (early === late || early + offsetAt(site, early) * MINUTE === wall) return early
  return late + offsetAt(site, late) * MINUTE === wall ? late : early
}
const first = dayNumber({ year: MIN_YEAR, month: 1, day: 1 })
const after = dayNumber({ year: MAX_YEAR + 1, month: 1, day: 1 })
export function bounds(site: Site) {
  return { min: instant(site, first), max: instant(site, after) - 1 }
}
export function hhmm(minute: number) {
  const m = ((Math.floor(minute) % 1440) + 1440) % 1440
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
}
export function calendarLabel(day: number, english: boolean, short = false) {
  const { year, month, day: d } = civil(day)
  const annual = short ? '' : historical(year)
  const m = new Date(Date.UTC(2000, month - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  return english
    ? m + ' ' + d + (short ? '' : ', ' + annual + (year > 0 ? '' : ' BCE'))
    : (short ? '' : (year > 0 ? '' : '公元前') + annual + '年') + month + '月' + d + '日'
}

// prettier-ignore
const stops = [
  [-18,10,13,27], [-12,30,32,66], [-7,103,80,120], [-3,202,124,110],
  [0,255,185,109], [4,169,187,211], [12,100,165,223], [65,50,120,202],
]
function skyColour(h: number, moon: number) {
  let i = 1
  while (i < stops.length - 1 && stops[i][0] < h) ++i
  const a = stops[i - 1],
    b = stops[i],
    k = clamp((h - a[0]) / (b[0] - a[0]), 0, 1)
  const light = moon * clamp(-(h + 2) / 12, 0, 1)
  return 'rgb(' + [1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * k + light * (16 + 7 * j))).join(' ') + ')'
}

// Sunrise/set at the upper limb, with the USNO standard horizon refraction
// (34 arcminutes). Use the same angular radius as in the picture. Work
// in UTC so the full interval can be 23 or 25 hours long.
export function daylight(site: Site, day: number) {
  const start = instant(site, day),
    end = instant(site, day + 1),
    duration = end - start
  const frame = (ms: number) => skyAt(new Date(ms), site.lat, site.lon)
  const upper = (sun: ReturnType<typeof bodyAt>) => sun.alt + sunRadius(sun.dist) / RAD + 34 / 60
  const level = (ms: number) => upper(bodyAt(frame(ms), Body.Sun))
  const colours: string[] = [],
    heights: number[] = []
  const n = 96
  for (let i = 0; i <= n; i++) {
    const sky = frame(start + (duration * i) / n),
      sun = bodyAt(sky, Body.Sun)
    heights.push(upper(sun))
    let glow = 0
    if (sun.alt < -2) {
      const moon = bodyAt(sky, Body.Moon)
      glow = lunarLight(sun.position, moon.position).fraction ** 2 * Math.sqrt(clamp(moon.ray[2] * 1.4, 0, 1))
    }
    colours.push(skyColour(sun.alt, glow))
  }
  let rise: number | undefined, set: number | undefined
  function crossing(left: number, right: number, up: boolean) {
    while (right - left > 500) {
      const mid = (left + right) * 0.5
      if (level(mid) > 0 === up) right = mid
      else left = mid
    }
    const time = local(site, (left + right) / 2).minute
    if (up) rise ??= Math.round(time)
    else set ??= Math.round(time)
  }
  for (let i = 0; i < n; i++) {
    const a = heights[i],
      b = heights[i + 1]
    const left = start + (duration * i) / n,
      right = left + duration / n
    if (a > 0 !== b > 0) crossing(left, right, b > 0)
    else if (Math.abs(a) < 0.1 || Math.abs(b) < 0.1) {
      // A polar day or night can last less than one sample. Locate the
      // extremum of a parabola through the ends and midpoint, then check
      // its sign and solve both events with the actual solar ephemeris.
      const mid = (left + right) / 2,
        c = level(mid),
        bend = a + b - 2 * c
      const u = bend === 0 ? 0.5 : 0.5 + (0.25 * (a - b)) / bend
      const t = c > 0 !== a > 0 ? mid : u > 0 && u < 1 ? left + u * (right - left) : undefined
      if (t !== undefined && level(t) > 0 !== a > 0) {
        crossing(left, t, a <= 0)
        crossing(t, right, b > 0)
      }
    }
  }
  return { start, end, duration, rise, set, allDay: heights[0] > 0, colours }
}
