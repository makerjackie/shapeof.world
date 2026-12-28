import { clamp, ramp } from './portable/grid'

/**
 * What the visitor's hands do to the fire, and how the hearth answers.
 * The solver works out the gas. This file keeps the slower things it does not
 * solve: how hot the coals are, how wet, and how far a new log has come. The
 * order of events follows the sources in SOURCES.md. The pace is far quicker
 * than a real fire, and the page says so where it matters.
 */
export type Hands = {
  /** A fresh log on the pile. */
  log: boolean
  /** The steel cover is down. */
  lid: boolean
  /** Hot soot shines. Off shows the same flame without its carbon. */
  soot: boolean
}
export type Bed = {
  /** 1 is a bed of bright coals, 0 is cold. */
  heat: number
  wet: number
  /** Seconds since the log landed, negative while it falls. */
  log: number | null
  lid: number
  soot: number
  /** Seconds of water still to fall. */
  pour: number
  steam: number
}
/** What the solver needs to know. */
export type Effects = { cover: number; kindle: number; vapour: number; steam: number }

export const HANDS: Hands = { log: false, lid: false, soot: true }
export const STILL: Effects = { cover: 0, kindle: 0, vapour: 0, steam: 0 }
export const LOG_FALL = .55
/** The log only smokes for this long. Then its gas catches. */
export const SMOKES = 3.2
const CATCHES = 1.5
/** After the flare-up a coat of char holds back the gas, and the fire settles down again. */
const SETTLES = [SMOKES + 5, SMOKES + 12] as const, SETTLED = .45
const LID_SECONDS = .85
export const BUCKET = 1.5
/** Two buckets put the bed out, one does not. */
const BUCKET_COOLS = .46
/** Below this the coals cannot bring the flames back. */
export const COLD = .24

export const freshBed = (): Bed => ({ heat: 1, wet: 0, log: null, lid: 0, soot: 1, pour: 0, steam: 0 })

const towards = (value: number, goal: number, by: number) => value + clamp(goal - value, -by, by)

export function tend(bed: Bed, hands: Hands, dt: number): Bed {
  if (!(dt > 0)) return bed
  const pouring = Math.min(bed.pour, dt)
  let heat = bed.heat - pouring * BUCKET_COOLS / BUCKET
  if (!pouring) {
    if (heat < COLD) heat -= dt * .10
    else if (bed.lid > .5) heat = Math.max(Math.min(heat, .62), heat - dt * .05)
    else heat += dt * .085
  }
  heat = clamp(heat)
  return {
    heat,
    wet: pouring ? Math.min(1, bed.wet + pouring * .8) : heat > COLD ? Math.max(0, bed.wet - dt * .05) : bed.wet,
    log: hands.log ? (bed.log ?? -LOG_FALL) + dt : null,
    lid: towards(bed.lid, +hands.lid, dt / LID_SECONDS),
    soot: towards(bed.soot, +hands.soot, dt / .6),
    pour: bed.pour - pouring,
    steam: pouring && bed.heat > .02 ? Math.min(1, bed.steam + dt * 3) : bed.steam * Math.exp(-dt * .42),
  }
}

/** Flammable gas leaving the pile, relative to the ordinary fire. */
export function gas(bed: Bed) {
  return ramp(.5, .84, bed.heat)
}

export function effects(bed: Bed): Effects {
  const { log } = bed
  return {
    cover: bed.lid,
    kindle: log === null ? 0 : ramp(SMOKES, SMOKES + CATCHES, log) * (1 - (1 - SETTLED) * ramp(SETTLES[0], SETTLES[1], log)) * gas(bed),
    vapour: log === null ? 0 : ramp(.05, .7, log) * (1 - ramp(SMOKES + .4, SMOKES + 2.4, log)) * bed.heat,
    steam: bed.pour > 0 ? 1 : 0,
  }
}

export type Mood = 'burning' | 'red' | 'out'
/** The three states a camper has to tell apart. Red coals without flames are not out. */
export function moodOf(bed: Bed): Mood {
  return bed.heat < COLD ? 'out' : bed.heat < .62 && bed.lid < .5 ? 'red' : 'burning'
}

/** Where the new log is while it falls: an offset in metres and a turn. It lands with a small rock. */
export function logPose(log: number | null): [number, number, number, number] {
  if (log === null) return [0, 60, 0, 0]
  if (log < 0) {
    const t = -log / LOG_FALL, high = 1 - (1 - t) ** 2
    return [.16 * t, 1.25 * high, -.34 * t, .85 * t]
  }
  return [0, .012 * Math.exp(-9 * log) * Math.abs(Math.cos(22 * log)), 0, .05 * Math.exp(-6 * log) * Math.sin(19 * log)]
}
