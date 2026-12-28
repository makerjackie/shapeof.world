/** What each step looks at, and where on the page. Metres in the building, shares of the page. */
import { LEVELS } from './model'
import type { StepId } from './story'

/** A piece of the building (metres) and the part of the page to show it in. */
export type View = { x0: number; x1: number; y0: number; y1: number; room: { left: number; right: number; top: number; bottom: number } }
export type Views = { views: View[]; /** where one building's half of the page ends and the other's begins */ cut?: number }
export function viewOf(step: StepId, w: number, h: number, floor = 1): Views {
  const upright = w <= 720 || w / h < .9, low = !upright && h <= 510, twin = step === 'compare' || step === 'ask', whole = { y0: -1.6, y1: 33.6 }
  if (upright) {
    const room = { left: .02, right: .98, top: step === 'lobby' ? .26 : .30, bottom: step === 'lobby' ? .86 : .80 }
    if (twin) return { cut: .5, views: [0, 1].map(i => ({ x0: -8.4, x1: 5.2, y0: -1.2, y1: 36.5, room: { left: i * .5, right: .5 + i * .5, top: .27, bottom: .79 } })) }
    if (step === 'forgot') return { views: [{ x0: -6.8, x1: 6.8, y0: LEVELS[floor - 1] - 5.2, y1: LEVELS[floor - 1] + 8.4, room }] }
    if (step === 'pick') return { views: [{ x0: -7.4, x1: 7.4, y0: -.8, y1: 31, room: { left: .02, right: .98, top: .28, bottom: .78 } }] }
    return { views: [{ x0: -12.4, x1: 12.4, ...whole, room }] }
  }
  if (twin) { const room = (i: number) => ({ left: (low ? .37 : .345) + i * .315, right: (low ? .37 : .345) + .30 + i * .315, top: low ? .16 : .10, bottom: low ? .80 : .80 }); return { cut: low ? .6775 : .6525, views: [0, 1].map(i => ({ x0: -12.3, x1: 12.3, y0: -1, y1: 37, room: room(i) })) } }
  const room = { left: low ? .42 : .40, right: .99, top: low ? .13 : .09, bottom: low ? .84 : .87 }
  if (step === 'forgot') return { views: [{ x0: -9, x1: 9, y0: LEVELS[floor - 1] - 4.6, y1: LEVELS[floor - 1] + 7.6, room: { ...room, bottom: .76 } }] }
  return { views: [{ x0: -12.4, x1: 12.4, ...whole, room }] }
}
