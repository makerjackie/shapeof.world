import { describe, expect, it } from 'vitest'

import { signed } from './format'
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
      // The acceleration shown is the net shown over the mass: within 2 kN ÷ mass of the exact one.
      expect(Math.abs(table.accel.up - f.accelUp)).toBeLessThanOrEqual(2000 / f.mass + 1e-9)
      expect(Math.abs(table.accel.along - f.accelEast)).toBeLessThanOrEqual(2000 / f.mass + 1e-9)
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
    const { AERO, EARTH, MERLIN, MERLIN_DERIVED, MISSION } = await import('./vehicle-spec')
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
  })
})
