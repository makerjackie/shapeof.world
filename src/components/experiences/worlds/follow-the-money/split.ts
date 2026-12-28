import { PROFILES, type Flow, type Profile } from './money-model'
import type { Dest } from './art/palette'

/** Whose hands the money ends up in, in the order the note is cut. */
export const HANDS = ['here', 'up', 'firm', 'tax', 'abroad'] as const
export type Hand = (typeof HANDS)[number]
export const GOODS = ['meal', 'fuel', 'phone'] as const
export type Goods = (typeof GOODS)[number]
export type Land = Profile['id']

export function flowOf(land: Land, goods: Goods | 'average'): Flow {
  const profile = PROFILES[land]
  return goods === 'average' ? profile.basket : profile.items.find((item) => item.id === goods)!
}

/**
 * Five shares of one note, adding to 1: pay at the place you paid, pay everywhere further up the supply chain,
 * what firms keep (profit plus the cost of worn-out equipment), taxes built into prices, and imports.
 */
export function split(flow: Flow, profile: Profile): number[] {
  const get = (dest: Dest) => (profile.dests.includes(dest) ? flow.total[profile.dests.indexOf(dest)] : 0)
  const here = flow.hops[0].keep[profile.dests.indexOf('wages')]
  const parts = [here, get('wages') - here, get('profit') + get('depreciation') + get('surplus'), get('tax'), get('imports')]
  const sum = parts.reduce((a, b) => a + b, 0)
  return parts.map((part) => part / sum)
}

/** The shares as printed: one decimal each, nudged by at most 0.1 so that the row adds to exactly 100.0. */
export function printed(parts: readonly number[]): string[] {
  const tenths = parts.map((part) => part * 1000)
  const floors = tenths.map(Math.floor)
  const order = tenths.map((value, i) => [value - floors[i], i] as const).sort((a, b) => b[0] - a[0])
  const missing = 1000 - floors.reduce((a, b) => a + b, 0)
  for (let k = 0; k < missing; k++) floors[order[k % order.length][1]]++
  return floors.map((value) => (value / 10).toFixed(1))
}

export const partsOf = (land: Land, goods: Goods) => split(flowOf(land, goods), PROFILES[land])
export const pricesOf = (land: Land, goods: Goods) => printed(partsOf(land, goods))
/** Tax built into prices in every 100 spent on everything a household buys. */
export const averageTax = (land: Land) => {
  const { basket, dests } = PROFILES[land]
  return basket.total[dests.indexOf('tax')].toFixed(1)
}
