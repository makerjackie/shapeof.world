import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import {
  commit, current, doseVolume, elapse, prepare, reagents, vesselTime, type Bench, type CupId, type Entry, type Strength,
} from './bench'
import { GAS_TIME_SECONDS, type Reagent } from './model'
import { initial, filmSeconds, type Setup } from './runner'
import { atStep, chapter, example, featured, focusOf, freshLens, stops } from './tour'

const code = { calcium: 'c', carbonate: 'n', acid: 'a', bicarbonate: 'b', base: 'o', water: 'w', salt: 's' }
const tracks = ['Ca', 'CO3', 'C', 'Na', 'Cl', 'H', 'OH'] as const
const strength = (n: number): Strength => n === .5 || n === 2 ? n : 1
type Params = Record<string, string>

/** A public link contains totals by reagent, never coordinates over time,
 * client identifiers or arbitrary text. Equal doses keep a count, so the
 * default plateau retains its measured slope and change on the last drop. */
function recipe(log: readonly Entry[], cup: CupId): string {
  const amounts = new Map<Reagent, number[]>()
  for (const e of log) {
    if (e.type !== 'add' || e.cup !== cup) continue
    const items = amounts.get(e.reagent) ?? []
    items.push(e.ml)
    amounts.delete(e.reagent)
    amounts.set(e.reagent, items)
  }
  const parts: string[] = []
  for (const [k, items] of amounts) {
    const unit = items[0]
    const token = (ml: number) => code[k] + Number(ml.toFixed(2))
    if (items.length === 1) parts.push(token(unit))
    else if (items.length <= 32 && items.every(ml => ml === unit)) parts.push(token(unit) + 'x' + items.length)
    else {
      // A mixed series is represented by its total and final dose.
      const last = items.at(-1)!
      parts.push(token(items.reduce((a, b) => a + b, 0) - last), token(last))
    }
  }
  return parts.join('~')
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
    if (s.focus && s.focus !== step) data.from = s.focus
    data.track = s.lens.track
    data.p = s.lens.progress
    if (s.lens.playing) data.play = true
  }
  return data
}
type Addition = { type: 'add'; cup: CupId; reagent: Reagent; ml: number; x: number }
function additions(data: Params, key: string, cup: CupId, x: number): Addition[] {
  const raw = readPattern(data, key, /^[a-z0-9.~]{1,64}$/, '')
  const list: Addition[] = []
  for (const item of raw.split('~').slice(0, 8)) {
    const match = /^([cnabows])(\d{1,3}(?:\.\d{1,2})?)(?:x(\d{1,2}))?$/.exec(item)
    if (!match) continue
    const reagent = reagents.find(k => code[k] === match[1])
    const ml = Number(match[2]), count = Number(match[3] ?? 1)
    if (!reagent || ml <= 0 || ml * count > 100 || count > 32 || count < 1) continue
    for (let i = 0; i < count; i++) list.push({ type: 'add', cup, x, reagent, ml })
  }
  return list
}

/** A shared sample uses regular timing. The exact local journal is separate. */
function sample(step: (typeof stops)[number], stock: Strength, data: Params, aim: number): Bench {
  const mode = chapter(step)
  const pair = readOption(data, 'pair', ['snapshot', 'split', ''] as const, '')
  if (!data.a && !pair) return example(step, stock)
  const original = pair === 'snapshot' ? strength(readNumber(data, 'original', stock)) : stock
  const ageA = readNumber(data, 'age', 1.32, { min: 0, max: 120 })
  const ageB = readNumber(data, 'ref', ageA, { min: 0, max: 120 })
  let b = prepare(mode, original)
  const gap = mode === 'gas' ? 0 : .48
  if (pair) {
    for (const e of additions(data, 'start', 'A', aim)) b = commit(elapse(b, gap), e)
    if (pair === 'snapshot' && mode !== 'gas') b = elapse(b, ageB)
    b = commit(b, { type: pair })
    if (original !== stock) b = commit(b, { type: 'strength', value: stock })
  }
  const A = additions(data, 'a', 'A', aim)
  const B = pair === 'split' ? additions(data, 'b', 'B', aim) : []
  if (mode === 'gas') {
    for (const e of [...A, ...B]) b = commit(b, e)
    if (!pair) return elapse(b, ageA)
    return commit(elapse(b, Math.max(ageA, ageB)), { type: 'residence', a: ageA, b: ageB })
  }
  const duration = Math.max(pair === 'snapshot' && !A.length ? ageA - ageB : ageA + A.length * gap,
    pair === 'split' ? ageB + B.length * gap : 0)
  const end = b.time + duration
  const schedule = (doses: Addition[], age: number) =>
    doses.map((dose, i) => ({ dose, at: end - age - (doses.length - 1 - i) * gap }))
  for (const { dose, at } of [...schedule(A, ageA), ...schedule(B, ageB)].sort((u, v) => u.at - v.at))
    b = commit(elapse(b, at - b.time), dose)
  return elapse(b, end - b.time)
}

export function restore(data: Params): Setup {
  const step = readOption(data, 'step', stops, 'snow')
  const mode = chapter(step)
  const aim = readNumber(data, 'x', .12, { min: -.32, max: .32 })
  const stock = strength(readNumber(data, 'stock', 1))
  const b = sample(step, stock, data, aim)
  const cup = b.B && data.cup === 'B' ? 'B' : 'A'
  const lens = freshLens(mode)
  if (step === 'ions' || step === 'carbon' || tracks.includes(data.track as typeof tracks[number])) {
    lens.open = true
    lens.zoom = 1
    const a = current(b, cup).reading
    if (mode === 'ph' && a.ph! > 7) lens.track = 'OH'
    const track = readOption(data, 'track', tracks, lens.track)
    if (track === 'C' ? mode === 'gas' : track === 'H' || track === 'OH' ? mode === 'ph' :
      a.ions[track] > 0 || ((track === 'Ca' || track === 'CO3') && a.solid > 0)) lens.track = track
    lens.progress = readNumber(data, 'p', .5, { min: 0, max: 1 })
    lens.time = lens.progress * filmSeconds
    lens.playing = readBoolean(data, 'play', false) && lens.progress < 1
  }
  const from = readOption(data, 'from', stops, step)
  const focus = focusOf(lens.open && chapter(from) === mode ? from : step)
  return {
    ...initial(), bench: b, lens, focus, aim, cup,
    reagent: readOption(data, 'feed', reagents, featured(step)),
    amount: doseVolume(readNumber(data, 'ml', 1)),
    indicator: readBoolean(data, 'dye', true), inclusive: readBoolean(data, 'all', false),
    paused: lens.open || readBoolean(data, 'hold', false), slow: readBoolean(data, 'slow', false),
  }
}
