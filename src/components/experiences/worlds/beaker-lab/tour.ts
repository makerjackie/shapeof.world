import { commit, defaultReagent, elapse, prepare, type Bench, type Strength, type CupId } from './bench'
import type { Experiment, Reagent, Track } from './frame'

export const route = [
  ['snow', 'snow', '滴下第一滴'],
  ['ions', 'snow', '跟住一个钙离子'],
  ['limit', 'snow', '再加碳酸钠'],
  ['supply', 'snow', '换成氯化钙'],
  ['gas', 'gas', '让气体冒出来'],
  ['carbon', 'gas', '追踪一个碳原子'],
  ['balance', 'gas', '把逸出的气体算回来'],
  ['ph', 'ph', '改变酸碱性'],
  ['dilute', 'ph', '加水稀释'],
  ['blank', 'blank', '看看没有反应的杯子'],
] as const
export type Stop = (typeof route)[number][0]
export type Focus = Exclude<Stop, Experiment | 'ions' | 'carbon'> | null
export type Lens = { open: boolean; zoom: number; progress: number; playing: boolean; time: number; track: Track }
export type Place = { bench: Bench; lens: Lens; focus: Focus; cup: CupId }
export const stops = route.map(row => row[0])

export function chapter(stop: Stop): Experiment {
  return route.find(item => item[0] === stop)![1]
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
  if (stop === 'limit' || stop === 'supply' || stop === 'dilute' || stop === 'balance') return stop
  return null
}
/** Direct navigation reconstructs an actual experiment. The normal forward path keeps the visitor's sample. */
export function example(stop: Stop, strength: Strength = 1): Bench {
  const mode = chapter(stop)
  let b = prepare(mode, strength)
  const n = stop === 'ions' || stop === 'limit' ? 1 : stop === 'supply' ? 8 * strength + 4
    : stop === 'balance' || stop === 'carbon' ? 3 : stop === 'dilute' ? 8 * strength : 0
  for (let i = 0; i < n; i++) {
    b = commit(elapse(b, .48), { type: 'add', cup: 'A', reagent: defaultReagent[mode], ml: 1, x: .12 })
    if (!i && stop === 'supply') b = commit(elapse(b, 1), { type: 'snapshot' })
  }
  return n ? elapse(b, stop === 'balance' ? 4 : 1.2) : b
}

export function featured(stop: Stop): Reagent {
  if (stop === 'supply') return 'calcium'
  if (stop === 'dilute') return 'water'
  return defaultReagent[chapter(stop)]
}

/** A press of the shared Next button either performs a real addition or goes on.
 * "Shown" comes from the sample and actions, including direct manipulation. */
export function hasShown(p: Place & { inclusive: boolean; demonstrating: boolean }): boolean {
  if (p.demonstrating) return true
  const v = p.bench[p.cup] ?? p.bench.A
  const a = v.reading
  switch (atStep(p)) {
    case 'snow': return a.solid > 1e-9
    case 'limit': return a.carbonate > a.calcium + .005
    case 'supply': return v.changes.some((e, i) => e.reagent === 'calcium' && e.solid > 1e-7 &&
      v.changes.slice(0, i).some(d => d.reagent === 'carbonate'))
    case 'gas': return a.generated > 1e-9
    case 'balance': return p.inclusive
    case 'ph': return a.added.base > 0
    case 'dilute':
    case 'blank': return a.added.water > 0
    default: return true
  }
}
