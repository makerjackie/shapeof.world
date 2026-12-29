/** Where the visitor is and what they have set: one thing at a time. The picture, the words and the link all read it from here. */
import { DEMO_INPUT, HILL, readInputs, shareInputs } from '~/lib/drive-compare'
import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { COLD, LONGEST, OLDEST, WARM } from './model'
import { adjustRecovery, compareRecovery, HIGH_C, LOW_C, type Recovery } from './recovery'

export type Chapter = 'inside' | 'move' | 'winter' | 'fast' | 'age'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })

export const STEPS = [
  ['pack', 'inside', '电动车电池'],
  ['open', 'inside', '抬走车身'],
  ['module', 'inside', '提起一块模组'],
  ['cell', 'inside', '抽出一节电芯'],
  ['roll', 'inside', '剥开钢壳'],
  ['layers', 'inside', '五层材料'],
  ['home', 'inside', '石墨的夹层'],
  ['move', 'move', '充电和放电'],
  // Only for those who arrive with a braking run from the downhill challenge.
  ['regen', 'move', '下坡回收'],
  ['winter', 'winter', '冬天跑不远'],
  ['fast', 'fast', '快充越来越慢'],
  ['age', 'age', '用久了存得少'],
] as const
export type StepId = typeof STEPS[number][0]
/** The steps that lie on one line, from the whole battery down to the lithium. */
export const DIVE = ['pack', 'open', 'module', 'cell', 'roll', 'layers', 'home'] as const
const deepAt = (id: StepId) => (DIVE as readonly StepId[]).indexOf(id)

export type Live = {
  step: StepId
  /** 0 is the closed battery, 6 the space between two sheets of graphite. */
  deep: number
  /** The slider is being dragged, so the picture follows the hand and not the clock. */
  held: boolean
  charge: number
  /** +1 discharging, -1 charging. */
  way: 1 | -1
  temp: number
  minutes: number
  years: number
  /** The one value of this step runs to `goal` by itself. */
  playing: boolean
  goal: number
  tried: boolean
  /** The visitor's braking decisions from the downhill challenge. */
  descent: readonly number[]
  recovery: Recovery | null
  hand: Hand
  still: boolean
}
export const depthOf = (l: Live) => l.deep
export type View = 'dive' | 'move' | 'regen' | 'winter' | 'grains' | 'age'
export const viewOf = (l: Live): View => deepAt(l.step) >= 0 ? 'dive' : l.step === 'fast' ? 'grains' : l.step as View
export const chapterOf = (id: StepId) => STEPS.find(([name]) => name === id)![1]
/** The steps on offer: the detour downhill only for those who came from there. */
export const steps = (l: Pick<Live, 'recovery'>) => STEPS.filter(([id]) => id !== 'regen' || l.recovery)

const FULLEST = .92, LOWEST = .1
/** What a step starts from. */
export function setup(id: StepId, from: Pick<Live, 'still' | 'descent' | 'recovery'>): Partial<Live> {
  const base = { step: id, hand: still(), playing: false, held: false, tried: false }, deep = deepAt(id)
  if (deep >= 0) return { ...base, deep }
  switch (id) {
    // Charging starts by itself: the visitor sees what it does before touching anything.
    case 'move': return { ...base, deep: 6, charge: from.still ? FULLEST : LOWEST, goal: FULLEST, way: -1, playing: !from.still }
    case 'regen': return { ...base, deep: 6, recovery: from.recovery ?? compareRecovery(from.descent, HILL.near) }
    case 'winter': return { ...base, deep: 6, temp: WARM }
    case 'fast': return { ...base, deep: 6, minutes: 0 }
    default: return { ...base, deep: 6, years: 0 }
  }
}
/** What the button does for those who have not touched the slider. */
export function experiment(l: Live): Partial<Live> {
  const run = (goal: number, now: Partial<Live>): Partial<Live> => l.still ? { ...now, playing: false } : { goal, playing: true }
  switch (l.step) {
    case 'move': return { ...run(LOWEST, { charge: LOWEST }), way: 1 }
    case 'winter': return run(COLD, { temp: COLD })
    case 'fast': return run(LONGEST, { minutes: LONGEST })
    case 'age': return run(OLDEST, { years: OLDEST })
    case 'regen': return l.recovery ? { recovery: adjustRecovery(l.recovery, 'soc', l.recovery.selected.startSoc === HILL.near ? HILL.soc : HILL.near) } : {}
    default: return {}
  }
}
/** What the slider of a step sets. */
export function slide(l: Live, v: number): Partial<Live> {
  if (deepAt(l.step) >= 0) return { deep: v, step: DIVE[Math.round(v)], held: true }
  switch (l.step) {
    case 'move': return { charge: v, way: v === l.charge ? l.way : v < l.charge ? 1 : -1, playing: false }
    case 'winter': return { temp: v, playing: false }
    case 'fast': return { minutes: v, playing: false }
    case 'age': return { years: v, playing: false }
    default: return l.recovery ? { recovery: adjustRecovery(l.recovery, 'soc', v / 100) } : {}
  }
}
const SPEED = { move: .16, winter: 13, fast: 8.6, age: 2.4 } as const
const FIELD = { move: 'charge', winter: 'temp', fast: 'minutes', age: 'years' } as const
/** Lets a value run on by itself. */
export function run(l: Live, delta: number) {
  if (!l.playing) return
  if (!(l.step in FIELD)) { l.playing = false; return }
  const step = l.step as keyof typeof FIELD, key = FIELD[step], left = l.goal - l[key], by = SPEED[step] * delta
  if (Math.abs(left) <= by) { l[key] = l.goal; l.playing = false } else l[key] += Math.sign(left) * by
}

const IDS = STEPS.map(([id]) => id)
/** Reads a link. Links from before the battery was taken apart open at the step that shows the same thing. */
export function restore(incoming: Record<string, string>, calm: boolean): Live {
  const read = (key: string, value: number, min: number, max: number) => readNumber(incoming, key, value, { min, max }), old = readOption(incoming, 'mode', ['', 'charge', 'night', 'miles', 'heat', 'inside'] as const, '')
  let step = readOption(incoming, 'step', IDS, 'pack')
  if (!Object.hasOwn(incoming, 'step') && old) {
    const deep = read('deep', 0, 0, 1)
    step = old === 'charge' ? readBoolean(incoming, 'regen', false) ? 'regen' : 'fast' : old === 'night' || old === 'miles' || old === 'heat' ? 'winter'
      : old === 'inside' ? deep < .15 ? 'pack' : deep < .36 ? 'open' : deep < .47 ? 'cell' : deep < .77 ? 'roll' : deep < .921 ? 'layers' : 'move' : 'pack'
  }
  const probe = step === 'regen', descent = probe ? readInputs(incoming) : DEMO_INPUT
  const recovery = probe ? compareRecovery(descent, read('soc', HILL.near, 0, 1), read('cellTemp', HILL.packC, LOW_C, HIGH_C), readOption(incoming, 'axis', ['soc', 'temp'] as const, 'soc')) : null
  const l: Live = { step: 'pack', deep: 0, held: false, charge: LOWEST, way: -1, temp: WARM, minutes: 0, years: 0, playing: false, goal: 0, tried: false, descent, recovery, hand: still(), still: calm }
  Object.assign(l, setup(step, l))
  // A measured value stays where it was measured.
  const given = (key: string) => Number.isFinite(readNumber(incoming, key, NaN))
  if (given('charge')) { l.charge = read('charge', LOWEST, 0, 1); l.way = readNumber(incoming, 'way', -1) > 0 ? 1 : -1; l.playing = false }
  if (step === 'winter') l.temp = Math.round(read('temp', old ? COLD : WARM, COLD, WARM))
  l.minutes = read('minutes', l.minutes, 0, LONGEST); l.years = read('years', l.years, 0, OLDEST)
  l.hand = { yaw: read('yaw', 0, -3.2, 3.2), pitch: read('pitch', 0, -.6, 1), zoom: read('zoom', 1, .6, 3.5) }
  if (old) l.hand = still()
  l.tried = readBoolean(incoming, 'tried', false) || !!old && step === 'winter'
  return l
}
export function share(l: Live): ShareState {
  const { step, tried, hand } = l, view = { step, ...(tried && { tried }), ...(hand.yaw && { yaw: hand.yaw }), ...(hand.pitch && { pitch: hand.pitch }), ...(hand.zoom !== 1 && { zoom: hand.zoom }) }
  if (step === 'regen' && l.recovery) { const { selected, axis, input } = l.recovery; return { ...view, soc: selected.startSoc, cellTemp: selected.startC, axis, ...shareInputs(input) } }
  if (step === 'move') return { ...view, charge: l.charge, way: l.way }
  if (step === 'winter') return { ...view, temp: Math.round(l.temp) }
  if (step === 'fast') return { ...view, minutes: Math.round(l.minutes * 10) / 10 }
  if (step === 'age') return { ...view, years: Math.round(l.years * 10) / 10 }
  return view
}
