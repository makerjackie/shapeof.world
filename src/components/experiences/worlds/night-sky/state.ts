import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { bounds, civil, local, validZone, type Site } from './calendar'
import type { View } from './camera'
import { clamp, SIDEREAL_MS, wrap } from './model'
import type { Trace } from './renderer'
import type { Target } from './targets'
import { cities, tonight } from './tonight'
import { matchingVisit, visits } from './visits'
import { chapters, daysInYear, newest, oldest, startingPoint, type Moment, type Options, type Waypoint } from './tour'

export type Session = Waypoint & {
  origin: Moment
  free: Moment
  options: Options
  view?: View
  trail?: Trace
  mask: string
  shown: boolean
  previewing?: boolean
  count: number
  fraction: number
  selected?: Target
  sunAlt: number
}

export function initial(incoming: Record<string, string>, english: boolean): Session {
  const automatic = tonight()
  const home: Site = {
    ...automatic,
    zh: automatic.name,
    en: '',
    zone: validZone(Intl.DateTimeFormat().resolvedOptions().timeZone),
  }
  const step = readOption(incoming, 'step', chapters, 'tonight')
  const number = (key: string, fallback: number, min: number, max: number) =>
    readNumber(incoming, key, fallback, { min, max })
  const lat = number('lat', home.lat, -90, 90),
    lon = number('lon', home.lon, -180, 180)
  const zone = validZone(readPattern(incoming, 'tz', /^[A-Za-z_+\d/-]*$/, home.zone))
  const city = cities.find(v => Math.abs(v[2] - lat) < 0.00001 && Math.abs(v[3] - lon) < 0.00001)
  const site = { lat, lon, zone, zh: city?.[1] ?? '', en: '' }
  const limit = bounds(site)
  const utc = number('utc', NaN, limit.min, limit.max)
  const validTime = Number.isFinite(utc)
  const shared = { site, ms: Math.round(utc) }
  const here = { site: home, ms: automatic.date.getTime() }
  const origin = validTime && step !== 'free' ? shared : here
  const free = validTime && step === 'free'
    ? { ...shared, visit: matchingVisit(readOption(incoming, 'visit', visits, 'none'), shared.site, shared.ms) }
    : origin
  const year = civil(local(origin.site, origin.ms).day).year
  const source = startingPoint(step, year)
  const az = number('az', NaN, -360, 720)
  const view =
    (step === 'tonight' || step === 'free') && validTime && Number.isFinite(az)
      ? {
          az: wrap(az),
          alt: number('alt', 35, 0, 90),
          focal: number('f', 0.64, 0.25, 4.5),
          x: number('x', 0.5, 0.25, 0.78),
          y: number('y', 0.47, 0.28, 0.95),
        }
      : undefined
  const elapsed = number('arc', NaN, -SIDEREAL_MS, SIDEREAL_MS)
  const start = number('start', 0, -SIDEREAL_MS, SIDEREAL_MS)
  const trail =
    step === 'trails' && Number.isFinite(elapsed)
      ? { start, end: start + elapsed, fade: number('fade', 1, 0, 1) }
      : undefined
  const sharedYear = number('year', NaN, oldest, newest)
  const mask = readPattern(incoming, 'mask', /^[0-9a-f]{24}$/, '')
  const options = {
    city: readBoolean(incoming, 'city', false),
    lines: readBoolean(incoming, 'lines', false),
    western: readBoolean(incoming, 'west', english),
    galaxy: readBoolean(incoming, 'galaxy', true),
    red: readBoolean(incoming, 'red', false),
  }
  return {
    ...source,
    origin,
    free,
    options,
    view,
    trail,
    mask,
    previewing: (step === 'trails' && !trail) || (step === 'ages' && !Number.isFinite(sharedYear)),
    shown: !!trail || step === 'ages' || (!!mask && /^0+$/.test(mask)),
    count: 0,
    fraction: 1,
    sunAlt: -20,
    lat: number('latitude', source.lat, -90, 90),
    day: Math.round(number('season', source.day, 0, daysInYear(year) - 1)),
    year: Number.isFinite(sharedYear) ? Math.round(sharedYear) : source.year,
  }
}

export function pack(s: Session): ShareState {
  const { step, view, options, trail } = s
  const { ms, site } = step === 'free' ? s.free : s.origin
  const data: ShareState = { step, lat: site.lat, lon: site.lon, tz: site.zone || 'solar', utc: String(Math.round(ms)) }
  if (step === 'free' && s.free.visit) data.visit = s.free.visit
  if (step === 'free')
    Object.assign(data, {
      city: options.city,
      lines: options.lines,
      west: options.western,
      galaxy: options.galaxy,
      red: options.red,
    })
  if (view && (step === 'free' || step === 'tonight'))
    Object.assign(data, {
      az: wrap(view.az),
      alt: view.alt,
      x: view.x,
      y: view.y,
      f: view.focal,
    })
  if (step === 'trails' && trail)
    Object.assign(data, {
      start: trail.start,
      arc: clamp(trail.end - trail.start, -SIDEREAL_MS, SIDEREAL_MS),
      fade: trail.fade,
    })
  if (step === 'lights' && s.mask) data.mask = s.mask
  if (step === 'south') data.latitude = s.lat
  if (step === 'seasons') Object.assign(data, { season: s.day, west: options.western })
  if (step === 'ages') data.year = s.year
  return data
}
