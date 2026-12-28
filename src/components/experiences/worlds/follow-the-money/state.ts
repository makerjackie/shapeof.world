import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { GOODS, type Goods, type Land } from './split'

export const STEPS = ['note', 'first', 'rest', 'whole', 'swap'] as const
export type StepId = (typeof STEPS)[number]
export type Table = {
  at: StepId
  /** Cuts made so far. The fourth one frees the last two strips. */
  cuts: number
  goods: Goods
  /** Whether something else has been put on the table in the last step. */
  tried: boolean
  land: Land
  /** The lifetime stack, off the main road. */
  stack: boolean
}

export const CUTS = 4
/** How far the scissors may go in a step. */
export const reach = (at: StepId) => (at === 'first' ? 1 : at === 'rest' ? CUTS : 0)
const START: Record<StepId, number> = { note: 0, first: 0, rest: 1, whole: CUTS, swap: CUTS }

export const opening = (land: Land): Table => ({ at: 'note', cuts: 0, goods: 'meal', tried: false, land, stack: false })
export const enter = (t: Table, at: StepId): Table => ({ ...opening(t.land), at, cuts: START[at] })
export const cut = (t: Table): Table => (t.cuts < reach(t.at) ? { ...t, cuts: t.cuts + 1 } : t)
export const buy = (t: Table, goods: Goods): Table => ({ ...t, goods, tried: t.tried || goods !== 'meal' })
/** Everything there was to do at this step is done. */
export const done = (t: Table) => (t.at === 'swap' ? t.tried : t.cuts >= reach(t.at))
/** Strip `i` has left the table. */
export const away = (t: Pick<Table, 'at' | 'cuts'>, i: number) => (t.at === 'first' || t.at === 'rest') && (t.cuts >= CUTS || i < t.cuts)

/** Links made before this version carry no state, or one we do not know: they open at the start. */
export function restore(data: Record<string, string>, home: Land): Table {
  const land = readOption(data, 'land', ['cn', 'us'] as const, home)
  const at = readOption(data, 'at', [...STEPS, 'stack'] as const, 'note')
  const t = enter(opening(land), at === 'stack' ? 'swap' : at)
  const low = START[t.at], high = Math.max(low, reach(t.at))
  const goods = t.at === 'swap' ? readOption(data, 'buy', GOODS, 'meal') : 'meal'
  return { ...t, cuts: Math.round(readNumber(data, 'cuts', low, { min: low, max: high })), goods, tried: goods !== 'meal', stack: at === 'stack' }
}

export function publish(t: Table, home: Land): ShareState {
  return {
    at: t.stack ? 'stack' : t.at,
    ...(reach(t.at) && !t.stack ? { cuts: t.cuts } : {}),
    ...(t.at === 'swap' && !t.stack ? { buy: t.goods } : {}),
    ...(t.land === home ? {} : { land: t.land }),
  }
}
