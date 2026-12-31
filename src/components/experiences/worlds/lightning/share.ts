import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { bounds, movedLayout, START, type Layout } from './model'
import { FIRST, SPOTS, type Spot } from './places'
import type { Location } from './acoustics'
import { PHASES, type SceneId } from './view'

export type Snapshot = {
  phase: SceneId
  seed: number
  layout: Layout
  progress: number
  hold: number
  spot: Spot
  target: Location
  opening: number
  charge: number
  detail: number
  trails: number[]
  last: 'rod' | 'tree' | 'person' | 'none'
}
export function restore(incoming: Record<string, string>): Snapshot {
  const phase = readOption(incoming, 'step', PHASES, 'cloud')
  const range = (key: keyof Layout) =>
    Math.round(2 * readNumber(incoming, key, START[key], { min: bounds[key][0], max: bounds[key][1] })) / 2
  const initial = {
    rodX: range('rodX'),
    rodHeight: range('rodHeight'),
    treeHeight: range('treeHeight'),
    personX: range('personX'),
  }
  const layout = movedLayout(initial, 'person', 0, 0)
  const spot = readOption(incoming, 'spot', SPOTS, 'tree')
  const whole = (k: string, f: number, min: number, max: number) => Math.round(readNumber(incoming, k, f, { min, max }))
  const unit = (key: string, f: number) => readNumber(incoming, key, f, { min: 0, max: 1 })
  const seed = whole('seed', 210, 0, 4294967295)
  const trails =
    phase === 'reach' ? ['a', 'b', 'c'].map((k) => whole(k, -1, 0, 4294967295)).filter((n) => n >= 0 && n !== seed) : []
  const detail = phase === 'return' ? whole('card', -1, -1, 2) : -1
  const last = readOption(incoming, 'last', ['rod', 'tree', 'person', 'none'] as const, 'none')
  const hold = phase === 'return' ? readNumber(incoming, 'rest', 0, { min: 0, max: 3 }) : 0
  const target = { east: whole('east', FIRST.east, -5000, 5000), north: whole('north', FIRST.north, -5000, 5000) }
  return {
    phase,
    hold,
    seed,
    layout,
    spot,
    detail,
    target,
    trails,
    last,
    progress: unit('t', -1),
    opening: unit('open', 0.54),
    charge: unit('load', 0.07),
  }
}
export function publish(state: Snapshot): ShareState {
  const { phase, layout, seed, progress, spot, target, opening, charge, detail, trails, last } = state
  const result: ShareState = { step: phase }
  if (phase === 'shelter' || phase === 'clear') return { ...result, spot }
  if (phase === 'charge') return { ...result, open: opening, load: charge }
  if (phase === 'cloud') return result
  if (seed !== 210) result.seed = seed
  for (const key of Object.keys(layout) as (keyof Layout)[]) if (layout[key] !== START[key]) result[key] = layout[key]
  if (phase === 'thunder') return { ...result, ...target }
  if (progress >= 0) result.t = progress
  if (phase === 'reach') {
    trails.forEach((s, i) => (result['abc'[i]] = s))
    if (last !== 'none') result.last = last
  }
  if (phase === 'return' && progress === 1 && state.hold > 0) result.rest = state.hold
  if (phase === 'return' && detail >= 0) result.card = detail
  return result
}
