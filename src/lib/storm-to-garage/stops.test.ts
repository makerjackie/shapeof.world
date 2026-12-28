import { describe, expect, it } from 'vitest'

import { decodeShareState, encodeShareState, type ShareState } from '~/lib/share-state'
import { entryFor, journeyAt, stopHref, type Stop } from './stops'
import { rainAt, STORM_SECONDS } from './rain'

describe('a single idealized rain gauge', () => {
  it('keeps the intended half-open intervals and exact depth', () => {
    expect([0, 119.99, 120, 299.5, 300, 539, 540, 719.999, 720, 899.5, 900].map(rainAt))
      .toEqual([84, 84, 132, 132, 156, 156, 120, 120, 48, 48, 0])
    expect([-1, NaN, -Infinity, Infinity, 1e10].map(rainAt)).toEqual([0, 0, 0, 0, 0])
    for (const dt of [1, .5, .25]) {
      let depth = 0
      for (let t = 0; t < STORM_SECONDS; t += dt) depth += rainAt(t) * dt / 3600
      expect(depth).toBeCloseTo(28.2, 9)
    }
  })
})

function follow(from: Stop, to: Stop, state: ShareState, incoming: Record<string, string> = {}) {
  const journey = journeyAt(from, state, incoming)!
  const link = journey.links.find(link => link.to === to)!
  const href = stopHref(to, 'en', link.packed, true)
  const url = new URL(href, 'https://test.invalid')
  expect(url.searchParams.get('qa')).toBe('1')
  expect(url.searchParams.get('s')).toBeTruthy()
  expect(href.length).toBeLessThan(180)
  return decodeShareState(url.searchParams.get('s'))
}

const city = { step: 'tide', t: 540, c: 0, l: 311, act: true, away: true }
const garage = { step: 'storm', t: 321, soil: 1, spot: 'sump', hold: 0 }
const eye = { mode: 'wind', r: 14, a: -1.428 }

describe('three stops, one clock on first arrival and one bookmark per return', () => {
  it('leaves normal visits and historical links alone, even on a path with an explicit share', () => {
    const old = { step: 'storm', d: '62', rain: '99', run: '0' }
    expect(entryFor('city', old, 'storm-to-garage')).toBe(old)
    expect(entryFor('garage', {}, null)).toEqual({})
    expect(entryFor('city', {}, 'other')).toEqual({})
    expect(entryFor('city', {}, 'storm-to-garage')).toEqual({ step: 'storm' })
    expect(entryFor('garage', {}, 'storm-to-garage')).toMatchObject({ t: '480', spot: 'ramp' })
    const direct = entryFor('eye', {}, 'storm-to-garage')
    expect(direct).toMatchObject({ mode: 'wind', r: '10' })
    expect(follow('eye', 'garage', eye, direct)).toMatchObject({ t: '480', spot: 'ramp' })
    expect(journeyAt('city', null, { yard: '320_0_ramp' })).toBeNull()
    expect(journeyAt('eye', eye, {})).toBeNull()
  })

  it('keeps conditions, zero-time interventions, independent clocks and visits through a copied link', () => {
    const first = follow('city', 'garage', city)
    expect(first).toMatchObject({ step: 'storm', t: '540', hold: '1', spot: 'ramp' })
    const second = follow('garage', 'eye', garage, first)
    expect(second).toMatchObject({ mode: 'wind', r: '10' })
    const copy = journeyAt('eye', eye, second)!.state
    const reopened = decodeShareState(encodeShareState(copy))
    const yard = follow('eye', 'garage', eye, reopened)
    expect(yard).toMatchObject({ t: '321', hold: '1', spot: 'sump', soil: '1' })
    const road = follow('garage', 'city', garage, yard)
    expect(road).toMatchObject({ step: 'tide', t: '540', c: '0', l: '311', act: '1', away: '1' })
    expect(follow('garage', 'eye', garage, follow('city', 'garage', city, road)))
      .toMatchObject({ mode: 'wind', r: '14', a: '-1.428' })
  })

  it('never grows a trail of nested links or loses the active A/B side', () => {
    let arrived = {}
    for (let i = 0; i < 40; i++) {
      const active = { ...city, gate: true, away: false, act: i % 2 === 0, t: i }
      const yard = follow('city', 'garage', active, arrived)
      const sky = follow('garage', 'eye', garage, yard)
      const back = follow('eye', 'garage', { mode: 'fly', at: .963 }, sky)
      arrived = follow('garage', 'city', garage, back)
      expect(arrived).toMatchObject({ gate: '1', t: String(i), l: '311', c: '0' })
      expect('act' in arrived).toBe(active.act)
    }
  })

  it('preserves other sky chapters and does not carry hardware state into the water model', () => {
    const sky = follow('garage', 'eye', garage)
    const views: ShareState[] = [
      { mode: 'cut', air: .677 }, { mode: 'tune', sea: 26.5, wind: 66 },
      { mode: 'fly', at: 1 }, { mode: 'fly', at: 1, up: 1 }, { mode: 'look', close: 1 },
    ]
    for (const state of views) {
      const yard = follow('eye', 'garage', state, sky)
      expect(follow('garage', 'eye', garage, yard)).toMatchObject(decodeShareState(encodeShareState(state)))
    }
    expect(follow('garage', 'city', garage)).toMatchObject({ step: 'storm', t: '321' })
  })

  it('distinguishes the next stop from a return to an earlier clock', () => {
    const next = journeyAt('city', city, {})!.links[0]
    expect(next).toMatchObject({ to: 'garage', revisit: false, time: undefined })
    const ramp = decodeShareState(next.packed)
    const back = journeyAt('garage', garage, ramp)!.links[0]
    expect(back).toMatchObject({ to: 'city', revisit: true, time: '09:00' })
    const second = journeyAt('city', city, decodeShareState(back.packed))!.links[0]
    expect(second).toMatchObject({ to: 'garage', revisit: true, time: '05:21' })
  })

  it('returns to an explicit street orbit without adding camera data to ordinary visits', () => {
    const pose = { v0: -73.12784, v1: 8.9309, v2: -9.13, v3: -.9183, v4: .72, v5: 8.28, v6: 17 }
    const ramp = follow('city', 'garage', { ...city, ...pose })
    expect(ramp.cam).toBeTruthy()
    const wind = follow('garage', 'eye', garage, ramp)
    const yard = follow('eye', 'garage', eye, wind)
    const back = follow('garage', 'city', garage, yard)
    for (const [key, n] of Object.entries(pose)) expect(Number(back[key])).toBeCloseTo(n, 4)
    expect(back).not.toHaveProperty('cam')
    expect(follow('city', 'garage', city)).not.toHaveProperty('cam')
    for (const cam of ['0_0', '9_0_0_0_0_0_nan', '9999999_1_2_3_4_5_6']) {
      const safe = follow('garage', 'city', garage, { ...ramp, cam })
      expect(safe).toMatchObject({ step: 'tide', t: '540', l: '311' })
      expect(safe).not.toHaveProperty('v0')
    }
  })

  it('rejects malformed bookmarks and only targets localized, known worlds', () => {
    expect(journeyAt('eye', eye, { yard: '999_1_sump' })).toBeNull()
    expect(journeyAt('eye', eye, { yard: '2_0_//example.com' })).toBeNull()
    const invalid = { road: 'tide_900_1_here_0_901', sky: 'wind_NaN_1' }
    expect(follow('garage', 'city', garage, invalid)).toMatchObject({ step: 'storm', t: '321' })
    expect(follow('garage', 'eye', garage, invalid)).toMatchObject({ mode: 'wind', r: '10' })
    expect(stopHref('garage', 'zh', 'step:storm,t:0', false)).toBe('/zh/inside-a-neighborhood?s=step:storm,t:0')
    expect(stopHref('city', 'en', 'step:storm', true)).toBe('/city-cutaway?s=step:storm&qa=1')
  })
})
