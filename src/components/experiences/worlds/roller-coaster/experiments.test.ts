import { describe, expect, it } from 'vitest'
import { AXLE, bendHill, DETACH_LIMIT, FRONT, fromLift, SLOW } from './experiments'
import { advance, LIFT_SPEED, load, mix } from './model'
import { Ride } from './ride'

const run = (ride: Ride, seconds: number, fps = 60) => {
  for (let i = 0; i < seconds * fps; i++) ride.tick(1 / fps)
}

describe('seat and wheel cutaways', () => {
  it('uses the same speed on arrival as a free run from the original lift', () => {
    for (const bend of [0, 0.25, 0.5, 0.75, 1]) {
      const { rail, summit } = bendHill(bend)
      expect(rail.at(summit).y).toBeCloseTo(18 + 3 * bend)
      expect(rail.at(summit).k).toBeCloseTo(-1 / mix(42, 11, bend), 5)
      const target = summit - FRONT
      const ref = fromLift(rail, target)
      const m = { s: 0, v: LIFT_SPEED }
      let v = m.v,
        s = m.s
      while (m.s < target && m.v > 0) {
        v = m.v
        s = m.s
        advance(rail, m, 1 / 120)
      }
      expect(m.s).toBeGreaterThanOrEqual(target)
      expect(ref.v).toBeCloseTo(mix(v, m.v, (target - s) / (m.s - s)), 2)
    }
  })
  it('loads the seat in the valley, holds mid-run and lifts the rider out at a sharper crest', () => {
    const ride = new Ride()
    ride.enter('spring')
    run(ride, 1.5)
    expect(ride.riderLoad).toBeGreaterThan(2)
    ride.held = true
    const then = { ...ride.train }
    run(ride, 1.5)
    expect(ride.train).toEqual(then)
    ride.held = false
    run(ride, 9)
    expect(ride.finished).toBe(true)
    expect(ride.train.s + FRONT).toBeCloseTo(ride.course.summit)
    expect(ride.riderLoad).toBeLessThan(0.6)
    expect(ride.riderLoad).toBeGreaterThan(0)
    ride.shapeCrest(1)
    const sharp = ride.riderLoad
    expect(sharp).toBeLessThan(0)
    expect(ride.status.flying).toBe(true)
    ride.startSpring()
    run(ride, 12)
    expect(ride.riderLoad).toBeCloseTo(sharp, 2)
    ride.shapeCrest(0)
    expect(ride.status.flying).toBe(false)
  })
  it('loses contact only when a negative normal force is required and stops at 7.5 cm', () => {
    for (const fps of [30, 60, 90]) {
      const ride = new Ride()
      ride.enter('wheels')
      ride.testAxle(false)
      run(ride, 0.5, fps)
      expect(ride.axle.off).toBe(1)
      expect(ride.axle.gap).toBe(0)
      let onset = Infinity
      for (let i = 0; i < 8 * fps && ride.playing; i++) {
        ride.tick(1 / fps)
        if (ride.axle.gap > 0) {
          const wheel = ride.course.rail.at(ride.train.s + FRONT + AXLE)
          onset = Math.min(onset, load(wheel, ride.train.v))
        }
      }
      expect(onset).toBeLessThan(0)
      expect(ride.axle.gap).toBe(DETACH_LIMIT)
      expect(DETACH_LIMIT).toBe(0.075)
      expect(ride.finished).toBe(true)
      expect(ride.shown).toBe(false)
      const stop = { ...ride.train }
      run(ride, 1, fps)
      expect(ride.train).toEqual(stop)
      ride.testAxle(true)
      run(ride, 1 / SLOW, fps)
      expect(ride.shown).toBe(true)
      expect(ride.axle.gap).toBe(0)
      expect(ride.axle.latched).toBe(true)
      expect(ride.train.s + FRONT + AXLE).toBeGreaterThan(ride.course.summit)
    }
  })
  it('returns to the original run when leaving the seat experiment at the same crest height', () => {
    const ride = new Ride()
    const original = ride.course.rail.at(ride.course.summit)
    ride.enter('spring')
    ride.shapeCrest(2 / 3)
    expect(ride.course.height).toBe(original.y)
    expect(ride.course.rail.at(ride.course.summit).k).not.toBeCloseTo(original.k, 5)
    ride.enter('loops')
    ride.enter('drop')
    expect(ride.course.rail.at(ride.course.summit)).toEqual(original)
  })
})
