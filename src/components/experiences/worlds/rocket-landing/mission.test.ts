import { describe, expect, it } from 'vitest'

import { RETURNING_STAGE } from './flight-model'
import { minimumThrustToWeight } from './landing-burn'
import { buildReferenceMission, PHASE_IDS, phaseAt, sampleMission } from './mission'
import { STAGE1 } from './vehicle-spec'

const mission = buildReferenceMission()

describe('reference return-to-launch-site flight', () => {
  it('orders the nine phases in time', () => {
    const times = PHASE_IDS.map((id) => mission.events[id])
    for (let i = 1; i < times.length; i++) expect(times[i], PHASE_IDS[i]).toBeGreaterThan(times[i - 1])
    expect(mission.duration).toBeGreaterThan(mission.events.touchdown)
  })

  it('cuts off and separates on a timeline close to the published sample missions', () => {
    // Falcon user's guide Tables 10-3/10-4: max Q at T+67-74 s, MECO at T+145-147 s and
    // separation 3-4 s later (those are not return-to-launch-site flights, so allow a margin).
    expect(mission.maxQ.time).toBeGreaterThan(50)
    expect(mission.maxQ.time).toBeLessThan(90)
    expect(mission.meco.time).toBeGreaterThan(120)
    expect(mission.meco.time).toBeLessThan(160)
    expect(mission.separation.time - mission.meco.time).toBeCloseTo(3, 6)
  })

  it('reaches the edge of space and comes back near the launch site', () => {
    expect(mission.meco.altitude).toBeGreaterThan(50_000)
    expect(mission.meco.altitude).toBeLessThan(90_000)
    expect(mission.apogee.altitude).toBeGreaterThan(80_000)
    expect(mission.apogee.altitude).toBeLessThan(200_000)
    expect(Math.abs(mission.landing.downrange)).toBeLessThan(8_000)
  })

  it('lands softly with propellant to spare and cannot hover at landing mass', () => {
    expect(mission.landing.touchdownSpeed).toBeLessThan(1)
    expect(mission.landing.propellant).toBeGreaterThan(300)
    expect(minimumThrustToWeight(RETURNING_STAGE, mission.landing.mass)).toBeGreaterThan(1)
    const end = sampleMission(mission, mission.duration)
    expect(end.altitude).toBeLessThan(1)
    expect(end.speed).toBe(0)
    expect(end.legs).toBe(1)
  })

  it('samples continuously and reports the phase at any time', () => {
    let previous = sampleMission(mission, 0)
    expect(previous.phase).toBe('liftoff')
    expect(previous.stackAttached).toBe(true)
    for (let t = 0.05; t <= mission.duration; t += 0.05) {
      const sample = sampleMission(mission, t)
      // No teleporting: position changes no more than speed allows.
      const moved = Math.hypot(sample.x - previous.x, sample.y - previous.y)
      expect(moved, `t=${t.toFixed(2)}`).toBeLessThan(Math.max(previous.speed, sample.speed) * 0.05 + 1)
      expect(Number.isFinite(sample.attitude)).toBe(true)
      previous = sample
    }
    expect(phaseAt(mission, mission.events.entry + 0.01)).toBe('entry')
    expect(sampleMission(mission, mission.events.boostback + 1).engines).toBe(3)
    expect(sampleMission(mission, mission.events.landingBurn + 1).engines).toBe(1)
    expect(sampleMission(mission, mission.separation.time + 1).stackAttached).toBe(false)
    expect(sampleMission(mission, mission.events.legs - 1).legs).toBe(0)
  })

  it('drops the upper stack at separation without blending the two masses', () => {
    const before = sampleMission(mission, mission.separation.time - 0.5)
    const after = sampleMission(mission, mission.separation.time + 0.5)
    expect(before.stackAttached).toBe(true)
    expect(after.stackAttached).toBe(false)
    for (let t = mission.separation.time - 0.3; t <= mission.separation.time + 0.3; t += 0.01) {
      const sample = sampleMission(mission, t)
      const nearBefore = Math.abs(sample.mass - before.mass) < 500
      const nearAfter = Math.abs(sample.mass - after.mass) < 500
      expect(nearBefore || nearAfter, `t=${t.toFixed(2)} mass=${sample.mass.toFixed(0)}`).toBe(true)
      expect(sample.propellant).toBeGreaterThan(0.1 * STAGE1.propellantMass)
    }
  })

  it('keeps stage-1 propellant within the load', () => {
    for (let t = 0; t <= mission.duration; t += 1) {
      const sample = sampleMission(mission, t)
      expect(sample.propellant).toBeGreaterThanOrEqual(0)
      expect(sample.propellant).toBeLessThanOrEqual(STAGE1.propellantMass + 1e-6)
    }
  })
})
