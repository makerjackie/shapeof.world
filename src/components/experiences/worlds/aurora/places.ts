/** Places to stand on a clear, dark night. `magnetic` is the corrected magnetic latitude (AACGM, May 2024, tools/facts.py). */
import { readOption } from '~/lib/share-state'
import type { Look } from './skyline'

export type PlaceId = 'tromso' | 'mohe' | 'altay' | 'beijing'
export type Place = { id: PlaceId; name: string; lat: number; lon: number; magnetic: number; look: Look; city: number }
export const places: readonly Place[] = [
  { id: 'beijing', name: '北京', lat: 40.8, lon: 116.4, magnetic: 36.5, look: { ridges: [2.6, 2.9, 0.6], trees: 0, wall: 1, snow: 0, seed: 3.1 }, city: 0.35 },
  { id: 'altay', name: '新疆阿勒泰', lat: 47.84, lon: 88.14, magnetic: 44.7, look: { ridges: [4.4, 1.5, 0.5], trees: 0.75, wall: 0, snow: 0, seed: 11.4 }, city: 0 },
  { id: 'mohe', name: '漠河', lat: 53.48, lon: 122.37, magnetic: 49, look: { ridges: [0.9, 0.7, 0.4], trees: 1, wall: 0, snow: 1, seed: 21.7 }, city: 0 },
  { id: 'tromso', name: '特罗姆瑟', lat: 69.65, lon: 18.96, magnetic: 67.2, look: { ridges: [4, 3, 0.6], trees: 0.6, wall: 0, snow: 1, seed: 30.2 }, city: 0 },
]
const placeIds = places.map(p => p.id)
export const readPlace = (state: Record<string, string>) => readOption(state, 'place', placeIds, 'tromso')

/** One stop, ordered north to south. Keep the place ids in older shared views. */
export const cities = [
  { id: 'mohe', label: '漠河' }, { id: 'altay', label: '阿勒泰' }, { id: 'beijing', label: '北京' },
] as const
export const placeStep = (place: PlaceId) => place === 'tromso' ? 'tromso' : 'china'

/** Towns marked on the globe. */
export const towns = [
  { id: 'beijing', name: '北京', lat: 39.9, lon: 116.4 }, { id: 'altay', name: '阿勒泰', lat: 47.84, lon: 88.14 }, { id: 'mohe', name: '漠河', lat: 53.48, lon: 122.37 }, { id: 'tromso', name: '特罗姆瑟', lat: 69.65, lon: 18.96 },
  { id: 'london', name: '伦敦', lat: 51.5, lon: -0.13 }, { id: 'newyork', name: '纽约', lat: 40.7, lon: -74 }, { id: 'seattle', name: '西雅图', lat: 47.6, lon: -122.3 },
] as const
