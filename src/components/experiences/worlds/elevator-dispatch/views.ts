/** What each step looks at, and where on the page. Metres in the building, shares of the page. */
import { LEVELS } from './model'
import type { StepId } from './story'

/** A piece of the building (metres) and the part of the page to show it in. */
export type View = { x0: number; x1: number; y0: number; y1: number; room: { left: number; right: number; top: number; bottom: number } }
export type Views = { views: View[]; /** where one building's half of the page ends and the other's begins */ cut?: number }
/** Words above, building below. A phone held sideways has them side by side, like a desktop. */
export const isUpright = (w: number, h: number) => w / h < .9 || w <= 720 && h > 510
/** The names and numbers over two buildings, in pixels: two lines, or one where the page is short. */
const SIGN = { tall: 104, upright: 66, flat: 34 }
const ROOF = 34.1

/** `head`: how far down the words reach, in pixels. On an upright page the building starts under them, however long they are. */
export function viewOf(step: StepId, w: number, h: number, floor = 1, head = 0): Views {
  const upright = isUpright(w, h), low = !upright && h <= 510, twin = step === 'compare' || step === 'ask', bar = twin || step === 'forgot' || step === 'lab'
  const whole = { x0: -12.4, x1: 12.4, y0: -1.2, y1: 33.6 }, near = LEVELS[floor - 1], px = (v: number) => v / h
  if (upright) {
    const words = Math.min(.48 * h, Math.max(head, .2 * h)), bottom = px(h - (step === 'pick' ? 164 : bar ? 158 : 126)), room = { left: .02, right: .98, top: px(words + 9), bottom }
    if (twin) return { cut: .5, views: [0, 1].map(i => ({ x0: -8.4, x1: 5.2, y0: -.8, y1: ROOF, room: { left: i * .5, right: .5 + i * .5, top: px(words + 8 + (h < 720 ? SIGN.flat : SIGN.upright)), bottom } })) }
    if (step === 'forgot') return { views: [{ x0: -6.8, x1: 6.8, y0: near - 5, y1: 33.6, room }] }
    if (step === 'pick') return { views: [{ ...whole, x0: -7.4, x1: 7.4, y0: -.6, room }] }
    return { views: [{ ...whole, room }] }
  }
  const bottom = bar ? px(h - (low ? 106 : 178)) : low ? .84 : .87
  if (twin) {
    const left = low ? .37 : .345, top = px(low ? (w <= 720 ? 62 : 46) + SIGN.flat : 58 + SIGN.tall)
    return { cut: left + .3075, views: [0, 1].map(i => ({ ...whole, y0: -1, y1: ROOF, room: { left: left + i * .315, right: left + .30 + i * .315, top, bottom } })) }
  }
  // Keep the lift on the top floor clear of the site controls, including its touch target.
  const top = low ? px(w <= 720 ? 62 : 54) : .09
  const room = { left: low ? .42 : .40, right: .99, top, bottom }
  if (step === 'forgot') return { views: [{ x0: -9, x1: 9, y0: near - 4.6, y1: near + 7.6, room: { ...room, left: low ? .50 : .43, bottom: .76 } }] }
  return { views: [{ ...whole, y0: -1.6, room }] }
}
