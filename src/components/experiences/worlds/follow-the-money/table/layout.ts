import { NOTE_ASPECT } from './note-art'

export type Point = { x: number; y: number }
/** Where a hand reaches in from, and how it holds its strip. Angles in degrees, positions in CSS pixels from the top left. */
export type Reach = {
  /** From the fingers to the elbow. */
  arm: number
  /** Where the fingers close, and where the hand goes with the strip afterwards. */
  meet: Point
  park: Point
  turn: number
  /** The point of the strip between the fingers, from its middle, in shares of its width and height. */
  hold: Point
  shrink: number
}
export type Layout = {
  w: number; h: number
  shape: 'wide' | 'tall' | 'low'
  /** The note lies on its side, cut from the bottom edge up; on an upright phone it stands and is cut from the right. */
  lying: boolean
  note: { x: number; y: number; w: number; h: number }
  hands: Reach[]
  /** Pixels per decimetre of hand and of scissors. */
  hand: number
  scissors: number
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const dir = (deg: number): Point => ({ x: Math.cos(deg * Math.PI / 180), y: -Math.sin(deg * Math.PI / 180) })

export function layoutFor(w: number, h: number, top: number, shop: boolean, cutting: boolean): Layout {
  const low = h <= 510 && w > h, tall = !low && (w <= 720 || w / h <= .9)
  if (tall) {
    const head = top + clamp(h * .2, 124, 190) + (shop ? clamp(h * .125, 78, 116) : 0), foot = 84
    const nh = Math.min(h - head - foot, w * .72 * NOTE_ASPECT), nw = nh / NOTE_ASPECT
    const scissors = clamp(nw * .17, 30, 60), hand = clamp(nh * .15, 52, 120)
    const x = w / 2 - (cutting ? Math.min((w - nw) / 2 - 14, scissors * 1.05) : 0), y = head + (h - head - foot - nh) * .4 + nh / 2
    const side = [180, 0, 180, 0, 180], at = [.16, .44, .72, .78, .9]
    return {
      w, h, shape: 'tall', lying: false, note: { x, y, w: nw, h: nh }, hand, scissors,
      hands: side.map((arm, i) => {
        const s = arm ? 1 : -1, meet = { x: w / 2 - s * w * .2, y: y + (at[i] - .5) * nh }
        return { arm: arm + s * 9, meet, park: { x: meet.x - s * (w * .3 + nw * .8), y: meet.y + 26 }, turn: s * 5, hold: { x: -.42 * s, y: 0 }, shrink: .74 }
      }),
    }
  }
  if (low) {
    const left = Math.max(236, w * .315), nw = Math.min(w - left - 20, (h - top - 62) * NOTE_ASPECT * .97), nh = nw / NOTE_ASPECT
    const x = left + (w - 20 - left) / 2, y = top + (h - top - 58) / 2 - 2
    const arms = [-96, 84, -84, 0, 14], at = [.14, .45, .74, .88, .95]
    return {
      w, h, shape: 'low', lying: true, note: { x, y, w: nw, h: nh }, hand: clamp(nh * .28, 44, 70), scissors: clamp(nh * .16, 24, 40),
      hands: arms.map((arm, i) => {
        const d = dir(arm), meet = { x: x + (at[i] - .5) * nw + (i > 2 ? 30 : 0), y: y - d.y * -nh * .16 }
        return { arm, meet, park: { x: meet.x + d.x * h * 1.1, y: meet.y + d.y * h * 1.1 }, turn: i === 1 ? -4 : 5, hold: i > 2 ? { x: .3, y: 0 } : { x: 0, y: i === 1 ? .42 : -.42 }, shrink: .72 }
      }),
    }
  }
  const rail = clamp(h * .041, 14, 58) + 59, title = clamp(h * .165, 128, 190), gap = clamp(h * .12, 84, 150)
  const nw = Math.min(w * .6, (h - top - title - gap - rail) * NOTE_ASPECT), nh = nw / NOTE_ASPECT
  const free = h - top - rail - nh, y = top + Math.max(title, free * .5) + nh / 2, x = w / 2, m = (w - nw) / 2
  const hold = { x: 0, y: -.42 }
  const spots: Array<Omit<Reach, 'meet' | 'shrink'>> = [
    { arm: 186, park: { x: m * .56, y: y - nh * .2 }, turn: 6, hold: { x: -.38, y: 0 } },
    { arm: 238, park: { x: m * .66, y: h - Math.max(150, h * .2) }, turn: 13, hold },
    { arm: -58, park: { x: w - m * .66, y: h - Math.max(150, h * .2) }, turn: -13, hold },
    { arm: 4, park: { x: w - m * .5, y: y + nh * .04 }, turn: 38, hold },
    { arm: 52, park: { x: w - m * .52, y: top + h * .085 }, turn: -22, hold: { x: 0, y: .42 } },
  ]
  return {
    w, h, shape: 'wide', lying: true, note: { x, y, w: nw, h: nh }, hand: clamp(nw * .135, 74, 170), scissors: clamp(nw * .067, 40, 84),
    hands: spots.map((s) => { const d = dir(s.arm), r = nw * .13; return { ...s, meet: { x: s.park.x - d.x * r, y: s.park.y - d.y * r }, shrink: .6 } }),
  }
}
