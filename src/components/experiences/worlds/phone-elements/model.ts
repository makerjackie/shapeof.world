import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { GRAM, HEAPS, MEASURED, ORE, rockAll } from './numbers'
import { partIds, pullIds, rockIds, type PartId, type PullId, type RockId } from './words'

const modes = ['open', 'pull', 'weigh', 'rock'] as const
export type ModeId = (typeof modes)[number]
export type Chapter = ModeId | 'inside'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })

export type Live = {
  mode: ModeId
  opening: boolean
  closing: boolean
  apart: number
  part: PartId | null
  drive: number
  pull: PullId
  gone: boolean
  walk: number
  playing: boolean
  held: boolean
  rock: RockId
  ore: number
  phones: number
  hand: Hand
  tried: boolean
  still: boolean
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export function ramp(q: number) { const x = clamp(q); return x * x * (3 - 2 * x) }
export const ease = (a: number, b: number, x: number) => ramp((x - a) / (b - a))

export const heapAt = (walk: number) => Math.round(clamp(walk) * HEAPS.length)
export const walkTo = (i: number) => clamp(i / HEAPS.length)
export const phoneCount = (n: number) => Math.round(clamp(n, 1, GRAM.phones))
/** Theoretical gold content. This is not an industrial recovery yield.
 * One tonne contains 3 g of gold. This comparison counts ore alone. */
export function reclaim(n: number) {
  const phones = phoneCount(n), gold = MEASURED.gold * phones, ore = 1000 * gold / GRAM.inOre
  return { phones, gold, ore, scale: Math.cbrt(ore / rockAll) }
}

const numberWithin = (raw: Record<string, string>, key: string, fallback: number, min = 0, max = 1) => readNumber(raw, key, fallback, { min, max })

export function readPhone(raw: Record<string, string>, quiet: boolean): Live {
  const mode = readOption(raw, 'mode', modes, 'open')
  const part = mode === 'open' ? readOption(raw, 'part', [...partIds, ''] as const, '') || null : null
  const closing = mode === 'open' && !part && readBoolean(raw, 'close', false)
  const opening = mode === 'open' && !part && !closing && readBoolean(raw, 'intro', !('apart' in raw))
  const rock = readOption(raw, 'rock', rockIds, 'one')
  const hand: Hand = {
    yaw: numberWithin(raw, 'yaw', 0, -Math.PI * 2, Math.PI * 2),
    pitch: numberWithin(raw, 'pitch', 0, -1.5, 1.5),
    zoom: numberWithin(raw, 'zoom', 1, .55, 3.6),
  }
  return {
    mode, opening, closing, apart: numberWithin(raw, 'apart', opening && !quiet ? .34 : 1), part,
    drive: numberWithin(raw, 'drive', 0), pull: readOption(raw, 'pull', pullIds, 'nd'),
    gone: readBoolean(raw, 'out', false), walk: numberWithin(raw, 'walk', 0), playing: false, held: false,
    rock, ore: Math.round(numberWithin(raw, 'ore', 0, 0, ORE.length + 1)),
    phones: phoneCount(numberWithin(raw, 'phones', GRAM.phones, 1, GRAM.phones)),
    hand, tried: readBoolean(raw, 'tried', readBoolean(raw, 'out', false)), still: quiet,
  }
}

const precision = (v: number) => Math.round(v * 100000) / 100000

export function publish(l: Live): ShareState {
  const { mode, hand, tried } = l
  const base = { mode, tried, yaw: precision(hand.yaw % (Math.PI * 2)), pitch: precision(hand.pitch), zoom: precision(hand.zoom) }
  if (mode === 'pull') return { ...base, pull: l.pull, out: l.gone }
  if (mode === 'weigh') return { ...base, walk: precision(l.walk) }
  if (mode === 'rock') return { ...base, rock: l.rock, ore: l.ore, phones: l.phones }
  return { ...base, intro: l.opening, close: l.closing, apart: precision(l.apart), ...(l.part ? { part: l.part, drive: precision(l.drive) } : {}) }
}

export type Stop =
  | { kind: 'intro' | 'layers' | 'seal' }
  | { kind: 'detail'; id: PartId }
  | { kind: 'remove'; id: PullId }
  | { kind: 'weight'; index: number }
  | { kind: 'quarry'; id: RockId }

export function where(l: Live): Stop {
  if (l.mode === 'pull') return { kind: 'remove', id: l.pull }
  if (l.mode === 'weigh') return { kind: 'weight', index: heapAt(l.walk) }
  if (l.mode === 'rock') return { kind: 'quarry', id: l.rock }
  if (l.part) return { kind: 'detail', id: l.part }
  return { kind: l.opening ? 'intro' : l.closing ? 'seal' : 'layers' }
}

export const stepKey = (s: Stop) => s.kind === 'weight' ? 'weight-' + (HEAPS[s.index - 1]?.id ?? 'all') : 'id' in s ? s.kind + '-' + s.id : s.kind

const outside = new Set<PartId>(['glass', 'touch', 'screen', 'frame'])
export function chapterOf(s: Stop): Chapter {
  switch (s.kind) {
    case 'detail': return outside.has(s.id) ? 'open' : 'inside'
    case 'seal': return 'inside'
    case 'remove': return 'pull'
    case 'weight': return 'weigh'
    case 'quarry': return 'rock'
    default: return 'open'
  }
}

export const sequence: readonly Stop[] = [
  { kind: 'intro' }, { kind: 'layers' },
  ...partIds.map(id => ({ kind: 'detail' as const, id })),
  { kind: 'seal' }, ...pullIds.map(id => ({ kind: 'remove' as const, id })),
  { kind: 'weight', index: 0 }, ...HEAPS.map((_, i) => ({ kind: 'weight' as const, index: i + 1 })),
  ...rockIds.map(id => ({ kind: 'quarry' as const, id })),
]

/** A jump must work from every step, including a direct share link. */
export function jump(stop: Stop, quiet: boolean): Live {
  const l = readPhone({}, quiet)
  l.opening = stop.kind === 'intro'
  switch (stop.kind) {
    case 'layers': l.apart = 0; break
    case 'seal': l.apart = 1; l.closing = true; break
    case 'detail': l.apart = 1; l.part = stop.id; break
    case 'remove': l.mode = 'pull'; l.pull = stop.id; break
    case 'weight': l.mode = 'weigh'; l.walk = walkTo(stop.index); break
    case 'quarry':
      l.mode = 'rock'; l.rock = stop.id
      if (stop.id === 'old') l.phones = 1
      break
  }
  return l
}

/** Time for an automatic demonstration. A visitor can interrupt it at any point. */
export function duration(s: Stop): number {
  if (s.kind === 'layers' || s.kind === 'seal') return 3.8
  if (s.kind === 'detail') {
    if (s.id === 'back' || s.id === 'glass') return 0
    return s.id === 'battery' ? 6 : s.id === 'touch' ? 3 : 3.8
  }
  if (s.kind === 'remove') return s.id === 'sn' ? 3.7 : s.id === 'k' ? 2.8 : 2
  if (s.kind === 'quarry') return s.id === 'sort' ? 20 : s.id === 'old' ? 6 : 0
  return 0
}

export function demonstrate(l: Live, s: Stop, progress: number) {
  l.tried = true
  const t = ramp(progress)
  switch (s.kind) {
    case 'layers': l.apart = t; break
    case 'seal': l.apart = 1 - t; break
    case 'detail': l.drive = t; break
    case 'remove': l.gone = true; break
    case 'quarry':
      if (s.id === 'old') l.phones = phoneCount(mix(1, GRAM.phones, t))
      if (s.id === 'sort') l.ore = 1 + Math.min(ORE.length, Math.floor(clamp(progress) * (ORE.length + 1)))
      break
  }
}
