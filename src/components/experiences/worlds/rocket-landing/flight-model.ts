/**
 * Point-mass flight model, independent of rendering.
 *
 * Forces: thrust (throttle and ambient pressure), drag (Mach-dependent coefficient), and
 * gravity that weakens with altitude. Mass falls as propellant burns. Integration is fixed-step
 * fourth-order Runge-Kutta.
 *
 * Two variants share the same force models:
 * - 1D vertical: altitude and vertical speed, used for the landing-burn problem.
 * - 2D planar: Earth-centred, non-rotating, in the plane of the trajectory, used for the
 *   whole reference flight. Downrange distance is measured along the surface.
 *
 * Simplifications (示意): no Earth rotation or oblateness, no wind, no lift, no attitude
 * dynamics (attitude is scripted by the mission), and engines respond instantly.
 */

import { ambientPressure, standardAtmosphere } from './atmosphere'
import { AERO, EARTH, MERLIN, MERLIN_DERIVED, STAGE1 } from './vehicle-spec'

export type Propulsion = {
  /** Vacuum thrust per engine at full rated flow, N. */
  thrustVacuum: number
  /** Vacuum specific impulse, s. */
  ispVacuum: number
  /** Nozzle exit area per engine, m². */
  exitArea: number
  /** Lowest throttle as a fraction of rated flow. */
  minThrottle: number
}

export type DragCurve = ReadonlyArray<readonly [mach: number, cd: number]>

export type Vehicle = {
  propulsion: Propulsion
  referenceArea: number
  drag: DragCurve
  /** Mass with no stage-1 propellant left (includes anything still attached), kg. */
  dryMass: number
  /**
   * Share of the aerodynamic drag left while the engines fire against the airflow (retro
   * burns). The plume pushes the shock away from the base and takes most of the drag with it.
   * 1 (or absent) keeps the full drag, as on the way up. 示意, see AERO.retroDragFactor.
   */
  retroDragFactor?: number
}

export const MERLIN_PROPULSION: Propulsion = {
  thrustVacuum: MERLIN.thrustVacuum,
  ispVacuum: MERLIN.ispVacuum,
  exitArea: MERLIN_DERIVED.exitArea,
  minThrottle: MERLIN_DERIVED.minThrottle,
}

/** The empty-ish first stage on its way down. */
export const RETURNING_STAGE: Vehicle = {
  propulsion: MERLIN_PROPULSION,
  referenceArea: AERO.referenceArea,
  drag: AERO.cdDescent,
  dryMass: STAGE1.dryMass,
  retroDragFactor: AERO.retroDragFactor,
}

/** Thrust of one engine, N. Zero when off; never negative. */
export function engineThrust(propulsion: Propulsion, throttle: number, pressure: number): number {
  if (throttle <= 0) return 0
  return Math.max(0, throttle * propulsion.thrustVacuum - pressure * propulsion.exitArea)
}

/** Propellant flow of one engine, kg/s. */
export function engineMassFlow(propulsion: Propulsion, throttle: number): number {
  if (throttle <= 0) return 0
  return (throttle * propulsion.thrustVacuum) / (propulsion.ispVacuum * EARTH.g0)
}

/** Effective specific impulse at a given ambient pressure, s. */
export function effectiveIsp(propulsion: Propulsion, throttle: number, pressure: number): number {
  const flow = engineMassFlow(propulsion, throttle)
  return flow > 0 ? engineThrust(propulsion, throttle, pressure) / (flow * EARTH.g0) : 0
}

/** Gravity at a geometric altitude, m/s²: g0 (R / (R + h))². */
export function gravityAt(altitude: number): number {
  const ratio = EARTH.radius / (EARTH.radius + altitude)
  return EARTH.g0 * ratio * ratio
}

/** Piecewise-linear interpolation, clamped at both ends. */
export function dragCoefficient(curve: DragCurve, mach: number): number {
  if (mach <= curve[0][0]) return curve[0][1]
  for (let index = 1; index < curve.length; index++) {
    const [m1, c1] = curve[index]
    if (mach <= m1) {
      const [m0, c0] = curve[index - 1]
      return c0 + ((c1 - c0) * (mach - m0)) / (m1 - m0)
    }
  }
  return curve[curve.length - 1][1]
}

export type AeroState = {
  mach: number
  dynamicPressure: number
  dragForce: number
  pressure: number
}

export function aeroAt(vehicle: Vehicle, altitude: number, speed: number): AeroState {
  const air = standardAtmosphere(altitude)
  const mach = speed / air.speedOfSound
  const dynamicPressure = 0.5 * air.density * speed * speed
  return {
    mach,
    dynamicPressure,
    dragForce: dynamicPressure * dragCoefficient(vehicle.drag, mach) * vehicle.referenceArea,
    pressure: air.pressure,
  }
}

/** Engine command. Throttle is a fraction of rated flow; zero engines means coasting. */
export type Burn = { engines: number; throttle: number }

export const COAST: Burn = { engines: 0, throttle: 0 }

function hasPropellant(vehicle: Vehicle, mass: number) {
  return mass > vehicle.dryMass + 1e-6
}

// ---------------------------------------------------------------------------------------
// 1D vertical model

/** Altitude (m), vertical velocity (m/s, up positive) and mass (kg). */
export type Vertical = { h: number; v: number; m: number }

/** Time derivative of the vertical state. Thrust points up. */
export function verticalDerivative(state: Vertical, burn: Burn, vehicle: Vehicle): Vertical {
  const firing = burn.engines > 0 && hasPropellant(vehicle, state.m)
  const pressure = ambientPressure(state.h)
  const thrust = firing ? burn.engines * engineThrust(vehicle.propulsion, burn.throttle, pressure) : 0
  const flow = firing ? burn.engines * engineMassFlow(vehicle.propulsion, burn.throttle) : 0
  const speed = Math.abs(state.v)
  // Thrust points up; when it opposes a falling stage the plume takes part of the drag away.
  const retro = firing && state.v < 0 ? (vehicle.retroDragFactor ?? 1) : 1
  const drag = speed > 0 ? aeroAt(vehicle, state.h, speed).dragForce * retro : 0
  const acceleration = (thrust - Math.sign(state.v) * drag) / state.m - gravityAt(state.h)
  return { h: state.v, v: acceleration, m: -flow }
}

/** One fixed RK4 step. */
export function stepVertical(state: Vertical, dt: number, burn: Burn, vehicle: Vehicle): Vertical {
  const add = (s: Vertical, d: Vertical, k: number): Vertical => ({ h: s.h + d.h * k, v: s.v + d.v * k, m: s.m + d.m * k })
  const k1 = verticalDerivative(state, burn, vehicle)
  const k2 = verticalDerivative(add(state, k1, dt / 2), burn, vehicle)
  const k3 = verticalDerivative(add(state, k2, dt / 2), burn, vehicle)
  const k4 = verticalDerivative(add(state, k3, dt), burn, vehicle)
  return {
    h: state.h + (dt / 6) * (k1.h + 2 * k2.h + 2 * k3.h + k4.h),
    v: state.v + (dt / 6) * (k1.v + 2 * k2.v + 2 * k3.v + k4.v),
    m: Math.max(vehicle.dryMass, state.m + (dt / 6) * (k1.m + 2 * k2.m + 2 * k3.m + k4.m)),
  }
}

// ---------------------------------------------------------------------------------------
// 2D planar model, Earth-centred and non-rotating. The launch site is (0, R); downrange
// points along +x there.

export type Planar = { x: number; y: number; vx: number; vy: number; m: number }

/** Thrust direction: angle from the local vertical toward +downrange, radians. */
export type Steering = Burn & { angle: number }

export type SteeringLaw = (state: Planar) => Steering

export function launchState(mass: number): Planar {
  return { x: 0, y: EARTH.radius, vx: 0, vy: 0, m: mass }
}

export function radiusOf(state: Pick<Planar, 'x' | 'y'>): number {
  return Math.hypot(state.x, state.y)
}

export function altitudeOf(state: Pick<Planar, 'x' | 'y'>): number {
  return radiusOf(state) - EARTH.radius
}

/** Polar angle from the launch site, radians. */
export function surfaceAngleOf(state: Pick<Planar, 'x' | 'y'>): number {
  return Math.atan2(state.x, state.y)
}

/** Distance along the surface from the launch site, m. */
export function downrangeOf(state: Pick<Planar, 'x' | 'y'>): number {
  return EARTH.radius * surfaceAngleOf(state)
}

/** Velocity split into local vertical (up) and local horizontal (downrange) parts. */
export function localVelocity(state: Planar): { up: number; east: number } {
  const r = radiusOf(state)
  const upX = state.x / r
  const upY = state.y / r
  return { up: state.vx * upX + state.vy * upY, east: state.vx * upY - state.vy * upX }
}

/** Direction of the velocity from the local vertical toward downrange, radians. */
export function flightPathAngle(state: Planar): number {
  const { up, east } = localVelocity(state)
  return Math.atan2(east, up)
}

export function planarDerivative(state: Planar, steering: Steering, vehicle: Vehicle): Planar {
  const r = radiusOf(state)
  const upX = state.x / r
  const upY = state.y / r
  const altitude = r - EARTH.radius
  const firing = steering.engines > 0 && hasPropellant(vehicle, state.m)
  const pressure = ambientPressure(altitude)
  const thrust = firing ? steering.engines * engineThrust(vehicle.propulsion, steering.throttle, pressure) : 0
  const flow = firing ? steering.engines * engineMassFlow(vehicle.propulsion, steering.throttle) : 0
  // Unit thrust vector: cos(angle)·up + sin(angle)·east, with east = (upY, -upX).
  const c = Math.cos(steering.angle)
  const s = Math.sin(steering.angle)
  const thrustX = thrust * (c * upX + s * upY)
  const thrustY = thrust * (c * upY - s * upX)
  const speed = Math.hypot(state.vx, state.vy)
  let dragX = 0
  let dragY = 0
  if (speed > 0) {
    // A burn that pushes against the velocity (thrust · velocity < 0) is a retro burn.
    const retro = firing && thrustX * state.vx + thrustY * state.vy < 0 ? (vehicle.retroDragFactor ?? 1) : 1
    const drag = aeroAt(vehicle, altitude, speed).dragForce * retro
    dragX = (-drag * state.vx) / speed
    dragY = (-drag * state.vy) / speed
  }
  // Inverse-square gravity scaled so the surface value is g0.
  const g = gravityAt(altitude)
  return {
    x: state.vx,
    y: state.vy,
    vx: (thrustX + dragX) / state.m - g * upX,
    vy: (thrustY + dragY) / state.m - g * upY,
    m: -flow,
  }
}

/** One fixed RK4 step. The steering law is evaluated at every stage. */
export function stepPlanar(state: Planar, dt: number, steering: SteeringLaw | Steering, vehicle: Vehicle): Planar {
  const law: SteeringLaw = typeof steering === 'function' ? steering : () => steering
  const add = (s: Planar, d: Planar, k: number): Planar => ({
    x: s.x + d.x * k,
    y: s.y + d.y * k,
    vx: s.vx + d.vx * k,
    vy: s.vy + d.vy * k,
    m: s.m + d.m * k,
  })
  const k1 = planarDerivative(state, law(state), vehicle)
  const s2 = add(state, k1, dt / 2)
  const k2 = planarDerivative(s2, law(s2), vehicle)
  const s3 = add(state, k2, dt / 2)
  const k3 = planarDerivative(s3, law(s3), vehicle)
  const s4 = add(state, k3, dt)
  const k4 = planarDerivative(s4, law(s4), vehicle)
  const w = dt / 6
  return {
    x: state.x + w * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    y: state.y + w * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    vx: state.vx + w * (k1.vx + 2 * k2.vx + 2 * k3.vx + k4.vx),
    vy: state.vy + w * (k1.vy + 2 * k2.vy + 2 * k3.vy + k4.vy),
    m: Math.max(vehicle.dryMass, state.m + w * (k1.m + 2 * k2.m + 2 * k3.m + k4.m)),
  }
}

/** Linear blend of two planar states, for locating an event between two steps. */
export function lerpPlanar(a: Planar, b: Planar, k: number): Planar {
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    vx: a.vx + (b.vx - a.vx) * k,
    vy: a.vy + (b.vy - a.vy) * k,
    m: a.m + (b.m - a.m) * k,
  }
}
