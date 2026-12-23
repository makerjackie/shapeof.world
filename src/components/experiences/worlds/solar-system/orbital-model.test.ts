import { describe, expect, it } from 'vitest'
import { ORBITS } from './bodies'
import { orbitalPeriodDays, orbitalPosition, orbitPathPoints } from './orbital-model'

const circle = { a: 1, e: 0, i: 0, L: 0, lp: 0, node: 0 }
describe('orbits', () => {
  it('keeps the plane of the Earth’s orbit flat and goes round anticlockwise seen from the north', () => {
    expect(orbitalPosition(circle, 0)).toEqual([1, 0, -0])
    expect(orbitalPosition(circle, 365.25 / 4)[2]).toBeCloseTo(-1, 10)
    expect(orbitPathPoints(circle, 4)[5]).toBeCloseTo(-1, 7)
  })
  it('puts the Earth where it was at the start of 2000', () => {
    const [x, , z] = orbitalPosition(ORBITS.earth, 0)
    expect(x).toBeCloseTo(-0.1772, 3)
    expect(z).toBeCloseTo(-0.9672, 3)
  })
  it('gives Mercury 88 days and Neptune 165 years', () => {
    expect(orbitalPeriodDays(ORBITS.mercury)).toBeCloseTo(87.97, 1)
    expect(orbitalPeriodDays(ORBITS.neptune) / 365.25).toBeCloseTo(164.9, 0)
  })
  it('comes back after one period, and stays between its nearest and farthest points', () => {
    for (const orbit of Object.values(ORBITS)) {
      const period = orbitalPeriodDays(orbit), start = orbitalPosition(orbit, 9000), end = orbitalPosition(orbit, 9000 + period)
      start.forEach((n, i) => expect(n).toBeCloseTo(end[i], 6))
      const r = Math.hypot(...start)
      expect(r).toBeGreaterThanOrEqual(orbit.a * (1 - orbit.e) - 1e-9)
      expect(r).toBeLessThanOrEqual(orbit.a * (1 + orbit.e) + 1e-9)
    }
  })
})
