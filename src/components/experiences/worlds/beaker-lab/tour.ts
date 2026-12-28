import { commit, defaultReagent, elapse, prepare, type Bench, type Strength, type CupId } from './bench'
import type { Experiment, Reagent, Track } from './frame'

/** The line through the world: one beaker, pour, watch it change. */
export const route = [
  ['snow', 'snow', '倒出一场雪'],
  ['ions', 'snow', '跟住一个钙离子'],
  ['limit', 'snow', '雪停了，缺谁？'],
  ['gas', 'gas', '倒点醋，冒气泡'],
  ['ph', 'ph', '颜色翻过去'],
  ['back', 'ph', '颜色翻回来'],
] as const
/** Places that used to be steps. Links to them still open; the bar points at the step they belong to. */
const older = [
  ['supply', 'snow', 'limit'],
  ['carbon', 'gas', 'gas'],
  ['balance', 'gas', 'gas'],
  ['dilute', 'ph', 'ph'],
  ['blank', 'blank', 'snow'],
] as const
export type Step = (typeof route)[number][0]
export type Stop = Step | (typeof older)[number][0]
export type Focus = Exclude<Stop, Experiment | 'ions' | 'carbon'> | null
export type Lens = { open: boolean; zoom: number; progress: number; playing: boolean; time: number; track: Track }
export type Place = { bench: Bench; lens: Lens; focus: Focus; cup: CupId }
export const stops: Stop[] = [...route.map(row => row[0]), ...older.map(row => row[0])]

export function chapter(stop: Stop): Experiment {
  return (route.find(item => item[0] === stop) ?? older.find(item => item[0] === stop))![1]
}
/** Where the bar at the bottom stands. */
export function step(stop: Stop): Step {
  return older.find(item => item[0] === stop)?.[2] ?? stop as Step
}
export function atStep(p: Place): Stop {
  const mode = p.bench.mode
  if (p.lens.open && mode === 'snow') return 'ions'
  if (p.lens.open && mode === 'gas') return 'carbon'
  return p.focus || mode
}
export function trackFor(mode: Experiment): Track {
  return ({ snow: 'Ca', gas: 'C', ph: 'H', blank: 'Na' } as const)[mode]
}
export function freshLens(mode: Experiment): Lens {
  return { open: false, zoom: 0, progress: 0, playing: false, time: 0, track: trackFor(mode) }
}
export function focusOf(stop: Stop): Focus {
  if (stop === 'limit' || stop === 'supply' || stop === 'dilute' || stop === 'balance' || stop === 'back') return stop
  return null
}
/** Direct navigation reconstructs an actual experiment. The normal forward path keeps the visitor's sample. */
export function example(stop: Stop, strength: Strength = 1): Bench {
  const mode = chapter(stop)
  let b = prepare(mode, strength)
  const n = stop === 'ions' || stop === 'limit' || stop === 'balance' || stop === 'carbon' ? 3
    : stop === 'supply' ? 8 * strength + 4 : stop === 'back' ? 8 * strength + 3 : stop === 'dilute' ? 8 * strength : 0
  for (let i = 0; i < n; i++)
    b = commit(elapse(b, .48), { type: 'add', cup: 'A', reagent: defaultReagent[mode], ml: 1, x: .12 })
  return n ? elapse(b, stop === 'balance' ? 4 : 1.2) : b
}

export function featured(stop: Stop): Reagent {
  if (stop === 'supply') return 'calcium'
  if (stop === 'dilute') return 'water'
  if (stop === 'back') return 'acid'
  return defaultReagent[chapter(stop)]
}

/** The bottles standing beside the beaker: only what this chapter needs. */
export function shelf(stop: Stop, held: Reagent): Reagent[] {
  const row: Record<Experiment, Reagent[]> = {
    snow: ['carbonate', 'calcium'], gas: ['acid', 'bicarbonate'], ph: ['base', 'acid'], blank: ['water', 'salt'],
  }
  const set = stop === 'dilute' ? ['water', 'base'] as Reagent[] : row[chapter(stop)]
  return set.includes(held) ? set : [held, set[0]]
}

/** A press of the shared Next button either performs a real addition or goes on.
 * "Shown" comes from the sample and actions, including direct manipulation. */
export function hasShown(p: Place & { inclusive: boolean; demonstrating: boolean }): boolean {
  if (p.demonstrating) return true
  const v = p.bench[p.cup] ?? p.bench.A
  const a = v.reading
  switch (atStep(p)) {
    case 'snow': return a.solid > 1e-9
    case 'limit':
    case 'supply': return v.changes.some((e, i) => e.reagent === 'calcium' && e.solid > 1e-7 &&
      v.changes.slice(0, i).some(d => d.reagent === 'carbonate'))
    case 'gas': return a.generated > 1e-9
    case 'balance': return p.inclusive
    case 'ph': return a.added.base > 0
    case 'back': return a.added.base > 0 && a.added.acid > 0
    case 'dilute':
    case 'blank': return a.added.water > 0
    default: return true
  }
}
