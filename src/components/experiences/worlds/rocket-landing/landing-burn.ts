/**
 * The last seconds: why the stage cannot hover, and when to light the engine.
 *
 * At minimum throttle one engine still pushes harder than the nearly empty stage weighs
 * (thrust-to-weight above 1), so the stage cannot hold still in the air: it cannot stop above
 * the deck and wait. One burn has to bring speed and height to zero together.
 *
 * With the throttle held still, that leaves one ignition altitude: light too early and it stops
 * above the deck and climbs again; too late and it reaches the ground still falling
 * (`solveIgnitionAltitude`). The throttle is not held still in flight, though: anywhere between
 * its lowest setting and full, so there is a window of ignition moments that still land
 * (`burnNeed`, `ignitionWindow`). The guidance has to work out the throttle for the moment it
 * actually lit, and keep working it out while it burns (`guidedBurn`).
 *
 * Model: the 1D vertical point mass of flight-model.ts (thrust with ambient pressure, drag,
 * gravity, falling mass). Thresholds for "landed" are 示意 (LANDING in vehicle-spec.ts).
 */

import { ambientPressure } from './atmosphere'
import {
  aeroAt,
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

/**
 * Resolve the last fraction of an integration step. With a nearly perfect
 * ignition the feet can cross the deck AND turn around within that step.
 * First find the minimum of h, then look for contact on the descending side.
 * Linear interpolation between the two ends would miss such a touchdown.
 */
export function burnEvent(
  state: Vertical, next: Vertical, dt: number, burn: Burn, vehicle: Vehicle, checkTurn = true,
) {
  const turns = checkTurn && state.v < 0 && next.v >= 0
  if (!turns && next.h > 0) return null
  const at = (t: number) => stepVertical(state, t, burn, vehicle)
  const first = (end: number, reached: (s: Vertical) => boolean) => {
    let start = 0
    for (let i = 0; i < 28; i++) {
      const mid = (start + end) / 2
      if (reached(at(mid))) end = mid
      else start = mid
    }
    return end
  }
  const limit = turns ? first(dt, s => s.v >= 0) : dt
  if (turns) {
    const bottom = at(limit)
    if (bottom.h >= 0) return { stopped: true, time: limit, state: { ...bottom, v: 0 } }
  }
  const time = first(limit, s => s.h <= 0)
  return { stopped: false, time, state: { ...at(time), h: 0 } }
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
    const event = burnEvent(state, next, setup.dt, burn, setup.vehicle)
    if (event) return { ...event, time: time + event.time }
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

// ---------------------------------------------------------------------------------------
// The ignition window.

/** The same stage with propellant that never runs out: for asking what a burn would need. */
function bottomless(vehicle: Vehicle): Vehicle {
  return { ...vehicle, dryMass: 0 }
}

export type BurnNeed = {
  /**
   * The constant throttle (flow fraction) at which one burn lit now brings speed and height to
   * zero together. It may lie outside what the engine can do (below its lowest setting, or
   * above full).
   */
  throttle: number
  /** Propellant that burn takes, kg. */
  propellantNeeded: number
  /** Propellant still on board when it lights, kg. */
  propellantOnBoard: number
  /** Length of that burn, s. */
  burnDuration: number
}

/**
 * What one burn lit now has to look like to land: the constant throttle that brings speed and
 * height to zero together (searched with propellant that never runs out, so the answer exists
 * even where the real stage would run dry) and the propellant it takes. Regula falsi (Illinois)
 * on the signed miss of `simulateIgnition`, which grows with the throttle. `guess` (a nearby
 * answer, for example the neighbouring moment's) narrows the first bracket.
 */
export function burnNeed(initial: Vertical, setup: LandingSetup = DEFAULT_LANDING, guess?: number): BurnNeed {
  const vehicle = bottomless(setup.vehicle)
  const run = (throttle: number) => simulateIgnition(initial, initial.h, { ...setup, vehicle, throttle })
  const LOWEST = 0.05
  const HIGHEST = 3
  let low = guess === undefined ? 0.2 : Math.max(LOWEST, guess - 0.015)
  let high = guess === undefined ? 2 : Math.min(HIGHEST, guess + 0.015)
  let lowRun = run(low)
  let highRun = run(high)
  // Widen until the answer is bracketed: the miss is negative below it and positive above.
  for (let step = 0.03; lowRun.miss >= 0 && low > LOWEST; step *= 2) {
    high = low
    highRun = lowRun
    low = Math.max(LOWEST, low - step)
    lowRun = run(low)
  }
  for (let step = 0.03; highRun.miss <= 0 && high < HIGHEST; step *= 2) {
    low = high
    lowRun = highRun
    high = Math.min(HIGHEST, high + step)
    highRun = run(high)
  }
  let best = Math.abs(lowRun.miss) <= Math.abs(highRun.miss) ? { throttle: low, run: lowRun } : { throttle: high, run: highRun }
  if (lowRun.miss < 0 && highRun.miss > 0) {
    let side = 0
    for (let i = 0; i < 80; i++) {
      const throttle = (low * highRun.miss - high * lowRun.miss) / (highRun.miss - lowRun.miss)
      const result = run(throttle)
      best = { throttle, run: result }
      // A centimetre of miss is a millionth of the throttle here.
      if (Math.abs(result.miss) < 0.01 || high - low < 1e-7) break
      if (result.miss > 0) {
        high = throttle
        highRun = result
        // Illinois: the same end kept twice in a row halves the other end's weight.
        if (side === 1) lowRun = { ...lowRun, miss: lowRun.miss / 2 }
        side = 1
      } else {
        low = throttle
        lowRun = result
        if (side === -1) highRun = { ...highRun, miss: highRun.miss / 2 }
        side = -1
      }
    }
  }
  return {
    throttle: best.throttle,
    propellantNeeded: best.run.propellantUsed,
    propellantOnBoard: Math.max(0, initial.m - setup.vehicle.dryMass),
    burnDuration: best.run.burnDuration,
  }
}

/**
 * Can a burn lit at this moment land, with the throttle anywhere in the engine's range?
 * - 'early': even the lowest setting stops it above the deck (and it cannot hover).
 * - 'late': even full throttle reaches the deck still falling.
 * - 'propellant': the burn that would land takes more propellant than is left.
 */
export type IgnitionVerdict = 'early' | 'ok' | 'late' | 'propellant'

/**
 * Margins for each limit, positive while it holds: throttle above the lowest setting, below
 * full, and propellant left over (in tonnes, so the three are of similar size near zero).
 */
export function burnMargins(need: BurnNeed, vehicle: Vehicle): Record<Exclude<IgnitionVerdict, 'ok'>, number> {
  return {
    early: need.throttle - vehicle.propulsion.minThrottle,
    late: 1 - need.throttle,
    propellant: (need.propellantOnBoard - need.propellantNeeded) / 1000,
  }
}

export function ignitionVerdict(need: BurnNeed, vehicle: Vehicle): IgnitionVerdict {
  const margins = burnMargins(need, vehicle)
  let worst: IgnitionVerdict = 'ok'
  let lowest = 0
  for (const key of ['late', 'early', 'propellant'] as const) {
    if (margins[key] < lowest) {
      lowest = margins[key]
      worst = key
    }
  }
  return worst
}

export type WindowPoint = BurnNeed & {
  /** Ignition time relative to the reference moment, s (negative: earlier). */
  offset: number
  /** Height and downward speed at ignition, m and m/s. */
  altitude: number
  speed: number
  verdict: IgnitionVerdict
}

export type IgnitionWindow = {
  points: Array<WindowPoint>
  /**
   * Earliest and latest ignition offsets that still land, s, interpolated on the limiting margin
   * between the last grid point that lands and the first that does not.
   */
  early: number
  late: number
  /** What closes each end ('range': the grid ran out first). */
  earlyLimit: Exclude<IgnitionVerdict, 'ok'> | 'range'
  lateLimit: Exclude<IgnitionVerdict, 'ok'> | 'range'
}

/**
 * The ignition window around a reference moment: for each offset on the grid, the state the
 * falling stage is in at that moment (`stateAt`), the burn it would need, and whether the engine
 * can give it. Ends are interpolated between grid points on the margin that fails.
 */
export function ignitionWindow(
  stateAt: (offset: number) => Vertical,
  setup: LandingSetup = DEFAULT_LANDING,
  grid: { from: number; to: number; step: number } = { from: -14, to: 14, step: 1 },
): IgnitionWindow {
  const points: Array<WindowPoint> = []
  const count = Math.round((grid.to - grid.from) / grid.step)
  for (let i = 0; i <= count; i++) {
    const offset = grid.from + i * grid.step
    const state = stateAt(offset)
    const need = burnNeed(state, setup, points.at(-1)?.throttle)
    points.push({ ...need, offset, altitude: state.h, speed: Math.max(0, -state.v), verdict: ignitionVerdict(need, setup.vehicle) })
  }
  // The run of landing points around the reference moment (or the one nearest to it).
  let centre = points.reduce((best, p, i) => (Math.abs(p.offset) < Math.abs(points[best].offset) ? i : best), 0)
  if (points[centre].verdict !== 'ok') {
    const ok = points.map((p, i) => (p.verdict === 'ok' ? i : -1)).filter((i) => i >= 0)
    if (ok.length === 0) return { points, early: NaN, late: NaN, earlyLimit: 'range', lateLimit: 'range' }
    centre = ok.reduce((best, i) => (Math.abs(points[i].offset) < Math.abs(points[best].offset) ? i : best), ok[0])
  }
  let first = centre
  while (first > 0 && points[first - 1].verdict === 'ok') first--
  let last = centre
  while (last < points.length - 1 && points[last + 1].verdict === 'ok') last++
  const edge = (inside: WindowPoint, outside: WindowPoint | undefined) => {
    if (!outside) return { offset: inside.offset, limit: 'range' as const }
    const limit = outside.verdict as Exclude<IgnitionVerdict, 'ok'>
    const a = burnMargins(inside, setup.vehicle)[limit]
    const b = burnMargins(outside, setup.vehicle)[limit]
    const k = a / (a - b)
    return { offset: inside.offset + (outside.offset - inside.offset) * k, limit }
  }
  const start = edge(points[first], points[first - 1])
  const end = edge(points[last], points[last + 1])
  return { points, early: start.offset, late: end.offset, earlyLimit: start.limit, lateLimit: end.limit }
}

/**
 * The throttle the guidance of the reference flight (mission.ts, vertical part) asks for in
 * state `s`: the deceleration that reaches `touchdownSpeed` exactly at the deck,
 * a = (v² − v_td²) / 2h, turned into a throttle within the engine's range.
 */
export function guidanceThrottle(s: Vertical, setup: LandingSetup = DEFAULT_LANDING, touchdownSpeed = MISSION.touchdownSpeed): number {
  const vehicle = setup.vehicle
  const { propulsion } = vehicle
  const sink = Math.max(0, -s.v)
  const need = Math.min(40, Math.max(0, (sink * sink - touchdownSpeed * touchdownSpeed) / (2 * Math.max(s.h, 0.02))))
  const drag = sink > 0 ? aeroAt(vehicle, s.h, sink).dragForce * (vehicle.retroDragFactor ?? 1) : 0
  const thrust = s.m * (need + gravityAt(s.h)) - drag
  const kappa = (thrust / setup.engines + ambientPressure(Math.max(0, s.h)) * propulsion.exitArea) / propulsion.thrustVacuum
  return Math.min(1, Math.max(propulsion.minThrottle, kappa))
}

/**
 * One landing burn flown by the guidance of the reference flight (`guidanceThrottle`): every step
 * it asks for the deceleration that reaches `touchdownSpeed` exactly at the deck and sets the
 * throttle for it within the engine's range. The real stage, propellant included. `onStep` sees
 * every step's starting state, the throttle held over it and the time since ignition.
 */
export function guidedBurn(
  initial: Vertical,
  setup: LandingSetup = DEFAULT_LANDING,
  touchdownSpeed = MISSION.touchdownSpeed,
  onStep?: (state: Vertical, throttle: number, time: number) => void,
): LandingResult {
  const vehicle = setup.vehicle
  let state = initial
  let time = 0
  const commanded = (s: Vertical): Burn => ({ engines: setup.engines, throttle: guidanceThrottle(s, setup, touchdownSpeed) })
  for (let i = 0; i < 1e6; i++) {
    // Hold each command for the whole step, as the reference flight does.
    const command = commanded(state)
    onStep?.(state, command.throttle, time)
    const next = stepVertical(state, setup.dt, command, vehicle)
    const event = burnEvent(state, next, setup.dt, command, vehicle)
    if (event) {
      const { stopped, state: end } = event
      const stopAltitude = stopped ? end.h : 0
      const impactSpeed = stopped ? 0 : Math.max(0, -end.v)
      return {
        outcome: classify(stopped, stopAltitude, impactSpeed),
        ignitionAltitude: initial.h,
        ignitionSpeed: Math.max(0, -initial.v),
        ignitionTime: 0,
        burnDuration: time + event.time,
        stopAltitude,
        impactSpeed,
        propellantUsed: initial.m - end.m,
        finalMass: end.m,
        miss: stopped ? stopAltitude : -(impactSpeed * impactSpeed) / (2 * EARTH.g0),
      }
    }
    state = next
    time += setup.dt
  }
  throw new Error('guidedBurn did not finish')
}
