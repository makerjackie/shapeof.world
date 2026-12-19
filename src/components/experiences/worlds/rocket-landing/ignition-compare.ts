/**
 * "What if the engine lit early, or late?" (the first piece of the C2 ignition game).
 *
 * The 1D vertical landing model of landing-burn.ts (thrust with air pressure, drag with the
 * retro share, gravity, falling mass), started from the reference flight a few seconds before
 * its landing burn, with the throttle held at the reference burn's average. 示意: vertical only,
 * no guidance during the burn.
 * - On time: one burn brings speed and height to zero together (solveIgnitionAltitude).
 * - Early: the stage stops above the deck. The engine cannot throttle below its minimum and
 *   still pushes harder than the stage weighs, so it climbs again.
 * - Late: it reaches the deck still falling.
 * The real guidance moves the throttle during the burn and can make up part of a timing error;
 * this comparison holds it still to show why the error matters at all.
 */

import { stepVertical, COAST, RETURNING_STAGE, type Vertical } from './flight-model'
import {
  DEFAULT_LANDING,
  simulateIgnition,
  solveIgnitionAltitude,
  traceIgnition,
  type LandingOutcome,
  type LandingSetup,
} from './landing-burn'
import { sampleMission, type Mission } from './mission'

/** Start the comparison this long before the reference landing burn, s. */
export const COMPARE_LEAD = 6
/** Offsets offered on screen, s. */
export const COMPARE_OFFSETS = [0.5, 1, 2] as const
export type CompareOffset = (typeof COMPARE_OFFSETS)[number]

export type ComparePoint = { t: number; h: number; v: number }

export type CompareCase = {
  /** Seconds relative to the on-time ignition (negative: earlier). */
  offset: number
  ignitionAltitude: number
  /** Downward speed at ignition, m/s. */
  ignitionSpeed: number
  outcome: LandingOutcome
  /** Where the descent stopped, m (0 if it reached the deck first). */
  stopAltitude: number
  /** Downward speed at the deck, m/s (0 if it stopped above it). */
  impactSpeed: number
  /** Time from the start state to the stop or the deck, s. */
  endTime: number
  /** Height and vertical speed (up positive) against time from the start state, every 0.1 s. */
  points: Array<ComparePoint>
}

export type IgnitionComparison = {
  start: Vertical
  /** Mission time of the start state, s. */
  startTime: number
  throttle: number
  onTime: CompareCase
  early: CompareCase
  late: CompareCase
}

/** Average throttle of the reference landing burn (flow fraction). */
export function referenceBurnThrottle(mission: Mission): number {
  const { ignition, touchdown } = mission.landing
  let sum = 0
  let count = 0
  for (let t = ignition + 0.05; t < touchdown - 0.05; t += 0.1) {
    sum += sampleMission(mission, t).throttle
    count++
  }
  return count > 0 ? sum / count : DEFAULT_LANDING.throttle
}

/** Coast from `start` with the engine off and record the height every `dt` until the ground. */
function coastHeights(start: Vertical, dt: number): Array<{ t: number; h: number }> {
  const out: Array<{ t: number; h: number }> = [{ t: 0, h: start.h }]
  let state = start
  let t = 0
  for (let i = 0; i < 100_000 && state.h > 0; i++) {
    state = stepVertical(state, dt, COAST, RETURNING_STAGE)
    t += dt
    out.push({ t, h: state.h })
  }
  return out
}

/** Time on the coast when the height falls through `h`, s (linear between steps). */
function timeAtHeight(coast: Array<{ t: number; h: number }>, h: number): number {
  if (h >= coast[0].h) return 0
  for (let i = 1; i < coast.length; i++) {
    if (coast[i].h <= h) {
      const a = coast[i - 1]
      const b = coast[i]
      return a.t + ((a.h - h) / (a.h - b.h)) * (b.t - a.t)
    }
  }
  return coast[coast.length - 1].t
}

/** Height on the coast at time `t`, m. */
function heightAtTime(coast: Array<{ t: number; h: number }>, t: number): number {
  if (t <= 0) return coast[0].h
  for (let i = 1; i < coast.length; i++) {
    if (coast[i].t >= t) {
      const a = coast[i - 1]
      const b = coast[i]
      return a.h + ((t - a.t) / (b.t - a.t)) * (b.h - a.h)
    }
  }
  return Math.max(0, coast[coast.length - 1].h)
}

function runCase(start: Vertical, setup: LandingSetup, ignitionAltitude: number, offset: number, climbFor: number): CompareCase {
  const result = simulateIgnition(start, ignitionAltitude, setup)
  const trace = traceIgnition(start, ignitionAltitude, setup, 0.1)
  const points: Array<ComparePoint> = trace.map((p) => ({ t: p.t, h: Math.max(0, p.h), v: p.v }))
  // traceIgnition stops when the descent stops; keep burning to show the climb that follows.
  if (result.outcome === 'climb' && climbFor > 0) {
    const last = trace[trace.length - 1]
    let state: Vertical = { h: last.h, v: Math.max(0, last.v), m: last.m }
    let t = last.t
    const burn = { engines: setup.engines, throttle: setup.throttle }
    const steps = Math.round(climbFor / setup.dt)
    const every = Math.max(1, Math.round(0.1 / setup.dt))
    for (let i = 1; i <= steps; i++) {
      state = stepVertical(state, setup.dt, burn, setup.vehicle)
      t += setup.dt
      if (i % every === 0) points.push({ t, h: state.h, v: state.v })
    }
  }
  return {
    offset,
    ignitionAltitude: result.ignitionAltitude,
    ignitionSpeed: result.ignitionSpeed,
    outcome: result.outcome,
    stopAltitude: result.stopAltitude,
    impactSpeed: result.impactSpeed,
    endTime: result.ignitionTime + result.burnDuration,
    points,
  }
}

const cache = new Map<string, IgnitionComparison>()

/** The comparison for lighting `offset` seconds early and late. Cached per mission and offset. */
export function compareIgnition(mission: Mission, offset: number): IgnitionComparison {
  const key = `${mission.landing.ignition}:${offset}`
  const hit = cache.get(key)
  if (hit) return hit
  const startTime = mission.landing.ignition - COMPARE_LEAD
  const sample = sampleMission(mission, startTime)
  const start: Vertical = { h: sample.altitude, v: sample.verticalSpeed, m: sample.mass }
  const throttle = referenceBurnThrottle(mission)
  // 0.02 s, the reference flight's own step: about 50 ms for the three cases on a laptop.
  const setup: LandingSetup = { ...DEFAULT_LANDING, throttle, dt: 0.02 }
  const coast = coastHeights(start, setup.dt)
  const solved = solveIgnitionAltitude(start, setup)
  const tOn = timeAtHeight(coast, solved.ignitionAltitude)
  const onTime = runCase(start, setup, solved.ignitionAltitude, 0, 0)
  const early = runCase(start, setup, heightAtTime(coast, tOn - offset), -offset, 4)
  const late = runCase(start, setup, heightAtTime(coast, tOn + offset), offset, 0)
  const comparison: IgnitionComparison = { start, startTime, throttle, onTime, early, late }
  cache.set(key, comparison)
  return comparison
}
