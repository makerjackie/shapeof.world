import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import type { Beat, Nutrient } from './lens'

/** OpenStax, Anatomy & Physiology 2e, §§18.3, 23.3–5 & 24.2. See SOURCE.md.
 * Ranges overlap. The position of a bead on the screen is not a mass fraction. */
export const reference = {
  oesophagusCm: 25, swallowSec: [4, 8], mixingSec: 20, stomachHours: [2, 4],
  segmentationPerMinute: [8, 12], smallBowelHours: [3, 5], largeBowelHours: [12, 24],
  villusMicrons: [500, 1000], brushMicrons: 1, redCellMicrons: [7, 8],
  glucoseC: 6, pyruvateC: 3, acetylC: 2, carbonDioxideC: 1,
} as const

export const nutrients = ['starch', 'protein', 'fat', 'fibre'] as const
export const beats = ['meal','mouth','swallow','stomach','intestine','colon','villus','blood','fates','uptake','cell','breath'] as const satisfies readonly Beat[]
export const chapter = {
  meal: 'bite', mouth: 'bite', swallow: 'gut', stomach: 'gut', intestine: 'gut', colon: 'gut',
  villus: 'absorb', blood: 'absorb', fates: 'day', uptake: 'carbon', cell: 'carbon', breath: 'carbon',
} as const
export type Chapter = typeof chapter[Beat]
export const cuttable = (b: Beat) => b === 'villus' || b === 'uptake' || b === 'cell' || b === 'breath' || chapter[b] === 'gut'
export const sample = (b: Beat, choice: Nutrient): Nutrient =>
  b === 'colon' ? 'fibre' : chapter[b] === 'carbon' ? 'starch' : choice
export const defaultCut = cuttable
export const ceiling = 24
/** Forty-eight half-hour intervals fit a visit. 12 s of play = 24 h of the lesson. */
export const hoursPerSecond = 2
export const roundHour = (h: number) => Math.min(ceiling, Math.max(0, Math.round(h * 2) / 2))
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export const ease = (x: number) => { const t = clamp(x, 0, 1); return t*t*(3 - 2*t) }
export const ramp = (a: number, b: number, v: number) => ease((v - a) / (b - a))

/** Anchor is the moment the visitor took the camera. Hold its framing while
 * the scene advances, so dragging never snaps out of a close-up. */
export type View = { yaw: number; pitch: number; zoom: number; anchor?: number }
export const neutral = (): View => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Visit = {
  beat: Beat
  pick: Nutrient
  exercise: boolean
  open: boolean
  playing: boolean
  // Preserve a paused animation and the illustration clock separately.
  at: number
  clock: number
  work: number
  running: boolean
  /** Hours of the timeline, separate from scene motion. */
  hours: number
  /** Has the comparison been tried? Used by StepBar's show action. */
  tried: boolean
  view: View
}

export function readVisit(s: Record<string, string>): Visit {
  const beat = readOption(s, 'step', beats, 'meal')
  const playing = readBoolean(s, 'play', true)
  const at = playing ? 0 : readNumber(s,'at',0,{min:0,max:86400})
  const hours = beat === 'fates' ? roundHour(readNumber(s, 'h', 0, { min: 0, max: ceiling })) : 0
  return {
    beat, pick: readOption(s, 'food', nutrients, 'starch'),
    exercise: readBoolean(s, 'active', false), open: cuttable(beat) && readBoolean(s, 'cut', defaultCut(beat)),
    playing, hours, running: beat === 'fates' && hours < ceiling && readBoolean(s,'fast',false),
    at, work: readNumber(s,'work',0,{min:0,max:at}),
    clock: playing ? 0 : readNumber(s,'clock',0,{min:0,max:86400}),
    tried: beat === 'fates' && readBoolean(s, 'tried', false),
    view: {
      yaw: readNumber(s, 'yaw', 0, { min: -Math.PI, max: Math.PI }),
      pitch: readNumber(s, 'pitch', 0, { min: -1.25, max: 1.25 }),
      zoom: readNumber(s, 'zoom', 1, { min: 0.6, max: 3.4 }),
      ...(s.hold ? { anchor: readNumber(s,'hold',0,{min:0,max:86400}) } : {}),
    },
  }
}

/** A still frame should show what the text points to, even during a
 * cycle whose first and last frames hide the tracer. Preserve an explicit pause. */
export function stillVisit(v: Visit, reduced: boolean): Visit {
  if (!reduced || !v.playing) return v
  const frames: Record<Beat,number> = {
    meal: 2, mouth: 1.15, swallow: 2.5, stomach: 2, intestine: 2.7, colon: 4.6,
    villus: 2.4, blood: 2, fates: 0, uptake: 1.25, cell: 1, breath: 2.5,
  }
  const at = frames[v.beat]
  return { ...v, playing: false, running: false, at, clock: at, work: v.exercise ? at : 0 }
}

export function writeVisit(v: Visit): ShareState {
  const s: ShareState = { step: v.beat, food: v.pick }
  if (v.exercise) s.active = true
  if (cuttable(v.beat) && v.open !== defaultCut(v.beat)) s.cut = v.open
  if (!v.playing) { s.play = false; s.at = v.at; s.clock = v.clock; s.work = v.work }
  if (v.beat === 'fates' && v.running && v.hours < ceiling) s.fast = true
  if (v.beat === 'fates') { s.h = roundHour(v.hours); s.tried = v.tried }
  if (v.view.anchor !== undefined) s.hold = v.view.anchor
  for (const key of ['yaw','pitch','zoom'] as const) if (v.view[key] !== neutral()[key]) s[key] = v.view[key]
  return s
}

export const enter = (v: Visit, beat: Beat): Visit => ({
  ...v, beat, open: defaultCut(beat), at: 0, clock: 0, work: 0, running: false, hours: 0, tried: false, playing: true, view: neutral(),
})

/**
 * A qualitative route diagram, not a compartment model. We compress a mixed
 * meal into four snapshots. The colon has a later window. Activity changes
 * the emphasis downstream of absorption, never transit times.
 */
export const itinerary = {
  starch: ['glucose','portal','glycogen','oxidation'],
  protein: ['amino','portal','build','urea'],
  fat: ['lipid','lymph','adipose','oxidation'],
  fibre: ['residue','colon','ferment','stool'],
} as const
export function phaseIndex(choice: Nutrient, hours: number): 0 | 1 | 2 | 3 {
  const windows = choice === 'fibre' ? [5, 9, 18] : [1, 3, 8]
  return hours < windows[0] ? 0 : hours < windows[1] ? 1 : hours < windows[2] ? 2 : 3
}

export function route(choice: Nutrient, hours: number, active: boolean) {
  const index = phaseIndex(choice, hours)
  if (index === 2 && active && (choice === 'starch' || choice === 'fat')) return 'demand'
  return itinerary[choice][index]
}

/** Illustrative pulse cycles. Integrate the activity term so a toggle
 * changes speed without teleporting the blood or missing the next cue. */
export const pulseAt = (seconds: number, work: number) => 1.1*seconds + .9*work

/** Alternating access, shown in the direction of net uptake. Both faces
 * can close together, but a through-channel never forms. Presentation
 * seconds only. Activity changes the available carriers, not these timings. */
export const carrierPeriod = 7.6
export const bindAt = 2.4
export const releaseAt = 4.18
export function transport(seconds: number) {
  const t = seconds % carrierPeriod
  return {
    t,
    receive:ramp(.26,2.29,t),
    release:ramp(releaseAt,6.22,t),
    outside:1-ramp(bindAt,3.2,t)+ramp(6.9,carrierPeriod,t),
    inside:ramp(3.3,4.12,t)*(1-ramp(6.3,6.8,t)),
    visible:ramp(0,.29,t)*(1-ramp(6.13,6.92,t)),
    phase:t<bindAt || t>=6.9 ? 0 : t<releaseAt ? 1 : 2,
  } as const
}

/** Carbon-only bookkeeping. Which reactions happen is independent of playback speed.
 * Pick C3 of glucose, which can leave at oxidative decarboxylation of pyruvate.
 * The other three-carbon product takes its own path outside our field. */
export const cycleSeconds = 10
export function oxidation(seconds: number) {
  // Avoid turning the exact positive 5.85 boundary into 5.849999… when
  // adding the period a second time. Keep the negative-time convention.
  const over = seconds % cycleSeconds
  const t = over < 0 ? over + cycleSeconds : over
  return {
    t, split: ramp(1.3, 2.75, t), enter: ramp(2.75, 5.4, t), release: ramp(5.45, 6.8, t),
    exit: ramp(6.15, 9.6, t),
    visible: ramp(0, .45, t) * (1 - ramp(9.3, 10, t)),
    groupSizes: t < 2 ? [6] : t < 5.85 ? [3, 3] : [3, 2, 1],
  }
}

export const endpoints = {
  starch: ['liver','glycogen','muscle'],
  protein: ['liver','build','kidney'],
  fat: ['chyle','adipose','muscle'],
  fibre: ['colon','ferment','residue'],
} as const
export const pinPoints = [[-1.58,-.17,.56],[1.52,1.15,.54],[1.38,-.98,.52]] as const
