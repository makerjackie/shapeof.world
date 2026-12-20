import { describe, expect, it } from 'vitest'

import { fixed, signed } from './format'
import { forceTable, kiloNewtons, thrustLean } from './force-panel'
import { buildReferenceMission, forcesAt } from './mission'

const mission = buildReferenceMission()

describe('forces panel on screen', () => {
  it('adds up as shown: the net row is the sum of the rounded rows, within 2 kN of the exact net', () => {
    for (let n = 0; n <= 300; n++) {
      const t = (mission.duration * n) / 300
      const f = forcesAt(mission, t)
      const table = forceTable(f)
      const up = table.rows.reduce((sum, row) => sum + row.up, 0)
      const along = table.rows.reduce((sum, row) => sum + row.along, 0)
      expect(table.net.up, `t=${t.toFixed(1)}`).toBe(up)
      expect(table.net.along, `t=${t.toFixed(1)}`).toBe(along)
      expect(Math.abs(table.net.up - f.netUp / 1000)).toBeLessThanOrEqual(2)
      expect(Math.abs(table.net.along - f.netEast / 1000)).toBeLessThanOrEqual(2)
      // The acceleration shown is the net shown over the mass shown, so a student's division of
      // the two numbers on screen gives it to the last digit...
      expect(Number((table.net.up / table.massTonnes).toFixed(1))).toBe(Number(table.accel.up.toFixed(1)))
      expect(table.massTonnes).toBe(Number((f.mass / 1000).toFixed(1)))
      // ...and it stays within the rounding of the two (2 kN, 0.05 t) of the exact acceleration.
      const slack = (a: number) => 2000 / f.mass + (Math.abs(a) * 50) / f.mass + 1e-9
      expect(Math.abs(table.accel.up - f.accelUp)).toBeLessThanOrEqual(slack(f.accelUp))
      expect(Math.abs(table.accel.along - f.accelEast)).toBeLessThanOrEqual(slack(f.accelEast))
      expect(Math.abs(table.accel.up - f.accelUp)).toBeLessThan(0.15)
      for (const row of table.rows) {
        expect(Object.is(row.up, -0)).toBe(false)
        expect(Object.is(row.along, -0)).toBe(false)
      }
    }
  })

  it('lists the deck after touchdown and balances the weight there', () => {
    const t = mission.events.touchdown + 3
    const table = forceTable(forcesAt(mission, t))
    const deck = table.rows.find((row) => row.id === 'deck')
    const gravity = table.rows.find((row) => row.id === 'gravity')
    expect(deck).toBeDefined()
    expect(deck!.up).toBe(-gravity!.up)
    expect(table.net.up).toBe(0)
    expect(table.accel.up).toBeCloseTo(0, 9)
  })

  it('says which way the thrust leans', () => {
    const mid = (mission.boostback.start + mission.boostback.end) / 2
    expect(thrustLean(forcesAt(mission, mid))).toEqual({ degrees: 90, toward: 'back' })
    expect(thrustLean(forcesAt(mission, mission.events.touchdown + 1)).toward).toBe('none')
    expect(thrustLean(forcesAt(mission, 100)).toward).toBe('downrange')
  })

  it('divides as the reviewer did at the boostback: −2,742 ÷ 44.3 shows −61.9', () => {
    // r3 science review: −2,742 ÷ 44.3 = −61.90 but the panel showed −61.8 (unrounded mass).
    for (let t = mission.boostback.start + 0.5; t < mission.boostback.end - 0.5; t += 0.5) {
      const table = forceTable(forcesAt(mission, t))
      const byHand = Number((table.net.along / table.massTonnes).toFixed(1))
      expect(signed(table.accel.along, 1)).toBe(signed(byHand, 1))
    }
  })

  it('formats signs with a true minus and never shows −0', () => {
    expect(signed(-308)).toBe('−308')
    expect(signed(577)).toBe('+577')
    expect(signed(-0.04, 1)).toBe('0.0')
    expect(signed(-2742)).toBe('−2,742')
    expect(kiloNewtons(-400)).toBe(0)
    expect(Object.is(kiloNewtons(-400), -0)).toBe(false)
  })
})

describe('numbers written into the panel notes', () => {
  // ForcesPanel.tsx and phases.ts quote these as text; keep them in step with vehicle-spec.ts.
  it('match the engine and model figures they describe', async () => {
    const { AERO, EARTH, MERLIN, MERLIN_DERIVED, MISSION, STAGE1, UPPER_STACK } = await import('./vehicle-spec')
    expect(Math.round(MERLIN_DERIVED.minThrottle * 100)).toBe(60)
    expect(Math.round(MERLIN.minThrustSeaLevel / 1000)).toBe(482)
    expect(Math.round(MERLIN.thrustSeaLevel / 1000)).toBe(845)
    expect(Math.round((MERLIN.minThrustSeaLevel / MERLIN.thrustSeaLevel) * 100)).toBe(57)
    // The flow fraction at the lowest setting gives that sea-level thrust: κ·F_vac − p0·A_e.
    const atSeaLevel = MERLIN_DERIVED.minThrottle * MERLIN.thrustVacuum - EARTH.seaLevelPressure * MERLIN_DERIVED.exitArea
    expect(atSeaLevel).toBeCloseTo(MERLIN.minThrustSeaLevel, 3)
    expect(AERO.retroDragFactor).toBe(0.25)
    expect(MISSION.legStrokeTime).toBe(0.3)
    expect(MISSION.touchdownSpeed).toBe(1.4)
    expect(Math.round(mission.landing.touchdownSink * 10) / 10).toBe(1.4)
    // Marked 待核对 on screen: the vacuum thrust and the full propellant load.
    expect(MERLIN.thrustVacuum).toBe(914_000)
    expect(STAGE1.propellantMass).toBe(395_700)
    expect(UPPER_STACK.mass).toBe(127_700)
    // "Other sources say about 40 %: at touchdown lowest thrust ÷ weight would be about 1.3."
    const touchdown = forcesAt(mission, mission.events.touchdown - 0.05)
    expect(Math.round(((0.4 * MERLIN.thrustSeaLevel) / touchdown.weight) * 10) / 10).toBe(1.3)
  })

  it('note the turning of "up" only where it shows: fast sideways, high up', () => {
    // r3 science review: T+125-126 s, 10.75 m/s² on the panel against 11.1 from the readout; the
    // difference is v² ÷ r, about 0.4 m/s² at 1.6 km/s.
    const f = forcesAt(mission, 125.5)
    const curvature = (f.velocityEast * f.velocityEast) / (6_371_000 + f.altitude)
    expect(Math.abs(f.velocityEast)).toBeGreaterThan(500)
    expect(curvature).toBeGreaterThan(0.3)
    expect(curvature).toBeLessThan(0.45)
    const late = forcesAt(mission, mission.events.touchdown - 20)
    expect(Math.abs(late.velocityEast)).toBeLessThan(500)
  })
})

describe('ratios on screen', () => {
  it('divide the numbers as shown, to the last digit (r4 science review: 514 ÷ 326 showed 1.57)', () => {
    for (let n = 0; n <= 400; n++) {
      const t = (mission.events.touchdown * n) / 400
      const f = forcesAt(mission, t)
      const table = forceTable(f)
      if (table.weight <= 0) continue
      expect(fixed(table.minThrustToWeight, 2)).toBe(fixed(table.minThrust / table.weight, 2))
      expect(Math.abs(table.minThrustToWeight - f.minThrustToWeight)).toBeLessThan(0.01)
      const thrust = table.rows.find((row) => row.id === 'thrust')!
      expect(table.totalThrust, `t=${t.toFixed(1)}`).toBe(Math.round(Math.hypot(thrust.up, thrust.along)))
      expect(Math.abs(table.totalThrust - f.thrust / 1000)).toBeLessThanOrEqual(1.5)
      if (table.totalThrust > 0) expect(fixed(table.thrustToWeight, 2)).toBe(fixed(table.totalThrust / table.weight, 2))
    }
  })
})
