import { describe, expect, it } from 'vitest'

import { COMPARE_OFFSETS, compareIgnition, referenceBurnThrottle } from './ignition-compare'
import { referenceWindow } from './ignition-window'
import { buildReferenceMission } from './mission'
import { MERLIN_DERIVED } from './vehicle-spec'

const mission = buildReferenceMission()

describe('if the throttle were held still', () => {
  it('holds the throttle at the reference burn average, inside the engine range', () => {
    const throttle = referenceBurnThrottle(mission)
    expect(throttle).toBeGreaterThan(MERLIN_DERIVED.minThrottle)
    expect(throttle).toBeLessThan(1)
  })

  it('lands on time, stops in the air when early, hits the deck when late', () => {
    for (const offset of COMPARE_OFFSETS) {
      const c = compareIgnition(mission, offset)
      expect(c.onTime.outcome).toBe('landed')
      expect(c.onTime.stopAltitude).toBeLessThan(1)
      expect(c.onTime.impactSpeed).toBeLessThan(1)
      // Same fall as the reference flight: on time is its own ignition at 5.0 km, and the held
      // throttle is within 1.5 points of the reference burn's average.
      expect(Math.abs(c.onTime.ignitionAltitude - mission.landing.ignitionAltitude)).toBeLessThan(0.5)
      expect(Math.abs(c.throttle - referenceBurnThrottle(mission))).toBeLessThan(0.015)
      expect(c.early.outcome).toBe('climb')
      expect(c.early.ignitionAltitude).toBeGreaterThan(c.onTime.ignitionAltitude)
      expect(c.early.stopAltitude).toBeGreaterThan(30)
      expect(c.late.outcome).toBe('crash')
      expect(c.late.ignitionAltitude).toBeLessThan(c.onTime.ignitionAltitude)
      expect(c.late.impactSpeed).toBeGreaterThan(20)
      // The engine cannot go below its minimum and still out-pushes gravity: after stopping
      // in the air the stage climbs.
      const last = c.early.points[c.early.points.length - 1]
      expect(last.h).toBeGreaterThan(c.early.stopAltitude)
      for (const point of [...c.onTime.points, ...c.early.points, ...c.late.points]) {
        expect(Number.isFinite(point.h) && Number.isFinite(point.t)).toBe(true)
        expect(point.h).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('misses by more the bigger the timing error', () => {
    const [small, middle, large] = COMPARE_OFFSETS.map((offset) => compareIgnition(mission, offset))
    expect(middle.early.stopAltitude).toBeGreaterThan(small.early.stopAltitude)
    expect(large.early.stopAltitude).toBeGreaterThan(middle.early.stopAltitude)
    expect(middle.late.impactSpeed).toBeGreaterThan(small.late.impactSpeed)
    expect(large.late.impactSpeed).toBeGreaterThan(middle.late.impactSpeed)
  })

  it('is a special case: every one of these moments is inside the window, with its own throttle', () => {
    const window = referenceWindow(mission)
    for (const offset of COMPARE_OFFSETS) {
      const c = compareIgnition(mission, offset)
      expect(c.early.offset).toBeGreaterThan(window.early)
      expect(c.late.offset).toBeLessThan(window.late)
    }
  })
})
