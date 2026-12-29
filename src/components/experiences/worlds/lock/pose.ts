import { readBoolean, readNumber, readOption, readPattern } from '~/lib/share-state'
import {
  aligned,
  canTurn,
  clamp,
  CUTS,
  GOAL,
  REST,
  STEP,
  supported,
  TRAVEL,
  ease,
  profile,
  lower,
  PLUG,
  TOLERANCE,
} from './model'
import { MANAGER, KEYS, jointFits, together, excessive } from './mechanisms'
const KEY_PROFILES = KEYS.map(profile)

export const CHAPTERS = ['turn', 'inside', 'line', 'cut', 'gap', 'spool', 'master', 'wafer', 'wood'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const START = 3.6
export const TRACK_SECONDS = 1.21
export const FILE_SECONDS = 0.59
export const FILE_CONTACT = 0.2
export const original = (s: Chapter) => s === 'turn' || s === 'inside' || s === 'line'
export const stopAngle = (step: Chapter) => (step === 'turn' ? Math.PI / 2 : Math.PI / 4)
export type Point2 = { x: number; y: number }

export function poseFrom(params: Record<string, string>, step = readOption(params, 'step', CHAPTERS, 'turn')) {
  const view = CHAPTERS.indexOf(step)
  const number = (key: string, x: number, max = 1) => readNumber(params, key, x, { min: 0, max })
  const integer = (key: string, x: number, max: number) => Math.round(number(key, x, max))
  const travel = view > 1 ? 0 : number('in', view === 0 ? START : 0, TRAVEL)
  const heights =
    view === 2
      ? GOAL.map((h, i) => readNumber(params, 'h' + i, REST, { min: REST, max: h + 2 * STEP }))
      : supported(travel)
  const angle =
    ((view === 0 && travel === TRAVEL) || view === 2) && canTurn(heights) ? number('angle', 0, stopAngle(step)) : 0
  const cuts = readPattern(params, 'teeth', /^\d{5}$/, CUTS.join(''))
    .split('')
    .map(Number)
  const visited = integer('visited', 0, 7)
  return {
    step,
    view,
    slice: clamp(view),
    travel,
    angle,
    heights,
    zoom: readNumber(params, 'zoom', 1, { min: 1, max: 2.5 }),
    on: heights.map((y, i) => Number(aligned(i, y))),
    pick: -1,
    block: step === 'line' && !canTurn(heights) && readBoolean(params, 'blocked', false) ? 0.35 : 0,
    enter: 1,
    cuts,
    touched: integer('touched', 0, 31),
    tool: -1,
    stroke: 1,
    pressure: number('load', 1),
    sample: number('sample', 0),
    compared: readBoolean(params, 'changed', false),
    spool: number('spool', 0),
    key: integer('key', MANAGER, MANAGER),
    door: integer('door', 0, 2),
    visited,
    opened: integer('opened', visited, 7),
    swing: 0,
    trial: -1,
    carry: null as Point2 | null,
    rejected: readBoolean(params, 'wrong', false),
    swap: number('swap', 0),
    history: number('time', 0),
  }
}
export type Pose = ReturnType<typeof poseFrom>

export function resolveStudy(p: Pose) {
  if (p.step === 'cut') {
    p.travel = TRAVEL
    p.heights = supported(TRAVEL, profile(p.cuts))
    p.on = p.heights.map((h, i) => Number(!excessive(p.cuts, i) && Math.abs(h + lower(p.cuts[i]) - PLUG) <= TOLERANCE))
  }
  if (p.step === 'wafer') {
    p.travel = TRAVEL * clamp((Math.abs(p.swap - 0.5) - 0.047) / 0.453)
    p.heights = supported(p.travel, KEY_PROFILES[p.swap < 0.5 ? p.door : MANAGER])
    p.on = p.heights.map((h, i) => Number(jointFits(p.door, i, h)))
  }
  if (p.step === 'wood') {
    const a = together(p.history)
    p.travel = 18.8 + (TRAVEL - 18.8) * a.travel
    p.heights = supported(p.travel)
    p.on = p.heights.map((h, i) => Number(aligned(i, h)))
    p.angle = (a.turn * Math.PI) / 4
  }
}

export function publish(p: Pose) {
  const base = { step: p.step, ...(p.zoom === 1 ? {} : { zoom: p.zoom }) }
  switch (p.step) {
    case 'turn':
    case 'inside':
      return { ...base, in: p.travel, angle: p.angle }
    case 'line':
      return {
        ...base,
        angle: p.angle,
        blocked: p.block > 0,
        ...Object.fromEntries(p.heights.map((y, i) => ['h' + i, y])),
      }
    case 'cut':
      return { ...base, teeth: p.cuts.join(''), touched: p.touched }
    case 'gap':
      return { ...base, sample: p.sample, changed: p.compared, ...(p.pressure === 1 ? {} : { load: p.pressure }) }
    case 'spool':
      return { ...base, spool: p.spool }
    case 'master':
      return { ...base, key: p.key, door: p.door, visited: p.visited, opened: p.opened, wrong: p.rejected }
    case 'wafer':
      return { ...base, door: p.door, swap: p.swap }
    case 'wood':
      return { ...base, time: p.history }
  }
}

/** The same cylinder stays in the frame for these camera moves. Return an
 * open plug before pulling the key. When a spacer set changes, exchange
 * the two assemblies only while the key is clear of all the chambers. */
export function crossing(old: Pose | undefined, next: Pose): Pose {
  const t = next.enter
  if (!old || t === 1) return next
  const mix = (a: number, b: number, v: number) => a + (b - a) * ease(v)
  const head = old.angle > 0 ? 0.26 : 0
  const manual = old.step === 'line' && old.travel === 0
  const pause = head + (manual ? 0.25 : 0)
  const swap = old.step === 'wafer' || next.step === 'wafer'
  const progress = clamp((t - pause) / (1 - pause))
  const travel = swap
    ? progress < 0.5
      ? mix(old.travel, 0, progress / 0.47)
      : mix(0, next.travel, (progress - 0.53) / 0.47)
    : mix(old.travel, next.travel, progress)
  const current = progress < 0.5 ? old : next
  const dual = current.step === 'wafer'
  const heights =
    manual && t < pause
      ? old.heights.map(h => mix(h, REST, (t - head) / (pause - head)))
      : supported(travel, dual ? KEY_PROFILES[current.swap < 0.5 ? current.door : MANAGER] : undefined)
  const angle = t < head ? mix(old.angle, 0, t / head) : 0
  return {
    ...current,
    travel,
    heights,
    angle,
    slice: mix(old.slice, next.slice, (t - 0.13) / 0.75),
    enter: t,
    on: heights.map((h, i) => Number(dual ? jointFits(current.door, i, h) : aligned(i, h))),
  }
}
