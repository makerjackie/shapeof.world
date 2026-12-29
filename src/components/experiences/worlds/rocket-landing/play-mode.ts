/**
 * "你来点火" (you light it): the end of the landing as a game, on the physics of flight-model.ts
 * and landing-burn.ts (the 1D vertical point mass: thrust with air pressure, drag with the
 * retro share, gravity, falling mass, RK4).
 *
 * The stage falls with its engine off along the reference fall of ignition-window.ts, from 12 s
 * before the reference flight lit its landing burn (9.8 km up, about 490 m/s). The game clock
 * starts there (t = 0).
 * - Level 1: one press lights the engine and the throttle stays where it is: the one setting
 *   that lands from the reference ignition (about 69 %, the held-throttle page of the ignition
 *   window panel). Early, the stage stops in the air and climbs again (it cannot hover: even
 *   the lowest setting pushes harder than it weighs). Late, it reaches the deck still falling.
 *   On time is a single moment about a hundredth of a second wide (`heldMoment`).
 *   Why not the lowest setting (60 %): from anywhere in this fall it cannot stop the stage with
 *   the propellant on board; it would have to light about 22 s before the reference (15.5 km up)
 *   and burn about 9.5 t, and 7.75 t are left (play-mode.test.ts checks it). Every press would
 *   hit the deck.
 * - Level 2: after the press the throttle moves between 60 % and 100 % (a whole percent at a
 *   time, from the next integrator step). The moments that can still land are the ignition
 *   window of ignition-window.ts: the same fall and the same model.
 * - Level 3: the reference guidance flies it (landing-burn.ts guidanceThrottle), from the
 *   reference ignition or from the moment the player lit.
 * Everything is deterministic: the same level, ignition time (to the millisecond) and throttle
 * steps give the same flight, so a link can carry an attempt (encodeThrottle, replay).
 */

import { COAST, RETURNING_STAGE, engineThrust, gravityAt, stepVertical, type Vertical } from './flight-model'
import { ambientPressure } from './atmosphere'
import {
  burnEvent,
  burnNeed,
  DEFAULT_LANDING,
  guidanceThrottle,
  ignitionVerdict,
  simulateIgnition,
  type BurnNeed,
  type IgnitionVerdict,
  type LandingSetup,
} from './landing-burn'
import { referenceFall, referenceWindow, type ReferenceFall, type ReferenceWindow } from './ignition-window'
import { sampleMission, type Mission } from './mission'
import { EARTH, LANDING, MERLIN_DERIVED } from './vehicle-spec'

export type PilotLevel = 1 | 2 | 3
export const PILOT_LEVELS: ReadonlyArray<PilotLevel> = [1, 2, 3]

/** The game starts this long before the reference ignition, s (engine off). */
export const PLAY_START = -12
/** Integrator step, s: the reference flight's own (RK4). Throttle steps take effect on it. */
export const PLAY_DT = 0.02
/** After touchdown, or after the stage has stopped in the air, the flight goes on this long, s. */
export const AFTER_END = 4
/** Level 2 throttle steps, percent of rated flow; 60 means the engine's lowest setting. */
export const THROTTLE_MIN_PERCENT = 60
export const THROTTLE_MAX_PERCENT = 100
/** Level 2 starts here: level 1's held setting, to the nearest percent. */
export const LEVEL2_START_PERCENT = 69
/** Playback speeds offered in the game (1 = real time). */
export const PLAY_SPEEDS = [0.25, 0.5, 1] as const
export const DEFAULT_PLAY_SPEED = 0.5
/** Longest flight the game shows, s after the start (a guard; real flights end well before). */
export const PLAY_MAX = 110

const VEHICLE = RETURNING_STAGE
const ENGINES = 1

// From rest this far above the deck, even free fall after cutoff stays within
// the assumed velocity limit of the legs. Treat g as constant over this gap.
const CUTOFF_CLEARANCE = LANDING.safeTouchdownSpeed ** 2 / (2 * EARTH.g0)

export type PilotOutcome = 'landed' | 'crash' | 'climb' | 'dry' | 'unlit'

/** Throttle percent to flow fraction: 60 % is the engine's lowest setting (60.3 %). */
export function percentToThrottle(percent: number): number {
  return Math.min(1, Math.max(MERLIN_DERIVED.minThrottle, percent / 100))
}

export function clampPercent(percent: number): number {
  return Math.min(THROTTLE_MAX_PERCENT, Math.max(THROTTLE_MIN_PERCENT, Math.round(percent)))
}

/** Things every attempt shares, worked out once per mission. */
export type PilotSetup = {
  mission: Mission
  fall: ReferenceFall
  /** Mission time of the game start, s. */
  start: number
  /** The reference ignition, s after the start (12). */
  referenceIgnition: number
  /** Level 1's held throttle: the one that lands from the reference ignition (flow fraction). */
  heldThrottle: number
  /** Height at which the legs start to open (where the reference flight opens them), m. */
  legsHeight: number
  /** When the fall reaches the deck with the engine never lit, s after the start. */
  unlitImpact: number
  /** Downward speed there, m/s. */
  unlitSpeed: number
  /** Landing-burn setup every burn uses (one engine, the step above). */
  burn: LandingSetup
}

/** The fall with the engine off, s after the start. */
export function fallState(setup: PilotSetup, t: number): Vertical {
  return setup.fall.stateAt(PLAY_START + t)
}

const setups = new WeakMap<Mission, PilotSetup>()

export function pilotSetup(mission: Mission): PilotSetup {
  const hit = setups.get(mission)
  if (hit) return hit
  const fall = referenceFall(mission)
  const burn: LandingSetup = { ...DEFAULT_LANDING, engines: ENGINES, dt: PLAY_DT }
  // The held throttle of the window panel's "throttle held" page (ignition-compare.ts): the same
  // state, the same step.
  const heldThrottle = burnNeed(fall.stateAt(0), burn).throttle
  const legsHeight = sampleMission(mission, mission.events.legs).altitude
  // Where the never-lit fall reaches the deck: walk it on the integrator's grid.
  let unlitImpact = PLAY_MAX
  let unlitSpeed = 0
  let previous = fall.stateAt(PLAY_START)
  for (let t = PLAY_DT; t < PLAY_MAX; t += PLAY_DT) {
    const state = fall.stateAt(PLAY_START + t)
    if (state.h <= 0) {
      const k = previous.h / (previous.h - state.h)
      unlitImpact = t - PLAY_DT + PLAY_DT * k
      unlitSpeed = -(previous.v + (state.v - previous.v) * k)
      break
    }
    previous = state
  }
  const setup: PilotSetup = {
    mission,
    fall,
    start: mission.landing.ignition + PLAY_START,
    referenceIgnition: -PLAY_START,
    heldThrottle,
    legsHeight,
    unlitImpact,
    unlitSpeed,
    burn,
  }
  setups.set(mission, setup)
  return setup
}

export type PilotPoint = {
  /** s after the start. */
  t: number
  h: number
  /** Vertical speed, up positive, m/s. */
  v: number
  m: number
  /** Engine lit (and propellant left). */
  firing: boolean
  /** Throttle commanded, flow fraction (0 when off). */
  throttle: number
  /** Standing (or lying) on the deck. */
  onDeck: boolean
}

export type ThrottleStep = { at: number; percent: number }

function lerp(a: Vertical, b: Vertical, k: number): Vertical {
  return { h: a.h + (b.h - a.h) * k, v: a.v + (b.v - a.v) * k, m: a.m + (b.m - a.m) * k }
}

/**
 * One attempt. Before the press the stage is on the reference fall; from the press on the burn
 * is integrated step by step (`advance`), so a live game can change the throttle as it goes and
 * a replay (or a test) can run it all at once (`finish`).
 */
export class PilotRun {
  readonly setup: PilotSetup
  readonly level: PilotLevel
  /** Ignition, s after the start, or null. */
  ignition: number | null = null
  /** Level 2: throttle percentages from burn step `at` on (step 0 is the ignition). */
  readonly throttleSteps: Array<ThrottleStep> = []
  outcome: PilotOutcome | null = null
  /** When the outcome happened (touchdown, or the stop in the air), s after the start. */
  outcomeTime: number | null = null
  touchdown: { t: number; speed: number; throttle: number; propellant: number } | null = null
  stop: { t: number; h: number; m: number; throttle: number } | null = null
  /** A short ballistic drop after the engine stops just before contact. */
  cutoff: { t: number; state: Vertical } | null = null
  dry: { t: number; h: number; v: number } | null = null
  /** The shown flight ends here, s after the start. */
  end = PLAY_MAX
  /** Earliest time whose integrated state changed since the picture last looked (`takeChange`). */
  private changedFrom = Infinity
  /** Burn states: index j is the state at ignition + j·PLAY_DT. */
  private states: Array<Vertical> = []
  /** Throttle held over step j → j + 1 (flow fraction; 0: engine off). */
  private held: Array<number> = []
  /** The exact moment the stage reached the deck, after the last whole step. */
  private contact: { t: number; state: Vertical } | null = null

  constructor(setup: PilotSetup, level: PilotLevel, options: { autopilotFrom?: number } = {}) {
    this.setup = setup
    this.level = level
    if (level === 3) this.ignite(options.autopilotFrom ?? setup.referenceIgnition)
  }

  /** The state at ignition (or null). */
  get ignitionState(): Vertical | null {
    return this.states[0] ?? null
  }

  /** Can the engine still be lit at time t? */
  canIgnite(t: number): boolean {
    return this.ignition === null && this.outcome === null && t < this.setup.unlitImpact
  }

  /** Light the engine at t (s after the start). Level 2 names the starting throttle. */
  ignite(t: number, percent = LEVEL2_START_PERCENT): boolean {
    if (!this.canIgnite(t)) return false
    // The fixed-flow comparison quantizes only the offset. Rounding the
    // solved zero itself can leave several centimetres under the feet.
    this.ignition = Math.max(0, this.level === 1 ? t : Number(t.toFixed(3)))
    this.states = [fallState(this.setup, this.ignition)]
    this.held = []
    if (this.level === 2 && this.throttleSteps.length === 0) this.throttleSteps.push({ at: 0, percent: clampPercent(percent) })
    this.changedFrom = Math.min(this.changedFrom, this.ignition)
    return true
  }

  /** Level 2: from the first integrator step at or after t, hold this percentage. */
  setThrottle(t: number, percent: number): void {
    if (this.level !== 2 || this.ignition === null) return
    // What has already happened stays; an outcome worked out a step ahead of the clock is undone.
    if (this.outcome !== null && (this.outcomeTime ?? 0) <= t) return
    const value = clampPercent(percent)
    const at = Math.max(0, Math.ceil((t - this.ignition) / PLAY_DT - 1e-9))
    while (this.throttleSteps.length > 0 && this.throttleSteps[this.throttleSteps.length - 1].at >= at) this.throttleSteps.pop()
    const before = this.throttleSteps[this.throttleSteps.length - 1]
    if (!before || before.percent !== value) this.throttleSteps.push({ at, percent: value })
    if (this.outcome !== null) {
      this.outcome = null
      this.outcomeTime = null
      this.stop = null
      this.touchdown = null
      this.contact = null
      this.end = PLAY_MAX
    }
    // Steps already integrated with the old setting are thrown away from there on.
    if (this.states.length > at + 1) {
      this.states.length = at + 1
      this.held.length = at
      this.dry = this.dry && this.dry.t <= this.ignition + at * PLAY_DT + 1e-9 ? this.dry : null
    }
    this.changedFrom = Math.min(this.changedFrom, this.ignition + at * PLAY_DT)
  }

  /** Level 2: the percentage in force at burn step j. */
  percentAt(step: number): number {
    let percent = LEVEL2_START_PERCENT
    for (const s of this.throttleSteps) {
      if (s.at > step) break
      percent = s.percent
    }
    return percent
  }

  private commanded(step: number, state: Vertical): number {
    if (this.level === 1) return this.setup.heldThrottle
    if (this.level === 2) return percentToThrottle(this.percentAt(step))
    return guidanceThrottle(state, this.setup.burn)
  }

  /** Integrated (and so final, for the inputs so far) up to this time, s after the start. */
  get known(): number {
    if (this.ignition === null) return this.outcome ? this.end : 0
    if (this.contact) return this.end
    return this.ignition + (this.states.length - 1) * PLAY_DT
  }

  /** The earliest time whose state changed since the last call (Infinity: nothing). */
  takeChange(): number {
    const from = this.changedFrom
    this.changedFrom = Infinity
    return from
  }

  /** Integrate up to time t (s after the start), one step beyond so t can be interpolated. */
  advance(t: number): void {
    const target = Math.min(t, this.end)
    if (this.ignition === null) {
      if (this.outcome === null && target >= this.setup.unlitImpact) {
        this.outcome = 'unlit'
        this.outcomeTime = this.setup.unlitImpact
        const at = fallState(this.setup, this.setup.unlitImpact)
        this.touchdown = { t: this.setup.unlitImpact, speed: this.setup.unlitSpeed, throttle: 0, propellant: at.m - VEHICLE.dryMass }
        this.end = this.setup.unlitImpact + AFTER_END
      }
      return
    }
    const steps = Math.ceil((target - this.ignition) / PLAY_DT - 1e-9) + 1
    while (this.states.length - 1 < steps && this.step()) {
      /* integrate */
    }
  }

  /** Run to the end (replays, tests). Levels 1 and 3 need nothing else after the press. */
  finish(): this {
    this.advance(PLAY_MAX)
    return this
  }

  /** One integrator step; false when the flight has nothing more to integrate. */
  private step(): boolean {
    if (this.contact || this.ignition === null) return false
    const j = this.states.length - 1
    const state = this.states[j]
    const time = this.ignition + j * PLAY_DT
    if (time >= this.end - 1e-9) return false
    const hasPropellant = state.m > VEHICLE.dryMass + 1e-6
    // Out of propellant already (also after a throttle change rewound past the moment it ran out).
    if (!hasPropellant && this.dry === null) this.dry = { t: time, h: state.h, v: state.v }
    const lit = this.dry === null && hasPropellant
    const throttle = lit ? this.commanded(j, state) : 0
    const command = lit ? { engines: ENGINES, throttle } : COAST
    const next = stepVertical(state, PLAY_DT, command, VEHICLE)
    this.held[j] = throttle
    const event = burnEvent(state, next, PLAY_DT, command, VEHICLE, lit && this.outcome === null)
    if (event?.stopped) {
      const at = event.state
      const t = time + event.time
      if (this.level === 1 && at.h <= CUTOFF_CLEARANCE) {
        const h = Math.max(0, at.h)
        const fall = Math.sqrt(2 * h / EARTH.g0)
        const speed = EARTH.g0 * fall
        this.cutoff = { t, state: { h, v: 0, m: at.m } }
        this.land(t + fall, { h: 0, v: -speed, m: at.m }, speed, throttle)
        return false
      }
      if (this.level !== 1 && at.h <= LANDING.stopTolerance) {
        // Retain the capture tolerance for the variable-throttle reference.
        this.land(t, { h: 0, v: 0, m: at.m }, 0, throttle)
        return false
      }
      this.outcome = 'climb'
      this.outcomeTime = t
      this.stop = { t, h: at.h, m: at.m, throttle }
      this.end = t + AFTER_END
    }
    if (event && !event.stopped) {
      this.land(time + event.time, event.state, Math.max(0, -event.state.v), throttle)
      return false
    }
    if (lit && next.m <= VEHICLE.dryMass + 1e-6) this.dry = { t: time + PLAY_DT, h: next.h, v: next.v }
    this.states.push(next)
    return true
  }

  private land(t: number, state: Vertical, speed: number, throttle: number) {
    this.contact = { t, state }
    this.touchdown = { t, speed, throttle, propellant: state.m - VEHICLE.dryMass }
    if (this.outcome === null) {
      this.outcome = speed <= LANDING.safeTouchdownSpeed ? 'landed' : this.dry ? 'dry' : 'crash'
      this.outcomeTime = t
      this.end = t + AFTER_END
    }
  }

  /** Where the stage is at time t (interpolated). Call `advance(t)` first. */
  pointAt(t: number): PilotPoint {
    const deck = this.touchdown && t >= this.touchdown.t
    if (deck && this.touchdown) {
      return { t, h: 0, v: 0, m: this.touchdown.propellant + VEHICLE.dryMass, firing: false, throttle: 0, onDeck: true }
    }
    const ignition = this.ignition
    if (ignition === null || t < ignition) {
      const s = fallState(this.setup, Math.max(0, t))
      return { t, h: Math.max(0, s.h), v: s.v, m: s.m, firing: false, throttle: 0, onDeck: false }
    }
    const last = this.states.length - 1
    const position = (t - ignition) / PLAY_DT
    let j: number
    let a: Vertical
    let b: Vertical
    let k: number
    if (this.cutoff && t >= this.cutoff.t) {
      const dt = t - this.cutoff.t
      const { h, m } = this.cutoff.state
      return { t, h: Math.max(0, h - EARTH.g0 * dt ** 2 / 2), v: -EARTH.g0 * dt, m, firing: false, throttle: 0, onDeck: false }
    }
    const burnEnd = this.cutoff ?? this.contact
    if (burnEnd && position >= last) {
      j = last
      a = this.states[last]
      b = burnEnd.state
      const from = ignition + last * PLAY_DT
      const span = burnEnd.t - from
      k = span > 0 ? (t - from) / span : 1
    } else {
      j = Math.min(Math.max(0, Math.floor(position)), Math.max(0, last - 1))
      a = this.states[j]
      b = this.states[Math.min(last, j + 1)]
      k = position - j
    }
    const s = lerp(a, b, Math.min(1, Math.max(0, k)))
    const step = Math.max(0, Math.floor(position))
    const throttle = this.held[step] ?? (s.m > VEHICLE.dryMass + 1e-6 && this.dry === null ? this.commanded(step, s) : 0)
    const firing = throttle > 0
    return { t, h: Math.max(0, s.h), v: s.v, m: s.m, firing, throttle, onDeck: false }
  }

  /** The burn as it was flown, every step (charts). */
  burnTrace(): Array<PilotPoint> {
    const ignition = this.ignition
    if (ignition === null) return []
    const points: Array<PilotPoint> = this.states.map((s, j) => ({
      t: ignition + j * PLAY_DT,
      h: Math.max(0, s.h),
      v: s.v,
      m: s.m,
      firing: (this.held[j] ?? 0) > 0,
      throttle: this.held[j] ?? this.held[j - 1] ?? 0,
      onDeck: false,
    }))
    if (this.cutoff) points.push(this.pointAt(this.cutoff.t))
    if (this.contact) {
      const s = this.contact.state
      points.push({ t: this.contact.t, h: 0, v: s.v, m: s.m, firing: false, throttle: this.held[this.states.length - 1] ?? 0, onDeck: true })
    }
    return points
  }
}

// ---------------------------------------------------------------------------------------
// Level 1: the one moment, and how wide it is.

export type HeldMoment = {
  /** The held throttle lands exactly when lit here, s after the start. */
  best: number
  /** Earliest and latest ignitions meeting the contact speed limit, s. */
  early: number
  late: number
  /** Height and downward speed at the best moment. */
  altitude: number
  speed: number
}

/** Signed miss of the held-throttle burn lit at t (landing-burn.ts simulateIgnition). */
function heldMiss(setup: PilotSetup, t: number): number {
  const state = fallState(setup, t)
  return simulateIgnition(state, state.h, { ...setup.burn, throttle: setup.heldThrottle }).miss
}

/** Root of f in [a, b] (opposite signs at the ends), Illinois regula falsi: a few evaluations. */
function root(f: (t: number) => number, a: number, b: number, tolerance: number): number {
  let fa = f(a)
  let fb = f(b)
  if (fa === 0) return a
  if (fb === 0) return b
  let side = 0
  let x = (a + b) / 2
  for (let i = 0; i < 40; i++) {
    x = (a * fb - b * fa) / (fb - fa)
    const fx = f(x)
    if (Math.abs(fx) < 1e-9 || Math.abs(b - a) < tolerance) break
    if (Math.sign(fx) === Math.sign(fb)) {
      b = x
      fb = fx
      if (side === -1) fa /= 2
      side = -1
    } else {
      a = x
      fa = fx
      if (side === 1) fb /= 2
      side = 1
    }
  }
  return x
}

const heldCache = new WeakMap<PilotSetup, HeldMoment>()

/** Level 1's moment: lit then, the held throttle brings speed and height to zero together. */
export function heldMoment(setup: PilotSetup): HeldMoment {
  const hit = heldCache.get(setup)
  if (hit) return hit
  const around = setup.referenceIgnition
  // The 69% flow example is about 0.25 s after the reference. Bracket the root.
  const best = root((t) => heldMiss(setup, t), around - 1, around + 1, 1e-11)
  // Both sides meet the same contact speed limit.
  const lateMiss = -CUTOFF_CLEARANCE
  const late = root((t) => heldMiss(setup, t) - lateMiss, best, best + 0.03, 1e-7)
  const early = root((t) => heldMiss(setup, t) - CUTOFF_CLEARANCE, best - 0.03, best, 1e-7)
  const state = fallState(setup, best)
  const moment = { best, early, late, altitude: state.h, speed: Math.max(0, -state.v) }
  heldCache.set(setup, moment)
  return moment
}

// ---------------------------------------------------------------------------------------
// What the result card says.

export type PilotSummary = {
  level: PilotLevel
  outcome: PilotOutcome
  ignition: number | null
  ignitionAltitude: number | null
  ignitionSpeed: number | null
  /** Ignition relative to the reference ignition, s (negative: earlier). */
  offset: number | null
  /** Level 1: ignition relative to the one moment that lands, s. */
  fromBest: number | null
  touchdownSpeed: number | null
  stopAltitude: number | null
  propellantAtIgnition: number | null
  propellantLeft: number | null
  /** Where the propellant ran out, m (dry). */
  dryAltitude: number | null
  /** The burn one constant throttle would need from the ignition moment, and the verdict. */
  need: BurnNeed | null
  verdict: IgnitionVerdict | null
  /** At the stop in the air (climb): the lowest thrust and the weight, N. */
  minThrust: number | null
  weight: number | null
  /** Throttle at the start of the burn, and its lowest and highest on the way down (flow fractions). */
  firstThrottle: number | null
  lowestThrottle: number | null
  highestThrottle: number | null
}

export function summarize(run: PilotRun): PilotSummary {
  const setup = run.setup
  const ignitionState = run.ignitionState
  const ignition = run.ignition
  let need: BurnNeed | null = null
  let verdict: IgnitionVerdict | null = null
  if (ignitionState && run.level !== 1) {
    need = burnNeed(ignitionState, { ...setup.burn, dt: 0.05 })
    verdict = ignitionVerdict(need, VEHICLE)
  }
  const stop = run.stop
  const trace = run.burnTrace().filter((p) => p.firing)
  return {
    level: run.level,
    outcome: run.outcome ?? 'unlit',
    ignition,
    ignitionAltitude: ignitionState?.h ?? null,
    ignitionSpeed: ignitionState ? Math.max(0, -ignitionState.v) : null,
    offset: ignition === null ? null : ignition - setup.referenceIgnition,
    fromBest: ignition === null || run.level !== 1 ? null : ignition - heldMoment(setup).best,
    touchdownSpeed: run.touchdown?.speed ?? null,
    stopAltitude: stop?.h ?? null,
    propellantAtIgnition: ignitionState ? ignitionState.m - VEHICLE.dryMass : null,
    propellantLeft: run.touchdown ? run.touchdown.propellant : stop ? stop.m - VEHICLE.dryMass : null,
    dryAltitude: run.dry?.h ?? null,
    need,
    verdict,
    minThrust: stop ? ENGINES * engineThrust(VEHICLE.propulsion, VEHICLE.propulsion.minThrottle, ambientPressure(stop.h)) : null,
    weight: stop ? stop.m * gravityAt(stop.h) : null,
    firstThrottle: trace[0]?.throttle ?? null,
    lowestThrottle: trace.length ? Math.min(...trace.map((p) => p.throttle)) : null,
    highestThrottle: trace.length ? Math.max(...trace.map((p) => p.throttle)) : null,
  }
}

/** The ignition window of the panel, in game time (s after the start). */
export function windowInGame(setup: PilotSetup): ReferenceWindow & { from: number; to: number } {
  const window = referenceWindow(setup.mission)
  return { ...window, from: setup.referenceIgnition + window.early, to: setup.referenceIgnition + window.late }
}

// ---------------------------------------------------------------------------------------
// Links: level, ignition and the throttle steps, readable and short.

/** Throttle percent 60..100 as one character each. */
const PERCENT_DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDE'
/** Changes of −32..+32 percent as one character each (URL-safe, no "," or ":"). */
const DELTA_DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_.'
const DELTA_ZERO = 32
/** Longest gap one record carries, integrator steps (two base-36 digits). */
const MAX_GAP = 36 * 36 - 1
/** Longest run of equal records one record carries (one base-36 digit, 1..36; "0" is 36). */
const MAX_RUN = 36

/**
 * Throttle steps as text, short enough for a link. The first character is the starting
 * percentage (60 → "0" … 100 → "E"). Then records of four characters: the gap since the
 * previous change in integrator steps (two base-36 digits), the change in percent (one
 * character, −32 … +32), and how many times this same gap and change repeat (one base-36 digit).
 * Holding a key moves the throttle a percent every two steps, so a long hold is one record.
 */
export function encodeThrottle(steps: ReadonlyArray<ThrottleStep>): string {
  if (steps.length === 0) return ''
  const first = clampPercent(steps[0].percent)
  const changes: Array<{ gap: number; delta: number }> = []
  let previousAt = steps[0].at
  let percent = first
  for (const step of steps.slice(1)) {
    let gap = step.at - previousAt
    let delta = clampPercent(step.percent) - percent
    // Long gaps become zero changes; large jumps become several changes at the same step.
    while (gap > MAX_GAP) {
      changes.push({ gap: MAX_GAP, delta: 0 })
      gap -= MAX_GAP
    }
    while (Math.abs(delta) > DELTA_ZERO) {
      const part = Math.sign(delta) * DELTA_ZERO
      changes.push({ gap, delta: part })
      gap = 0
      delta -= part
    }
    changes.push({ gap, delta })
    previousAt = step.at
    percent = clampPercent(step.percent)
  }
  let text = PERCENT_DIGITS[first - THROTTLE_MIN_PERCENT]
  for (let i = 0; i < changes.length; ) {
    const { gap, delta } = changes[i]
    let run = 1
    while (run < MAX_RUN && i + run < changes.length && changes[i + run].gap === gap && changes[i + run].delta === delta) run++
    text += gap.toString(36).padStart(2, '0') + DELTA_DIGITS[delta + DELTA_ZERO] + (run % MAX_RUN).toString(36)
    i += run
  }
  return text
}

/**
 * The throttle steps as text no longer than `maxChars`. Most attempts fit as they are (exact:
 * true). A hand that moved the throttle very often is thinned: each change moves to the nearest
 * multiple of a coarser step count (0.1 s, then 0.2 s, …) and the last one at a place wins; the
 * replay then flies close to, not exactly, the same burn (exact: false; the link says so).
 */
export function encodeThrottleWithin(steps: ReadonlyArray<ThrottleStep>, maxChars: number): { text: string; exact: boolean } {
  const text = encodeThrottle(steps)
  if (text.length <= maxChars) return { text, exact: true }
  for (const grid of [5, 10, 25, 50, 100, 250, 500]) {
    const thinned: Array<ThrottleStep> = []
    for (const step of steps) {
      const at = step.at === 0 ? 0 : Math.max(1, Math.round(step.at / grid)) * grid
      const last = thinned[thinned.length - 1]
      if (last && last.at === at) last.percent = step.percent
      else thinned.push({ at, percent: step.percent })
    }
    const merged = thinned.filter((step, index) => index === 0 || step.percent !== thinned[index - 1].percent)
    const coarse = encodeThrottle(merged)
    if (coarse.length <= maxChars) return { text: coarse, exact: false }
  }
  return { text: text.slice(0, 1), exact: false }
}

export function decodeThrottle(text: string): Array<ThrottleStep> {
  const start = PERCENT_DIGITS.indexOf(text[0] ?? '')
  if (start < 0) return []
  let percent = THROTTLE_MIN_PERCENT + start
  let at = 0
  const steps: Array<ThrottleStep> = [{ at: 0, percent }]
  for (let i = 1; i + 4 <= text.length; i += 4) {
    const gap = Number.parseInt(text.slice(i, i + 2), 36)
    const delta = DELTA_DIGITS.indexOf(text[i + 2]) - DELTA_ZERO
    const digit = Number.parseInt(text[i + 3], 36)
    if (!Number.isFinite(gap) || gap < 0 || delta < -DELTA_ZERO || !Number.isFinite(digit)) break
    const run = digit === 0 ? MAX_RUN : digit
    for (let r = 0; r < run; r++) {
      at += gap
      percent = clampPercent(percent + delta)
      const last = steps[steps.length - 1]
      if (last.at === at) last.percent = percent
      else if (last.percent !== percent) steps.push({ at, percent })
    }
  }
  return steps
}

/** Rebuild an attempt from what a link carries (or from a finished run), to the end. */
export function replay(
  setup: PilotSetup,
  level: PilotLevel,
  ignition: number | null,
  throttle: ReadonlyArray<ThrottleStep> = [],
): PilotRun {
  if (level === 3) return new PilotRun(setup, 3, { autopilotFrom: ignition ?? setup.referenceIgnition }).finish()
  const run = new PilotRun(setup, level)
  if (ignition !== null) {
    run.ignite(ignition, throttle[0]?.at === 0 ? throttle[0].percent : LEVEL2_START_PERCENT)
    if (level === 2) {
      run.throttleSteps.length = 0
      for (const step of throttle) run.throttleSteps.push({ at: Math.max(0, Math.round(step.at)), percent: clampPercent(step.percent) })
      if (run.throttleSteps.length === 0 || run.throttleSteps[0].at !== 0) run.throttleSteps.unshift({ at: 0, percent: LEVEL2_START_PERCENT })
    }
  }
  return run.finish()
}
