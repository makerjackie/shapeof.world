import { describe, it, expect } from 'vitest'
import { FLOOR, LAB_X, LAB_Z, LIFT_X, durations, followCase, inCarrier, replayReceipt, reportReceipt } from './model'
import { LAB, sampleX } from './lab/path'
import { display, movement, overviewRoute, sampleStart, supplyPosition } from './routes'

describe('continuous story', () => {
  it('hands one specimen through the same physical endpoints', () => {
    const start = movement('fork', 0), dock = movement('fork', 1)
    expect(start.pod.toArray()).toEqual(sampleStart)
    expect(dock.pod.x).toBeCloseTo(LAB_X + sampleX(0), 8)
    expect(dock.pod.y - .113).toBeCloseTo(FLOOR + LAB.tubeY, 8)
    expect(dock.pod.z).toBeCloseTo(LAB_Z + LAB.laneZ, 8)
    expect(dock.person.distanceTo(movement('report', 0).person)).toBeLessThan(1e-7)
    expect(dock.sit).toBe(1)
    expect(movement('report', 1).sit).toBe(0)
    expect(movement('report', .78).sent).toBe(false)
    expect(movement('report', .79).sent).toBe(true)
    movement('report', 1).pulse.toArray().forEach((value, i) => expect(value).toBeCloseTo(display[i], 7))
  })
  it('moves clear of the counter and stays inside the riser across floors', () => {
    for (let i = 0; i <= 1000; i++) {
      const p = i / 1000, { pod } = movement('fork', p)
      if (p > .136 && pod.x > -12.25) expect(pod.y).toBeGreaterThan(.97 + .249)
      if (p >= .29 && p <= .784) {
        expect(pod.x).toBeCloseTo(-13.361, 6)
        expect(pod.z).toBeCloseTo(.212, 6)
      }
      if (i > 0) expect(pod.distanceTo(movement('fork', p - .001).pod)).toBeLessThan(.026)
    }
  })
  it('changes the selectable object and receipt at the visible hand-offs', () => {
    expect([0, .136, .3, .85, .851, 1].map(inCarrier)).toEqual([false, false, true, true, false, false])
    expect(replayReceipt * durations.network!).toBeCloseTo(30.272, 6)
    for (const dt of [-.001, .001]) {
      const replay = overviewRoute(0, true, replayReceipt + dt)
      expect(replay.motion.sent).toBe(dt > 0)
      expect(movement('report', reportReceipt + dt).sent).toBe(replay.motion.sent)
    }
  })
  it('keeps the overview clock in phase across the two hand-offs', () => {
    const seconds = durations.network!
    expect(seconds).toBe(durations.fork! + durations.lab! + durations.report!)
    const stops = [0, durations.fork!, durations.fork! + durations.lab!, seconds]
    expect(stops.map(t => followCase(t).step)).toEqual(['fork', 'lab', 'report', 'report'])
    for (let i = 0; i <= 100; i++) {
      const time = i * seconds / 100
      const a = overviewRoute(time + .287, false, 0)
      const b = overviewRoute(0, true, i / 100)
      expect(a.motion.person.distanceTo(b.motion.person)).toBeLessThan(.0001)
      expect(a.motion.pod.distanceTo(b.motion.pod)).toBeLessThan(.0001)
      expect(a.motion.pulse.distanceTo(b.motion.pulse)).toBeLessThan(.0001)
    }
  })
  it('keeps the cart inside the cabin whenever it is between floors', () => {
    for (let i = 0; i <= 200; i++) {
      const { pos, floor } = supplyPosition(i / 200)
      if (floor > 0 && floor < 1) {
        expect(pos[0]).toBe(LIFT_X)
        expect(pos[2]).toBeCloseTo(1.304)
      }
    }
    expect(supplyPosition(1).pos[1]).toBe(2 * FLOOR)
  })
})
