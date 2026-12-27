import { describe, expect, it } from 'vitest'
import { GATE } from './bridge'
import { BOARD_READ, gateAngle, gateWalk, hallWalk, passage, TRANSIT_READ, WAITING } from './concourse'

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('airport concourse', () => {
  it('scans at the two physical readers and meets the next shot at the entrance to the queue', () => {
    expect(hallWalk(TRANSIT_READ).z).toBeCloseTo(-40.5)
    expect(gateWalk(BOARD_READ).x).toBeCloseTo(38.54, 2)
    expect(distance(hallWalk(1), gateWalk(0))).toBeCloseTo(0)
    expect(hallWalk(1).y).toEqual(gateWalk(0).y)
  })
  it('keeps the moving lanes, queue and waiting groups separated', () => {
    const people = WAITING.standing
    for (const a of people) {
      expect(people.every(b => b === a || distance(a, b) > 1.17)).toBe(true)
    }
    let clearance = Infinity, separation = Infinity, queue = Infinity
    for (let i = 0; i <= 250; i++) {
      const u = i / 250, hero = hallWalk(u), gate = gateWalk(u)
      for (let j = 0; j < 12; j++) {
        const p = passage(j, 13 * u)
        separation = Math.min(separation, distance(hero, p), distance(gate, p))
        for (const other of people) clearance = Math.min(clearance, distance(p, other))
      }
      for (let j = 1; j <= 13; j++) queue = Math.min(queue, distance(gate, gateWalk((u + j / 14) % 1)))
    }
    expect(clearance).toBeGreaterThan(.87)
    expect(separation).toBeGreaterThan(.68)
    expect(queue).toBeGreaterThan(1.1)
  })
  it('opens the transfer gate before the traveller passes and clears the last post at A12', () => {
    let glass = Infinity, barrier = Infinity
    for (let i = 0; i <= 500; i++) {
      const u = i / 500, pos = hallWalk(u)
      const a = gateAngle(u)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          glass = Math.min(glass, distance(pos, { x: 43.19 + side * (.536 - .101 * j * Math.cos(a)), z: -39.27 + .101 * j * Math.sin(a) }))
        }
        barrier = Math.min(barrier, distance(pos, { x: 43.32, z: GATE + side * .78 }))
      }
    }
    expect(glass).toBeGreaterThan(.43)
    expect(barrier).toBeGreaterThan(.44)
  })
})
