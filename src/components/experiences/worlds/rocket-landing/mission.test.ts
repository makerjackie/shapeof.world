import { describe, expect, it } from 'vitest'

import { RETURNING_STAGE } from './flight-model'
import { minimumThrustToWeight } from './landing-burn'
import { forceRows } from './force-panel'
import { buildReferenceMission, contactAt, forcesAt, PHASE_IDS, phaseAt, sampleMission, trajectoryAcceleration, type PhaseId } from './mission'
import { MERLIN_DERIVED, MISSION, STAGE1 } from './vehicle-spec'

const mission = buildReferenceMission()

describe('reference droneship flight', () => {
  it('switches the engines at the same instant as the phase card', () => {
    // r3 science review: at T+144.7, 183.1 and 415.9 the card and the engines disagreed for 0.1 s.
    const switches: Array<[PhaseId, number, number]> = [
      ['separation', 9, 0],
      ['boostback', 0, 3],
      ['coast', 3, 0],
      ['entry', 0, 3],
      ['gridfins', 3, 0],
      ['landingBurn', 0, 1],
    ]
    for (const [id, before, after] of switches) {
      const at = mission.events[id]
      for (const step of [0.01, 0.04, 0.09]) {
        expect(phaseAt(mission, at - step)).not.toBe(id)
        expect(sampleMission(mission, at - step).engines, `${id} −${step}`).toBe(before)
        expect(phaseAt(mission, at + step)).toBe(id)
        expect(sampleMission(mission, at + step).engines, `${id} +${step}`).toBe(after)
      }
    }
  })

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

  it('keeps the real sink rate through the last tenth of a second, then the legs stop it', () => {
    const td = mission.events.touchdown
    const before = sampleMission(mission, td - 0.01)
    expect(-before.verticalSpeed).toBeGreaterThan(0.8)
    expect(-before.verticalSpeed).toBeLessThan(2.5)
    expect(before.engines).toBe(1)
    expect(mission.landing.touchdownSink).toBeCloseTo(-before.verticalSpeed, 0)
    // Engine off at contact; the feet stay on the deck while the body sinks through the leg
    // stroke and comes to rest MISSION.legStrokeTime later (示意).
    const contact = sampleMission(mission, td + 0.01)
    expect(contact.engines).toBe(0)
    expect(-contact.verticalSpeed).toBeGreaterThan(1)
    expect(contact.altitude).toBeLessThan(0.01)
    const stroke = mission.landing.stroke.duration
    expect(stroke).toBe(MISSION.legStrokeTime)
    let previousSink = Infinity
    for (let dt = 0.01; dt < stroke; dt += 0.03) {
      const s = sampleMission(mission, td + dt)
      expect(-s.verticalSpeed).toBeLessThan(previousSink)
      expect(Math.abs(s.altitude - contact.altitude)).toBeLessThan(1e-6)
      previousSink = -s.verticalSpeed
    }
    expect(sampleMission(mission, td + stroke + 0.01).speed).toBe(0)
  })

  it('cannot hover at any moment of the landing burn, and that grows as the propellant burns', () => {
    for (let t = mission.events.landingBurn + 1; t < mission.events.touchdown - 0.5; t += 1.5) {
      expect(forcesAt(mission, t).minThrustToWeight).toBeGreaterThan(1)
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

  it('keeps the readout speeds and the vertical acceleration consistent in the landing burn', () => {
    // What a student can check with the timeline: change of the vertical speed readout over
    // 0.2 s against the acceleration row (the frame turns slowly here, so the two agree).
    for (let t = mission.events.landingBurn + 1; t < mission.events.touchdown - 0.5; t += 1.5) {
      const f = forcesAt(mission, t)
      const dv = sampleMission(mission, t + 0.1).verticalSpeed - sampleMission(mission, t - 0.1).verticalSpeed
      expect(Math.abs(f.accelUp - dv / 0.2), `t=${t.toFixed(1)}`).toBeLessThan(0.05)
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

/** Small seeded generator (mulberry32) so the "random" moments are the same on every run. */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('forces panel: F = ma at every moment', () => {
  const td = mission.events.touchdown
  const stroke = mission.landing.stroke.duration
  /**
   * Instants where a force switches on or off. The trajectory is sampled every 0.1 s, so a
   * velocity difference that straddles one of them mixes two different accelerations; the
   * check skips 0.15 s either side.
   */
  const switches = [
    mission.meco.time,
    mission.separation.time,
    mission.boostback.start,
    mission.boostback.end,
    mission.entryBurn.start,
    mission.entryBurn.end,
    mission.landing.ignition,
    td,
    td + stroke,
  ]
  const nearSwitch = (t: number) => switches.some((s) => Math.abs(t - s) < 0.15)
  /** Threshold: listed forces ÷ mass against the trajectory's acceleration, m/s² (about 0.5 % of g). */
  const TOLERANCE = 0.05

  it('lists forces whose sum, divided by the mass, is the acceleration of the flight (240 random moments)', () => {
    const random = seeded(20261219)
    let checked = 0
    let worst = 0
    for (let n = 0; n < 240; n++) {
      const t = 0.2 + random() * (mission.duration - 0.4)
      if (nearSwitch(t)) continue
      const f = forcesAt(mission, t)
      const rows = forceRows(f)
      const sumUp = rows.reduce((sum, row) => sum + row.up, 0)
      const sumAlong = rows.reduce((sum, row) => sum + row.along, 0)
      // The panel's net force is exactly the sum of the rows it lists.
      expect(Math.abs(sumUp - f.netUp), `t=${t.toFixed(2)}`).toBeLessThan(1e-6 * Math.max(1, f.weight))
      expect(Math.abs(sumAlong - f.netEast), `t=${t.toFixed(2)}`).toBeLessThan(1e-6 * Math.max(1, f.weight))
      // And that sum is m·a of the trajectory.
      const a = trajectoryAcceleration(mission, t)
      const error = Math.hypot(sumUp / f.mass - a.up, sumAlong / f.mass - a.east)
      worst = Math.max(worst, error)
      expect(error, `t=${t.toFixed(2)} (${phaseAt(mission, t)}, ${contactAt(mission, t)})`).toBeLessThan(TOLERANCE)
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(200)
    expect(worst).toBeLessThan(TOLERANCE)
  })

  it('also holds through the leg stroke and on the deck (100 random moments after touchdown)', () => {
    const random = seeded(445)
    let checked = 0
    for (let n = 0; n < 100; n++) {
      const t = td + 0.02 + random() * (mission.duration - td - 0.04)
      if (nearSwitch(t)) continue
      const f = forcesAt(mission, t)
      const a = trajectoryAcceleration(mission, t, 0.01)
      expect(Math.abs(f.netUp / f.mass - a.up), `t=${t.toFixed(2)}`).toBeLessThan(TOLERANCE)
      expect(Math.abs(f.netEast / f.mass - a.east), `t=${t.toFixed(2)}`).toBeLessThan(TOLERANCE)
      checked++
    }
    expect(checked).toBeGreaterThanOrEqual(90)
  })

  it('shows the deck holding the stage up once it stands: support equals weight, net force zero', () => {
    for (let t = td + stroke + 0.05; t <= mission.duration; t += 0.37) {
      const f = forcesAt(mission, t)
      expect(f.contact).toBe('deck')
      expect(f.thrust).toBe(0)
      expect(Math.abs(f.deckUp - f.weight)).toBeLessThan(1)
      expect(Math.abs(f.netUp)).toBeLessThan(1)
      expect(f.accelUp).toBeCloseTo(0, 9)
      expect(forceRows(f).map((row) => row.id)).toContain('deck')
    }
  })

  it('shows the legs pushing harder than the weight while they stop the last sink', () => {
    const f = forcesAt(mission, td + stroke / 2)
    expect(f.contact).toBe('stroke')
    expect(f.thrust).toBe(0)
    expect(f.deckUp).toBeGreaterThan(f.weight)
    expect(f.netUp).toBeGreaterThan(0)
    // The sink at contact, taken away at a steady rate over the stroke.
    expect(f.accelUp).toBeCloseTo(mission.landing.touchdownSink / stroke, 6)
    // No deck force in the air.
    expect(forcesAt(mission, td - 0.05).deckUp).toBe(0)
    expect(forceRows(forcesAt(mission, td - 0.05)).map((row) => row.id)).not.toContain('deck')
  })

  it('splits the thrust into vertical and horizontal parts that add back to the total', () => {
    const random = seeded(7)
    for (let n = 0; n < 150; n++) {
      const t = random() * td
      const f = forcesAt(mission, t)
      expect(Math.abs(Math.hypot(f.thrustUp, f.thrustEast) - f.thrust), `t=${t.toFixed(2)}`).toBeLessThan(1e-6 * Math.max(1, f.thrust))
      expect(f.thrustToWeight).toBeCloseTo(f.thrust / f.weight, 9)
    }
    // Boostback: three engines push horizontally back toward the launch site, so the vertical
    // part is zero while the total over the weight is well above 1.
    const mid = (mission.boostback.start + mission.boostback.end) / 2
    const f = forcesAt(mission, mid)
    expect(sampleMission(mission, mid).engines).toBe(MISSION.boostbackEngines)
    expect(Math.abs(f.thrustUp)).toBeLessThan(1)
    expect(f.thrustEast).toBeLessThan(-0.99 * f.thrust)
    expect(f.thrustToWeight).toBeGreaterThan(3)
    // The horizontal speed changes sign during the boostback: forward, then back.
    expect(sampleMission(mission, mission.boostback.start + 0.5).horizontalSpeed).toBeGreaterThan(1000)
    expect(sampleMission(mission, mission.boostback.end - 0.5).horizontalSpeed).toBeLessThan(-100)
  })
})
