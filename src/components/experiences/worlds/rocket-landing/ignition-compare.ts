/**
 * "If the throttle were held still": the special case of the ignition window
 * (ignition-window.ts), and the first piece of the C2 ignition game.
 *
 * The 1D vertical landing model of landing-burn.ts (thrust with air pressure, drag with the
 * retro share, gravity, falling mass), lit from the same reference fall as the window, with the
 * throttle held at the reference burn's average for the whole burn. 示意: vertical only.
 * - On time: the reference ignition itself (5.0 km), with the throttle held at the one value
 *   that brings speed and height to zero together from there (about 69 %, close to the average
 *   of the reference burn, whose guidance moves the throttle as it goes).
 * - Early: the stage stops above the deck. The engine cannot throttle below its minimum and
 *   still pushes harder than the stage weighs, so it climbs again.
 * - Late: it reaches the deck still falling.
 * In flight the throttle moves, so a timing error of this size is made up; the window shows how
 * far that goes. This case shows why the timing has to be computed at all.
 */

import { stepVertical } from './flight-model'
import { burnNeed, DEFAULT_LANDING, simulateIgnition, traceIgnition, type LandingOutcome, type LandingSetup } from './landing-burn'
import { referenceFall, type ReferenceFall } from './ignition-window'
import { sampleMission, type Mission } from './mission'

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
  /** When the descent stopped or reached the deck, s after the reference ignition. */
  endTime: number
  /** Height and vertical speed (up positive) from ignition on, every 0.1 s; t after the reference ignition. */
  points: Array<ComparePoint>
}

export type IgnitionComparison = {
  /** The held throttle: the one that lands from the reference ignition (flow fraction). */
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

function runCase(fall: ReferenceFall, setup: LandingSetup, at: number, offset: number, climbFor: number): CompareCase {
  const state = fall.stateAt(at)
  const result = simulateIgnition(state, state.h, setup)
  const trace = traceIgnition(state, state.h, setup, 0.1)
  const points: Array<ComparePoint> = trace.map((p) => ({ t: at + p.t, h: Math.max(0, p.h), v: p.v }))
  // traceIgnition stops when the descent stops; keep burning to show the climb that follows.
  if (result.outcome === 'climb' && climbFor > 0) {
    const last = trace[trace.length - 1]
    let next = { h: last.h, v: Math.max(0, last.v), m: last.m }
    let t = at + last.t
    const burn = { engines: setup.engines, throttle: setup.throttle }
    const steps = Math.round(climbFor / setup.dt)
    const every = Math.max(1, Math.round(0.1 / setup.dt))
    for (let i = 1; i <= steps; i++) {
      next = stepVertical(next, setup.dt, burn, setup.vehicle)
      t += setup.dt
      if (i % every === 0) points.push({ t, h: next.h, v: next.v })
    }
  }
  return {
    offset,
    ignitionAltitude: state.h,
    ignitionSpeed: Math.max(0, -state.v),
    outcome: result.outcome,
    stopAltitude: result.stopAltitude,
    impactSpeed: result.impactSpeed,
    endTime: at + result.burnDuration,
    points,
  }
}

const cache = new Map<string, IgnitionComparison>()

/** The comparison for lighting `offset` seconds early and late. Cached per mission and offset. */
export function compareIgnition(mission: Mission, offset: number): IgnitionComparison {
  const key = `${mission.landing.ignition}:${offset}`
  const hit = cache.get(key)
  if (hit) return hit
  const fall = referenceFall(mission)
  // 0.02 s, the reference flight's own step.
  const base: LandingSetup = { ...DEFAULT_LANDING, dt: 0.02 }
  const throttle = burnNeed(fall.stateAt(0), base).throttle
  const setup: LandingSetup = { ...base, throttle }
  const comparison: IgnitionComparison = {
    throttle,
    onTime: runCase(fall, setup, 0, 0, 0),
    early: runCase(fall, setup, -offset, -offset, 4),
    late: runCase(fall, setup, offset, offset, 0),
  }
  cache.set(key, comparison)
  return comparison
}
