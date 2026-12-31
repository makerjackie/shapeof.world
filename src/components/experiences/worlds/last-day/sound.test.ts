import { expect, it } from 'vitest'
import { AIR_SECONDS, arrivals, PLACE_IDS } from './model'
import { cues, levels, type Hearing } from './sound'
import { FALL, FALL_SECONDS, whereIs } from './timeline'
import { recordings } from './recordings'

const hear = (over: Partial<Hearing>) => levels({ mode: 'stand', opening: false, playing: true, layer: 'rock', place: 'tanis', clear: false, u: .5, value: 0, ...over })
it('is silent on the opening picture', () => { expect(Object.values(hear({ mode: 'fall', opening: true, value: 5 })).every(v => v === 0)).toBe(true) })
it('drops all sounds on pause, even at the crest of a wave or a shower of stones', () => {
  for (const mode of ['stand', 'fall', 'globe'] as const) {
    for (const value of [0, 20, 600]) {
      expect(Object.values(hear({ mode, value, layer: 'sea', playing: false })).every(v => v === 0)).toBe(true)
    }
  }
})
it('keeps every level between 0 and 1', () => {
  for (const place of PLACE_IDS) for (let m = -1; m < 1900; m += 11) for (const v of Object.values(hear({ place, value: m }))) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
})
it('leaves the globe and unseen insects silent, keeping the shower at ground level', () => {
  const at = arrivals('europe').find(a => a.id === 'stones')!.at
  expect(hear({ place: 'europe', value: at - 1 })).not.toHaveProperty('night')
  for (const layer of ['sea', 'stones', 'rock'] as const) {
    expect(Object.values(hear({ mode: 'globe', layer })).every(level => !level)).toBe(true)
  }
  expect(hear({ place: 'europe', value: at + 8 }).stones).toBeGreaterThan(.3)
})
it('has no permanent low rumble before the waves arrive or when the crater settles', () => {
  expect(hear({ mode: 'hole', value: 550 }).rumble).toBe(0)
  expect(hear({ mode: 'hole', value: 1 }).rumble).toBeGreaterThan(.5)
  expect(hear({ place: 'india', value: -1 }).rumble).toBe(0)
})
it('plays the boom when the pressure wave arrives, and not in India', () => {
  for (const place of PLACE_IDS) expect(cues('stand', place).find(c => c.shot === 'impact')?.at).toBe(place === 'india' ? undefined : arrivals(place).find(a => a.id === 'boom')!.at)
})
it('starts at atmospheric entry and covers the remaining time to impact', () => {
  const [roar, blow] = cues('fall', 'tanis'); expect(blow.at).toBe(0)
  expect(roar.at).toBe(-AIR_SECONDS)
  const [start, end] = recordings.entry.cut
  const timeInAir = (whereIs(FALL, 0) - whereIs(FALL, roar.at)) * FALL_SECONDS
  expect(timeInAir).toBeGreaterThan(3)
  expect(end - start).toBeGreaterThan(timeInAir)
})
