import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import {
  commit, current, elapse, prepare, reagents, vesselTime, type Bench, type CupId, type Entry, type Strength,
} from './bench'
import { GAS_TIME_SECONDS, type Reagent } from './model'
import { initial, filmSeconds, type Setup } from './runner'
import { atStep, chapter, example, featured, focusOf, freshLens, stops } from './tour'

const code = { calcium: 'c', carbonate: 'n', acid: 'a', bicarbonate: 'b', base: 'o', water: 'w', salt: 's' }
const tracks = ['Ca', 'CO3', 'C', 'Na', 'Cl', 'H', 'OH'] as const
const strength = (n: number): Strength => n === .5 || n === 2 ? n : 1
type Params = Record<string, string>

/** A public link describes a small recipe. No free text, interaction trace or client IDs.
 * Merge doses by reagent, preserving the last reagent. Times of gas releases are
 * represented by the equivalent age of a single batch at the same total extent. */
function recipe(log: readonly Entry[], cup: CupId) {
  const amounts = new Map<Reagent, number>()
  for (const e of log) {
    if (e.type !== 'add' || e.cup !== cup) continue
    const sum = (amounts.get(e.reagent) ?? 0) + e.ml
    amounts.delete(e.reagent)
    amounts.set(e.reagent, sum)
  }
  return [...amounts].map(([k, ml]) => code[k] + String(ml)).join('~')
}

function age(b: Bench, cup: CupId) {
  const v = current(b, cup)
  const { generated, gas } = v.reading
  if (generated > 0) return Math.min(120, -GAS_TIME_SECONDS * Math.log(gas / generated))
  return Math.min(25, vesselTime(b, cup) - (v.changes.at(-1)?.at ?? 0))
}
export function publish(s: Setup): ShareState {
  const b = s.bench, step = atStep(s), data: ShareState = { step }
  if (s.reagent !== featured(step)) data.feed = s.reagent
  if (s.amount !== 1) data.ml = s.amount
  if (s.aim !== .12) data.x = s.aim
  if (b.strength !== 1) data.stock = b.strength
  if (b.B) {
    const divider = b.log.map(e => e.type).lastIndexOf(b.comparison!)
    data.pair = b.comparison!
    data.start = recipe(b.log.slice(0, divider), 'A')
    data.a = recipe(b.log.slice(divider + 1), 'A')
    data.b = recipe(b.log.slice(divider + 1), 'B')
    data.ref = age(b, 'B')
    if (b.B.sample.strength !== b.strength) data.original = b.B.sample.strength
    if (s.cup === 'B') data.cup = 'B'
  } else if (b.log.length || step !== b.mode) {
    data.a = recipe(b.log, 'A') || 'empty'
  }
  if (b.A.changes.length) data.age = age(b, 'A')
  if (s.paused) data.hold = true
  if (s.slow) data.slow = true
  if (s.inclusive) data.all = true
  if (!s.indicator) data.dye = false
  if (s.lens.open) {
    data.track = s.lens.track
    data.p = s.lens.progress
    if (s.lens.playing) data.play = true
  }
  return data
}
function addRecipe(bench: Bench, data: Params, key: string, cup: CupId, x: number): Bench {
  const raw = readPattern(data, key, /^[a-z0-9.~]{1,64}$/, '')
  let b = bench
  for (const item of raw.split('~').slice(0, 4)) {
    const match = /^([cnabows])(\d{1,3}(?:\.\d{1,2})?)$/.exec(item)
    if (!match) continue
    const reagent = reagents.find(k => code[k] === match[1])
    const ml = Number(match[2])
    if (!reagent || ml <= 0 || ml > 100) continue
    b = commit(b, { type: 'add', cup, x, reagent, ml })
  }
  return b
}

export function restore(data: Params): Setup {
  const step = readOption(data, 'step', stops, 'snow')
  const mode = chapter(step)
  const aim = readNumber(data, 'x', .12, { min: -.32, max: .32 })
  const stock = strength(readNumber(data, 'stock', 1))
  const pair = readOption(data, 'pair', ['snapshot', 'split', ''] as const, '')
  let b = !data.a && !pair ? example(step, stock) : prepare(mode, stock)
  if (pair) {
    const original = pair === 'snapshot' ? strength(readNumber(data, 'original', stock)) : stock
    b = addRecipe(prepare(mode, original), data, 'start', 'A', aim)
    b = commit(b, { type: pair })
    if (original !== stock) b = commit(b, { type: 'strength', value: stock })
    if (pair === 'split') b = addRecipe(b, data, 'b', 'B', aim)
  }
  if (data.a) b = addRecipe(b, data, 'a', 'A', aim)
  if (data.a || pair) {
    const ageA = readNumber(data, 'age', 1.32, { min: 0, max: 120 })
    const ageB = readNumber(data, 'ref', ageA, { min: 0, max: 120 })
    const time = pair ? Math.max(ageA, ageB) : ageA
    // A split has one clock. Place each aggregate addition at the time that
    // reproduces the corresponding vessel's CO₂ residence or last cloud.
    const place = (id: CupId, age: number) => {
      const v = b[id]!
      const offset = time - age
      return { ...v, at: offset, changes: v.changes.map(c => ({ ...c, at: offset })) }
    }
    b = elapse({ ...b, A: place('A', ageA), B: b.B && place('B', ageB), recordedAt: b.B ? time : undefined }, time)
  }
  const lens = freshLens(mode)
  if (step === 'ions' || step === 'carbon' || tracks.includes(data.track as typeof tracks[number])) {
    lens.open = true
    lens.zoom = 1
    lens.track = readOption(data, 'track', tracks, lens.track)
    lens.progress = readNumber(data, 'p', .5, { min: 0, max: 1 })
    lens.time = lens.progress * filmSeconds
    lens.playing = readBoolean(data, 'play', false) && lens.progress < 1
  }
  return {
    ...initial(), bench: b, lens, focus: focusOf(step), aim,
    cup: b.B && data.cup === 'B' ? 'B' : 'A',
    reagent: readOption(data, 'feed', reagents, featured(step)),
    amount: readNumber(data, 'ml', 1, { min: .25, max: 5 }),
    indicator: readBoolean(data, 'dye', true), inclusive: readBoolean(data, 'all', false),
    paused: lens.open || readBoolean(data, 'hold', false), slow: readBoolean(data, 'slow', false),
  }
}
