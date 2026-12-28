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
  /** The bowl that holds down a corner of the note before anything is cut. */
  bowl: { x: number; y: number; size: number }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const dir = (deg: number): Point => ({ x: Math.cos(deg * Math.PI / 180), y: -Math.sin(deg * Math.PI / 180) })

export function layoutFor(w: number, h: number, top: number, shop: boolean, cutting: boolean): Layout {
  const low = h <= 510 && w > h, tall = !low && (w <= 720 || w / h <= .9)
  if (tall) {
    const head = top + clamp(h * .2, 132, 190) + (shop ? clamp(h * .125, 84, 116) : 0), foot = 138
    const nh = Math.min(h - head - foot, w * .72 * NOTE_ASPECT), nw = nh / NOTE_ASPECT
    const scissors = clamp(nw * .17, 30, 60), hand = clamp(nh * .15, 50, 120)
    const x = w / 2 - (cutting ? Math.min((w - nw) / 2 - 14, scissors * .95) : 0), y = head + (h - head - foot - nh) * .4 + nh / 2
    // Hands come in from both sides and hold their strips where these lay, one under the other.
    const rows: Array<[at: number, lift: number]> = [[.14, .01], [.458, .035], [.75, .05], [.882, .03], [.95, 0]]
    return {
      w, h, shape: 'tall', lying: false, note: { x, y, w: nw, h: nh }, hand, scissors, bowl: { x: x + nw / 2 + nw * .16, y: y + nh * .3, size: nw * .68 },
      hands: rows.map(([at, lift], i) => {
        const s = i % 2 ? 1 : -1, park = { x: w / 2 + s * w * .25, y: y + (at - .5 - lift) * nh }
        return { arm: (i % 2 ? 0 : 180) + s * [9, 7, -8, 5, -4][i], meet: { x: park.x - s * w * .06, y: park.y }, park, turn: [3, -4, -2, 2, 1][i], hold: { x: .42 * s, y: 0 }, shrink: .62 }
      }),
    }
  }
  if (low) {
    const left = Math.max(236, w * .315), nw = Math.min(w - left - 20, (h - top - 92) * NOTE_ASPECT), nh = nw / NOTE_ASPECT
    // Thin strips have their labels under the note, so it stays clear of the bar.
    const x = left + (w - 20 - left) / 2, y = Math.min(top + (h - top - 58) / 2 - 2, h - 90 - nh / 2)
    // From above and from below in turn, each strip held where it lay.
    const spots: Array<[at: number, arm: number, turn: number]> = [[.14, -94, 3], [.458, 86, -3], [.735, -86, 2], [.865, 92, -3], [.965, -84, 4]]
    return {
      w, h, shape: 'low', lying: true, note: { x, y, w: nw, h: nh }, hand: clamp(nh * .24, 40, 66), scissors: clamp(nh * .16, 24, 40), bowl: { x: x + nw * .47, y: y + nh * .36, size: nh * .62 },
      hands: spots.map(([at, arm, turn]) => {
        const up = arm > 0 ? 1 : -1, park = { x: x + (at - .5) * nw, y: y - up * nh * .27 }
        return { arm, meet: { x: park.x, y: park.y + up * nh * .06 }, park, turn, hold: { x: 0, y: .42 * up }, shrink: .64 }
      }),
    }
  }
  const rail = clamp(h * .041, 14, 58) + 59, title = clamp(h * .165, 128, 190), gap = clamp(h * .12, 84, 150)
  const nw = Math.min(w * .6, (h - top - title - gap - rail) * NOTE_ASPECT), nh = nw / NOTE_ASPECT
  const free = h - top - rail - nh, y = top + Math.max(title, free * .5) + nh / 2, x = w / 2, m = (w - nw) / 2
  // The hands hold their strips out over the middle of the table, side by side, big enough to compare.
  const hold = { x: 0, y: -.42 }, low1 = y + nh * .3
  const spots: Array<Omit<Reach, 'meet' | 'shrink'>> = [
    { arm: 186, park: { x: x - nw * .565, y: y - nh * .02 }, turn: 5, hold: { x: -.38, y: 0 } },
    { arm: 276, park: { x: x - nw * .2, y: low1 }, turn: -3, hold },
    { arm: 284, park: { x: x + nw * .115, y: low1 }, turn: 4, hold },
    { arm: -4, park: { x: Math.min(w - m * .34, x + nw * .665), y: y + nh * .13 }, turn: 86, hold },
    { arm: 8, park: { x: Math.min(w - m * .34, x + nw * .665), y: y - nh * .2 }, turn: 94, hold },
  ]
  return {
    w, h, shape: 'wide', lying: true, note: { x, y, w: nw, h: nh }, hand: clamp(nw * .135, 74, 170), scissors: clamp(nw * .066, 38, 84), bowl: { x: x + nw / 2 + nw * .075, y: y + nh * .42, size: nw * .35 },
    hands: spots.map((s) => { const d = dir(s.arm), r = nw * .13; return { ...s, meet: { x: s.park.x - d.x * r, y: s.park.y - d.y * r }, shrink: .74 } }),
  }
}
