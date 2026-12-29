import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import type { Beat } from './lens'
import { clamp, defaultCut, neutral, readVisit, writeVisit, type Visit } from './model'

/** A private playback clock for ONE illustrated route. The unit is a second
 * of the animation. It has no constant ratio to physiological time. Each
 * shot uses only the portion of its existing cycle with a visible marker.
 * In particular, do not visit the fibre/colon branch with this carbon. */
export const journey = [
  // [first second, last second, set, local time at entry, local time at exit]
  [0, 2, 'meal', 2, 3.4],
  [2, 3.5, 'mouth', .2, 1.24],
  [3.5, 5.5, 'swallow', .62, 6.18],
  [5.5, 7.5, 'stomach', .9, 4.58],
  [7.5, 10, 'intestine', .74, 4.24],
  [10, 13, 'villus', .3, 4.9],
  [13, 16, 'blood', 3.7, 7.9],
  [16, 20, 'uptake', .4, 6.06],
  [20, 22, 'cell', .65, 2],
  [22, 25, 'cell', 2, 5.45],
  [25, 26, 'cell', 5.45, 5.85],
  [26, 29, 'cell', 5.85, 6.8],
  [29, 31, 'cell', 6.8, 9.08],
  [31, 35, 'blood', 0, 4],
  [35, 36.5, 'breath', .42, 1.44],
  [36.5, 38.5, 'breath', 1.44, 2.5],
  [38.5, 42, 'breath', 2.5, 4.85],
] as const satisfies ReadonlyArray<readonly [number, number, Beat, number, number]>
export const lastSecond = 42
export const reaction = { start: 25, example: 28, end: 29 } as const
export const returnStart = 31
export const returnEnd = 35
export const isReturning = (t: number) => t >= returnStart && t < returnEnd
export const traceTimes = [0, 2.8, 4.5, 6.6, 8.9, 11.8, 14.5, 18.2, 20.9, 24, 28, 30, 31.5, 33.6, 35.6, 38.5, 42] as const
// Key frames to revisit, not a second correction window. At the end the
// first press revisits gas exchange, and the next two trace it upstream.
export const changes = [0, 8.9, 23.4, reaction.example, 33.6, 37.6] as const
export type Pace = .5 | 1 | 2
export type Trace = {
  time: number
  pace: Pace
  mark?: number
  demo?: boolean
  /** A received mark must never be described as this visitor's action. */
  received?: boolean
  /** Dismissing an explanation keeps the flag and the StepBar's progress. */
  dismissed?: boolean
  /** Even an unmarked retry should not force a demonstration. */
  tried?: boolean
  /** Transient: StepBar is showing the split, not a second user action. */
  preview?: boolean
}
export function boundedTime(t: number) {
  return clamp(Number.isFinite(t) ? t : 0, 0, lastSecond)
}
export const tenth = (t: number) => Math.round(boundedTime(t)*10)/10

/** The camera and the overlay must agree on which controls occupy the screen
 * before the first animation frame, even if the playback clock is still 0. */
export function tracePanel(trace: Trace, playing: boolean) {
  const t = tenth(trace.time)
  if (!trace.dismissed && trace.mark !== undefined && (!playing && trace.mark === t || trace.preview)) return 'result'
  if (!t && !playing && trace.mark === undefined) return 'choose'
  return trace.mark === undefined ? 'clue' : 'review'
}

export function shotAt(t: number) {
  const time = boundedTime(t)
  const [start, end, beat, a, b] = journey.find(([,end]) => time < end) ?? journey[journey.length-1]
  const at = a + (b-a) * (time-start) / (end-start)
  return { beat, at, clock: at, work: 0 }
}
export function stepAlong(t: number, direction: 1 | -1) {
  const time = tenth(t)
  return direction === 1
    ? traceTimes.find(v => v > time) ?? lastSecond
    : [...traceTimes].reverse().find(v => v < time) ?? 0
}
export function lastChange(t: number) {
  const time = tenth(t)
  return [...changes].reverse().find(v => v < time) ?? 0
}

export const forms = ['starch', 'glucose', 'pyruvate', 'gas', 'bicarbonate'] as const
export type Form = typeof forms[number]
export function moleculeAt(t: number): Form {
  return t < 8.5 ? 'starch' : t < 22 ? 'glucose' : t < 26 ? 'pyruvate'
    : t < 32.5 ? 'gas' : t < 36.5 ? 'bicarbonate' : 'gas'
}
export function clueAt(t: number) {
  if (t < 20) {
    const where = shotAt(t).beat
    if (where !== 'cell' && where !== 'breath') return where
  }
  if (t < 22) return 'sugar'
  if (t < reaction.start) return 'trio'
  if (t <= reaction.end) return 'release'
  if (t < returnStart) return 'exit'
  if (t < 32.5) return 'vein'
  if (t < returnEnd) return 'return'
  if (t < 36.5) return 'capillary'
  if (t < 39.4) return 'exchange'
  return 'air'
}
export type Clue = ReturnType<typeof clueAt>

/** One accepted *interval* from the start to the end of the 3→2+1
 * transition. A return to CO₂ from bicarbonate is a different event. */
export function verdict(t: number) {
  if (t < reaction.start) return t < 22 ? 'early' : 'intact'
  if (t <= reaction.end) return 'formed'
  if (moleculeAt(t)==='bicarbonate') return 'bicarbonate'
  return t < returnEnd ? 'carried' : 'again'
}
export type Verdict = ReturnType<typeof verdict>
export function offset(t: number) {
  return Math.round((t - clamp(t, reaction.start, reaction.end))*10)/10
}

/** Preserve camera and section when moving within one shot. Never inherit
 * the view of a different organ, even when skipping over many shots. */
export function frameAt(v: Visit, time: number, reset = false) {
  const shot = shotAt(time)
  const fresh = reset || v.beat !== shot.beat
  return {
    ...shot,
    open: fresh ? defaultCut(shot.beat) : v.open,
    view: fresh ? neutral() : v.view,
  }
}
/** The illustrated and text-only players share a clock. Never catch up
 * on seconds spent off screen, or run a demonstration past the example. */
export function advanceTrace(v: Visit, trace: Trace, cursor: number, dt: number) {
  const limit = trace.preview ? reaction.example : lastSecond
  const time = Math.min(limit, boundedTime(cursor + clamp(dt, 0, .12) * trace.pace))
  const playing = time < limit
  return { ...frameAt(v,time), trace: { ...trace, time, preview: playing && trace.preview }, playing }
}

export function enterTrace(v: Visit, trace: Trace) {
  return {
    ...v, ...frameAt(v, trace.time, true), trace,
    pick: 'starch' as const, exercise: false, playing: false, running: false,
    tried: false, hours: 0, focus: null,
  }
}

/** Reopen the frame as a still. Only user actions and a named demonstration
 * set a mark. Never turn playback reaching the end into a player success. */
export function readTrace(incoming: Record<string, string>) {
  if (incoming.step !== 'trace') return undefined
  const time = tenth(readNumber(incoming, 't', 0))
  const pace = Number(readOption(incoming, 'pace', ['0.5','1','2'], '1')) as Pace
  const demo = readBoolean(incoming, 'demo', false)
  const mark = demo ? reaction.example : readNumber(incoming, 'mark', -1)
  const trace: Trace = { time, pace }
  if (mark >= 0 && mark <= lastSecond) trace.mark = tenth(mark)
  if (demo) trace.demo = true
  else if (trace.mark !== undefined) trace.received = true
  const visit = readVisit({ ...incoming, step: shotAt(time).beat })
  return { ...enterTrace(visit, trace), view: visit.view, open: visit.open }
}
export function writeTrace(v: Visit, trace: Trace): ShareState {
  const view = writeVisit({ ...v, playing: true })
  const state: ShareState = { ...view, step:'trace', t:tenth(trace.time) }
  if (trace.pace !== 1) state.pace = trace.pace
  if (trace.demo) state.demo = true
  else if (trace.mark !== undefined) state.mark = tenth(trace.mark)
  return state
}
