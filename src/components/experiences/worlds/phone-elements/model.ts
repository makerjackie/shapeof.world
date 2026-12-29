import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { GRAM, HEAPS, MEASURED, ORE, rockAll } from './numbers'
import { partIds, pullIds, rockIds, type PartId, type PullId, type RockId } from './words'

const modes = ['open', 'pull', 'weigh', 'rock'] as const
export type ModeId = (typeof modes)[number]
export type Chapter = ModeId | 'inside'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export const opticParts = ['lens', 'coil', 'magnet'] as const
export type OpticPart = (typeof opticParts)[number]
export type FocusTest = 'out' | 'in'

export type Live = {
  mode: ModeId
  opening: boolean
  closing: boolean
  apart: number
  part: PartId | null
  drive: number
  /** Only in the optional close-up. A normal camera link keeps its old tour. */
  af: FocusTest | null
  probe: OpticPart | null
  /** Local animation fraction. Shared links reopen with a settled mechanism. */
  seat: number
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

/** Teaching camera. f = 4 mm; the slider is linear in vergence, from infinity
 * to 60 mm. The sensor is fixed, the unpowered carrier rests at infinity.
 * Thin-lens equation: 1/v = 1/f - 1/u (OpenStax University Physics III §2.4).
 * A disabled NdFeB magnet means no voice-coil force, even with current.
 * The original drawing has 5.9 mm of travel, about 21× the optical travel. */
const FOCAL_MM = 4, NEAR_MM = 60
const extension = (drive: number) => 1 / (1 / FOCAL_MM - drive / NEAR_MM) - FOCAL_MM
export function focusAt(drive: number, absent: boolean, seat = 1) {
  const aim = Number.isFinite(drive) ? clamp(drive) : 0
  const needed = extension(aim)
  // Show the two stages separately. The lens cannot move before both
  // magnetic poles are back in their working position.
  const travel = absent ? 0 : needed * ease(.4, 1, seat)
  return {
    distance: aim ? NEAR_MM / aim : Infinity, needed, travel,
    mismatch: needed - travel,
    /** The radius on the sensor relative to an aperture ray's initial radius. */
    blur: (needed - travel) / (FOCAL_MM + needed),
    /** Offset in the drawing, in centimetres. */
    offset: .25 + .59 * travel / extension(1),
  }
}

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
  // A bare visit starts in the pit. Old links (including those without
  // mode) still describe a phone in the studio, down to the layer spacing.
  const fresh = Object.keys(raw).length === 0
  const mode = readOption(raw, 'mode', modes, fresh ? 'rock' : 'open')
  const part = mode === 'open' ? readOption(raw, 'part', [...partIds, ''] as const, '') || null : null
  const af = part === 'camera' ? readOption(raw, 'af', ['out', 'in', ''] as const, '') || null : null
  const probe = af === 'out' ? readOption(raw, 'probe', [...opticParts, ''] as const, '') || null : null
  const closing = mode === 'open' && !part && readBoolean(raw, 'close', false)
  const rock = readOption(raw, 'rock', rockIds, 'one')
  const opening = mode === 'rock' ? rock === 'one' && readBoolean(raw, 'intro', fresh)
    : mode === 'open' && !part && !closing && readBoolean(raw, 'intro', !Number.isFinite(readNumber(raw, 'apart', NaN)))
  const hand: Hand = {
    yaw: numberWithin(raw, 'yaw', 0, -Math.PI * 2, Math.PI * 2),
    pitch: numberWithin(raw, 'pitch', 0, -1.5, 1.5),
    zoom: numberWithin(raw, 'zoom', 1, .55, 3.6),
  }
  return {
    mode, opening, closing, apart: numberWithin(raw, 'apart', mode === 'open' && opening && !quiet ? .34 : 1), part,
    drive: numberWithin(raw, 'drive', af ? 1 : 0), af, probe, seat: 1, pull: readOption(raw, 'pull', pullIds, 'nd'),
    gone: readBoolean(raw, 'out', false), walk: numberWithin(raw, 'walk', 0), playing: false, held: false,
    rock, ore: Math.round(numberWithin(raw, 'ore', 0, 0, ORE.length + 1)),
    phones: phoneCount(numberWithin(raw, 'phones', GRAM.phones, 1, GRAM.phones)),
    hand, tried: af ? af === 'in' : readBoolean(raw, 'tried', readBoolean(raw, 'out', false)), still: quiet,
  }
}

const precision = (v: number) => Math.round(v * 100000) / 100000

export function publish(l: Live): ShareState {
  const { mode, hand, tried } = l
  const base = { mode, tried, yaw: precision(hand.yaw % (Math.PI * 2)), pitch: precision(hand.pitch), zoom: precision(hand.zoom) }
  if (mode === 'pull') return { ...base, pull: l.pull, out: l.gone }
  if (mode === 'weigh') return { ...base, walk: precision(l.walk) }
  if (mode === 'rock') return { ...base, rock: l.rock, ...(l.opening && { intro: true }), ore: l.ore, phones: l.phones }
  const af = l.part === 'camera' && l.af ? { af: l.af, ...(l.af === 'out' && l.probe ? { probe: l.probe } : {}) } : {}
  return { ...base, intro: l.opening, close: l.closing, apart: precision(l.apart), ...(l.part ? { part: l.part, drive: precision(l.drive) } : {}), ...af }
}

export type Stop =
  | { kind: 'intro' | 'layers' | 'seal' }
  | { kind: 'detail'; id: PartId }
  | { kind: 'remove'; id: PullId }
  | { kind: 'weight'; index: number }
  | { kind: 'quarry'; id: RockId }

export function where(l: Live): Stop {
  if (l.opening) return { kind: 'intro' }
  if (l.mode === 'pull') return { kind: 'remove', id: l.pull }
  if (l.mode === 'weigh') return { kind: 'weight', index: heapAt(l.walk) }
  if (l.mode === 'rock') return { kind: 'quarry', id: l.rock }
  if (l.part) return { kind: 'detail', id: l.part }
  return { kind: l.closing ? 'seal' : 'layers' }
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

/** The way through for someone who only presses Next: what is inside, what stops working without it, how much rock it took.
 * Everything else stays one tap away, on the parts themselves and in the list. */
const way = new Set(['intro', 'layers', 'detail-screen', 'detail-board', 'remove-nd', 'remove-ir', 'weight-all', 'quarry-one', 'quarry-sort', 'quarry-old'])
/** The steps on the bar. A stop beside the way joins it for as long as it is being looked at. */
export const guide = (now: string) => sequence.filter(s => way.has(stepKey(s)) || stepKey(s) === now)

/** A jump must work from every step, including a direct share link. */
export function jump(stop: Stop, quiet: boolean): Live {
  if (stop.kind === 'intro') return readPhone({}, quiet)
  const l = readPhone({ mode: 'open', intro: '0' }, quiet)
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

/** A side trip within the original camera step. Removing the magnet again
 * does not change the subject, angle, zoom or focus command. */
export function testFocus(l: Live): Live {
  const camera = jump({ kind: 'detail', id: 'camera' }, l.still)
  camera.af = 'out'
  camera.drive = l.part === 'camera' ? l.drive : 1
  if (l.part === 'camera') camera.hand = { ...l.hand }
  return camera
}

/** Inspecting parts cannot repair a camera. The guided demonstration is
 * separate from a visitor explicitly refitting the selected magnet. */
export function refit(l: Live, demo = false) {
  if (l.part !== 'camera' || l.af !== 'out' || (!demo && l.probe !== 'magnet')) return false
  l.af = 'in'; l.probe = null; l.tried = true
  l.seat = l.still ? 1 : 0
  return true
}

/** Slow the two actions for inspection. This isn't a measured shutter lag. */
export function settleFocus(l: Live, dt: number) {
  if (l.af !== 'in' || l.seat === 1 || l.held) return false
  l.seat = l.still ? 1 : clamp(l.seat + dt / .55)
  return true
}

/** Time for an automatic demonstration. A visitor can interrupt it at any point. */
export function duration(s: Stop): number {
  if (s.kind === 'layers' || s.kind === 'seal') return 3.8
  if (s.kind === 'detail') {
    return s.id === 'battery' ? 6 : s.id === 'back' ? 5.4 : s.id === 'glass' ? 4.6 : s.id === 'touch' ? 4 : 3.8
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
