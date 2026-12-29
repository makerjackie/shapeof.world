import { describe, expect, it } from 'vitest'
import { GATE } from './bridge'
import { BENCHES, BOARD_READ, gateWalk } from './concourse'
import { checkIn, COUNTER } from './counter'

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('airport concourse', () => {
  it('reads the pass at the gate and clears the last post of the queue', () => {
    expect(gateWalk(BOARD_READ).x).toBeCloseTo(38.54, 2)
    let barrier = Infinity, queue = Infinity
    for (let i = 0; i <= 250; i++) {
      const u = i / 250, pos = gateWalk(u)
      for (const side of [-1, 1]) barrier = Math.min(barrier, distance(pos, { x: 43.32, z: GATE + side * .78 }))
      for (let j = 1; j <= 13; j++) queue = Math.min(queue, distance(pos, gateWalk((u + j / 14) % 1)))
    }
    expect(barrier).toBeGreaterThan(.44)
    expect(queue).toBeGreaterThan(1.1)
  })
  it('leaves the bay with the bag desk free of seats', () => {
    for (const { x, z } of BENCHES) expect(x > 40 || Math.abs(z - COUNTER.z) > 8).toBe(true)
  })
  it('weighs the case where it stops, then takes it all the way through the curtain', () => {
    expect(checkIn(.3).x).toBeCloseTo(COUNTER.scale)
    expect(checkIn(.3).weighed).toBe(true)
    expect(checkIn(1).x).toBeLessThan(COUNTER.hatch - .7)
    let last = Infinity
    for (let i = 0; i <= 200; i++) {
      const { x } = checkIn(i / 200)
      expect(x).toBeLessThanOrEqual(last + 1e-9)
      last = x
    }
  })
})
