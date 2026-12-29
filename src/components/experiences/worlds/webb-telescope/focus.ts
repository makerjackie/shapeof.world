import centres from './art/centres.json'
import { clamp, ease, lerp, pitch } from './model'
import { COUNT } from './story'
import { portrait, type XY } from './framing'

// A1…A6, B1…B6, C1…C6, in the order of the NIRCam atlas. A and B
// start at 12 o'clock. The C ring is offset by half a sector.
export function segment(i: number) {
  const theta = (((i % 6) + (i >= 12 ? 0.5 : 0)) * Math.PI) / 3
  const r = pitch * (i < 6 ? 1 : i < 12 ? 2 : Math.sqrt(3))
  return { x: r * Math.sin(theta), y: r * Math.cos(theta) }
}

// Take the inner ring first, then alternate the B and C segments along
// the rim. Keep the last image well away from the target until it locks.
export const sequence = [1, 2, 3, 4, 5, 0, 14, 9, 15, 10, 16, 11, 17, 6, 12, 7, 13, 8]
export function focusLayout(w: number, h: number) {
  const phone = portrait(w, h)
  const short = 1 - ease(635, 841, h)
  const dial = phone
    ? { x: w * 0.5, y: h * 0.711, r: Math.min(w * 0.207, h * (0.105 - 0.013 * short)) }
    : { x: w * 0.19, y: h * (h < 510 ? 0.629 : 0.546), r: Math.min(w * 0.114, h * (h < 510 ? 0.142 : 0.164)) }
  const low = 1 - ease(430, 620, h)
  const field = phone ? Math.min(w * 0.836, h * (0.456 - 0.042 * short)) : Math.min(w * 0.569, h * (0.952 - 0.094 * low))
  const x = w * (phone ? 0.5 : 0.65),
    y = h * (phone ? 0.422 + 0.033 * short : 0.466 - 0.024 * low)
  const diameter = phone ? Math.min(h * 0.482, w * 1.12) : Math.min(w * 0.678, h * 0.91)
  return { dial, field, x, y, diameter }
}
export type FocusLayout = ReturnType<typeof focusLayout>
export function imageCentre(index: number, turns: number, field: FocusLayout): XY {
  const [u, v] = centres[sequence[index]]
  const remaining = 1 - ease(index, index + 1, turns)
  // A1/B1 are almost coincident in the first mosaic. Preserve each real
  // centroid unless two finite-size glyphs would read as one. Separate
  // the close pair along its original baseline, symmetrically.
  let dx = 0,
    dy = 0
  for (const [x, y] of centres) {
    const d = Math.hypot(u - x, v - y)
    if (!d) continue
    const gap = Math.max(56, 27600 / field.field)
    const offset = Math.max(0, (gap - d) / 2) / d
    dx += offset * (u - x)
    dy += offset * (v - y)
  }
  const scale = (field.field / 1953) * remaining
  return { x: field.x + (u + dx - 1196.5) * scale, y: field.y + (v + dy - 855.5) * scale }
}

export const detent = (2 * Math.PI) / COUNT
export function angleChange(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from)) / detent
}
export function inDial(x: number, y: number, dial: FocusLayout['dial']) {
  const d = Math.hypot(x - dial.x, y - dial.y)
  return d <= dial.r * 1.24 && d >= dial.r * 0.35
}
export function snapTurns(start: number, turns: number) {
  const d = turns - start
  return clamp(Math.round(start) + Math.sign(d) * Math.floor(Math.abs(d) + 0.633), 0, COUNT)
}
export function exposureAt(turns: number) {
  return {
    pile: 0.9 * ease(0.06, 1, turns) + 0.1 * clamp(turns / COUNT),
    lock: ease(COUNT - 0.175, COUNT, turns),
    guide: lerp(1, 0, ease(COUNT - 0.9, COUNT, turns)),
  }
}
