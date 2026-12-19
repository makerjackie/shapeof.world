/**
 * The last seconds: why the stage cannot hover, and when to light the engine.
 *
 * At minimum throttle one engine still pushes harder than the nearly empty stage weighs
 * (thrust-to-weight above 1), so the stage cannot hold still in the air. It has to light at the
 * one altitude from which a single burn brings speed and height to zero together. Light too
 * early and it stops above the deck and climbs again; too late and it reaches the ground still
 * falling.
 *
 * Model: the 1D vertical point mass of flight-model.ts (thrust with ambient pressure, drag,
 * gravity, falling mass), fixed throttle during the burn. Thresholds for "landed" are 示意.
 */

import { ambientPressure } from './atmosphere'
import {
  COAST,
  engineThrust,
  gravityAt,
  RETURNING_STAGE,
  stepVertical,
  type Burn,
  type Vehicle,
  type Vertical,
} from './flight-model'
import { EARTH, LANDING, MISSION } from './vehicle-spec'

export type LandingOutcome = 'landed' | 'crash' | 'climb'

export type LandingSetup = {
  vehicle: Vehicle
  engines: number
  /** Throttle as a fraction of rated flow, held for the whole burn. */
  throttle: number
  /** Integrator step, s. */
  dt: number
}

export const DEFAULT_LANDING: LandingSetup = {
  vehicle: RETURNING_STAGE,
  engines: MISSION.landingEngines,
  throttle: MISSION.landingThrottle,
  dt: 0.01,
}

/** Thrust over weight at a given mass and altitude. */
export function thrustToWeight(vehicle: Vehicle, mass: number, throttle: number, engines = 1, altitude = 0): number {
  const thrust = engines * engineThrust(vehicle.propulsion, throttle, ambientPressure(altitude))
  return thrust / (mass * gravityAt(altitude))
}

/** Thrust over weight with the engines at their lowest setting, at sea level by default. */
export function minimumThrustToWeight(vehicle: Vehicle, mass: number, engines = 1, altitude = 0): number {
  return thrustToWeight(vehicle, mass, vehicle.propulsion.minThrottle, engines, altitude)
}

function lerpVertical(a: Vertical, b: Vertical, k: number): Vertical {
  return { h: a.h + (b.h - a.h) * k, v: a.v + (b.v - a.v) * k, m: a.m + (b.m - a.m) * k }
}

/** Fall with the engines off until reaching `altitude` (exactly, by interpolation). */
export function coastDown(initial: Vertical, altitude: number, setup: LandingSetup): { state: Vertical; time: number } {
  let state = initial
  let time = 0
  if (state.h <= altitude) return { state, time }
  for (let i = 0; i < 1e6; i++) {
    const next = stepVertical(state, setup.dt, COAST, setup.vehicle)
    if (next.h <= altitude) {
      const k = (state.h - altitude) / (state.h - next.h)
      return { state: { ...lerpVertical(state, next, k), h: altitude }, time: time + setup.dt * k }
    }
    state = next
    time += setup.dt
  }
  throw new Error('coastDown did not reach the target altitude')
}

/** Burn until the vertical speed reaches zero or the stage reaches the ground. */
export function burnToStop(
  initial: Vertical,
  setup: LandingSetup,
): { state: Vertical; time: number; stopped: boolean } {
  const burn: Burn = { engines: setup.engines, throttle: setup.throttle }
  let state = initial
  let time = 0
  if (state.v >= 0) return { state, time, stopped: true }
  for (let i = 0; i < 1e6; i++) {
    const next = stepVertical(state, setup.dt, burn, setup.vehicle)
    const groundK = next.h <= 0 ? state.h / (state.h - next.h) : Infinity
    const stopK = next.v >= 0 ? -state.v / (next.v - state.v) : Infinity
    if (groundK <= 1 || stopK <= 1) {
      if (stopK <= groundK) {
        return { state: { ...lerpVertical(state, next, stopK), v: 0 }, time: time + setup.dt * stopK, stopped: true }
      }
      return { state: { ...lerpVertical(state, next, groundK), h: 0 }, time: time + setup.dt * groundK, stopped: false }
    }
    state = next
    time += setup.dt
  }
  throw new Error('burnToStop did not finish')
}

export type LandingResult = {
  outcome: LandingOutcome
  ignitionAltitude: number
  /** Downward speed at ignition, m/s. */
  ignitionSpeed: number
  /** Time from the given state to ignition, s. */
  ignitionTime: number
  burnDuration: number
  /** Where the vertical speed reached zero, m; 0 if it reached the ground first. */
  stopAltitude: number
  /** Speed at ground contact, m/s; 0 if it stopped above the ground. */
  impactSpeed: number
  propellantUsed: number
  finalMass: number
  /**
   * Signed miss used by the solver: the stop altitude when it stops in the air, or minus the
   * height it would still need to stop (v² / 2g0) when it reaches the ground. Zero is perfect.
   */
  miss: number
}

function classify(stopped: boolean, stopAltitude: number, impactSpeed: number): LandingOutcome {
  if (!stopped) return impactSpeed <= LANDING.safeTouchdownSpeed ? 'landed' : 'crash'
  return stopAltitude <= LANDING.stopTolerance ? 'landed' : 'climb'
}

/** Light the engine when falling through `ignitionAltitude` and see what happens. */
export function simulateIgnition(initial: Vertical, ignitionAltitude: number, setup: LandingSetup = DEFAULT_LANDING): LandingResult {
  const target = Math.max(0, Math.min(initial.h, ignitionAltitude))
  const coast = coastDown(initial, target, setup)
  const burn = burnToStop(coast.state, setup)
  const stopAltitude = burn.stopped ? burn.state.h : 0
  const impactSpeed = burn.stopped ? 0 : Math.max(0, -burn.state.v)
  return {
    outcome: classify(burn.stopped, stopAltitude, impactSpeed),
    ignitionAltitude: target,
    ignitionSpeed: Math.max(0, -coast.state.v),
    ignitionTime: coast.time,
    burnDuration: burn.time,
    stopAltitude,
    impactSpeed,
    propellantUsed: coast.state.m - burn.state.m,
    finalMass: burn.state.m,
    miss: burn.stopped ? stopAltitude : -(impactSpeed * impactSpeed) / (2 * EARTH.g0),
  }
}

/**
 * The ignition altitude from which one burn at the set throttle brings speed and height to zero
 * together. `feasible` is false when even lighting right now cannot stop the stage in time.
 */
export function solveIgnitionAltitude(
  initial: Vertical,
  setup: LandingSetup = DEFAULT_LANDING,
): LandingResult & { feasible: boolean } {
  const now = simulateIgnition(initial, initial.h, setup)
  if (now.miss < 0) return { ...now, feasible: false }
  let low = 0
  let high = initial.h
  for (let i = 0; i < 80 && high - low > 1e-4; i++) {
    const middle = (low + high) / 2
    if (simulateIgnition(initial, middle, setup).miss > 0) high = middle
    else low = middle
  }
  return { ...simulateIgnition(initial, (low + high) / 2, setup), feasible: true }
}

export type BurnTracePoint = { t: number; h: number; v: number; m: number; firing: boolean }

/** Time history of one attempt, for charts. */
export function traceIgnition(
  initial: Vertical,
  ignitionAltitude: number,
  setup: LandingSetup = DEFAULT_LANDING,
  every = 0.1,
): Array<BurnTracePoint> {
  const points: Array<BurnTracePoint> = []
  const burn: Burn = { engines: setup.engines, throttle: setup.throttle }
  let state = initial
  let t = 0
  let firing = state.h <= ignitionAltitude
  let nextSample = 0
  for (let i = 0; i < 1e6; i++) {
    if (t >= nextSample - 1e-9) {
      points.push({ t, h: state.h, v: state.v, m: state.m, firing })
      nextSample += every
    }
    if (state.h <= 0 || (firing && state.v >= 0)) break
    const next = stepVertical(state, setup.dt, firing ? burn : COAST, setup.vehicle)
    if (!firing && next.h <= ignitionAltitude) firing = true
    state = next
    t += setup.dt
  }
  points.push({ t, h: Math.max(0, state.h), v: state.v, m: state.m, firing })
  return points
}
