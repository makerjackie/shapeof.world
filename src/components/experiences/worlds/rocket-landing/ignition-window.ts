/**
 * The ignition window of the reference landing (示意: vertical only, one engine).
 *
 * The reference flight lights its landing burn at T+415.8 s, 5.0 km up. What if it had lit a few
 * seconds earlier or later? Earlier, the stage is where the reference fall had it then (the
 * planar flight, engine off); later, it keeps falling with the engine off (the vertical model,
 * from the reference ignition). For each moment landing-burn.ts says what one burn would need to
 * land (the constant throttle, and the propellant that takes) and whether the engine and the
 * propellant on board can give it.
 *
 * The result in this model (ignition-window.test.ts checks it): lit anywhere from about 8.5 s
 * early to about 10.5 s late, a burn with the throttle between 60 % and 100 % still lands. Too
 * late, even full throttle reaches the deck too fast. Too early, the long burn needs more
 * propellant than the stage has left; the lowest setting is never the limit here, because the
 * stage falls fast enough that even 60 % is not too much. Inside the window every moment needs
 * its own throttle, which is why the guidance computes it, and keeps computing it during the burn.
 */

import { COAST, RETURNING_STAGE, stepVertical, type Vertical } from './flight-model'
import { DEFAULT_LANDING, ignitionWindow, type IgnitionWindow, type LandingSetup, type WindowPoint } from './landing-burn'
import { sampleMission, type Mission } from './mission'
import { AERO } from './vehicle-spec'

/** Grid of the window chart, s around the reference ignition. */
export const WINDOW_GRID = { from: -14, to: 14, step: 1 } as const
/** Integrator step for the window, s (RK4; the needed throttle moves by under 0.1 % against 0.02 s). */
export const WINDOW_DT = 0.05

export type ReferenceFall = {
  /** Mission time of the reference ignition, s. */
  ignition: number
  /** The falling stage `offset` seconds from the reference ignition, as if the engine stayed off. */
  stateAt: (offset: number) => Vertical
}

/**
 * Where the stage is around the reference ignition with the engine off. Up to the last recorded
 * sample before the ignition it is the reference flight itself (engine off); from that sample on
 * it keeps falling in the vertical model. (Between that sample and the next, the recorded flight
 * already blends toward the burning stage, so it is not used there.)
 */
export function referenceFall(mission: Mission, dt = 0.02): ReferenceFall {
  const ignition = mission.landing.ignition
  const lastCoast = Math.floor(ignition / mission.sampleInterval + 1e-9) * mission.sampleInterval
  const at = sampleMission(mission, lastCoast)
  const after: Array<Vertical> = [{ h: at.altitude, v: at.verticalSpeed, m: at.mass }]
  const stateAt = (offset: number): Vertical => {
    const time = ignition + offset
    if (time <= lastCoast) {
      const s = sampleMission(mission, time)
      return { h: s.altitude, v: s.verticalSpeed, m: s.mass }
    }
    const steps = (time - lastCoast) / dt
    const whole = Math.floor(steps + 1e-9)
    while (after.length <= whole + 1) after.push(stepVertical(after[after.length - 1], dt, COAST, RETURNING_STAGE))
    const k = steps - whole
    const a = after[whole]
    const b = after[whole + 1]
    return { h: a.h + (b.h - a.h) * k, v: a.v + (b.v - a.v) * k, m: a.m + (b.m - a.m) * k }
  }
  return { ignition, stateAt }
}

export type ReferenceWindow = IgnitionWindow & {
  /** Mission time and height of the reference ignition. */
  ignition: number
  ignitionAltitude: number
  /** Heights at the two ends of the window, m. */
  earlyAltitude: number
  lateAltitude: number
  /** Propellant on board at the reference ignition, kg. */
  propellantOnBoard: number
}

const cache = new Map<string, ReferenceWindow>()

/** The window around the reference ignition. About 30 ms on a laptop; cached per mission. */
export function referenceWindow(mission: Mission): ReferenceWindow {
  return referenceWindowWithDrag(mission, AERO.retroDragFactor)
}

/**
 * The same window with another share of the drag kept while the engine fires against the
 * airflow (示意 in the model, 25 %). The early end depends on it (r4 science review): with 50 %
 * the stage keeps more of the air's braking, needs less throttle, and lit early it is the lowest
 * setting, not the propellant, that runs out of room.
 */
export function referenceWindowWithDrag(mission: Mission, retroDragFactor: number): ReferenceWindow {
  const key = `${mission.landing.ignition}:${retroDragFactor}`
  const hit = cache.get(key)
  if (hit) return hit
  const fall = referenceFall(mission)
  const setup: LandingSetup = { ...DEFAULT_LANDING, dt: WINDOW_DT, vehicle: { ...RETURNING_STAGE, retroDragFactor } }
  const window = ignitionWindow(fall.stateAt, setup, WINDOW_GRID)
  const reference = fall.stateAt(0)
  const result: ReferenceWindow = {
    ...window,
    ignition: fall.ignition,
    ignitionAltitude: reference.h,
    earlyAltitude: fall.stateAt(window.early).h,
    lateAltitude: fall.stateAt(window.late).h,
    propellantOnBoard: reference.m - setup.vehicle.dryMass,
  }
  cache.set(key, result)
  return result
}

/** The grid point at a whole-second offset. */
export function windowPoint(window: IgnitionWindow, offset: number): WindowPoint | undefined {
  return window.points.find((point) => Math.abs(point.offset - offset) < 1e-6)
}

/** Offsets quoted on screen with the throttle each needs (seconds; negative is early). */
export const QUOTED_OFFSETS = [-2, 2, 10] as const
