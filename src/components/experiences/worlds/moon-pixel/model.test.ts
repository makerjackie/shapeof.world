import { describe, expect, it } from 'vitest'
import { AU, BALL, BODIES, FARTHEST_KM, FILLERS, gapFor, LIGHT_CRAWL, LIGHT_KM, moonAt, MOON, NEEDED, planetsInARow, PROXIMA_AWAY, PROXIMA_BALL, rowLength, sayKm, sayTime, shrunk, SUN_KM, VOYAGER_AU, yearsByCar, AU_KM, placeOf } from './model'

describe('the road', () => {
  it('takes light 8 min 19 s to the Earth and about 4 h 10 min to Neptune', () => {
    expect(sayTime(placeOf('earth'), false)).toBe('8 分 19 秒')
    expect(sayTime(placeOf('neptune'), true)).toBe('4 h 10 min')
    expect(sayTime(placeOf('mercury'), true)).toBe('3 min 13 s')
  })
  it('crosses all eight planets in about 1.3 seconds, close to the Earth–Moon time', () => {
    expect(planetsInARow).toBeCloseTo(1.31, 2)
    expect(MOON.mean / LIGHT_KM).toBeCloseTo(1.282, 3)
  })
  it('would take 142 years by car', () => expect(yearsByCar(AU_KM)).toBeCloseTo(142.2, 1))
  it('puts Voyager 1 about a light-day out', () => expect(VOYAGER_AU * AU / 3600).toBeCloseTo(23.9, 1))
})
describe('between the Earth and the Moon', () => {
  it('has room at the mean distance, pole to pole, but not at the nearest', () => {
    expect(rowLength(FILLERS)).toBeCloseTo(364796.5, 0)
    expect(gapFor(MOON.mean) - rowLength(FILLERS)).toBeCloseTo(11488, -1)
    expect(gapFor(MOON.near)).toBeLessThan(rowLength(FILLERS))
    expect(gapFor(NEEDED)).toBeCloseTo(rowLength(FILLERS), 3)
  })
  it('does not fit at the mean distance with the equators in a row', () => {
    const wide = FILLERS.reduce((s, id) => s + 2 * BODIES[id].wide, 0)
    expect(wide).toBeGreaterThan(gapFor(MOON.mean)); expect(wide).toBeLessThan(gapFor(MOON.far))
  })
  it('follows the Moon', () => expect(Math.abs(moonAt(2448724.5) - 368409.7)).toBeLessThan(60))
})
describe('the Sun as a basketball', () => {
  it('has the familiar sizes', () => {
    expect(shrunk(2 * SUN_KM)).toBeCloseTo(BALL, 9)
    expect(shrunk(AU_KM)).toBeCloseTo(25.8, 1)
    expect(shrunk(2 * BODIES.earth.mean) * 1000).toBeCloseTo(2.2, 1)
    expect(shrunk(placeOf('neptune') * LIGHT_KM)).toBeCloseTo(776, 0)
    expect(shrunk(FARTHEST_KM) * 100).toBeCloseTo(7, 1)
    expect(PROXIMA_AWAY / 1000).toBeCloseTo(6930, -1); expect(PROXIMA_BALL).toBeCloseTo(.037, 3)
    expect(LIGHT_CRAWL * 100).toBeCloseTo(5.17, 2)
  })
})
describe('words', () => {
  it('keeps three figures', () => {
    expect(sayKm(149597870, false)).toBe('1.5 亿公里'); expect(sayKm(57.9e6, false)).toBe('5,790 万公里'); expect(sayKm(4.4984e9, true)).toBe('4.5 billion km'); expect(sayKm(384400, false)).toBe('38.4 万公里')
  })
})
