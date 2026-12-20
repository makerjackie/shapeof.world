/**
 * The picture of a game attempt. The scene (Scene.tsx) draws the Mission it was handed at mount
 * and samples it every frame; anything derived from it once (the sky captured at the droneship,
 * the ship's place, the trajectory line) is keyed to that object. So the world gives the scene
 * one display mission whose identity never changes, and rewrites what is inside it: the
 * reference flight normally, a game attempt in play mode (on its own clock, 0 at the game start,
 * sampled every PLAY_DT).
 *
 * In play mode the stage falls straight down onto the target ring (the game is the 1D vertical
 * model): its contact point stays on the local vertical through the droneship, its attitude is
 * upright, the grid fins are out, and the legs open where the reference flight opens them (by
 * height). After touchdown it stands on the deck, whatever its speed was: the scene has no
 * picture of a crash yet (see the C2 report).
 */

import { legDeployment, PHASE_IDS, type Mission, type PhaseId } from './mission'
import { PLAY_DT, PLAY_MAX, type PilotPoint, type PilotRun } from './play-mode'
import { EARTH, MISSION } from './vehicle-spec'

type Channels = Mission['channels']
type Channel = keyof Channels

const CHANNELS: ReadonlyArray<Channel> = ['x', 'y', 'vx', 'vy', 'm', 'engines', 'throttle', 'attitude', 'gridFins', 'legs', 'stack']
/** Samples a game flight can need. */
export const DISPLAY_CAPACITY = Math.ceil(PLAY_MAX / PLAY_DT) + 3
/** Stand-in for "never" in the event table (finite, so arithmetic stays finite). */
const NEVER = 1e9
/** A crash faster than this falls over (示意), m/s; how far and how long, rad and s. */
export const TOPPLE_SPEED = 10
const TOPPLE_ANGLE = (84 * Math.PI) / 180
const TOPPLE_TIME = 2.4

/** A display mission: a shallow copy of the reference that starts out showing it. */
export function createDisplayMission(reference: Mission): Mission {
  return {
    ...reference,
    channels: reference.channels,
    events: { ...reference.events },
    landing: { ...reference.landing, state: { ...reference.landing.state }, stroke: { ...reference.landing.stroke } },
  }
}

/** Show the reference flight again (the channels are the reference's own, read only). */
export function showReference(display: Mission, reference: Mission): void {
  display.sampleInterval = reference.sampleInterval
  display.length = reference.length
  display.duration = reference.duration
  display.channels = reference.channels
  Object.assign(display.events, reference.events)
  Object.assign(display.landing, reference.landing, {
    state: { ...reference.landing.state },
    stroke: { ...reference.landing.stroke },
  })
}

/**
 * Writes one attempt into a display mission and keeps it current as the attempt is flown:
 * `begin` once, then `update` every frame with the clock (it writes the samples up to one step
 * past it, and rewrites what a throttle change made out of date).
 */
export class FlightPicture {
  private readonly channels: Channels
  /** Samples [0, written) are up to date. */
  private written = 0
  private legsStart: number | null = null
  private run: PilotRun | null = null
  private display: Mission | null = null
  private readonly sin: number
  private readonly cos: number
  private readonly downrange: number

  constructor(reference: Mission) {
    this.channels = Object.fromEntries(CHANNELS.map((c) => [c, new Float64Array(DISPLAY_CAPACITY)])) as Channels
    this.downrange = reference.landing.downrange
    const angle = this.downrange / EARTH.radius
    this.sin = Math.sin(angle)
    this.cos = Math.cos(angle)
  }

  /** Start showing `run` (the whole never-lit fall is drawn at once; the burn as it comes). */
  begin(display: Mission, run: PilotRun): void {
    this.run = run
    this.display = display
    this.written = 0
    this.legsStart = null
    display.sampleInterval = PLAY_DT
    display.channels = this.channels
    for (const id of PHASE_IDS) display.events[id] = -NEVER
    display.landing.downrange = this.downrange
    // Fill everything with the fall as if never lit, so no sample is ever stale; then start over
    // (the legs and the burn are written as the attempt is flown).
    const end = Math.min(DISPLAY_CAPACITY - 1, Math.ceil(run.setup.unlitImpact / PLAY_DT) + 1)
    for (let n = 0; n <= end; n++) this.writeSample(n, fallPoint(run, n * PLAY_DT))
    for (let n = end + 1; n < DISPLAY_CAPACITY; n++) this.copySample(end, n)
    this.written = 0
    this.legsStart = null
    this.syncEvents()
  }

  /** Keep everything up to time t (s after the start) drawn, one sample past it. */
  update(t: number): void {
    const run = this.run
    if (!run) return
    run.advance(t + PLAY_DT)
    const changed = run.takeChange()
    if (changed < Infinity) {
      this.written = Math.min(this.written, Math.max(0, Math.floor(changed / PLAY_DT)))
      if (this.legsStart !== null && this.legsStart > changed) this.legsStart = null
    }
    const horizon = Math.floor(t / PLAY_DT) + 2
    // Before the press the fall is final up to the clock; after it, as far as it is integrated.
    const final =
      run.ignition === null ? (run.outcome ? Math.floor(run.end / PLAY_DT) + 1 : horizon) : Math.floor(Math.min(run.known, run.end) / PLAY_DT + 1e-9)
    const until = Math.min(DISPLAY_CAPACITY - 1, horizon, final)
    for (let n = this.written; n <= until; n++) this.writeSample(n, run.pointAt(n * PLAY_DT))
    this.written = Math.max(this.written, until + 1)
    this.syncEvents()
  }

  /** Draw the whole attempt (replays and links): the run must be finished. */
  complete(): void {
    const run = this.run
    if (!run) return
    run.takeChange()
    const until = Math.min(DISPLAY_CAPACITY - 1, Math.floor(run.end / PLAY_DT) + 1)
    for (let n = 0; n <= until; n++) this.writeSample(n, run.pointAt(n * PLAY_DT))
    this.written = until + 1
    this.syncEvents()
  }

  private writeSample(n: number, p: PilotPoint): void {
    const c = this.channels
    const t = n * PLAY_DT
    if (this.legsStart === null && !p.onDeck && p.h < (this.run?.setup.legsHeight ?? 0) && p.v < 0) this.legsStart = t
    const r = EARTH.radius + p.h
    c.x[n] = r * this.sin
    c.y[n] = r * this.cos
    c.vx[n] = p.v * this.sin
    c.vy[n] = p.v * this.cos
    c.m[n] = p.m
    c.engines[n] = p.firing ? 1 : 0
    c.throttle[n] = p.firing ? p.throttle : 0
    c.attitude[n] = this.topple(t)
    c.gridFins[n] = 1
    c.legs[n] = this.legsStart === null ? 0 : legDeployment(t, this.legsStart, MISSION.legsDuration)
    c.stack[n] = 0
  }

  /**
   * A crash, as far as the scene can show one (示意): above TOPPLE_SPEED the stage falls over
   * about its feet after hitting the deck (the attitude channel turns it about the contact
   * point). Below it, a hard landing stands.
   */
  private topple(t: number): number {
    const touchdown = this.run?.touchdown
    if (!touchdown || touchdown.speed <= TOPPLE_SPEED || t <= touchdown.t) return 0
    const u = Math.min(1, (t - touchdown.t) / TOPPLE_TIME)
    return TOPPLE_ANGLE * u * u
  }

  private copySample(from: number, to: number): void {
    for (const id of CHANNELS) this.channels[id][to] = this.channels[id][from]
  }

  /** Events and the touchdown record the scene and sampleMission read. */
  private syncEvents(): void {
    const run = this.run
    const display = this.display
    if (!run || !display) return
    const events = display.events as Record<PhaseId, number>
    events.landingBurn = run.ignition ?? NEVER
    events.legs = this.legsStart ?? NEVER
    const touchdown = run.touchdown
    events.touchdown = touchdown?.t ?? NEVER
    const landing = display.landing
    landing.ignition = run.ignition ?? NEVER
    landing.touchdown = touchdown?.t ?? NEVER
    if (touchdown) {
      const r = EARTH.radius
      const sink = touchdown.speed
      landing.state = { x: r * this.sin, y: r * this.cos, vx: -sink * this.sin, vy: -sink * this.cos, m: touchdown.propellant + run.setup.burn.vehicle.dryMass }
      landing.touchdownSpeed = sink
      landing.touchdownSink = sink
      landing.touchdownThrottle = touchdown.throttle
      landing.stroke = { duration: MISSION.legStrokeTime, up: -sink, east: 0 }
    }
    const end = run.outcome === null ? PLAY_MAX : run.end
    const length = Math.min(DISPLAY_CAPACITY, Math.floor(end / PLAY_DT + 1e-9) + 1)
    display.length = Math.max(2, length)
    display.duration = (display.length - 1) * PLAY_DT
  }
}

function fallPoint(run: PilotRun, t: number): PilotPoint {
  if (t >= run.setup.unlitImpact) return { t, h: 0, v: 0, m: run.pointAt(t).m, firing: false, throttle: 0, onDeck: true }
  return run.pointAt(Math.min(t, run.ignition ?? t))
}
