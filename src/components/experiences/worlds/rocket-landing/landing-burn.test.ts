import { describe, expect, it } from 'vitest'

import { RETURNING_STAGE, stepVertical, type Vertical } from './flight-model'
import {
  DEFAULT_LANDING,
  minimumThrustToWeight,
  simulateIgnition,
  solveIgnitionAltitude,
  thrustToWeight,
  traceIgnition,
} from './landing-burn'
import { MERLIN_DERIVED, STAGE1 } from './vehicle-spec'

/** A nearly empty stage falling engines first at about terminal speed, 6 km up. 示意 state. */
const APPROACH: Vertical = { h: 6_000, v: -280, m: STAGE1.dryMass + 4_000 }

describe('the stage cannot hover', () => {
  it('has a thrust-to-weight above 1 even at minimum throttle near landing mass', () => {
    // Dry mass plus a few tonnes of residual propellant.
    for (const residual of [0, 2_000, 4_000]) {
      expect(minimumThrustToWeight(RETURNING_STAGE, STAGE1.dryMass + residual)).toBeGreaterThan(1)
    }
  })

  it('therefore climbs again once it has stopped with the engine still lit', () => {
    let state: Vertical = { h: 30, v: 0, m: STAGE1.dryMass + 2_000 }
    const burn = { engines: 1, throttle: MERLIN_DERIVED.minThrottle }
    for (let i = 0; i < 100; i++) state = stepVertical(state, 0.01, burn, RETURNING_STAGE)
    expect(state.v).toBeGreaterThan(0)
    expect(state.h).toBeGreaterThan(30)
  })

  it('reports thrust-to-weight consistently with the throttle', () => {
    const mass = STAGE1.dryMass + 3_000
    expect(thrustToWeight(RETURNING_STAGE, mass, 1)).toBeGreaterThan(minimumThrustToWeight(RETURNING_STAGE, mass))
  })
})

describe('the single-burn landing', () => {
  const solution = solveIgnitionAltitude(APPROACH)

  it('finds an ignition altitude that brings speed and height to zero together', () => {
    expect(solution.feasible).toBe(true)
    expect(solution.ignitionAltitude).toBeGreaterThan(500)
    expect(solution.ignitionAltitude).toBeLessThan(APPROACH.h)
    const check = simulateIgnition(APPROACH, solution.ignitionAltitude)
    expect(check.outcome).toBe('landed')
    expect(check.impactSpeed).toBeLessThan(0.5)
    expect(check.stopAltitude).toBeLessThan(0.5)
    expect(Math.abs(check.miss)).toBeLessThan(0.05)
    expect(check.propellantUsed).toBeGreaterThan(0)
    expect(check.propellantUsed).toBeLessThan(APPROACH.m - STAGE1.dryMass)
  })

  it('stops in the air and flies back up when lit too early', () => {
    const early = simulateIgnition(APPROACH, solution.ignitionAltitude + 150)
    expect(early.outcome).toBe('climb')
    expect(early.stopAltitude).toBeGreaterThan(50)
    expect(early.impactSpeed).toBe(0)
  })

  it('hits the ground still falling when lit too late', () => {
    const late = simulateIgnition(APPROACH, solution.ignitionAltitude - 150)
    expect(late.outcome).toBe('crash')
    expect(late.impactSpeed).toBeGreaterThan(20)
    expect(late.stopAltitude).toBe(0)
  })

  it('misses monotonically with the ignition altitude', () => {
    let previous = -Infinity
    for (let offset = -400; offset <= 400; offset += 100) {
      const miss = simulateIgnition(APPROACH, solution.ignitionAltitude + offset).miss
      expect(miss).toBeGreaterThan(previous)
      previous = miss
    }
  })

  it('lights higher at minimum throttle than at full throttle', () => {
    const gentle = solveIgnitionAltitude(APPROACH, { ...DEFAULT_LANDING, throttle: MERLIN_DERIVED.minThrottle })
    const hard = solveIgnitionAltitude(APPROACH, { ...DEFAULT_LANDING, throttle: 1 })
    expect(gentle.ignitionAltitude).toBeGreaterThan(hard.ignitionAltitude)
    // A harder, shorter burn wastes less propellant fighting gravity.
    expect(hard.propellantUsed).toBeLessThan(gentle.propellantUsed)
  })

  it('reports an impossible approach instead of a fake solution', () => {
    const tooLow = solveIgnitionAltitude({ h: 300, v: -300, m: STAGE1.dryMass + 4_000 })
    expect(tooLow.feasible).toBe(false)
    expect(tooLow.outcome).toBe('crash')
  })

  it('traces the attempt from fall to burn', () => {
    const trace = traceIgnition(APPROACH, solution.ignitionAltitude)
    expect(trace[0].firing).toBe(false)
    expect(trace.at(-1)?.firing).toBe(true)
    expect(trace.at(-1)?.h ?? Infinity).toBeLessThan(1)
  })
})
