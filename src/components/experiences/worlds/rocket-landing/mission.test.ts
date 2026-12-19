import { describe, expect, it } from 'vitest'

import { RETURNING_STAGE } from './flight-model'
import { minimumThrustToWeight } from './landing-burn'
import { buildReferenceMission, forcesAt, PHASE_IDS, phaseAt, sampleMission } from './mission'
import { MERLIN_DERIVED, MISSION, STAGE1 } from './vehicle-spec'

const mission = buildReferenceMission()

describe('reference droneship flight', () => {
  it('orders the ten phases in time', () => {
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

  it('reaches the edge of space and comes down on the droneship downrange', () => {
    expect(mission.meco.altitude).toBeGreaterThan(50_000)
    expect(mission.meco.altitude).toBeLessThan(90_000)
    expect(mission.apogee.altitude).toBeGreaterThan(80_000)
    expect(mission.apogee.altitude).toBeLessThan(200_000)
    expect(Math.abs(mission.landing.downrange - MISSION.landingTargetDownrange)).toBeLessThan(2_000)
  })

  it('lights the landing burn where the webcast telemetry shows it and burns about as long', () => {
    // [TD] SAOCOM 1A: landing burn from 5.0 km at 314 m/s, T+436-467 s (31 s).
    expect(mission.landing.ignitionAltitude).toBeCloseTo(MISSION.landingIgnitionAltitude, 0)
    expect(Math.abs(mission.landing.ignitionSpeed - 314) / 314).toBeLessThan(0.12)
    const burn = mission.landing.touchdown - mission.landing.ignition
    expect(burn).toBeGreaterThan(26)
    expect(burn).toBeLessThan(35)
    for (let t = mission.landing.ignition + 0.15; t < mission.landing.touchdown - 0.1; t += 0.25) {
      const sample = sampleMission(mission, t)
      expect(sample.engines).toBe(1)
      expect(sample.throttle).toBeGreaterThanOrEqual(MERLIN_DERIVED.minThrottle - 1e-9)
      expect(sample.throttle).toBeLessThanOrEqual(1)
    }
  })

  it('sets the storyboard moments from the simulation: drift, legs and the last metres', () => {
    const td = mission.events.touchdown
    const at = (dt: number) => sampleMission(mission, td + dt)
    // 20 s out: about 2 km up, a couple of degrees of tilt, legs stowed.
    expect(at(-20).altitude).toBeGreaterThan(1_600)
    expect(at(-20).altitude).toBeLessThan(2_800)
    expect(Math.abs((at(-20).attitude * 180) / Math.PI)).toBeGreaterThan(1)
    expect(Math.abs((at(-20).attitude * 180) / Math.PI)).toBeLessThan(5)
    expect(at(-20).legs).toBe(0)
    // 5 s out: legs part-way open. 3 s out: locked. (Timing 示意.)
    expect(at(-5).legs).toBeGreaterThan(0.3)
    expect(at(-5).legs).toBeLessThan(0.95)
    expect(at(-3).legs).toBe(1)
    expect(at(-3).altitude).toBeGreaterThan(30)
    expect(at(-3).altitude).toBeLessThan(80)
  })

  it('lands softly with propellant to spare and cannot hover at landing mass', () => {
    // The guidance aims for MISSION.touchdownSpeed (示意); the legs take a few m/s.
    expect(mission.landing.touchdownSpeed).toBeGreaterThan(0.5)
    expect(mission.landing.touchdownSpeed).toBeLessThan(2.5)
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

  it('keeps the real sink rate through the last tenth of a second and stops at touchdown', () => {
    const td = mission.events.touchdown
    const before = sampleMission(mission, td - 0.01)
    expect(-before.verticalSpeed).toBeGreaterThan(0.8)
    expect(-before.verticalSpeed).toBeLessThan(2.5)
    expect(before.engines).toBe(1)
    expect(mission.landing.touchdownSink).toBeCloseTo(-before.verticalSpeed, 0)
    const after = sampleMission(mission, td + 0.01)
    expect(after.speed).toBe(0)
    expect(after.engines).toBe(0)
  })

  it('reports forces that add up to the motion on screen (F = ma)', () => {
    for (let t = mission.events.landingBurn + 1; t < mission.events.touchdown - 0.5; t += 1.5) {
      const f = forcesAt(mission, t)
      const dv = sampleMission(mission, t + 0.1).verticalSpeed - sampleMission(mission, t - 0.1).verticalSpeed
      expect(Math.abs(f.accelUp - dv / 0.2), `t=${t.toFixed(1)}`).toBeLessThan(0.4)
      // Thrust over weight grows as the propellant burns; the lowest setting is always above 1.
      expect(f.minThrustToWeight).toBeGreaterThan(1)
    }
    const early = forcesAt(mission, mission.events.landingBurn + 1)
    const late = forcesAt(mission, mission.events.touchdown - 0.5)
    expect(late.minThrustToWeight).toBeGreaterThan(early.minThrustToWeight)
  })

  it('names the engine-off climb and fall between boostback and entry burn', () => {
    const mid = (mission.events.coast + mission.events.entry) / 2
    expect(phaseAt(mission, mid)).toBe('coast')
    expect(sampleMission(mission, mid).engines).toBe(0)
    expect(mission.apogee.time).toBeGreaterThan(mission.events.coast)
    expect(mission.apogee.time).toBeLessThan(mission.events.entry)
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
