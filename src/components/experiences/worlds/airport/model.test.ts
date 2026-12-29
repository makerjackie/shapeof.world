import { describe, expect, it } from 'vitest'
import {
  BOOK, CAPACITY, DEFAULTS, LABS, MOST, ON_TIME, RUNWAY, TARGET, TASKS, TOW, clock, flight, ground, lineUp, minuteAt,
  momentAt, onRoad, over, pace, plan, rearRoad, sunAt, taxiIn, towOut, tugPose, type Lab,
} from './model'
import { tell } from './script'

const labs = Object.keys(LABS) as Lab[]

describe('traffic crossing the path to A12', () => {
  it('brakes clear of the wings while the jet backs out', () => {
    const length = 12
    for (let i = 0; i < 6; i++) {
      let previous = rearRoad(i, 'push', 0).travel
      let fastest = 0, slowest = 6, clearance = Infinity
      for (let j = 0; j <= length * 30; j++) {
        const u = j / (length * 30)
        const { x, z } = flight('push', u, ON_TIME)
        const road = rearRoad(i, 'push', u)
        const speed = (road.travel - previous) * 30
        previous = road.travel
        fastest = Math.max(fastest, speed)
        if (j) slowest = Math.min(slowest, speed)
        if (Math.abs(x + 39.5) < 25) clearance = Math.min(clearance, Math.abs(road.z - z))
      }
      expect(fastest).toBeLessThanOrEqual(6.00001)
      expect(slowest).toBeGreaterThanOrEqual(-1e-6)
      expect(clearance, 'vehicle ' + i).toBeGreaterThan(32)
    }
  })
})

describe('A12 turn', () => {
  it('keeps the 150-person example separate from the timetable', () => {
    const p = ON_TIME
    expect([p.deplane, p.boarding, p.seated, p.closed, p.ready, p.push, p.takeoff]).toEqual([9.5, 28, 40.5, 44, 44, 46, 54])
    expect([clock(-6), clock(p.deplane, true), clock(60), clock(420)]).toEqual(['16:54', '17:09:30', '18:00', '00:00'])
    expect(ground(3, p).passengers).toBe(CAPACITY - 20)
    expect(ground(12, p).passengers).toBe(0)
    expect(ground(30, p).passengers).toBe(24)
    expect(ground(44, p).passengers).toBe(CAPACITY)
  })
  it('confirms the bridge is docked before opening and clear only after the door shuts', () => {
    expect(ground(1.94, ON_TIME).doors).toBe(0)
    expect(ground(1.96, ON_TIME).bridge).toBe(1)
    expect(ground(43, ON_TIME)).toMatchObject({ doors: 0, bridge: 1 })
    expect(ground(44, ON_TIME)).toMatchObject({ doors: 0, bridge: 0 })
  })
  it('gives the same ten minutes a different end, depending on who stands behind them', () => {
    const [bags, fuel] = TASKS.map(task => plan({ task, delay: 10 }))
    expect([bags.push - TARGET, bags.next, bags.boarding, bags.fuel]).toEqual([2, 0, ON_TIME.boarding, ON_TIME.fuel])
    expect([fuel.push - TARGET, fuel.next, fuel.boarding, fuel.bags]).toEqual([8, 4, ON_TIME.boarding + 10, ON_TIME.bags])
    expect([bags.absorbed, fuel.absorbed]).toEqual([8, 2])
    for (const [task, slack] of [['bags', 8], ['fuel', 2]] as const) {
      expect(plan({ task, delay: slack }).push).toBe(TARGET)
      expect(plan({ task, delay: slack + .5 }).push).toBe(TARGET + .5)
    }
  })
  it('clamps non-finite, early and excessively late input', () => {
    expect([NaN, -4, 2.7, 40].map(delay => plan({ ...DEFAULTS, delay }).late)).toEqual([0, 0, 2.7, MOST])
  })
  it('never departs before both doors, vehicles and the bridge are clear', () => {
    for (const task of TASKS) {
      let previous = 0
      for (let delay = 0; delay <= MOST; delay += .5) {
        const p = plan({ task, delay }), s = ground(p.push, p)
        expect(p.boarding).toBeGreaterThanOrEqual(Math.max(p.clean, p.catering, p.fuel) + 2)
        expect(p.push).toBeGreaterThanOrEqual(Math.max(p.bags, p.closed))
        expect(p.slip).toBeGreaterThanOrEqual(previous)
        expect([s.belt, s.doors, s.bridge, s.cargo, s.catering, s.fuel, s.cleaner]).toEqual(Array(7).fill(0))
        previous = p.slip
      }
    }
  })
  it('lets the sun sink all evening without ever setting on the longest delay', () => {
    let height = 1
    for (let m = -4; m <= 75; m++) {
      const [x, y, z] = sunAt(m)
      expect(Math.hypot(x, y, z)).toBeCloseTo(1)
      expect(x).toBeLessThan(-.9)
      expect(y).toBeLessThan(height)
      expect(y).toBeGreaterThan(.01)
      height = y
    }
  })
})

describe('the clock a visitor can lean on', () => {
  it('covers the longest delay and always ends after the jet has moved', () => {
    for (const lab of labs) {
      const p = plan({ task: LABS[lab].task, delay: MOST })
      expect(minuteAt(lab, 1, p)).toBeGreaterThan(over(p))
      expect(minuteAt(lab, momentAt(lab, 33), p)).toBeCloseTo(33)
      expect(flight(lab, momentAt(lab, p.push), p).x).toBeCloseTo(0)
      expect(flight(lab, momentAt(lab, over(p)), p).x).toBeLessThan(-30)
    }
  })
  it('gives five seconds or more on the road, and the whole on-time story in under half a minute', () => {
    for (const lab of labs) {
      let minute: number = LABS[lab].from, road = 0, all = 0
      while (minute < over(ON_TIME) && all < 60) {
        if (onRoad(lab, minute, ON_TIME)) road += .05
        minute += pace(lab, minute, ON_TIME, false) * .05
        all += .05
      }
      expect(road).toBeGreaterThan(5)
      expect(all).toBeLessThan(30)
    }
  })
  it('says who is waiting, and says it differently for the two vehicles', () => {
    const say = (lab: Lab, minute: number, delay: number) => tell(lab, minute, plan({ task: LABS[lab].task, delay }))
    expect(say('delay', 20, 5)).toContain('谁也没等它')
    expect(say('delay', 27, 11)).toContain('用完了')
    expect(say('delay', over(plan({ task: 'bags', delay: 6 })), 6)).toContain('准点')
    expect(say('delay', over(plan({ task: 'bags', delay: 12 })), 12)).toContain('都在等')
    expect(say('fuel', over(plan({ task: 'fuel', delay: 10 })), 10)).toContain('登机跟着晚')
    expect(say('fuel', over(plan({ task: 'fuel', delay: 2 })), 2)).toContain('准点')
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
  it('rolls the axles backwards and turns the nose with the tug', () => {
    const push = flight('push', .67, ON_TIME)
    expect(push.wheelTravel).toBeLessThan(0)
    expect(push.steering).toBeLessThan(-.2)
    expect(lineUp.rolling(.75).steering).toBeGreaterThan(.2)
    expect(Math.abs(flight('push', 1, ON_TIME).steering)).toBe(0)
  })
  it('keeps the towing pin at the nose axle throughout the reverse turn', () => {
    const length = TOW.hitch + TOW.arm
    for (let n = 0; n <= 88; n++) {
      const s = flight('push', n / 100, ON_TIME)
      const tug = tugPose(s)
      expect(tug.x + length * Math.cos(tug.yaw)).toBeCloseTo(s.x + TOW.nose * Math.cos(s.yaw), 6)
      expect(tug.z - length * Math.sin(tug.yaw)).toBeCloseTo(s.z - TOW.nose * Math.sin(s.yaw), 6)
    }
  })
  it('allows every shot to be scrubbed and entered directly', () => {
    for (const [shot] of BOOK) {
      let last = -Infinity
      for (let n = 0; n <= 100; n++) {
        const m = minuteAt(shot, n / 100, ON_TIME), pose = flight(shot, n / 100, ON_TIME)
        expect(m).toBeGreaterThanOrEqual(last)
        expect(Object.values(pose).every(Number.isFinite)).toBe(true)
        last = m
      }
    }
  })
})
