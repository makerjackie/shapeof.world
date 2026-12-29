import { describe, expect, it } from 'vitest'
import { beltAt, BELTS, FOOT, kilometresNorth, landAbove, LAPSE, METRES_PER_DEGREE, temperature, TOP, treeline, tundraLeft } from './model'

describe('Changbai Mountain', () => {
  it('cools by about 0.6 °C for every 100 m, from the measured ends of the slope', () => {
    expect(LAPSE * 100).toBeCloseTo(.62, 2)
    expect(temperature(713)).toBeCloseTo(4.9, 5)
    expect(temperature(TOP)).toBeCloseTo(-7.3, 5)
  })
  it('changes its plants at the surveyed heights', () => {
    expect([FOOT, 1099, 1101, 1699, 1701, 1999, 2001, TOP].map(h => beltAt(h))).toEqual(['broadleaf', 'broadleaf', 'conifer', 'conifer', 'birch', 'birch', 'tundra', 'rock'])
  })
  it('lifts the treeline by 167 m for each degree', () => {
    expect(treeline(0)).toBe(BELTS.tundra)
    expect(treeline(2) - treeline(0)).toBe(2 * METRES_PER_DEGREE)
    expect(beltAt(2200)).toBe('tundra')
    expect(beltAt(2200, 2)).toBe('birch')
  })
  it('leaves half the tundra after one degree, a fifth after two and almost none after four', () => {
    expect(tundraLeft(0)).toBe(1)
    expect(tundraLeft(1)).toBeGreaterThan(.48); expect(tundraLeft(1)).toBeLessThan(.54)
    expect(tundraLeft(2)).toBeGreaterThan(.18); expect(tundraLeft(2)).toBeLessThan(.24)
    expect(tundraLeft(4)).toBeLessThan(.01)
    for (let w = 0; w < 4; w += .1) expect(tundraLeft(w + .1)).toBeLessThan(tundraLeft(w))
    expect(landAbove(3000)).toBe(landAbove(2700))
  })
  it('matches a climb to a journey north', () => {
    expect(kilometresNorth(FOOT)).toBe(0)
    expect(Math.round(kilometresNorth(TOP) / 50) * 50).toBe(1750)
  })
})
