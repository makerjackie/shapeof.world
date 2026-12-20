/**
 * The reference flight behind the scrub timeline: one droneship profile computed with the 2D
 * planar model, sampled every 0.1 s.
 *
 * Guidance is scripted and simple (示意): vertical rise, small pitch kick, gravity turn; cutoff
 * at a propellant reserve; a fixed-attitude partial boostback whose length is solved so the
 * stage falls onto the droneship downrange; an entry burn pointing against the velocity; then
 * the landing burn lights when the stage falls through the altitude seen in the webcast
 * telemetry ([TD] SAOCOM 1A: 5.0 km) and throttles to hold the deceleration that reaches the
 * touchdown speed exactly at the deck. Attitude is not simulated; the model is pointed along
 * the thrust (or against the airflow).
 */

import {
  aeroAt,
  altitudeOf,
  downrangeOf,
  engineThrust,
  flightPathAngle,
  gravityAt,
  launchState,
  lerpPlanar,
  localVelocity,
  MERLIN_PROPULSION,
  stepPlanar,
  surfaceAngleOf,
  type Planar,
  type Steering,
  type Vehicle,
} from './flight-model'
import { ambientPressure } from './atmosphere'
import { AERO, EARTH, MERLIN, MISSION, STAGE1, UPPER_STACK } from './vehicle-spec'

export const PHASE_IDS = [
  'liftoff',
  'separation',
  'flip',
  'boostback',
  'coast',
  'entry',
  'gridfins',
  'landingBurn',
  'legs',
  'touchdown',
] as const
export type PhaseId = (typeof PHASE_IDS)[number]

const DEG = Math.PI / 180

type Widen<T> = T extends number ? number : T extends string ? string : { [K in keyof T]: Widen<T[K]> }
/** The scripted profile; defaults to MISSION in vehicle-spec.ts. */
export type MissionProfile = Widen<typeof MISSION>

const ASCENT: Vehicle = {
  propulsion: MERLIN_PROPULSION,
  referenceArea: AERO.referenceArea,
  drag: AERO.cdAscent,
  dryMass: STAGE1.dryMass + UPPER_STACK.mass,
}

const BOOSTER: Vehicle = {
  propulsion: MERLIN_PROPULSION,
  referenceArea: AERO.referenceArea,
  drag: AERO.cdDescent,
  dryMass: STAGE1.dryMass,
  retroDragFactor: AERO.retroDragFactor,
}

const CHANNELS = ['x', 'y', 'vx', 'vy', 'm', 'engines', 'throttle', 'attitude', 'gridFins', 'legs', 'stack'] as const
type Channel = (typeof CHANNELS)[number]

export type MissionEvents = Record<PhaseId, number>

export type Mission = {
  sampleInterval: number
  /** Number of samples; the last one is at duration. */
  length: number
  duration: number
  channels: Record<Channel, Float64Array>
  events: MissionEvents
  maxQ: { time: number; dynamicPressure: number }
  meco: { time: number; altitude: number; speed: number; downrange: number; propellant: number }
  separation: { time: number; state: Planar; attitude: number }
  apogee: { time: number; altitude: number; downrange: number }
  boostback: { start: number; end: number }
  entryBurn: { start: number; end: number; startSpeed: number; endSpeed: number }
  landing: {
    ignition: number
    ignitionAltitude: number
    ignitionSpeed: number
    touchdown: number
    touchdownSpeed: number
    /** Throttle (flow fraction κ) at touchdown. */
    touchdownThrottle: number
    /** Propellant burned in the landing burn, kg. */
    burnPropellant: number
    downrange: number
    mass: number
    propellant: number
    /** Exact state at touchdown (between two samples; see sampleMission). */
    state: Planar
    /** Vertical speed at touchdown, m/s (downward positive). */
    touchdownSink: number
    /**
     * The leg stroke after touchdown (示意): the feet stand on the deck while the body still
     * sinks; the legs bring it to rest at a steady rate over `duration` seconds. `up` and `east`
     * are the local velocity components at contact, m/s.
     */
    stroke: { duration: number; up: number; east: number }
  }
}

function smoothstep(x: number) {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** Nose direction pointing against the velocity, from local vertical toward downrange. */
export function retrogradeAngle(state: Planar): number {
  const { up, east } = localVelocity(state)
  const speed = Math.hypot(up, east)
  const angle = Math.atan2(-east, -up)
  // Near zero speed the direction is undefined; settle to vertical.
  return angle * smoothstep(speed / 4)
}

type Extra = { engines: number; throttle: number; attitude: number; gridFins: number; legs: number; stack: number }

/**
 * Discrete channels hold the earlier value between samples instead of blending. The throttle
 * too: the integrator holds each command for its whole step, and blending across a shutdown
 * showed a sample the engines never flew (r4 science review: "79 %" in the last tenth of a
 * second of the boostback).
 */
const STEPPED: ReadonlySet<Channel> = new Set<Channel>(['engines', 'throttle', 'stack'])

/** Keeps every integrator state with its time, then resamples onto a uniform grid. */
class Recorder {
  readonly times: Array<number> = []
  readonly values: Record<Channel, Array<number>> = Object.fromEntries(CHANNELS.map((c) => [c, [] as Array<number>])) as Record<
    Channel,
    Array<number>
  >
  push(time: number, state: Planar, extra: Extra) {
    const last = this.times.length - 1
    if (last >= 0 && time <= this.times[last] + 1e-9) {
      // Same instant (an event boundary): the later record wins.
      this.times.pop()
      for (const channel of CHANNELS) this.values[channel].pop()
    }
    this.times.push(time)
    this.values.x.push(state.x)
    this.values.y.push(state.y)
    this.values.vx.push(state.vx)
    this.values.vy.push(state.vy)
    this.values.m.push(state.m)
    this.values.engines.push(extra.engines)
    this.values.throttle.push(extra.throttle)
    this.values.attitude.push(extra.attitude)
    this.values.gridFins.push(extra.gridFins)
    this.values.legs.push(extra.legs)
    this.values.stack.push(extra.stack)
  }
  resample(interval: number): { length: number; channels: Record<Channel, Float64Array> } {
    const end = this.times[this.times.length - 1]
    const length = Math.floor(end / interval + 1e-9) + 1
    const channels = Object.fromEntries(CHANNELS.map((c) => [c, new Float64Array(length)])) as Record<Channel, Float64Array>
    let j = 0
    for (let n = 0; n < length; n++) {
      const time = n * interval
      while (j < this.times.length - 2 && this.times[j + 1] <= time) j++
      const t0 = this.times[j]
      const t1 = this.times[j + 1] ?? t0
      const k = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 0
      for (const channel of CHANNELS) {
        const a = this.values[channel][j]
        const b = this.values[channel][j + 1] ?? a
        channels[channel][n] = STEPPED.has(channel) ? (k >= 1 ? b : a) : a + (b - a) * k
      }
    }
    return { length, channels }
  }
}

type DescentResult = {
  entryStart: number
  entryEnd: number
  entryStartSpeed: number
  entryEndSpeed: number
  afterEntry: Planar
  afterEntryTime: number
  impact: Planar
  impactTime: number
}

/** Coast, entry burn, then fall to the ground without a landing burn. */
function descend(
  start: Planar,
  startTime: number,
  dt: number,
  p: MissionProfile,
  onStep?: (t: number, s: Planar, firing: boolean) => void,
): DescentResult {
  let state = start
  let t = startTime
  let phase: 'coast' | 'entry' | 'fall' = 'coast'
  let entryStart = NaN
  let entryEnd = NaN
  let entryStartSpeed = NaN
  let entryEndSpeed = NaN
  let afterEntry = start
  let afterEntryTime = startTime
  const entrySteer = (s: Planar): Steering => ({ engines: p.entryEngines, throttle: 1, angle: retrogradeAngle(s) })
  const coast: Steering = { engines: 0, throttle: 0, angle: 0 }
  for (let i = 0; i < 2_000_000; i++) {
    if (phase === 'coast' && localVelocity(state).up < 0 && altitudeOf(state) <= p.entryStartAltitude) {
      phase = 'entry'
      entryStart = t
      entryStartSpeed = Math.hypot(state.vx, state.vy)
    }
    if (phase === 'entry') {
      const speed = Math.hypot(state.vx, state.vy)
      if (speed <= p.entryEndSpeed || t - entryStart >= p.entryMaxDuration || state.m <= BOOSTER.dryMass + 1) {
        phase = 'fall'
        entryEnd = t
        entryEndSpeed = speed
        afterEntry = state
        afterEntryTime = t
      }
    }
    onStep?.(t, state, phase === 'entry')
    const next = stepPlanar(state, dt, phase === 'entry' ? entrySteer : coast, BOOSTER)
    if (altitudeOf(next) <= 0) {
      const k = altitudeOf(state) / (altitudeOf(state) - altitudeOf(next))
      if (phase !== 'fall') {
        entryEnd = Number.isNaN(entryEnd) ? t : entryEnd
        afterEntry = state
        afterEntryTime = t
      }
      return {
        entryStart,
        entryEnd,
        entryStartSpeed,
        entryEndSpeed,
        afterEntry,
        afterEntryTime,
        impact: lerpPlanar(state, next, k),
        impactTime: t + dt * k,
      }
    }
    state = next
    t += dt
  }
  throw new Error('descend did not reach the ground')
}

/** Burn a fixed attitude for `duration` seconds, then return the state. */
function boostbackFor(start: Planar, duration: number, dt: number, p: MissionProfile): Planar {
  const steer: Steering = { engines: p.boostbackEngines, throttle: 1, angle: p.boostbackAttitudeDeg * DEG }
  let state = start
  const steps = Math.floor(duration / dt)
  for (let i = 0; i < steps; i++) state = stepPlanar(state, dt, steer, BOOSTER)
  const rest = duration - steps * dt
  if (rest > 1e-9) state = stepPlanar(state, rest, steer, BOOSTER)
  return state
}

/**
 * Landing-burn guidance (示意, not the real flight software).
 * - Vertical: the deceleration that takes the stage from its height and sink rate to
 *   `touchdownSpeed` exactly at the deck, a = (v² − v_td²) / 2h.
 * - Sideways: null the drift over a share (`landingDriftShare`) of the time still to go, tilting
 *   the thrust no more than `landingMaxTiltDeg` from vertical.
 * The throttle stays between the engine's lowest setting and full; the body points along the
 * thrust.
 */
export function landingGuidance(p: MissionProfile, vehicle: Vehicle = BOOSTER) {
  const maxTilt = (p.landingMaxTiltDeg * Math.PI) / 180
  return (s: Planar): Steering => {
    const h = altitudeOf(s)
    const { up, east } = localVelocity(s)
    const speed = Math.hypot(up, east)
    const sink = Math.max(0, -up)
    const need = Math.min(40, Math.max(0, (sink * sink - p.touchdownSpeed * p.touchdownSpeed) / (2 * Math.max(h, 0.02))))
    const g = gravityAt(h)
    const drag = speed > 0 ? aeroAt(vehicle, h, speed).dragForce * (vehicle.retroDragFactor ?? 1) : 0
    const dragUp = speed > 0 ? (drag * sink) / speed : 0
    const dragEast = speed > 0 ? (-drag * east) / speed : 0
    // Vertical force needed, then the sideways force that nulls the drift within the cone.
    const vertical = s.m * (need + g) - dragUp
    const timeToGo = (2 * Math.max(h, 0.5)) / Math.max(1, sink + p.touchdownSpeed)
    const wantEast = s.m * (-east / Math.max(1.5, p.landingDriftShare * timeToGo)) - dragEast
    const limit = Math.abs(vertical) * Math.tan(maxTilt)
    const sideways = Math.max(-limit, Math.min(limit, wantEast))
    const angle = Math.atan2(sideways, vertical) * smoothstep(sink / 3)
    const thrust = Math.hypot(vertical, sideways)
    const pressure = ambientPressure(Math.max(0, h))
    const kappa = (thrust / p.landingEngines + pressure * vehicle.propulsion.exitArea) / vehicle.propulsion.thrustVacuum
    const throttle = Math.min(1, Math.max(vehicle.propulsion.minThrottle, kappa))
    return { engines: p.landingEngines, throttle, angle }
  }
}

/** Guided landing burn from `start` until the deck. Throws if the stage stops in the air. */
function guidedLanding(
  start: Planar,
  dt: number,
  p: MissionProfile,
  onStep?: (s: Planar, steering: Steering) => void,
): { end: Planar; time: number; endThrottle: number } {
  const guide = landingGuidance(p)
  // Hold each command for the whole step (a flight computer updates at a fixed rate).
  const steer = guide
  let state = start
  let time = 0
  for (let i = 0; i < 1_000_000; i++) {
    const command = steer(state)
    onStep?.(state, command)
    const next = stepPlanar(state, dt, steer, BOOSTER)
    const h0 = altitudeOf(state)
    const h1 = altitudeOf(next)
    if (h1 <= 0) {
      const k = h0 / (h0 - h1)
      return { end: lerpPlanar(state, next, k), time: time + dt * k, endThrottle: command.throttle }
    }
    if (localVelocity(next).up >= 0) {
      throw new Error(`landing burn stopped the stage ${h1.toFixed(1)} m above the deck`)
    }
    state = next
    time += dt
  }
  throw new Error('landing burn did not finish')
}

/** Leg deployment, 0 stowed to 1 locked. 示意 timing; eases out and stops hard at the lock. */
export function legDeployment(time: number, start: number, duration: number): number {
  const u = Math.min(1, Math.max(0, (time - start) / duration))
  // Gas push: quick start, slowing as the leg swings out, then the latch.
  return 1 - (1 - u) * (1 - u) * (1 - 0.35 * u)
}

/** Build the whole reference flight. Deterministic; takes a few tens of milliseconds. */
export function buildReferenceMission(profile: MissionProfile = MISSION): Mission {
  const p = profile
  const dt = p.dt
  const recorder = new Recorder()
  const record = (time: number, state: Planar, extra: Extra) => recorder.push(time, state, extra)

  // --- Ascent --------------------------------------------------------------------------
  let state = launchState(STAGE1.dryMass + STAGE1.propellantMass + UPPER_STACK.mass)
  let t = 0
  const mecoMass = STAGE1.dryMass + UPPER_STACK.mass + STAGE1.propellantMass * p.mecoPropellantReserve
  const kick = p.pitchKickDeg * DEG
  const ascentAngle = (s: Planar, time: number) => {
    if (time < p.pitchKickStart) return 0
    if (time < p.pitchKickEnd) return kick * smoothstep((time - p.pitchKickStart) / (p.pitchKickEnd - p.pitchKickStart))
    const w = smoothstep((time - p.pitchKickEnd) / 6)
    return kick * (1 - w) + flightPathAngle(s) * w
  }
  let maxQ = { time: 0, dynamicPressure: 0 }
  for (;;) {
    const time = t
    const steer = (s: Planar): Steering => ({ engines: MERLIN.count, throttle: 1, angle: ascentAngle(s, time) })
    const attitude = ascentAngle(state, t)
    const speed = Math.hypot(state.vx, state.vy)
    const q = aeroAt(ASCENT, altitudeOf(state), speed).dynamicPressure
    if (q > maxQ.dynamicPressure) maxQ = { time: t, dynamicPressure: q }
    record(t, state, { engines: MERLIN.count, throttle: 1, attitude, gridFins: 0, legs: 0, stack: 1 })
    const next = stepPlanar(state, dt, steer, ASCENT)
    if (next.m <= mecoMass) {
      const k = (state.m - mecoMass) / (state.m - next.m)
      state = lerpPlanar(state, next, k)
      t += dt * k
      break
    }
    state = next
    t += dt
    if (t > 400) throw new Error('ascent did not reach MECO')
  }
  const meco = {
    time: t,
    altitude: altitudeOf(state),
    speed: Math.hypot(state.vx, state.vy),
    downrange: downrangeOf(state),
    propellant: state.m - STAGE1.dryMass - UPPER_STACK.mass,
  }

  // --- MECO to separation: the stack coasts together -----------------------------------
  const coast: Steering = { engines: 0, throttle: 0, angle: 0 }
  const separationTime = meco.time + p.separationDelay
  while (t < separationTime - 1e-9) {
    record(t, state, { engines: 0, throttle: 0, attitude: flightPathAngle(state), gridFins: 0, legs: 0, stack: 1 })
    const h = Math.min(dt, separationTime - t)
    state = stepPlanar(state, h, coast, ASCENT)
    t += h
  }
  const separationAttitude = flightPathAngle(state)
  const separationState = state
  // Close the attached segment right at the separation instant, so resampling never blends the
  // stack mass with the booster mass.
  record(separationTime - 1e-6, state, { engines: 0, throttle: 0, attitude: separationAttitude, gridFins: 0, legs: 0, stack: 1 })
  state = { ...state, m: state.m - UPPER_STACK.mass }

  // --- Flip on cold gas ------------------------------------------------------------------
  const flipStart = separationTime + p.flipDelay
  const flipEnd = flipStart + p.flipDuration
  const boostbackAttitude = p.boostbackAttitudeDeg * DEG
  while (t < flipEnd - 1e-9) {
    const w = smoothstep((t - flipStart) / p.flipDuration)
    record(t, state, { engines: 0, throttle: 0, attitude: separationAttitude + (boostbackAttitude - separationAttitude) * w, gridFins: 0, legs: 0, stack: 0 })
    const h = Math.min(dt, flipEnd - t)
    state = stepPlanar(state, h, coast, BOOSTER)
    t += h
  }

  // --- Boostback: solve its length so the stage falls back to the target ------------------
  const boostbackStart = t
  const flow = p.boostbackEngines * (MERLIN_PROPULSION.thrustVacuum / (MERLIN_PROPULSION.ispVacuum * EARTH.g0))
  const maxDuration = Math.max(0, (state.m - (STAGE1.dryMass + 9_000)) / flow)
  const searchDt = 0.1
  const impactFor = (duration: number) => descend(boostbackFor(state, duration, searchDt, p), boostbackStart + duration, searchDt, p).impact
  let duration = maxDuration
  if (downrangeOf(impactFor(maxDuration)) <= p.landingTargetDownrange) {
    let low = 0
    let high = maxDuration
    for (let i = 0; i < 40 && high - low > 0.002; i++) {
      const middle = (low + high) / 2
      if (downrangeOf(impactFor(middle)) > p.landingTargetDownrange) low = middle
      else high = middle
    }
    duration = (low + high) / 2
  }
  const boostbackEnd = boostbackStart + duration
  {
    const steer: Steering = { engines: p.boostbackEngines, throttle: 1, angle: boostbackAttitude }
    while (t < boostbackEnd - 1e-9) {
      record(t, state, { engines: p.boostbackEngines, throttle: 1, attitude: boostbackAttitude, gridFins: 0, legs: 0, stack: 0 })
      const h = Math.min(dt, boostbackEnd - t)
      state = stepPlanar(state, h, steer, BOOSTER)
      t += h
    }
  }

  // --- Descent: coast, entry burn, aero fall, then the guided landing burn. --------------
  const gridFinStart = boostbackEnd + p.gridFinDeployDelay
  const gridFins = (time: number) => smoothstep((time - gridFinStart) / p.gridFinDeployDuration)
  const coastAttitude = (time: number, s: Planar) => {
    const w = smoothstep((time - boostbackEnd) / 25)
    return boostbackAttitude * (1 - w) + retrogradeAngle(s) * w
  }
  // Pre-run the unpowered descent at the fine step and light where it crosses the ignition height.
  const fall: Array<{ t: number; s: Planar; firing: boolean }> = []
  const descent = descend(state, t, dt, p, (time, s, firing) => fall.push({ t: time, s, firing }))
  const fallStart = fall.findIndex((point) => point.t >= descent.afterEntryTime - 1e-9)
  let crossing = -1
  for (let i = Math.max(1, fallStart); i < fall.length; i++) {
    if (altitudeOf(fall[i].s) <= p.landingIgnitionAltitude) {
      crossing = i
      break
    }
  }
  if (crossing < 1) throw new Error('the descent never reaches the landing-burn altitude after the entry burn')
  const before = fall[crossing - 1]
  const after = fall[crossing]
  const hBefore = altitudeOf(before.s)
  const ignitionK = (hBefore - p.landingIgnitionAltitude) / (hBefore - altitudeOf(after.s))
  const ignitionTime = before.t + (after.t - before.t) * ignitionK
  const ignitionState = lerpPlanar(before.s, after.s, ignitionK)

  // Record the descent up to ignition.
  for (const point of fall) {
    if (point.t >= ignitionTime) break
    record(point.t, point.s, {
      engines: point.firing ? p.entryEngines : 0,
      throttle: point.firing ? 1 : 0,
      attitude: point.t < descent.entryStart ? coastAttitude(point.t, point.s) : retrogradeAngle(point.s),
      gridFins: gridFins(point.t),
      legs: 0,
      stack: 0,
    })
  }
  t = ignitionTime
  // The legs need the touchdown time, so fly the burn once to find it, then record it.
  const burn = guidedLanding(ignitionState, dt, p)
  const touchdownTime = ignitionTime + burn.time
  const legsStart = touchdownTime - p.legsLead
  const legs = (time: number) => legDeployment(time, legsStart, p.legsDuration)
  let burnTime = ignitionTime
  let burnPropellantStart = ignitionState.m
  const burnExtra = (s: Planar, time: number, throttle: number, angle: number): Extra => ({
    engines: p.landingEngines,
    throttle,
    attitude: angle,
    gridFins: gridFins(time),
    legs: legs(time),
    stack: 0,
  })
  guidedLanding(ignitionState, dt, p, (s, command) => {
    record(burnTime, s, burnExtra(s, burnTime, command.throttle, command.angle))
    burnTime += dt
  })
  record(touchdownTime, burn.end, burnExtra(burn.end, touchdownTime, burn.endThrottle, 0))
  burnPropellantStart -= burn.end.m
  // Touchdown: clamp to the surface, cut the engine and hold.
  const angle = surfaceAngleOf(burn.end)
  const rest: Planar = { x: EARTH.radius * Math.sin(angle), y: EARTH.radius * Math.cos(angle), vx: 0, vy: 0, m: burn.end.m }
  const restExtra: Extra = { engines: 0, throttle: 0, attitude: 0, gridFins: 1, legs: 1, stack: 0 }
  record(touchdownTime + 1e-6, rest, restExtra)
  record(touchdownTime + p.afterTouchdown, rest, restExtra)

  // --- Pack --------------------------------------------------------------------------------
  const sampleInterval = p.sampleEvery
  const { length, channels } = recorder.resample(sampleInterval)
  let apogee = { time: 0, altitude: 0, downrange: 0 }
  for (let i = 0; i < length; i++) {
    const p = { x: channels.x[i], y: channels.y[i] }
    const altitude = altitudeOf(p)
    if (altitude > apogee.altitude) apogee = { time: i * sampleInterval, altitude, downrange: downrangeOf(p) }
  }
  const touchdownSpeed = Math.hypot(burn.end.vx, burn.end.vy)
  return {
    sampleInterval,
    length,
    duration: (length - 1) * sampleInterval,
    channels,
    events: {
      liftoff: 0,
      separation: meco.time,
      flip: flipStart,
      boostback: boostbackStart,
      coast: boostbackEnd,
      entry: descent.entryStart,
      gridfins: descent.entryEnd,
      landingBurn: ignitionTime,
      legs: legsStart,
      touchdown: touchdownTime,
    },
    maxQ,
    meco,
    separation: { time: separationTime, state: separationState, attitude: separationAttitude },
    apogee,
    boostback: { start: boostbackStart, end: boostbackEnd },
    entryBurn: {
      start: descent.entryStart,
      end: descent.entryEnd,
      startSpeed: descent.entryStartSpeed,
      endSpeed: descent.entryEndSpeed,
    },
    landing: {
      ignition: ignitionTime,
      ignitionAltitude: altitudeOf(ignitionState),
      ignitionSpeed: Math.hypot(ignitionState.vx, ignitionState.vy),
      touchdown: touchdownTime,
      touchdownSpeed,
      touchdownThrottle: burn.endThrottle,
      burnPropellant: burnPropellantStart,
      downrange: downrangeOf(burn.end),
      mass: burn.end.m,
      propellant: burn.end.m - STAGE1.dryMass,
      state: burn.end,
      touchdownSink: Math.max(0, -localVelocity(burn.end).up),
      stroke: { duration: p.legStrokeTime, ...localVelocity(burn.end) },
    },
  }
}

export type FlightSample = {
  t: number
  phase: PhaseId
  x: number
  y: number
  vx: number
  vy: number
  /** Total mass of what is flying (stack before separation), kg. */
  mass: number
  /** Stage-1 propellant left, kg, and as a share of the full load. */
  propellant: number
  propellantShare: number
  altitude: number
  downrange: number
  /** Polar angle from the launch site, radians (the local vertical tilts by this much). */
  surfaceAngle: number
  speed: number
  verticalSpeed: number
  horizontalSpeed: number
  mach: number
  dynamicPressure: number
  /** Nose direction from local vertical toward downrange, radians. */
  attitude: number
  engines: number
  throttle: number
  /** Total thrust, N. */
  thrust: number
  thrustToWeight: number
  gridFins: number
  legs: number
  stackAttached: boolean
}

export function phaseAt(mission: Mission, t: number): PhaseId {
  let phase: PhaseId = 'liftoff'
  for (const id of PHASE_IDS) if (t >= mission.events[id] - 1e-9) phase = id
  return phase
}

/** Phases that start with the engines starting or stopping (touchdown is handled on its own). */
const ENGINE_EVENTS: ReadonlyArray<PhaseId> = ['separation', 'boostback', 'coast', 'entry', 'gridfins', 'landingBurn']

/** The engine event inside the sample interval (from, to], if any, s. */
function engineEventIn(mission: Mission, from: number, to: number): number | null {
  for (const id of ENGINE_EVENTS) {
    const at = mission.events[id]
    if (at > from + 1e-9 && at <= to + 1e-9) return at
  }
  return null
}

/** Interpolated state at time t (clamped to the flight). */
export function sampleMission(mission: Mission, time: number): FlightSample {
  const t = Math.min(mission.duration, Math.max(0, time))
  const position = t / mission.sampleInterval
  const i = Math.min(mission.length - 2, Math.floor(position))
  let k = position - i
  const c = mission.channels
  let lerp = (channel: Float64Array) => channel[i] + (channel[i + 1] - channel[i]) * k
  // The sample interval that contains touchdown: before it, move toward the exact touchdown
  // state (so the last tenth of a second keeps the real sink rate, about 1.4 m/s); after it,
  // the stage stands on the deck.
  const td = mission.landing.touchdown
  const ti = i * mission.sampleInterval
  let x: number
  let y: number
  let vx: number
  let vy: number
  let after = false
  if (td > ti && td < ti + mission.sampleInterval) {
    if (t >= td) {
      after = true
      k = 1
      lerp = (channel: Float64Array) => channel[i + 1]
      x = c.x[i + 1]
      y = c.y[i + 1]
      vx = c.vx[i + 1]
      vy = c.vy[i + 1]
    } else {
      const s = mission.landing.state
      const u = (t - ti) / (td - ti)
      x = c.x[i] + (s.x - c.x[i]) * u
      y = c.y[i] + (s.y - c.y[i]) * u
      vx = c.vx[i] + (s.vx - c.vx[i]) * u
      vy = c.vy[i] + (s.vy - c.vy[i]) * u
      k = 0
      lerp = (channel: Float64Array) => channel[i]
    }
  } else {
    x = lerp(c.x)
    y = lerp(c.y)
    vx = lerp(c.vx)
    vy = lerp(c.vy)
  }
  const stroke = mission.landing.stroke
  const sinceTouchdown = t - td
  if (sinceTouchdown >= 0 && sinceTouchdown < stroke.duration) {
    // Leg stroke (示意): the feet stand on the deck while the body, and its mass, still sinks;
    // the shock absorbers in the legs bring it to rest at a steady rate. The position stays on
    // the deck (the picture keeps the legs rigid), the velocity is the body's.
    const left = 1 - sinceTouchdown / stroke.duration
    const r = Math.hypot(x, y)
    const up = stroke.up * left
    const east = stroke.east * left
    vx = up * (x / r) + east * (y / r)
    vy = up * (y / r) - east * (x / r)
  }
  const stackAttached = c.stack[i] > 0.5
  // Mass jumps at separation; inside that one interval keep it consistent with the stack flag.
  const m = c.stack[i] === c.stack[i + 1] ? lerp(c.m) : c.m[i]
  // Engines and throttle hold between samples. When an engine event falls inside this interval
  // they switch at the event itself, the same instant the phase changes (phaseAt), not at the
  // next sample up to 0.1 s later.
  const event = engineEventIn(mission, ti, ti + mission.sampleInterval)
  const switched = after || (event !== null && t >= event - 1e-9)
  const engines = switched ? c.engines[i + 1] : c.engines[i]
  const throttle = switched ? c.throttle[i + 1] : c.throttle[i]
  const state: Planar = { x, y, vx, vy, m }
  const altitude = altitudeOf(state)
  const speed = Math.hypot(vx, vy)
  const velocity = localVelocity(state)
  const aero = aeroAt(BOOSTER, altitude, speed)
  const thrust = engines * engineThrust(MERLIN_PROPULSION, throttle, ambientPressure(altitude))
  const propellant = Math.max(0, m - STAGE1.dryMass - (stackAttached ? UPPER_STACK.mass : 0))
  // Attitude crosses ±180° only in theory; interpolate the plain angle.
  return {
    t,
    phase: phaseAt(mission, t),
    x,
    y,
    vx,
    vy,
    mass: m,
    propellant,
    propellantShare: propellant / STAGE1.propellantMass,
    altitude,
    downrange: downrangeOf(state),
    surfaceAngle: surfaceAngleOf(state),
    speed,
    verticalSpeed: velocity.up,
    horizontalSpeed: velocity.east,
    mach: aero.mach,
    dynamicPressure: aero.dynamicPressure,
    attitude: lerp(c.attitude),
    engines,
    throttle,
    thrust,
    thrustToWeight: thrust / (m * gravityAt(altitude)),
    gridFins: lerp(c.gridFins),
    legs: lerp(c.legs),
    stackAttached,
  }
}

/** In the air, on the legs' stroke just after touchdown, or standing on the deck. */
export type ContactState = 'air' | 'stroke' | 'deck'

/**
 * Every force on what is flying at time t, split along the local vertical (up positive) and the
 * local horizontal (downrange positive), from the same formulas the flight was integrated with.
 * The listed forces add up to the net force, and net force ÷ mass is the acceleration of the
 * trajectory (mission.test.ts checks both). Accelerations are in the Earth-centred,
 * non-rotating frame of the model.
 */
export type Forces = {
  contact: ContactState
  /** Height above the sea, m. */
  altitude: number
  mass: number
  /** Stage-1 dry mass, kg (待核对 in vehicle-spec.ts). */
  stageDryMass: number
  /** Second stage, payload and fairing while still attached, kg; 0 after separation. */
  upperMass: number
  /** Stage dry mass plus anything still attached, kg. */
  dryMass: number
  propellant: number
  /** Total thrust, N, and its direction from the local vertical toward downrange, rad. */
  thrust: number
  thrustTilt: number
  /** Engines lit. */
  engines: number
  /** Size of the pull of gravity, N. */
  weight: number
  /** Size of the drag, N (after the retro-burn share). */
  drag: number
  /** True while the engines push against the airflow: the model keeps only part of the drag. */
  retro: boolean
  /** Components along local up and downrange, N. */
  thrustUp: number
  thrustEast: number
  gravityUp: number
  dragUp: number
  dragEast: number
  /** Push of the deck through the legs (up) and the friction under the feet (along), N. */
  deckUp: number
  deckEast: number
  netUp: number
  netEast: number
  /** Acceleration from the forces, m/s² (up and downrange). */
  accelUp: number
  accelEast: number
  /** Velocity, m/s (up and downrange). */
  velocityUp: number
  velocityEast: number
  /** Lowest thrust one engine can give here (lowest throttle, this air pressure), N. */
  minThrust: number
  /** That lowest thrust over the weight. */
  minThrustToWeight: number
  /** Total thrust over the weight. */
  thrustToWeight: number
}

export function contactAt(mission: Mission, time: number): ContactState {
  const since = time - mission.landing.touchdown
  if (since < 0) return 'air'
  return since < mission.landing.stroke.duration ? 'stroke' : 'deck'
}

export function forcesAt(mission: Mission, time: number): Forces {
  const s = sampleMission(mission, time)
  const vehicle = s.stackAttached ? ASCENT : BOOSTER
  const contact = contactAt(mission, s.t)
  const g = gravityAt(s.altitude)
  const weight = s.mass * g
  const thrust = s.thrust
  const thrustUp = thrust * Math.cos(s.attitude)
  const thrustEast = thrust * Math.sin(s.attitude)
  const up = s.verticalSpeed
  const east = s.horizontalSpeed
  const speed = Math.hypot(up, east)
  const retro = thrust > 0 && thrustUp * up + thrustEast * east < 0
  const drag = speed > 0 ? aeroAt(vehicle, s.altitude, speed).dragForce * (retro ? (vehicle.retroDragFactor ?? 1) : 1) : 0
  const dragUp = speed > 0 ? (-drag * up) / speed : 0
  const dragEast = speed > 0 ? (-drag * east) / speed : 0
  // On the deck the legs carry whatever the motion needs: during the stroke the steady
  // deceleration that stops the sink, afterwards exactly the weight.
  let accelUp: number
  let accelEast: number
  if (contact === 'air') {
    accelUp = (thrustUp + dragUp - weight) / s.mass
    accelEast = (thrustEast + dragEast) / s.mass
  } else if (contact === 'stroke') {
    const stroke = mission.landing.stroke
    accelUp = -stroke.up / stroke.duration
    accelEast = -stroke.east / stroke.duration
  } else {
    accelUp = 0
    accelEast = 0
  }
  const deckUp = contact === 'air' ? 0 : s.mass * accelUp - (thrustUp + dragUp - weight)
  const deckEast = contact === 'air' ? 0 : s.mass * accelEast - (thrustEast + dragEast)
  const netUp = thrustUp - weight + dragUp + deckUp
  const netEast = thrustEast + dragEast + deckEast
  const pressure = ambientPressure(Math.max(0, s.altitude))
  const minThrust = Math.max(0, MERLIN_PROPULSION.minThrottle * MERLIN_PROPULSION.thrustVacuum - pressure * MERLIN_PROPULSION.exitArea)
  return {
    contact,
    altitude: s.altitude,
    mass: s.mass,
    stageDryMass: STAGE1.dryMass,
    upperMass: s.stackAttached ? UPPER_STACK.mass : 0,
    dryMass: vehicle.dryMass,
    propellant: s.propellant,
    thrust,
    thrustTilt: thrust > 0 ? s.attitude : 0,
    engines: s.engines,
    weight,
    drag,
    retro,
    thrustUp,
    thrustEast,
    gravityUp: -weight,
    dragUp,
    dragEast,
    deckUp,
    deckEast,
    netUp,
    netEast,
    accelUp: netUp / s.mass,
    accelEast: netEast / s.mass,
    velocityUp: up,
    velocityEast: east,
    minThrust,
    minThrustToWeight: minThrust / weight,
    thrustToWeight: thrust / weight,
  }
}

/**
 * Acceleration of the trajectory itself at time t, m/s² (up and downrange): the change of the
 * sampled velocity over ±h, in the model's non-rotating frame. Used to check the forces panel.
 */
export function trajectoryAcceleration(mission: Mission, time: number, h = 0.05): { up: number; east: number } {
  const a = sampleMission(mission, time - h)
  const b = sampleMission(mission, time + h)
  const s = sampleMission(mission, time)
  const ax = (b.vx - a.vx) / (2 * h)
  const ay = (b.vy - a.vy) / (2 * h)
  const r = Math.hypot(s.x, s.y)
  const upX = s.x / r
  const upY = s.y / r
  return { up: ax * upX + ay * upY, east: ax * upY - ay * upX }
}

let cached: Mission | null = null
let buildMilliseconds = 0

/** The reference mission, built once per page (a few tens of milliseconds of main thread). */
export function referenceMission(): Mission {
  if (!cached) {
    const started = performance.now()
    cached = buildReferenceMission()
    buildMilliseconds = performance.now() - started
  }
  return cached
}

/** How long the one-time build took on this device, for performance checks. */
export function referenceMissionBuildMs(): number {
  return buildMilliseconds
}
