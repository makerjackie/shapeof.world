import { Body } from 'astronomy-engine'
import { expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { civil, dayNumber, daylight, instant, local } from './calendar'
import { project } from './camera'
import { bodyAt, lightsAt, skyAt } from './model'
import { resolveSite, search } from './places'
import { initial, pack } from './state'
import { destination, flightLight, frameVisit, matchingVisit, padua, type Stop } from './visits'

function observe(stop: Stop) {
  const { site, ms } = destination(stop)
  return skyAt(new Date(ms), site.lat, site.lon)
}

// JPL Horizons observer tables, airless, Q4, see SOURCES.md. Keep
// these epochs in UT to catch mistakes in historical or daylight time.
for (const [stop, time, body, az, alt] of [
  ['sydney', '2027-02-06T10:27Z', Body.Sun, 236.425484, -17.556068],
  ['tromso', '2026-12-21T11:00Z', Body.Sun, 184.116607, -3.130311],
  ['padua', '1610-01-07T17:00Z', Body.Jupiter, 97.058082, 38.188764],
  ['padua', '1610-01-07T17:00Z', Body.Moon, 89.696323, 29.104041],
  ['quito', '2026-11-10T03:00Z', Body.Sun, 237.686218, -56.19697],
] as const) {
  it('matches the local clock and Horizons for ' + body + ' in ' + stop, () => {
    const sky = observe(stop)
    expect(+sky.time.date).toBe(Date.parse(time))
    const object = bodyAt(sky, body)
    expect(Math.abs(object.az - az)).toBeLessThan(0.01)
    expect(Math.abs(object.alt - alt)).toBeLessThan(0.01)
  })
}

it('shows a whole polar night and places Jupiter clear of the Moon and controls in Padua', () => {
  const { site, ms } = destination('tromso')
  const { day, minute } = local(site, ms)
  expect(minute).toBe(12 * 60)
  expect(daylight(site, day)).toMatchObject({ allDay: false, rise: undefined, set: undefined })
  const sky = observe('padua'), light = lightsAt(sky)
  expect(light.fraction).toBeCloseTo(0.9556389, 3)
  for (const [w, h] of [[390, 844], [360, 640], [1440, 900], [844, 390], [1280, 620]]) {
    const view = frameVisit('padua', sky, light, w < h)
    const q = project(view, w / h, bodyAt(sky, Body.Jupiter).ray)
    const moon = project(view, w / h, light.moon.ray)
    expect(q.y).toBeGreaterThan(0.25)
    expect(q.y).toBeLessThan(0.66)
    expect(Math.abs(q.x - 0.5)).toBeLessThan(0.22)
    expect(Math.hypot((moon.x - q.x) * w, (moon.y - q.y) * h)).toBeGreaterThan(38)
  }
})

it('keeps flight directions on the celestial sphere and preserves both endpoint ephemerides', () => {
  const a = lightsAt(observe('tromso')), b = lightsAt(observe('padua'))
  expect(flightLight(a, b, 0)).toBe(a)
  expect(flightLight(a, b, 1)).toBe(b)
  const planets = a.planets.slice()
  for (const k of [0.01, 0.25, 0.5, 0.86, 0.99]) {
    const l = flightLight(a, b, k)
    for (const disk of [l.sun, l.moon]) expect(Math.hypot(...disk.ray)).toBeCloseTo(1, 10)
  }
  expect(a.planets).toEqual(planets)
})

it('restores every stop from a share, and drops the caption on a changed time, place or unknown ID', () => {
  for (const stop of ['sydney', 'tromso', 'padua', 'quito'] as const) {
    const free = destination(stop), sky = observe(stop)
    const view = frameVisit(stop, sky, lightsAt(sky), true)
    const link = decodeShareState(encodeShareState(pack({ ...initial({ step: 'free' }, true), free, view })))
    const state = initial(link, false)
    expect(state.free.ms).toBe(free.ms)
    expect(state.free.visit).toBe(stop)
    expect(resolveSite(state.free.site).zh).toBe(free.site.zh)
    expect(state.view?.alt).toBeCloseTo(view.alt, 4)
    expect(state.view?.y).toBeCloseTo(view.y, 4)
    for (const [key, value] of [
      ['utc', String(free.ms + 60000)],
      ['lon', '-23'],
      ['visit', 'invalid'],
      ['tz', 'Etc/UTC'],
    ] as const) {
      expect(initial({ ...link, [key]: value }, false).free.visit).toBeUndefined()
    }
  }
  for (const name of ['Padova', 'Padua', '帕多瓦', 'paduowa']) expect(search(name)[0]).toMatchObject(padua)
})

it('uses the chosen civil birthday at nine, including a leap day across the UTC date boundary', () => {
  const site = search('honolulu')[0]
  const date = { year: 1992, month: 2, day: 29 }
  const ms = instant(site, dayNumber(date), 21 * 60)
  expect(new Date(ms).toISOString()).toBe('1992-03-01T07:00:00.000Z')
  const s = initial({ step: 'free' }, false)
  s.free = { site, ms, visit: 'birth' }
  const restored = initial(decodeShareState(encodeShareState(pack(s))), true).free
  expect(restored.visit).toBe('birth')
  expect(civil(local(restored.site, restored.ms).day)).toEqual(date)
  expect(resolveSite(restored.site).en).toBe('Honolulu')
  expect(matchingVisit('birth', site, ms - 60000)).toBeUndefined()
})
