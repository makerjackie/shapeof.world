import { Body, Equator, GeoVector, Horizon, Observer, SearchPlanetApsis, SearchRiseSet, Seasons, SiderealTime } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { AU_KM, carriedKm, clockText, clocksNow, DAY, dayHours, extremes, figureEight, HOUR, lookAtSun, noonHeight, offsetAt, riseAndSet, seasons, solarNoon, sunAt, sunlight, swing, TILT, wallClock, yearOfSun } from './model'
import { cityOf, nearestCity, spotOf } from './places'
import { closestLatitude, readOldLink } from './share'

const beijing = cityOf('beijing'), sydney = cityOf('sydney'), minutes = (a: number, b: number) => Math.abs(a - b) / 60_000

describe('the Sun', () => {
  it('stands where the full ephemeris puts it, 1950 to 2090', () => {
    for (let year = 1950; year <= 2090; year += 7) for (const month of [0, 2, 4, 6, 8, 10]) {
      const date = new Date(Date.UTC(year, month, 11, month * 4 + 1)), ours = sunAt(date.getTime())
      const true_ = Equator(Body.Sun, date, new Observer(0, 0, 0), true, true)
      expect(Math.abs(ours.dec - true_.dec)).toBeLessThan(.02)
      expect(Math.abs(swing(ours.ra - true_.ra * 15))).toBeLessThan(.03)
      expect(Math.abs(swing(ours.gst - SiderealTime(date) * 15))).toBeLessThan(.02)
      expect(Math.abs(ours.km / AU_KM - GeoVector(Body.Sun, date, false).Length())).toBeLessThan(.0002)
    }
  })
  it('reaches the solstices and equinoxes within a quarter of an hour or so', () => {
    for (const year of [1999, 2024, 2026, 2027, 2050]) {
      const ours = seasons(year), real = Seasons(year)
      for (const [a, b] of [[ours.mar, real.mar_equinox], [ours.jun, real.jun_solstice], [ours.sep, real.sep_equinox], [ours.dec, real.dec_solstice]] as const) expect(minutes(a, b.date.getTime())).toBeLessThan(25)
    }
  })
  it('is nearest in early January and farthest in early July', () => {
    for (const year of [2025, 2026, 2027, 2028]) {
      const { near, far } = extremes(year), n = new Date(near), f = new Date(far)
      expect([n.getUTCMonth(), n.getUTCDate() >= 1 && n.getUTCDate() <= 6]).toEqual([0, true])
      expect([f.getUTCMonth(), f.getUTCDate() >= 2 && f.getUTCDate() <= 7]).toEqual([6, true])
      const real = SearchPlanetApsis(Body.Earth, new Date(Date.UTC(year - 1, 10, 1)))
      expect(Math.abs(near - real.time.date.getTime()) / DAY).toBeLessThan(2.6)
      expect(sunAt(near).km / 1e6).toBeCloseTo(147.1, 0); expect(sunAt(far).km / 1e6).toBeCloseTo(152.1, 0)
      expect((sunAt(far).km - sunAt(near).km) / 1e6).toBeCloseTo(5, 0)
    }
  })
  it('matches heights and bearings seen from the ground', () => {
    for (const [lat, lon] of [[39.9, 116.4], [-33.9, 151.2], [1.3, 103.8], [78, 15], [89.9, 0]]) for (let h = 0; h < 48; h += 5) {
      const date = new Date(Date.UTC(2026, 5, 3, h)), sky = Equator(Body.Sun, date, new Observer(lat, lon, 0), true, true), real = Horizon(date, new Observer(lat, lon, 0), sky.ra, sky.dec)
      const ours = lookAtSun(lat, lon, sunAt(date.getTime()))
      expect(Math.abs(ours.alt - real.altitude)).toBeLessThan(.05)
      if (Math.abs(real.altitude) < 80) expect(Math.abs(swing(ours.az - real.azimuth))).toBeLessThan(.2)
    }
  })
})

describe('days', () => {
  it('gives Beijing its known noon heights and day lengths', () => {
    const s = seasons(2026)
    expect(noonHeight(39.9, sunAt(s.jun).dec)).toBeCloseTo(73.5, 1); expect(noonHeight(39.9, sunAt(s.dec).dec)).toBeCloseTo(26.7, 1)
    expect(dayHours(39.9, sunAt(s.jun).dec)).toBeCloseTo(15.02, 1); expect(dayHours(39.9, sunAt(s.dec).dec)).toBeCloseTo(9.33, 1)
    expect(dayHours(39.9, 0)).toBeGreaterThan(12)
  })
  it('finds sunrise and sunset to within two minutes of the full ephemeris', () => {
    for (const place of [beijing, sydney, cityOf('singapore'), cityOf('reykjavik')]) for (const [month, day] of [[2, 20], [5, 21], [8, 23], [11, 23]]) {
      const noon = Date.UTC(2026, month, day, 12) - offsetAt(Date.UTC(2026, month, day), place) * HOUR, { rise, set } = riseAndSet(noon, place), start = new Date(noon - 12 * HOUR), here = new Observer(place.lat, place.lon, 0)
      expect(minutes(rise!, SearchRiseSet(Body.Sun, here, 1, start, 1.2)!.date.getTime())).toBeLessThan(2); expect(minutes(set!, SearchRiseSet(Body.Sun, here, -1, start, 1.2)!.date.getTime())).toBeLessThan(2)
    }
  })
  it('keeps the Sun up all day at the pole in June and down all day in December', () => {
    const pole = { lat: 90, lon: 0, zone: 'Etc/UTC' }
    expect(riseAndSet(Date.UTC(2026, 5, 21), pole)).toEqual({ rise: null, set: null, up: true }); expect(riseAndSet(Date.UTC(2026, 11, 21), pole)).toEqual({ rise: null, set: null, up: false })
    expect(dayHours(90, 10)).toBe(24); expect(dayHours(90, -10)).toBe(0)
    const up = Array.from({ length: 365 }, (_, i) => sunAt(Date.UTC(2026, 0, 1 + i)).dec > -.833).filter(Boolean).length
    expect(up).toBeGreaterThan(185); expect(up).toBeLessThan(195)
  })
  it('puts noon in Kashgar around three in the afternoon, and in Beijing a little after twelve', () => {
    for (let month = 0; month < 12; month++) {
      const t = Date.UTC(2026, month, 15, 4), hours = (e: number, p: typeof beijing) => { const w = wallClock(e, p); return w.getUTCHours() + w.getUTCMinutes() / 60 }
      const west = hours(solarNoon(t, cityOf('kashgar')), cityOf('kashgar')), east = hours(solarNoon(t, beijing), beijing)
      expect(west).toBeGreaterThan(14.6); expect(west).toBeLessThan(15.2); expect(east).toBeGreaterThan(11.9); expect(east).toBeLessThan(12.55); expect(west - east).toBeCloseTo(40.4 / 15, 1)
    }
  })
})

describe('an upright axis', () => {
  const range = (list: number[]) => Math.max(...list) / Math.min(...list)
  it('takes the seasons away and leaves only the distance', () => {
    expect(range(yearOfSun(2026, 39.9, TILT))).toBeGreaterThan(2.9)
    const flat = yearOfSun(2026, 39.9, 0)
    expect(range(flat)).toBeCloseTo(1.069, 2)
    // What is left peaks in January, the opposite of summer.
    expect(flat.indexOf(Math.max(...flat)) / 146).toBeLessThan(.05); expect(flat.indexOf(Math.min(...flat)) / 146).toBeCloseTo(.5, 1)
    for (let m = 0; m < 12; m++) { const s = sunAt(Date.UTC(2026, m, 9), 0); expect(Math.abs(s.dec)).toBeLessThan(1e-9); expect(noonHeight(39.9, s.dec)).toBeCloseTo(50.1, 1) }
  })
  it('turns Beijing polar once it leans far enough', () => {
    const jun = sunAt(seasons(2026).jun, 90), dec = sunAt(seasons(2026).dec, 90)
    expect(dayHours(39.9, jun.dec)).toBe(24); expect(dayHours(39.9, dec.dec)).toBe(0)
  })
  it('gives Sydney the opposite year', () => {
    const north = yearOfSun(2026, beijing.lat, TILT), south = yearOfSun(2026, sydney.lat, TILT)
    expect(north.indexOf(Math.max(...north)) / 146).toBeCloseTo(.47, 1); expect(south.indexOf(Math.min(...south)) / 146).toBeCloseTo(.47, 1)
  })
  it('adds up to the same daily light as following the Sun minute by minute', () => {
    const s = seasons(2026)
    for (const t of [s.mar, s.jun, s.dec]) for (const lat of [39.9, 1.3, -33.9, 80]) {
      const { dec, km } = sunAt(t); let sum = 0
      for (let i = 0; i < 1440; i++) { const h = i / 4 * Math.PI / 180, p = lat * Math.PI / 180, d = dec * Math.PI / 180; sum += Math.max(0, Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h)) }
      expect(sunlight(lat, dec, km)).toBeCloseTo(1361 * (AU_KM / km) ** 2 * sum / 1440, 0)
    }
    const jun = sunAt(s.jun), dec = sunAt(s.dec)
    expect(sunlight(90, jun.dec, jun.km)).toBeGreaterThan(sunlight(0, jun.dec, jun.km)); expect(sunlight(90, dec.dec, dec.km)).toBe(0)
  })
})

describe('clocks', () => {
  it('knows half-hour zones and daylight saving', () => {
    expect(offsetAt(Date.UTC(2026, 0, 5), cityOf('delhi'))).toBe(5.5); expect(offsetAt(Date.UTC(2026, 0, 5), cityOf('kathmandu'))).toBe(5.75)
    expect(offsetAt(Date.UTC(2026, 6, 5), cityOf('newyork'))).toBe(-4); expect(offsetAt(Date.UTC(2026, 0, 5), cityOf('newyork'))).toBe(-5)
    expect(clockText(wallClock(Date.UTC(2026, 0, 5, 4, 30), beijing))).toBe('12:30')
  })
  it('counts dozens of clocks, and three dates just after 10:00 UTC', () => {
    const { clocks, dates } = clocksNow(Date.UTC(2026, 11, 23, 10, 30))
    expect(clocks).toBeGreaterThan(34); expect(clocks).toBeLessThan(42); expect(dates).toBe(3)
    expect(clocksNow(Date.UTC(2026, 11, 23, 11, 30)).dates).toBe(2)
  })
})

it('carries Beijing about thirty thousand kilometres a day', () => {
  expect(carriedKm(0)).toBeCloseTo(40075, 0); expect(carriedKm(39.9)).toBeGreaterThan(30_700); expect(carriedKm(39.9)).toBeLessThan(30_900); expect(carriedKm(90)).toBeCloseTo(0, 3)
})
it('draws the figure of eight at noon, half under the horizon at the pole', () => {
  const eight = figureEight(2026, beijing, 4), heights = eight.map(p => p.alt), pole = figureEight(2026, spotOf('pole'), 12)
  expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(2 * TILT, 0)
  const below = pole.filter(p => p.alt < 0).length / pole.length
  expect(below).toBeGreaterThan(.45); expect(below).toBeLessThan(.52)
  expect(HOUR).toBe(3_600_000)
})

describe('links', () => {
  const link = (over: object) => `?earth=${encodeURIComponent(JSON.stringify({ version: 1, topic: 'seasons', epoch: Date.UTC(2026, 5, 21), lat: 39.904, lon: 116.407, yaw: 0, pitch: 0, radius: 4.3, layers: {}, ...over }))}`
  it('opens old shared scenes at the closest view', () => {
    expect(readOldLink(link({}))).toEqual({ mode: 'year', epoch: Date.UTC(2026, 5, 21), lat: 39.904, lon: 116.407 })
    for (const [topic, mode] of [['explore', 'day'], ['coordinates', 'day'], ['daylight', 'day'], ['zones', 'year'], ['solar', 'sky'], ['time', 'clocks']]) expect(readOldLink(link({ topic }))?.mode).toBe(mode)
    for (const bad of ['', '?earth=', '?earth={', link({ topic: 'toString' }), link({ epoch: 1e18 }), link({ lat: 200 }), link({ lon: null })]) expect(readOldLink(bad)).toBeNull()
  })
  it('finds a place to stand', () => {
    expect([80, 40, 0, -30].map(closestLatitude)).toEqual(['pole', 'beijing', 'singapore', 'sydney'])
    expect(nearestCity(39, 117)?.id).toBe('beijing'); expect(nearestCity(-50, -120)).toBeNull(); expect(nearestCity(-37, -179.9, 6)?.id).toBe('auckland')
  })
})
