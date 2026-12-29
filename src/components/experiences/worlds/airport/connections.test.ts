import { describe, expect, it } from 'vitest'
import { baggageTrain, beltPose, CLEAR_CHUTE, dispatchAt, diverter, equipmentAt, firstDolly, handoff, highLoaderPose, neighbour, returnTrain, routeLength, SCAN_AT, STAGING } from './connections'
import { DEFAULTS, ground, plan, TASKS } from './model'
import { DOLLY, dollyPose } from './dolly'
import { SERVICE_STAIRS } from './bridge'

describe('from the scan to the belt loader', () => {
  it('sounds the scan when the case reaches the beam and follows the curved branch', () => {
    expect(beltPose(8 + (routeLength - 8) * SCAN_AT).z).toBeCloseTo(-30.07)
    const poses = [beltPose(routeLength), handoff(0), handoff(CLEAR_CHUTE), firstDolly(baggageTrain(CLEAR_CHUTE))]
    for (const [a, b] of [[0, 1], [2, 3]]) {
      for (const key of ['x', 'y', 'z', 'yaw'] as const) expect(poses[a][key]).toBeCloseTo(poses[b][key])
    }
  })
  it('clears the adjacent two bags and guides the transfer bag around the outside of the bend', () => {
    let gap = Infinity
    for (let i = 0; i < 300; i++) {
      const d = 20.8 + i * .02
      const a = diverter(d)
      for (const n of [-1, 0, 1]) {
        const q = beltPose(neighbour(d, n), !n)
        const c = Math.cos(q.yaw), s = Math.sin(q.yaw)
        for (let j = 0; j <= 30; j++) {
          const x = 44.48 + .046 * j * Math.sin(a) - q.x
          const z = -23.7 + .046 * j * Math.cos(a) - q.z
          gap = Math.min(gap, Math.max(Math.abs(x * c - z * s) - .418, Math.abs(x * s + z * c) - .258))
        }
      }
    }
    expect(gap).toBeGreaterThan(.04)
  })
  it('keeps all drawbars connected even while seeking around the ninety-degree turn', () => {
    for (let i = 100; i >= 0; i--) {
      const t = baggageTrain(i / 100)
      let x: number = -DOLLY.tractorPin, z = 0, yaw = 0
      for (let n = 0; n < 3; n++) {
        const a = dollyPose(t.angles, n)
        const c = Math.cos(a.yaw), s = Math.sin(a.yaw)
        expect(Math.abs(yaw - a.yaw)).toBeLessThan(.52)
        expect(a.x + DOLLY.eye * c).toBeCloseTo(x)
        expect(a.z - DOLLY.eye * s).toBeCloseTo(z)
        x = a.x - (DOLLY.spacing - DOLLY.eye) * c
        z = a.z + (DOLLY.spacing - DOLLY.eye) * s
        yaw = a.yaw
      }
    }
    const finish = firstDolly(baggageTrain(1))
    expect(finish.x).toBeCloseTo(10.64)
    expect(finish.z).toBeCloseTo(10.8)
    expect(finish.yaw).toBeCloseTo(-Math.PI)
  })
  it('leaves the entire baggage train lane clear under the bridge', () => {
    const { x, z, width, landing, count, tread } = SERVICE_STAIRS
    const bottom = z + landing + count * tread
    let gap = Infinity, passes = 0
    for (let i = 0; i <= 400; i++) {
      const train = baggageTrain(i / 400)
      for (const a of [{ x: 0, z: 0 }, ...train.angles.map((_, j) => dollyPose(train.angles, j))]) {
        const X = train.x + a.x * Math.cos(train.yaw) + a.z * Math.sin(train.yaw)
        const Z = train.z - a.x * Math.sin(train.yaw) + a.z * Math.cos(train.yaw)
        if (Z < z - 1.8 || Z > bottom + 1.8) continue
        passes++
        gap = Math.min(gap, x - width / 2 - X - .98)
      }
    }
    expect(passes).toBeGreaterThan(0)
    expect(gap).toBeGreaterThan(1.5)
  })
  it('takes both trains back around the equipment, clear of the fuel line', () => {
    expect(returnTrain(0)).toEqual(baggageTrain(1))
    expect(returnTrain(1).x).toBeCloseTo(25.7)
    expect(returnTrain(1).yaw).toBeCloseTo(-Math.PI / 2)
    let clearance = Infinity
    for (let i = 0; i <= 500; i++) {
      const t = returnTrain(i / 500)
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw)
      const bodies = [{ x: 0, z: 0, yaw: 0 }, ...t.angles.map((_, n) => dollyPose(t.angles, n))]
      for (const axle of bodies) {
        const x = t.x + c * axle.x + s * axle.z, z = t.z - s * axle.x + c * axle.z
        // The hose stays west of x=0. The tanker nose is near (2.1,20.6).
        // Bound each body by its plan-view circumscribed circle.
        clearance = Math.min(clearance, x, Math.hypot(Math.max(0, x - 2.1), Math.max(0, 19.25 - z)))
      }
    }
    expect(clearance).toBeGreaterThan(1.9)
  })
  it('never drives the tanker or its hose through a train that is running late', () => {
    // The tanker waits beside the wing for as long as it is held.
    for (const delay of [0, 7, 20]) {
      const p = plan({ task: 'fuel', delay })
      expect(equipmentAt(7.99 + delay, p).tanker).toBe(0)
      expect(equipmentAt(9.11 + delay, p).tanker).toBe(1)
      expect(ground(9.1 + delay, p).fuel).toBe(0)
      expect(dispatchAt(13 + delay, plan({ task: 'bags', delay }))).toBe(0)
      expect(dispatchAt(18 + delay, plan({ task: 'bags', delay }))).toBe(1)
    }
  })
  it('parks the high-loader in its own bay and leaves the tanker room to finish first or last', () => {
    const parked = highLoaderPose(0)
    expect(parked.x).toBeCloseTo(STAGING.x)
    expect(parked.z).toBeCloseTo(STAGING.catering)
    expect(parked.yaw).toBeCloseTo(0)
    const docked = highLoaderPose(1)
    expect(docked.x).toBeCloseTo(-10.73)
    expect(docked.z).toBeCloseTo(6.57)
    expect(docked.yaw).toBeCloseTo(Math.PI / 2)
    // No corner of the lowered 8.5 m truck touches the stationary tanker.
    let separation = Infinity
    for (let i = 0; i <= 300; i++) {
      const t = highLoaderPose(i / 300), c = Math.cos(t.yaw), s = Math.sin(t.yaw)
      for (const x of [-4.27, 4.27]) for (const z of [-1.23, 1.23]) {
        const X = t.x + c * x + s * z, Z = t.z - s * x + c * z
        separation = Math.min(separation, Math.max(-7.6 - X, Math.abs(Z - STAGING.tanker) - 1.24))
      }
    }
    expect(separation).toBeGreaterThan(.4)
  })
  it('retracts the lift and hose before departing and moves the belt clear before closing', () => {
    const failures = []
    for (const task of TASKS) for (const delay of [0, 10, 20]) {
      const p = plan({ ...DEFAULTS, task, delay })
      for (let j = 0; j <= p.push * 60; j++) {
        const m = j / 60
        const s = ground(m, p), e = equipmentAt(m, p)
        if (s.catering > 0 && e.lift < 1 || s.fuel > 0 && e.tanker < 1
          || s.belt > 0 && s.cargo < 1 || e.advance > 9.37 && s.belt < 1
          || s.transfer > 0 && s.transfer < 1 && e.advance < 11 - 1e-5) {
          failures.push({ task, delay, m })
          break
        }
      }
    }
    expect(failures).toEqual([])
  })
})
