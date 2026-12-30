import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { atAtlasPoint, atlasPosition, BESIDE_AFRICA, GREENLAND } from './atlas-model'
import { clamp, ease, join, mix, PERIOD, TAU, TILT, wrap, type Complex } from './complex-mapping-model'

export const CHAPTERS = ['walk', 'inset', 'cut', 'unfold', 'align', 'roll', 'globe'] as const
export type Chapter = (typeof CHAPTERS)[number]
export const STOPS = [...CHAPTERS, 'compare', 'sign'] as const
export type Stop = (typeof STOPS)[number]
export type Point = Complex
export type Paper = {
  flat: number
  turns: number
  zoom: number
  rotate: number
  mount: number
  stamp?: Point
  lens?: Point
  cut: number
  scissors: number
  register: number
  globe: number
  peel: number
  focus: number
  island: Point
  signature: number
}
export type Moment = { stop: Stop; shown: boolean; paper: Paper }
export const CORNER = { re: .109, im: -.743 }
export const ORIGIN = { re: 0, im: 0 }
export const OPENING = {
  flat: 0, turns: 2, zoom: .419, rotate: .091, mount: 1, cut: 0, scissors: 0,
  register: 0, globe: 0, peel: 0, focus: 0, island: GREENLAND, signature: 0,
}
export const SLIT_END = .54
export const BLADE_COUNT = 5

export function startOf(stop: Stop): Paper {
  const straight = { ...OPENING, turns: 0, zoom: 0, rotate: 0 }
  switch (stop) {
    case 'walk': return { ...OPENING }
    case 'inset': return { ...straight, lens: { re: -.568, im: .49 } }
    case 'cut': return { ...straight, mount: .4, scissors: 1 }
    case 'unfold': return { ...straight, mount: 0 }
    case 'align': return { ...straight, flat: 1, mount: 0, turns: .47, register: 1 }
    case 'roll': return { ...OPENING, flat: 1, mount: 0, turns: 1 }
    case 'globe': return { ...straight, globe: 1 }
    case 'compare': return { ...straight, globe: 1, peel: 1, focus: 1 }
    case 'sign': return { ...OPENING, signature: 1 }
  }
}

export function folding(stop: Stop, flat: number) {
  if (stop === 'unfold') return { flat, mount: 0 }
  return { flat, mount: ease(1 - flat / .145), stamp: flat === 0 ? CORNER : undefined }
}
export function completed(stop: Stop, paper: Paper): Paper {
  switch (stop) {
    case 'inset': return { ...paper, zoom: 0, rotate: 0, lens: ORIGIN }
    case 'cut': return { ...paper, cut: 1, mount: 0, scissors: 0 }
    case 'unfold': return { ...paper, ...folding(stop, 1) }
    case 'align': return { ...paper, turns: 1 }
    case 'roll': return { ...paper, ...folding(stop, 0) }
    case 'globe': return { ...paper, peel: 1 }
    case 'compare': return { ...paper, island: BESIDE_AFRICA }
    default: return paper
  }
}

export function closeToAfrica(p: Point) {
  return Math.abs(p.im) < .23 && p.re > -.56 && p.re < 1.13
}
export function focusLens(p: Point) {
  const r = Math.hypot(p.re, p.im)
  return r < .084 ? ORIGIN : r > .9 ? { re: .9*p.re/r, im: .9*p.im/r } : p
}
export function moveStamp(p: Point) {
  const r = Math.hypot(p.re, p.im)
  if (r < .001) return { re: 0, im: -.12 }
  const s = Math.max(.12, Math.min(.81, r)) / r
  return { re: p.re * s, im: p.im * s }
}
export function zoomBy(paper: Paper, delta: number, rotate = 0) {
  const { scale, angle } = join(paper.turns)
  const d = paper.zoom + delta
  const layers = Math.round(d / Math.log(scale))
  paper.zoom = d - layers * Math.log(scale)
  paper.rotate = wrap(paper.rotate + rotate - layers * angle, TAU)
}

export function blendPoint(a: Point, b: Point, t: number): Point {
  return { re: mix(a.re, b.re, t), im: mix(a.im, b.im, t) }
}

/** Save only variables the visitor can change at this stop. The presence of
 * "cm" distinguishes the new print from links to the retired graph. */
export function sharePrint({ stop, shown, paper: p }: Moment) {
  const s: ShareState = { cm: stop }
  if (stop === 'walk' || stop === 'inset' || stop === 'sign') {
    s.z = p.zoom
    s.a = p.rotate
  }
  if (stop === 'cut') s.c = p.cut
  if (stop === 'unfold' || stop === 'roll') s.f = p.flat
  if (stop === 'align' || stop === 'roll') s.n = p.turns
  if (stop === 'roll' && p.stamp) { s.x = p.stamp.re; s.y = p.stamp.im }
  if (stop === 'inset' && shown) s.seen = 1
  if (stop === 'globe') s.p = p.peel
  if (stop === 'compare') { s.x = p.island.re; s.y = p.island.im }
  if (p.lens) { s.u = p.lens.re; s.v = p.lens.im }
  return s
}
export function restorePrint(source: Record<string, string>): Moment {
  const stop = readOption<Stop | ''>(source, 'cm', STOPS, '')
  if (!stop) return { stop: 'walk', shown: false, paper: startOf('walk') }
  let p = startOf(stop), shown = false
  const read = (key: string, fallback: number, min = 0, max = 1) => readNumber(source, key, fallback, { min, max })
  if (stop === 'walk' || stop === 'inset' || stop === 'sign') {
    p.zoom = read('z', p.zoom, -PERIOD, PERIOD)
    p.rotate = read('a', p.rotate, -Math.PI, Math.PI)
  }
  if (stop === 'cut') {
    p.cut = read('c', 0)
    shown = p.cut === 1
    if (shown) p = completed(stop, p)
  }
  if (stop === 'unfold' || stop === 'roll') {
    const f = read('f', p.flat)
    Object.assign(p, folding(stop, f))
    shown = stop === 'unfold' ? f === 1 : f === 0
    if (stop === 'roll') {
      p.turns = Number(readOption(source, 'n', ['-1', '1', '2'] as const, '1'))
      if (p.stamp) p.stamp = moveStamp({ re: read('x', CORNER.re, -1), im: read('y', CORNER.im, -1) })
    }
  }
  if (stop === 'align') {
    p.turns = read('n', p.turns, Math.tan(.024) / Math.tan(TILT), Math.tan(.48) / Math.tan(TILT))
    shown = p.turns === 1
  }
  if (stop === 'globe') {
    p.peel = clamp(read('p', 0))
    shown = p.peel === 1
  }
  if (stop === 'compare') {
    // Links store geographic coordinates. Changing the cut must not move the island.
    const point = {
      re: read('x', GREENLAND.re, -Math.PI, Math.PI),
      im: read('y', GREENLAND.im, -GREENLAND.im, GREENLAND.im),
    }
    p.island = atAtlasPoint(atlasPosition(point))
    shown = closeToAfrica(p.island)
  }
  if (stop === 'inset') shown = readBoolean(source, 'seen', false)
  if (!p.globe && !p.scissors && !p.register) {
    const re = read('u', NaN, -1), im = read('v', NaN, -1)
    if (Number.isFinite(re) && Number.isFinite(im)) p.lens = focusLens({ re, im })
  }
  return { stop, shown, paper: p }
}
