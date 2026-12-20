import { describe, expect, it } from 'vitest'

import { guidanceThrottle, guidedBurn, simulateIgnition } from './landing-burn'
import { referenceWindow } from './ignition-window'
import { buildReferenceMission, sampleMission } from './mission'
import {
  decodeThrottle,
  encodeThrottle,
  encodeThrottleWithin,
  heldMoment,
  LEVEL2_START_PERCENT,
  PilotRun,
  pilotSetup,
  PLAY_DT,
  replay,
  summarize,
  windowInGame,
  type ThrottleStep,
} from './play-mode'
import { createDisplayMission, FlightPicture, showReference } from './play-display'
import { MERLIN_DERIVED } from './vehicle-spec'

const mission = buildReferenceMission()
const setup = pilotSetup(mission)
const moment = heldMoment(setup)

/** A careful player for level 2: follows the guidance, a whole percent at a time, every step. */
function botFlight(ignition: number, frame = PLAY_DT): PilotRun {
  const run = new PilotRun(setup, 2)
  run.ignite(ignition, LEVEL2_START_PERCENT)
  for (let t = ignition; t < ignition + 80 && run.outcome === null; t += frame) {
    run.advance(t)
    const p = run.pointAt(t)
    run.setThrottle(t, Math.round(guidanceThrottle({ h: p.h, v: p.v, m: p.m }, setup.burn) * 100))
  }
  return run.finish()
}

describe('the game starts from the reference fall', () => {
  it('12 s before the reference ignition, engine off, about 9.8 km up', () => {
    const start = setup.fall.stateAt(-12)
    expect(start.h).toBeGreaterThan(9_500)
    expect(start.h).toBeLessThan(10_200)
    expect(-start.v).toBeGreaterThan(470)
    expect(-start.v).toBeLessThan(510)
    // Never lit, it reaches the deck half a minute in, at well over 200 m/s.
    expect(setup.unlitImpact).toBeGreaterThan(28)
    expect(setup.unlitImpact).toBeLessThan(32)
    expect(setup.unlitSpeed).toBeGreaterThan(200)
    const unlit = replay(setup, 1, null)
    expect(unlit.outcome).toBe('unlit')
  })

  it('cannot use the lowest setting in level 1: from anywhere in the fall it hits the deck', () => {
    for (let t = 0; t <= 24; t += 0.5) {
      const state = setup.fall.stateAt(-12 + t)
      const run = simulateIgnition(state, state.h, { ...setup.burn, throttle: MERLIN_DERIVED.minThrottle })
      expect(run.outcome).toBe('crash')
      expect(run.impactSpeed).toBeGreaterThan(90)
    }
  })
})

describe('level 1: one press, the throttle held', () => {
  it('holds the throttle of the window panel’s held page (about 69 %)', () => {
    expect(setup.heldThrottle).toBeGreaterThan(0.68)
    expect(setup.heldThrottle).toBeLessThan(0.695)
  })

  it('lands when lit at the best moment: the reference ignition, 5.0 km up', () => {
    expect(moment.best).toBeCloseTo(setup.referenceIgnition, 3)
    expect(moment.altitude).toBeGreaterThan(4_990)
    expect(moment.altitude).toBeLessThan(5_010)
    const run = replay(setup, 1, moment.best)
    expect(run.outcome).toBe('landed')
    expect(run.touchdown?.speed ?? Infinity).toBeLessThan(2)
  })

  it('lands only inside a moment about a hundredth of a second wide', () => {
    const width = moment.late - moment.early
    expect(width).toBeGreaterThan(0.005)
    expect(width).toBeLessThan(0.02)
    expect(replay(setup, 1, moment.early + 0.001).outcome).toBe('landed')
    expect(replay(setup, 1, moment.late - 0.001).outcome).toBe('landed')
    expect(replay(setup, 1, moment.early - 0.002).outcome).toBe('climb')
    expect(replay(setup, 1, moment.late + 0.002).outcome).toBe('crash')
  })

  it('stops in the air and climbs when lit 3 s early (it cannot hover)', () => {
    const run = replay(setup, 1, moment.best - 3)
    expect(run.outcome).toBe('climb')
    expect(run.stop?.h ?? 0).toBeGreaterThan(300)
    expect(run.stop?.h ?? 0).toBeLessThan(480)
    // After the stop it keeps going up: the lowest thrust is still more than the weight.
    const after = run.pointAt((run.stop?.t ?? 0) + 2)
    expect(after.v).toBeGreaterThan(0)
    expect(after.h).toBeGreaterThan(run.stop?.h ?? Infinity)
    const summary = summarize(run)
    expect((summary.minThrust ?? 0) / (summary.weight ?? 1)).toBeGreaterThan(1.5)
  })

  it('hits the deck at 70 to 85 m/s when lit 2 s late, as the held page says (77 m/s)', () => {
    const run = replay(setup, 1, moment.best + 2)
    expect(run.outcome).toBe('crash')
    expect(run.touchdown?.speed ?? 0).toBeGreaterThan(70)
    expect(run.touchdown?.speed ?? 0).toBeLessThan(85)
  })

  it('flies the same burn as landing-burn.ts simulateIgnition', () => {
    for (const offset of [-2, -0.5, 0.5, 2]) {
      const t = moment.best + offset
      const run = replay(setup, 1, t)
      const state = setup.fall.stateAt(-12 + run.ignition!)
      const reference = simulateIgnition(state, state.h, { ...setup.burn, throttle: setup.heldThrottle })
      if (reference.outcome === 'climb') expect(run.stop?.h).toBeCloseTo(reference.stopAltitude, 6)
      else expect(run.touchdown?.speed).toBeCloseTo(reference.impactSpeed, 6)
    }
  })
})

describe('level 2: the throttle moves between 60 % and 100 %', () => {
  it('lands across the ignition window of the panel, which is much wider than level 1’s moment', () => {
    const window = windowInGame(setup)
    const panel = referenceWindow(mission)
    expect(window.from - setup.referenceIgnition).toBeCloseTo(panel.early, 9)
    expect(window.late - window.early).toBeGreaterThan(18)
    for (const offset of [panel.early + 0.5, -5, 0, 5, panel.late - 0.6]) {
      const run = botFlight(setup.referenceIgnition + offset)
      expect(run.outcome, `lit ${offset.toFixed(1)} s from the reference`).toBe('landed')
      expect(run.touchdown?.speed ?? Infinity).toBeLessThan(3)
    }
  })

  it('cannot land when lit too late, even at full throttle', () => {
    const run = new PilotRun(setup, 2)
    run.ignite(setup.referenceIgnition + 11.5, 100)
    run.finish()
    expect(run.outcome).toBe('crash')
    expect(summarize(run).verdict).toBe('late')
  })

  it('runs out of propellant when lit far too early', () => {
    const run = botFlight(setup.referenceIgnition - 12)
    expect(['dry', 'crash']).toContain(run.outcome)
    expect(run.dry).not.toBeNull()
    expect(summarize(run).verdict).toBe('propellant')
  })

  it('replays a live attempt exactly from what a link carries', () => {
    // Played frame by frame at an uneven rate, the throttle moved by "hand".
    const run = new PilotRun(setup, 2)
    let t = 0
    let percent = LEVEL2_START_PERCENT
    for (let frame = 0; t < 60 && run.outcome === null; frame++) {
      t += 0.004 + (frame % 5) * 0.003
      run.advance(t)
      if (run.ignition === null && t > setup.referenceIgnition - 1.3) run.ignite(t, percent)
      if (run.ignition !== null && frame % 7 === 0) {
        const p = run.pointAt(t)
        const want = Math.round(guidanceThrottle({ h: p.h, v: p.v, m: p.m }, setup.burn) * 100)
        percent += Math.sign(want - percent)
        run.setThrottle(t, percent)
      }
    }
    run.finish()
    expect(run.outcome).not.toBeNull()
    const text = encodeThrottle(run.throttleSteps)
    expect(decodeThrottle(text)).toEqual(run.throttleSteps)
    const again = replay(setup, 2, run.ignition, decodeThrottle(text))
    expect(again.outcome).toBe(run.outcome)
    expect(again.touchdown?.speed).toBe(run.touchdown?.speed)
    expect(again.stop?.h).toBe(run.stop?.h)
  })

  it('thins a record too long for a link, and the replay still lands close to the original', () => {
    const run = botFlight(setup.referenceIgnition - 5)
    expect(run.outcome).toBe('landed')
    const exact = encodeThrottle(run.throttleSteps)
    expect(exact.length).toBeGreaterThan(200)
    const { text, exact: kept } = encodeThrottleWithin(run.throttleSteps, 200)
    expect(text.length).toBeLessThanOrEqual(200)
    expect(kept).toBe(false)
    const again = replay(setup, 2, run.ignition, decodeThrottle(text))
    expect(again.outcome).toBe('landed')
    expect(Math.abs((again.touchdown?.speed ?? 99) - (run.touchdown?.speed ?? 0))).toBeLessThan(1.5)
    expect(encodeThrottleWithin(run.throttleSteps, 10_000)).toEqual({ text: exact, exact: true })
  })

  it('keeps a held key short in a link', () => {
    const steps: Array<ThrottleStep> = [{ at: 0, percent: 69 }]
    for (let i = 1; i <= 31; i++) steps.push({ at: i * 2, percent: 69 + i })
    steps.push({ at: 400, percent: 60 })
    const text = encodeThrottle(steps)
    expect(text.length).toBeLessThan(20)
    expect(decodeThrottle(text)).toEqual(steps)
  })
})

describe('level 3: the reference guidance flies it', () => {
  it('is landing-burn.ts guidedBurn from the reference ignition (1.4 m/s)', () => {
    const run = new PilotRun(setup, 3).finish()
    const guided = guidedBurn(setup.fall.stateAt(0), setup.burn)
    expect(run.outcome).toBe('landed')
    expect(run.touchdown?.speed).toBeCloseTo(guided.impactSpeed, 9)
    expect((run.touchdown?.t ?? 0) - (run.ignition ?? 0)).toBeCloseTo(guided.burnDuration, 9)
    expect(run.touchdown?.speed ?? 0).toBeGreaterThan(1.3)
    expect(run.touchdown?.speed ?? 0).toBeLessThan(1.5)
  })

  it('takes over from any moment inside the window, and not after it', () => {
    for (const offset of [-8, 0, 9]) {
      expect(new PilotRun(setup, 3, { autopilotFrom: setup.referenceIgnition + offset }).finish().outcome).toBe('landed')
    }
    expect(new PilotRun(setup, 3, { autopilotFrom: setup.referenceIgnition + 11.5 }).finish().outcome).toBe('crash')
  })
})

describe('the picture', () => {
  it('draws an attempt into the display mission the scene samples, and gives the reference back', () => {
    const display = createDisplayMission(mission)
    const picture = new FlightPicture(mission)
    const run = new PilotRun(setup, 1)
    picture.begin(display, run)
    for (let t = 0; t < 8; t += 1 / 60) picture.update(t)
    run.ignite(8)
    for (let t = 8; t <= run.end; t += 1 / 60) picture.update(t)
    for (const t of [2, 7.99, 8.5, 20, 30]) {
      const s = sampleMission(display, t)
      const p = run.pointAt(t)
      expect(Math.abs(s.altitude - p.h), `height at ${t}`).toBeLessThan(0.05)
      expect(Math.abs(s.verticalSpeed - p.v), `speed at ${t}`).toBeLessThan(0.05)
      expect(s.engines).toBe(p.firing ? 1 : 0)
      // Straight down onto the target ring.
      expect(Math.abs(s.downrange - mission.landing.downrange)).toBeLessThan(0.01)
      expect(Math.abs(s.horizontalSpeed)).toBeLessThan(1e-6)
    }
    // The engine lights at the press itself, not at the next sample.
    expect(sampleMission(display, 7.999).engines).toBe(0)
    expect(sampleMission(display, 8.001).engines).toBe(1)
    // Lit 4 s early it stops in the air: the picture shows it climbing.
    expect(run.outcome).toBe('climb')
    const top = sampleMission(display, run.end)
    expect(top.altitude).toBeGreaterThan(run.stop?.h ?? Infinity)
    expect(top.legs).toBeGreaterThanOrEqual(0)
    showReference(display, mission)
    for (const t of [100, 415, 440, 445.6]) expect(sampleMission(display, t)).toEqual(sampleMission(mission, t))
  })

  it('stands the stage on the deck after a landing, legs open', () => {
    const display = createDisplayMission(mission)
    const picture = new FlightPicture(mission)
    const run = replay(setup, 1, moment.best)
    picture.begin(display, run)
    picture.complete()
    const td = run.touchdown?.t ?? 0
    const before = sampleMission(display, td - 0.5)
    expect(before.altitude).toBeGreaterThan(0)
    expect(before.altitude).toBeLessThan(5)
    const after = sampleMission(display, td + 1)
    expect(after.altitude).toBeCloseTo(0, 6)
    expect(after.engines).toBe(0)
    expect(after.legs).toBeCloseTo(1, 6)
    expect(display.duration).toBeGreaterThanOrEqual(run.end - PLAY_DT)
  })
})
