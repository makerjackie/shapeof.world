import { describe, expect, it } from 'vitest'
import { dragSun, sightHeight, sighting, sunSetting, SIGHT_DEG, START_SUN } from './observation'
import { buildCamera, EYE_HEIGHT_M, type Vec3 } from './rainbow-scene'

describe('one fixed line of sight through two bows', () => {
  it('admits multiple solar elevations and leaves room for the gap', () => {
    expect(sighting(START_SUN).primary.offset).toBeGreaterThan(8)
    for (const sun of [21.5, 22]) {
      const view = sighting(sun)
      expect(view.order).toBe(1)
      expect(view.crossing).toBe(true)
      expect(view.band.short).toBeLessThan(SIGHT_DEG)
      expect(view.band.long).toBeGreaterThan(SIGHT_DEG)
    }
    const gap = sighting(26)
    expect(gap.crossing).toBe(false)
    expect(gap.between).toBe(true)
    expect(gap.primary.high).toBeLessThan(SIGHT_DEG)
    expect(gap.secondary.low).toBeGreaterThan(SIGHT_DEG)
    const reversed = sighting(31)
    expect(reversed.order).toBe(2)
    expect(reversed.crossing).toBe(true)
    expect(reversed.band.short).toBeGreaterThan(SIGHT_DEG)
    expect(reversed.band.long).toBeLessThan(SIGHT_DEG)
  })

  it('lowers both wavelengths by the same amount, even beyond the horizon', () => {
    for (const sun of [0, 12, 22, 31, 45]) {
      const a = sighting(sun), b = sighting(sun + 10)
      for (const order of ['primary', 'secondary'] as const) {
        expect(a[order].short - b[order].short).toBeCloseTo(10, 8)
        expect(a[order].long - b[order].long).toBeCloseTo(10, 8)
      }
    }
    expect(sighting(45).primary.high).toBeLessThan(0)
    expect(sighting(45).secondary.high).toBeGreaterThan(0)
    expect(sighting(55).secondary.high).toBeLessThan(0)
    expect(sunSetting(-4)).toBe(0)
    expect(sunSetting(105)).toBe(55)
  })

  it('maps a drag to the same experiment on desktop and phones in both orientations', () => {
    const eye: Vec3 = [0, EYE_HEIGHT_M, 0]
    for (const [width, height] of [[1366, 768], [390, 844], [844, 390]]) {
      const camera = buildCamera({ eye, orbit: 1, sunElevationDeg: START_SUN, width, height })
      const y = sightHeight(camera, eye, SIGHT_DEG)!
      const from = sightHeight(camera, eye, SIGHT_DEG + 10)!
      expect(from).toBeGreaterThan(0)
      expect(y).toBeLessThan(height)
      expect(dragSun(camera, START_SUN, from, y)).toBe(22)
      expect(dragSun(camera, 22, y, from)).toBe(START_SUN)
    }
  })
})
