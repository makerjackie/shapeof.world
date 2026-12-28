/** Chemistry only changes at a recorded event or when gas escapes.
 * The renderer never integrates an optical effect back into the sample. */
import {
  add, advance, canAdd, CAPACITY_ML, createSample, FEED_MOLAR, inspect, split,
  type Analysis, type Experiment, type Reagent, type Sample,
} from './model'
import type { Impact } from './frame'

export type CupId = 'A' | 'B'
export type Strength = .5 | 1 | 2
export type Comparison = 'snapshot' | 'split' | null
export type Dose = { reagent: Reagent; ml: number; x: number }
export type Event =
  | ({ type: 'add'; cup: CupId; releasedAt?: number } & Dose)
  | { type: 'stir'; cup: CupId; effort?: number }
  | { type: 'snapshot' | 'split' | 'release' }
  | { type: 'strength'; value: Strength }
  /** Equivalent gas ages of a pair reconstructed from a public recipe. */
  | { type: 'residence'; a: number; b: number }
export type Entry = Event & { at: number }
/** The equilibrium immediately after this drop, also used for historical readout.
 * A later change to the water must not rewrite an earlier measurement. */
export type Partition = Pick<Analysis, 'calcium' | 'carbonate' | 'solid'> & { saturation: number }
export type Change = Omit<Impact, 'age'> & { at: number; partition?: Partition }
/** Optional prompts in free mode use the measured increment, never a fixed
 * number of drops. These display thresholds do not affect the equilibrium. */
export function scarcePartner(change?: Change) {
  const p = change?.partition
  if (!p || !(p.solid > 0) || change.solid > .05 * change.ml * FEED_MOLAR) return null
  if (change.reagent === 'carbonate' && p.calcium < p.carbonate && p.solid >= .98 * p.calcium) return 'calcium'
  if (change.reagent === 'calcium' && p.carbonate < p.calcium && p.solid >= .98 * p.carbonate) return 'carbonate'
  return null
}
export interface Vessel {
  sample: Sample
  reading: Analysis
  at: number
  stirred: number
  changes: readonly Change[]
}
export interface Bench {
  mode: Experiment
  seed: number
  initial: Strength
  strength: Strength
  time: number
  A: Vessel
  B?: Vessel
  comparison: Comparison
  recordedAt?: number
  log: readonly Entry[]
}

export const defaultReagent = { snow: 'carbonate', gas: 'acid', ph: 'base', blank: 'water' } as const
export const reagents: Reagent[] = ['calcium', 'carbonate', 'bicarbonate', 'acid', 'base', 'water', 'salt']
export const MIN_DOSE_ML = .05
export const EPS = 1e-9
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const doseVolume = (ml: number) => clamp(Math.round(ml * 20) / 20, MIN_DOSE_ML, 5)
export const SEED = 11027

function vessel(sample: Sample, at = 0, changes: readonly Change[] = [], stirred = -Infinity): Vessel {
  return { sample, reading: inspect(sample), at, changes, stirred }
}
export function prepare(mode: Experiment = 'snow', strength: Strength = 1, seed = SEED): Bench {
  return { mode, seed, initial: strength, strength, time: 0, A: vessel(createSample(mode, strength)), comparison: null, log: [] }
}
export function elapse(b: Bench, dt: number): Bench {
  return Number.isFinite(dt) && dt > 0 ? { ...b, time: b.time + dt } : b
}
export function vesselTime(b: Bench, id: CupId) {
  return id === 'B' && b.comparison === 'snapshot' ? b.recordedAt! : b.time
}
/** Each clock query starts from the last event. No accumulation of per-frame roundoff. */
export function current(b: Bench, id: CupId): Vessel {
  const v = b[id] ?? b.A
  const time = vesselTime(b, id)
  if (time <= v.at) return v
  const sample = advance(v.sample, time - v.at)
  return sample.composition === v.sample.composition
    ? { ...v, at: time, sample, reading: { ...v.reading, time: sample.time } }
    : vessel(sample, time, v.changes, v.stirred)
}

export type Refusal = 'unmodeled' | 'full' | 'frozen' | 'invalid'
export function checkDose(b: Bench, id: CupId, dose: Dose): Refusal | null {
  const v = b[id]
  if (!v || (id === 'B' && b.comparison === 'snapshot')) return 'frozen'
  if (!Number.isFinite(dose.ml) || dose.ml <= 0 || !Number.isFinite(dose.x) || Math.abs(dose.x) > .32) return 'invalid'
  if (!canAdd(v.sample, dose.reagent)) return 'unmodeled'
  if (v.reading.volume >= CAPACITY_ML || v.reading.volume + dose.ml > CAPACITY_ML + EPS) return 'full'
  return null
}
function pour(v: Vessel, event: Dose, id: number): Vessel {
  const sample = add(v.sample, event.reagent, event.ml)
  const from = v.reading, to = inspect(sample)
  const change: Change = {
    id, at: v.at, ml: event.ml, x: event.x, reagent: event.reagent,
    solid: to.solid - from.solid, gas: to.generated - from.generated, before: from.color, after: to.color,
    partition: to.saturation === null ? undefined : {
      calcium: to.calcium, carbonate: to.carbonate, solid: to.solid, saturation: to.saturation,
    },
  }
  return { ...v, sample, reading: to, changes: [...v.changes, change] }
}
function halves(v: Vessel): [Vessel, Vessel] {
  const [a, b] = split(v.sample)
  const events = v.changes.map(e => {
    const p = e.partition
    const partition = p && { calcium: p.calcium / 2, carbonate: p.carbonate / 2,
      solid: p.solid / 2, saturation: p.saturation }
    return { ...e, solid: e.solid / 2, gas: e.gas / 2, ml: e.ml / 2, partition }
  })
  return [vessel(a, v.at, events, v.stirred), vessel(b, v.at, events, v.stirred)]
}

/** Immutable event reducer. Invalid requests leave both the clock and the ledger untouched. */
export function commit(b: Bench, e: Event): Bench {
  const { time } = b
  const log = [...b.log, { ...e, at: time }]
  switch (e.type) {
    case 'residence': {
      // Imported gas doses are aggregates. Each side of a split (or a frozen
      // aliquot) can have a different residence time. Record this one clock
      // adjustment so reload, replay and later undo all retain both readings.
      if (b.mode !== 'gas' || !b.B || b.log.some(event => event.at !== 0 || event.type === 'residence') ||
        ![e.a, e.b].every(n => Number.isFinite(n) && n >= 0 && n <= Math.min(120, time))) return b
      const position = (v: Vessel, age: number) => {
        const at = time - age
        return vessel({ ...v.sample, time: at }, at, v.changes.map(c => ({ ...c, at })), v.stirred)
      }
      return { ...b, A: position(b.A, e.a), B: position(b.B, e.b), recordedAt: time, log }
    }
    case 'snapshot':
      if (b.comparison === 'split') return b
      return { ...b, comparison: 'snapshot', B: current(b, 'A'), recordedAt: time, log }
    case 'release':
      if (b.comparison !== 'snapshot') return b
      return { ...b, comparison: null, B: undefined, recordedAt: undefined, log }
    case 'split': {
      if (b.B) return b
      const [A, B] = halves(current(b, 'A'))
      return { ...b, comparison: 'split', A, B, recordedAt: time, log }
    }
    case 'strength': {
      if (b.comparison === 'split' || e.value === b.strength || ![.5, 1, 2].includes(e.value)) return b
      // Counterfactual. Repeat the same additions at the same instants, keeping the reference intact.
      let v = vessel(createSample(b.mode, e.value))
      for (const dose of b.A.changes) {
        v = pour(vessel(advance(v.sample, dose.at - v.at), dose.at, v.changes), dose, dose.id)
      }
      return { ...b, A: { ...v, stirred: b.A.stirred }, strength: e.value, log }
    }
    case 'add':
      if (checkDose(b, e.cup, e)) return b
      return { ...b, [e.cup]: pour(current(b, e.cup), e, log.length), log }
    case 'stir':
      if (!b[e.cup] || (e.cup === 'B' && b.comparison === 'snapshot')) return b
      if (e.effort != null && (!Number.isFinite(e.effort) || e.effort < 0 || e.effort > 1)) return b
      return { ...b, [e.cup]: { ...b[e.cup]!, stirred: time }, log }
  }
}

export function replay(mode: Experiment, initial: Strength, log: readonly Entry[], until: number, seed = SEED): Bench {
  let b = prepare(mode, initial, seed)
  for (const e of log) {
    if (!Number.isFinite(e.at) || e.at < b.time || e.at > until) continue
    b = commit({ ...b, time: e.at }, e)
  }
  return elapse(b, until - b.time)
}

/** Removing a dose also removes every later effect, including a snapshot or stir.
 * A newer split or concentration change may first be undone on its own. */
export function undo(b: Bench): Bench {
  if (!b.log.length) return b
  let i = b.log.length - 1
  while (i > 0 && (b.log[i].type === 'stir' || b.log[i].type === 'residence')) i--
  const e = b.log[i]
  const before = e.type === 'add' ? e.releasedAt ?? e.at : e.at
  return replay(b.mode, b.initial, b.log.slice(0, i), Math.max(b.log[i - 1]?.at ?? 0, before), b.seed)
}

/** A snapshot inherits the earlier stirring of A and never any later
 * motion. An actual split inherits it up to division, then acts independently. */
export function agitation(b: Bench, id: CupId): { ages?: number[]; strength: number } {
  const time = vesselTime(b, id)
  if (!b[id] || time - b[id]!.stirred > 10) return { strength: 0 }
  let source = id, strength = 0
  const ages: number[] = []
  for (let i = b.log.length - 1; i >= 0; i--) {
    const e = b.log[i]
    if (time - e.at > 10) break
    if (source === 'B' && (e.type === 'split' || e.type === 'snapshot')) source = 'A'
    if (e.type === 'stir' && e.cup === source && e.at <= time) {
      const age = time - e.at
      const pulse = e.effort == null ? 1 : .32 + .68 * e.effort
      strength = Math.max(strength, pulse * Math.exp(-age / 1.7))
      ages.push(age)
    }
  }
  return { ages, strength }
}

export function recent(v: Vessel, t: number): Impact[] {
  const events: Impact[] = []
  for (let i = v.changes.length - 1; i >= 0; i--) {
    const { at, partition: _reading, ...e } = v.changes[i]
    if (t - at > 22) break
    events.push({ ...e, age: Math.max(0, t - at) })
  }
  return events.reverse()
}
