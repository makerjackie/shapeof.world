import { expect, it } from 'vitest'
import { bounds, calendarLabel, civil, dayNumber, daylight, hhmm, instant, lastDay, local, type Site } from './calendar'

const site = (lat: number, lon: number, zone: string): Site => ({ lat, lon, zone, zh: '', en: '' })
const shanghai = site(31.23333, 121.46667, 'Asia/Shanghai'),
  ny = site(40.71417, -74.00639, 'America/New_York')

it('round trips local Gregorian dates through 1 BCE without a displayed year zero', () => {
  for (const location of [shanghai, ny, site(0, 175, 'Pacific/Kiritimati')]) {
    const { min, max } = bounds(location)
    expect(civil(local(location, min).day)).toEqual({ year: -2999, month: 1, day: 1 })
    expect(civil(local(location, max).day)).toEqual({ year: 5000, month: 12, day: 31 })
    for (const year of [-2999, -2599, 0, 1, 99, 1900, 2026, 5000]) {
      const date = { year, month: 1, day: 15 },
        day = dayNumber(date)
      expect(civil(day)).toEqual(date)
      expect(local(location, instant(location, day, 1260))).toEqual({ day, minute: 1260 })
    }
  }
  expect(lastDay(0, 2)).toBe(29)
  expect(lastDay(1900, 2)).toBe(28)
  const last = dayNumber({ year: 0, month: 12, day: 31 })
  expect(calendarLabel(last, false)).toBe('公元前1年12月31日')
  expect(calendarLabel(last + 1, true)).toBe('Jan 1, 1')
})

// USNO Complete Sun and Moon Data for One Day. One minute reporting resolution.
it.each([
  ['2026-12-29', shanghai, '06:52', '17:00', 24],
  ['2027-01-12', site(-33.87, 151.22, 'Australia/Sydney'), '05:56', '20:10', 24],
  ['2026-03-08', ny, '07:19', '18:55', 23],
  ['2026-11-01', ny, '06:26', '16:52', 25],
  ['2027-02-11', site(0, 0, 'UTC'), '06:11', '18:18', 24],
] as const)('matches sunrise and sunset on %s', (date, place, rise, set, hours) => {
  const result = daylight(place, Date.parse(date) / 86400000)
  expect(result.duration / 3600000).toBe(hours)
  expect(hhmm(result.rise!)).toBe(rise)
  expect(hhmm(result.set!)).toBe(set)
  expect(new Set(result.colours).size).toBeGreaterThan(24)
})

it.each([
  ['2026-06-21', site(78.2, 15.6, 'Arctic/Longyearbyen'), true],
  ['2026-12-21', site(78.2, 15.6, 'Arctic/Longyearbyen'), false],
  ['2027-06-21', site(-67.5, -62, 'Etc/GMT+4'), false],
  ['2027-12-21', site(-89, 50, 'Etc/GMT-3'), true],
] as const)('does not invent events in the polar regions on %s', (date, place, above) => {
  const result = daylight(place, Date.parse(date) / 86400000)
  expect(result.rise).toBeUndefined()
  expect(result.set).toBeUndefined()
  expect(result.allDay).toBe(above)
})

// USNO 2026-12-21, UTC. The second daylight interval misses both coarse
// 15-minute samples and their midpoint. Refraction dominates near tangency.
it.each([
  [67.3928, 711, 721],
  [67.397, 713, 718],
])('finds the brief solstice morning at latitude %s', (lat, rise, set) => {
  const result = daylight(site(lat, 0.56, 'UTC'), Date.parse('2026-12-21') / 86400000)
  expect(Math.abs(result.rise! - rise)).toBeLessThanOrEqual(1)
  expect(Math.abs(result.set! - set)).toBeLessThanOrEqual(1)
  expect(result.rise!).toBeLessThan(result.set!)
})
