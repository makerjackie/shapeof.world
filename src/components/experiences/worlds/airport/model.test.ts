import { describe, expect, it } from 'vitest'
import {
  BOOK, CAPACITY, DEFAULTS, RUNWAY, TASKS, TARGET, clock, flight, ground, lineUp,
  minuteAt, plan, preceding, queuePan, rearRoad, releaseAt, taxiIn, TOW, towOut, tugPose,
} from './model'

const base = plan(DEFAULTS)

describe('traffic crossing the path to A12', () => {
  it('brakes clear of the wings and waits across the cut to the stand', () => {
    for (let i = 0; i < 6; i++) {
      expect(rearRoad(i, 'taxi', 1)).toEqual(rearRoad(i, 'dock', 0))
      for (const [shot, , length] of BOOK) {
        if (shot !== 'taxi' && shot !== 'dock' && shot !== 'push') continue
        let previous = rearRoad(i, shot, 0).travel
        let fastest = 0, slowest = 6, clearance = Infinity
        for (let j = 0; j <= length * 30; j++) {
          const u = j / (length * 30)
          const { x, z } = flight(shot, u, base)
          const road = rearRoad(i, shot, u)
          const speed = (road.travel - previous) * 30
          previous = road.travel
          fastest = Math.max(fastest, speed)
          slowest = Math.min(slowest, speed)
          if (Math.abs(x + 39.5) < 25) clearance = Math.min(clearance, Math.abs(road.z - z))
        }
        expect(fastest).toBeLessThanOrEqual(6.00001)
        expect(slowest).toBeGreaterThanOrEqual(0)
        expect(clearance).toBeGreaterThan(32)
      }
    }
    expect(rearRoad(4, 'dock', .26)).toEqual(rearRoad(4, 'dock', 0))
    expect(rearRoad(4, 'dock', 0).z).toBeCloseTo(38)
    expect(rearRoad(4, 'dock', .7).z).toBeLessThan(38)
    expect(rearRoad(4, 'push', .81)).toEqual(rearRoad(4, 'push', .78))
  })
})

describe('A12 turn', () => {
  it('keeps the 150-person example separate from the timetable', () => {
    expect([base.deplane, base.boarding, base.seated, base.closed, base.ready, base.push, base.takeoff])
      .toEqual([9.5, 28, 40.5, 44, 44, 46, 54])
    expect([clock(-6), clock(base.deplane, true), clock(60), clock(420)])
      .toEqual(['16:54', '17:09:30', '18:00', '00:00'])
    expect(ground(3, base).passengers).toBe(CAPACITY - 20)
    expect(ground(12, base).passengers).toBe(0)
    expect(ground(30, base).passengers).toBe(24)
    expect(ground(44, base).passengers).toBe(CAPACITY)
  })
  it('confirms the bridge is docked before opening and clear only after the door shuts', () => {
    expect(ground(1.94, base).doors).toBe(0)
    expect(ground(1.96, base).bridge).toBe(1)
    expect(ground(43, base)).toMatchObject({ doors: 0, bridge: 1 })
    expect(ground(44, base)).toMatchObject({ doors: 0, bridge: 0 })
  })
  it('changes which path is critical, even with the same interruption', () => {
    expect(TASKS.map(task => {
      const p = plan({ ...DEFAULTS, task, delay: 10 })
      return [p.absorbed, p.push - TARGET, p.next, p.last]
    })).toEqual([[8, 2, 0, 'bags'], [4, 6, 2, 'cabin'], [2, 8, 4, 'cabin']])
    expect(plan({ ...DEFAULTS, delay: 6 }).last).toBe('both')
  })
  it('counts only residual waiting at the runway', () => {
    expect([0, 10, 12].map(delay => {
      const p = plan({ ...DEFAULTS, delay, occupied: true })
      return [p.blocked, p.slip, p.next]
    })).toEqual([[3, 3, 0], [1, 3, 0], [0, 4, 0]])
  })
  it('clamps non-finite, early and excessively late input', () => {
    expect([NaN, -4, 2.7, 40].map(delay => plan({ ...DEFAULTS, delay }).late)).toEqual([0, 0, 3, 20])
  })
  it('never departs before both doors, vehicles and the bridge are clear', () => {
    for (const task of TASKS) for (const occupied of [false, true]) {
      let previous = 0
      for (let delay = 0; delay <= 20; delay++) {
        const p = plan({ task, occupied, delay })
        const s = ground(p.push, p)
        expect(p.boarding).toBeGreaterThanOrEqual(Math.max(p.clean, p.catering, p.fuel) + 2)
        expect(p.push).toBeGreaterThanOrEqual(Math.max(p.bags, p.closed))
        expect(p.slip).toBeGreaterThanOrEqual(previous)
        expect([s.belt, s.doors, s.bridge, s.cargo, s.catering, s.fuel, s.cleaner]).toEqual(Array(7).fill(0))
        previous = p.slip
      }
    }
  })
})

describe('shot paths', () => {
  it('arrives nose-in, backs out and lines up on the runway centreline', () => {
    const poses = [taxiIn(1), towOut(1), lineUp(1)]
    for (const [i, [x, z]] of [[-30, 0], [-130, 50], [RUNWAY.x, -1370]].entries()) {
      expect(poses[i].x).toBeCloseTo(x)
      expect(poses[i].z).toBeCloseTo(z)
    }
  })
  it('joins the continuous shots without jumps in position or heading', () => {
    for (const [a, b] of [['approach', 'touchdown'], ['touchdown', 'taxi'], ['taxi', 'dock'], ['queue', 'climb']] as const) {
      const end = flight(a, 1, base), start = flight(b, 0, base)
      for (const k of ['x', 'y', 'z'] as const) expect(end[k]).toBeCloseTo(start[k])
      expect(Math.sin(end.yaw)).toBeCloseTo(Math.sin(start.yaw))
      expect(Math.cos(end.yaw)).toBeCloseTo(Math.cos(start.yaw))
    }
  })
  it('rolls the two axles from their own contact instants and turns the nose with the tug', () => {
    const early = flight('touchdown', .26, base)
    expect(early.wheelTravel).toBeGreaterThan(0)
    expect(early.noseTravel).toBe(0)
    for (const [a, b] of [['approach', 'touchdown'], ['touchdown', 'taxi'], ['taxi', 'dock'], ['dock', 'transfer'], ['queue', 'climb']] as const) {
      const end = flight(a, 1, base), start = flight(b, 0, base)
      expect(end.wheelTravel).toBeCloseTo(start.wheelTravel)
      expect(end.noseTravel).toBeCloseTo(start.noseTravel)
    }
    expect(taxiIn.rolling(1).noseTravel).toBeGreaterThan(taxiIn.metres)
    const push = flight('push', .67, base)
    expect(push.wheelTravel).toBeLessThan(0)
    expect(push.steering).toBeLessThan(-.2)
    expect(lineUp.rolling(.75).steering).toBeGreaterThan(.2)
    expect(Math.abs(flight('push', 1, base).steering)).toBe(0)
  })
  it('keeps the towing pin at the nose axle throughout the reverse turn', () => {
    const length = TOW.hitch + TOW.arm
    for (let n = 0; n <= 88; n++) {
      const s = flight('push', n / 100, base)
      const tug = tugPose(s)
      expect(tug.x + length * Math.cos(tug.yaw)).toBeCloseTo(s.x + TOW.nose * Math.cos(s.yaw), 6)
      expect(tug.z - length * Math.sin(tug.yaw)).toBeCloseTo(s.z - TOW.nose * Math.sin(s.yaw), 6)
    }
  })
  it('runs the preceding departure on its own clock even when BY 218 is late', () => {
    const onTime = plan({ ...DEFAULTS, occupied: true })
    const overlap = plan({ ...DEFAULTS, delay: 11, occupied: true })
    const late = plan({ ...DEFAULTS, task: 'clean', delay: 10 })
    const lateOccupied = plan({ ...DEFAULTS, task: 'clean', delay: 10, occupied: true })
    expect(overlap.blocked).toBe(0)
    for (const m of [52.77, 54, 55.3, 55.77, 56, 58.3]) {
      expect(preceding(m, base)).toEqual(preceding(m, late))
      expect(preceding(m, onTime)).toEqual(preceding(m, overlap))
      expect(preceding(m, onTime)).toEqual(preceding(m, lateOccupied))
    }
    expect(preceding(minuteAt('queue', 0, overlap), overlap).visible).toBe(true)
    expect(preceding(minuteAt('queue', 0, late), late).visible).toBe(false)
    expect(preceding(minuteAt('queue', 0, lateOccupied), lateOccupied).visible).toBe(false)
    expect(preceding(55.77, overlap).z).toBeCloseTo(-150)
  })
  it('holds the pan until the preceding flight starts to move', () => {
    for (const delay of [0, 9, 10, 11]) {
      const p = plan({ ...DEFAULTS, delay, occupied: true })
      const r = releaseAt(p)
      expect(queuePan(0, p)).toBe(0)
      expect(queuePan(r, p)).toBeCloseTo(releaseAt(base))
      expect(queuePan(1, p)).toBe(1)
    }
  })
  it('allows every shot to be scrubbed and entered directly', () => {
    for (const [shot] of BOOK) {
      let last = -Infinity
      for (let n = 0; n <= 100; n++) {
        const m = minuteAt(shot, n / 100, base), pose = flight(shot, n / 100, base)
        expect(m).toBeGreaterThanOrEqual(last)
        expect(Object.values(pose).every(Number.isFinite)).toBe(true)
        last = m
      }
    }
  })
})
