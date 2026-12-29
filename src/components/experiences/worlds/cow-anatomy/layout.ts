/** Where everything lies on the tiles, for every step and every shape of page. All in CSS pixels. */
import { PLATE } from './regions'
import { SHARES } from './yield-model'

export const STEPS = ['whole', 'cut', 'share', 'parts', 'neck'] as const
export type StepId = (typeof STEPS)[number]

export type Box = {
  w: number
  h: number
  /** Below the site header, above the bar, and the margin at the sides. */
  top: number
  floor: number
  edge: number
  /** Lower end of the words. */
  text: number
  /** Height of a name under a dish on phones: English names need two lines. */
  name?: number
}
export type Cow = { x: number; y: number; w: number }
export type Shape = 'wide' | 'low' | 'tall'
export type Place = {
  shape: Shape
  cow: Cow
  dial: { x: number; y: number; s: number } | null
  /** Side of a dish and the middle of each of the eleven. */
  dish: number
  dishes: ReadonlyArray<readonly [number, number]>
  /** The one large dish beside the neck. */
  plate: { x: number; y: number; s: number } | null
}

const A = PLATE.h / PLATE.w
/** The gap between two divided pieces, in plate units, and how much wider the animal gets. */
export const GAP = 44
const SPREAD = 1 + (GAP * (SHARES.length - 1)) / PLATE.w

export function shapeOf(w: number, h: number): Shape {
  return h <= 510 && w > h ? 'low' : w <= 720 || w / h <= .9 ? 'tall' : 'wide'
}

/** The largest animal that fits a frame, `ax` and `ay` say where it leans, 0–1. */
function fit(x0: number, y0: number, x1: number, y1: number, ax: number, ay: number, spread = 1): Cow {
  const w = Math.max(80, Math.min((x1 - x0) / spread, (y1 - y0) / A))
  return { x: x0 + (x1 - x0 - w * spread) * ax, y: y0 + (y1 - y0 - w * A) * ay, w }
}
const row = (n: number, from: number, y: number, d: number, gap: number) => Array.from({ length: n }, (_, i) => [from + d / 2 + i * (d + gap), y] as const)

export function layout(step: StepId, box: Box): Place {
  const { w: W, h: H, top, floor, edge, text } = box, shape = shapeOf(W, H)
  const nothing = { shape, dial: null, dish: 0, dishes: [], plate: null }
  if (shape === 'tall') {
    const names = step === 'parts' ? box.name ?? 22 : 0, gap = 8, side = Math.max(14, W * .04)
    const d = Math.min(104, (W - 2 * side - 5 * gap) / 6, (floor - top) * .105), wide = 6 * d + 5 * gap, from = (W - wide) / 2
    const first = floor - 12 - 2 * (d + names) - gap
    const dishes = [...row(6, from, first + d / 2, d, gap), ...row(5, from, first + d / 2 + d + names + gap, d, gap)]
    if (step === 'whole') {
      const w = Math.min(W * 1.5, (floor - text - 40) / A)
      return { ...nothing, cow: { x: w > W ? W * .015 : (W - w) / 2, y: text + (floor - text - w * A) * .5, w } }
    }
    if (step === 'cut') {
      const s = Math.max(72, Math.min(W * .32, 190, (first - text) * .3))
      return { ...nothing, dial: { x: side, y: text + 6, s }, dish: d, dishes, /* Room in front of the nose: the knife waits there. */ cow: fit(4 + W * .1, text + s + 8, W - 4, first - 14, .5, .45) }
    }
    if (step === 'share') return { ...nothing, cow: fit(8, text + 64, W - 8, floor - 66, .5, .42, SPREAD) }
    if (step === 'parts') return { ...nothing, dish: d, dishes, cow: fit(4, text + 8, W - 4, first - 12, .5, .5) }
    const w = Math.max(W * 1.9, 0), y = text + (floor - text) * .4
    const s = Math.min(W * .46, (floor - text) * .4)
    return { ...nothing, cow: { x: W * .5 - w * .262, y: y - w * .175, w }, plate: { x: W - side - s, y: floor - 64 - s, s } }
  }
  const low = shape === 'low', column = low ? Math.min(250, W * .36) : Math.max(290, Math.min(430, W * .27)), x0 = edge + column + (low ? 8 : 20), x1 = W - (low ? 14 : edge * .55)
  if (step === 'whole') return { ...nothing, cow: fit(low ? W * .2 : W * .05, top + (low ? 0 : 6), x1, floor - 6, .86, .5) }
  if (step === 'cut') {
    const gap = low ? 6 : 12, from = low ? x0 : edge + column * .82, room = x1 - from, d = Math.max(30, Math.min((floor - top) * (low ? .15 : .135), (room - 10 * gap) / 11, 124)), wide = 11 * d + 10 * gap
    const y = floor - (low ? 4 : 12) - d
    const s = Math.max(76, Math.min(column, (low ? y - 10 : floor - 36) - text, 380))
    return { ...nothing, dish: d, dishes: row(11, from + (room - wide) / 2, y + d / 2, d, gap), cow: fit(x0, top + 6, x1, y - (low ? 6 : 16), .6, .4),
      dial: { x: edge - (low ? 0 : s * .04), y: text + ((low ? y : floor) - text - s) * (low ? .2 : .45), s } }
  }
  if (step === 'share') return { ...nothing, cow: fit(x0, top + (low ? 30 : 64), x1, floor - (low ? 4 : 18), .6, .5, SPREAD) }
  if (step === 'parts') return { ...nothing, cow: fit(x0, top + (low ? 2 : 14), x1, floor - (low ? 6 : 20), .6, .5) }
  const near = fit(x0, top, x1, floor, .5, .5).w * 1.55, s = Math.min((floor - top) * (low ? .52 : .46), W * .25)
  return { ...nothing, cow: { x: x0 + (W - x0) * .34 - near * .262, y: top + (floor - top) * .36 - near * .175, w: near }, plate: { x: x1 - s - (low ? 0 : W * .02), y: floor - s - (low ? 6 : 24), s } }
}

/** Plate units to the page. */
export const onPage = (cow: Cow, x: number, y: number) => [cow.x + x / PLATE.w * cow.w, cow.y + y / PLATE.w * cow.w] as const
