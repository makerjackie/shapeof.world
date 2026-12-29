import { expect, it } from 'vitest'
import { AIR_SECONDS, arrivals, cooling, CRATER, degreesBetween, drift, flightMinutes, ground, kmBetween, lightForPlants, MEAN_BEFORE, mood, PLACE_IDS, PLACES, seismic, seismicReach, spread, TSUNAMI, unspread, weather } from './model'
import { along, dayTrack, whereIs } from './timeline'

it('falls through the air in about six seconds', () => { expect(AIR_SECONDS).toBeGreaterThan(5); expect(AIR_SECONDS).toBeLessThan(6.5) })
it('puts Tanis where DePalma 2019 does, with the same wave arrivals', () => {
  expect(kmBetween(PLACES.tanis, CRATER)).toBeGreaterThan(2900); expect(kmBetween(PLACES.tanis, CRATER)).toBeLessThan(3150)
  const wave = seismic(degreesBetween(PLACES.tanis, CRATER))
  expect(wave.p).toBeCloseTo(6, 0); expect(Math.abs(wave.s - 10)).toBeLessThan(.8); expect(Math.abs(wave.surface - 13)).toBeLessThan(.6)
})
it('lands the first grains at Tanis 13 to 25 minutes after the impact', () => {
  const far = degreesBetween(PLACES.tanis, CRATER)
  expect(Math.abs(flightMinutes(far, 30) - 13)).toBeLessThan(1.5); expect(Math.abs(flightMinutes(far, 60) - 25)).toBeLessThan(2.5)
  expect(Math.abs(flightMinutes(far, 45) - 17)).toBeLessThan(3)
})
it('uses iasp91 times near, far and beyond the core', () => {
  expect(seismic(60).p).toBeCloseTo(10.14, 2); expect(seismic(60).s).toBeCloseTo(18.38, 2); expect(seismic(130).p).toBeCloseTo(19.19, 2); expect(seismic(130).s).toBeCloseTo(26.36, 2)
})
it('inverts the travel times', () => { for (const d of [15, 48, 95]) expect(seismicReach(seismic(d).p).p).toBeCloseTo(d, 0) })
it('sends the sea wave round as Range 2022 does', () => {
  expect(TSUNAMI.india! / 60).toBeGreaterThan(20); expect(TSUNAMI.india! / 60).toBeLessThan(30); expect(TSUNAMI.tanis).toBeUndefined()
})
it('keeps arrivals in order and the weather finite', () => {
  for (const place of PLACE_IDS) {
    const list = arrivals(place)
    expect(list.map(a => a.at)).toEqual([...list.map(a => a.at)].sort((a, b) => a - b))
    for (let m = 0; m < 1700; m += 7) for (const v of Object.values(weather(place, m))) expect(Number.isFinite(v)).toBe(true)
  }
  expect(Math.max(...Array.from({ length: 90 }, (_, m) => weather('tanis', m).water))).toBeGreaterThanOrEqual(10)
})
it('opens a 30 km hole, lifts it above Everest and leaves it nearly flat', () => {
  expect(ground(0, 60)).toBeCloseTo(-30, 5); expect(ground(0, 205)).toBeGreaterThan(8.85); expect(Math.abs(ground(0, 600))).toBeLessThan(2)
  expect(ground(38, 600)).toBeGreaterThan(ground(20, 600)); expect(ground(38, 600)).toBeGreaterThan(ground(56, 600))
  for (let t = 1; t < 600; t += 3) for (let r = 0; r < 145; r += 5) expect(Math.abs(ground(r, t))).toBeLessThan(32)
})
it('is dark for almost two years and freezing for about three', () => {
  expect(lightForPlants(.2)).toBe(0); expect(lightForPlants(1.5)).toBe(0); expect(lightForPlants(3)).toBeGreaterThan(.2); expect(lightForPlants(5)).toBe(1)
  const frozen = Array.from({ length: 300 }, (_, i) => i / 10).filter(y => MEAN_BEFORE - cooling(y).sulfur < 0).length / 10
  expect(frozen).toBeGreaterThan(2.2); expect(frozen).toBeLessThan(3.8)
  expect(Math.max(...Array.from({ length: 300 }, (_, i) => cooling(i / 10).dust))).toBeLessThanOrEqual(15); expect(cooling(30).sulfur).toBeGreaterThan(.3)
})
it('maps the slider both ways', () => { expect(unspread(spread(.4, 48), 48)).toBeCloseTo(.4, 6) })
it('separates the strongest shaking from the falling beads at Tanis, inside the range DePalma 2019 gives', () => {
  const at = Object.fromEntries(arrivals('tanis').map(a => [a.id, a.at])), track = dayTrack('tanis')
  expect(at.stones).toBeGreaterThanOrEqual(13); expect(at.stones).toBeLessThanOrEqual(25); expect(at.stones - at.surface).toBeGreaterThan(1.5)
  // the slider stops on each arrival, in order
  const spots = arrivals('tanis').map(a => whereIs(track, a.at)); expect(spots).toEqual([...spots].sort((a, b) => a - b)); expect(new Set(spots).size).toBe(spots.length)
  for (let i = 1; i < track.length; i++) { expect(track[i][0]).toBeGreaterThan(track[i - 1][0]); expect(track[i][1]).toBeGreaterThan(track[i - 1][1]) }
  expect(weather('tanis', along(track, spots[2] + .05)).shake).toBeGreaterThan(.4)
})
it('lets the triceratops feed until the first tremor, look up, duck under the beads and go with the water', () => {
  const at = Object.fromEntries(arrivals('tanis').map(a => [a.id, a.at]))
  expect(mood(-1)).toEqual(mood(at.p)); expect(mood(at.p).calm).toBe(1); expect(mood(at.p + .5).lift).toBeGreaterThan(mood(at.p).lift)
  expect(mood(at.stones + .4).lift).toBeGreaterThan(.2); expect(mood(at.stones + 3).lift).toBeLessThan(-.2); expect(mood(at.stones + 3).lid).toBeGreaterThan(.7)
  // small turns only: the neck has no bones
  for (let m = -1; m < 40; m += .1) { const { lift, turn, roll } = mood(m); for (const v of [lift, turn, roll]) expect(Math.abs(v)).toBeLessThan(.3) }
  expect(drift(0)).toBe(0); expect(drift(60)).toBe(1); expect(weather('tanis', at.surge + 1.9).water).toBeGreaterThan(1.5)
})
