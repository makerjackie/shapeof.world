import { describe, expect, it } from 'vitest'
import { BODIES, BODY_IDS, MOON_IDS, PLANET_IDS } from './bodies'
import { SYSTEMS, TRACKS, wakeDays } from './satellites'
import { CENTRES, daysSince2000, gap, placeOf, ranking, ROW, rowPlaces, rowRoom, rowWidth, watch, type Centre } from './model'

const start = daysSince2000(Date.UTC(2026, 11, 23))

describe('who is the nearest planet', () => {
  it('is Mercury on average, seen from every planet that can be chosen', () => {
    for (const centre of Object.keys(CENTRES) as Centre[]) expect(ranking(watch(centre, start), 1)[0].id, centre).toBe('mercury')
  })
  it('agrees with the published averages for the Earth: 1.04, 1.14 and 1.70 AU', () => {
    const [mercury, venus, mars] = ranking(watch('earth', start), 1)
    expect([mercury.id, venus.id, mars.id]).toEqual(['mercury', 'venus', 'mars'])
    expect(mercury.mean).toBeCloseTo(1.04, 1)
    expect(venus.mean).toBeCloseTo(1.14, 1)
    expect(mars.mean).toBeGreaterThan(1.6)
    expect(mercury.share).toBeGreaterThan(venus.share)
    expect(mercury.share + venus.share + mars.share).toBeCloseTo(1, 5)
  })
  it('still lets Venus come closest', () => {
    const least = (id: 'mercury' | 'venus') => Math.min(...Array.from({ length: 2900 }, (_, i) => gap(placeOf('earth', start + i), placeOf(id, start + i))))
    expect(least('venus')).toBeLessThan(0.3)
    expect(least('mercury')).toBeGreaterThan(0.5)
  })
})

describe('the row between the Earth and the Moon', () => {
  it('holds the seven other planets', () => {
    expect(ROW.map(rowWidth).reduce((a, b) => a + b, 0)).toBeLessThan(rowRoom)
  })
  it('leaves no two of them touching', () => {
    const places = rowPlaces()
    let edge = BODIES.earth.km
    for (const id of ROW) { expect(places[id] - rowWidth(id) / 2).toBeGreaterThan(edge); edge = places[id] + rowWidth(id) / 2 }
    expect(edge).toBeLessThan(384400 - BODIES.moon.km)
  })
})

it('gives every moon a parent and a distance outside it', () => {
  expect(BODY_IDS).toHaveLength(1 + PLANET_IDS.length + 1 + MOON_IDS.length)
  for (const id of MOON_IDS) expect(BODIES[id].away!).toBeGreaterThan(BODIES[BODIES[id].parent!].km)
})

it('draws the tails of the moons over one stretch of time, and never a whole lap', () => {
  for (const system of SYSTEMS) for (const id of MOON_IDS) {
    if (BODIES[id].parent !== system) continue
    expect(wakeDays(system) / TRACKS[id].days, id).toBeGreaterThan(.05)
    expect(wakeDays(system) / TRACKS[id].days, id).toBeLessThan(.9)
  }
})
