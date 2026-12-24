/** Where the camera stands in each view. */
import { LOOK, worth } from './field'
import { FLOOR, TOWN_Z } from './shade'
import type { Live } from './theatre'

export type Shot = {
  /** The place looked at. */
  x: number; y: number; z: number
  yaw: number; pitch: number
  /** Kilometres that have to fit across and up, inside the free part w by h of the picture, whose middle is cx, cy. */
  span: number; tall: number; w: number; h: number; cx: number; cy: number
  /** Slow swing of the camera, how soft the far parts are, and how much nearer than the target the sharpest part lies. */
  sway: number; soft: number; near: number
}
const shot = (o: Partial<Shot>): Shot => ({ x: 28, y: -14, z: 0, yaw: 0.5, pitch: 0.5, span: 160, tall: 92, w: 0.62, h: 0.74, cx: 0.64, cy: 0.5, sway: 0.02, soft: 1.1, near: 14, ...o })

export function shotFor(live: Live, narrow: boolean, flat: boolean, bare: boolean, size: number, close = false): Shot {
  const room = narrow ? { w: 0.96, h: 0.5, cx: 0.5, cy: 0.56 } : bare ? { w: 0.86, h: 0.8, cx: 0.5, cy: 0.5 } : null, fit = (o: Partial<Shot>) => shot({ ...o, ...room })
  // Just before the slow wave comes, the camera goes down to the city.
  if (live.mode === 'race' && close) return narrow ? shot({ x: live.town, y: 3.4, z: TOWN_Z, yaw: 0.36, pitch: 0.3, span: 23, tall: 16, w: 1, h: 0.4, cx: 0.47, cy: 0.43, soft: 1.5, near: 2, sway: 0.03 }) : shot({ x: live.town, y: 3.2, z: TOWN_Z, yaw: 0.36, pitch: 0.27, span: 26, tall: 15, w: 0.62, h: 0.52, cx: 0.5, cy: 0.52, soft: 1.5, near: 2, sway: 0.03 })
  if (live.mode === 'race' && narrow && bare) return shot({ x: live.town - 6, y: -7, z: 14, yaw: 0.42, pitch: 0.44, span: 64, tall: 62, w: 1, h: 0.5, cx: 0.5, cy: 0.47, soft: 1, near: 8 })
  if (live.mode === 'race') return narrow ? shot({ x: 34, y: -8, z: 12, yaw: 0.3, pitch: 0.5, span: 118, tall: 70, w: 1, h: 0.4, cx: 0.5, cy: 0.485, soft: 0.8 }) : fit({ x: 38, y: -9, z: 8, yaw: 0.3, pitch: 0.44, span: 132, tall: 62, w: 0.84, h: 0.62, cx: 0.5, cy: 0.56, soft: 0.9, near: 20 })
  if (live.mode === 'push') {
    if (live.opening) return narrow ? shot({ yaw: 0.62, pitch: 0.6, span: 146, tall: 100, w: 0.98, h: 0.5, cx: 0.5, cy: 0.635, sway: 0.035 }) : fit({ sway: 0.035, span: 166, cx: 0.69, cy: 0.52 })
    if (live.apart) return narrow ? shot({ x: 4, y: -8, z: 0, yaw: 1.08, pitch: 0.36, span: 84, tall: 40, w: 0.96, h: 0.4, cx: 0.5, cy: 0.52, soft: 0.6, near: 0 }) : fit({ x: 6, y: -8, z: 0, yaw: 1.02, pitch: 0.34, span: 96, tall: 44, w: 0.62, h: 0.62, cx: 0.55, cy: 0.52, soft: 0.6, near: 0 })
    return narrow ? shot({ x: 8, y: -4, z: 6, yaw: 0.5, pitch: 0.72, span: 92, tall: 84, w: 0.98, h: 0.5, cx: 0.5, cy: 0.56, soft: 0.8 }) : fit({ x: 12, y: -4, z: 6, yaw: 0.46, pitch: 0.7, span: 112, tall: 74, w: 0.66, h: 0.78, cx: 0.57, cy: 0.52, soft: 0.8 })
  }
  if (live.mode === 'towers') return narrow ? shot({ x: -4, y: 40, z: 0, yaw: 0, pitch: 0.12, span: 98, tall: 122, w: 0.98, h: 0.52, cx: 0.5, cy: 0.565, soft: 0.9, near: 0, sway: 0.02 }) : fit({ x: -5, y: 43, z: 0, yaw: 0.1, pitch: 0.1, span: 128, tall: flat ? 134 : 126, w: 0.7, h: flat ? 0.72 : 0.83, cx: 0.6, cy: flat ? 0.485 : 0.465, soft: 0.9, near: 0, sway: 0.03 })
  if (live.mode === 'size') {
    const n = Math.max(0.0005, worth(size)), k = n < 1 ? 0.3 + 0.7 * Math.cbrt(n) : n ** 0.2, many = Math.log10(Math.max(1, n)), full = Math.min(1, Math.max(0, (many - 1.5) / 1.6)), on = 88 * (k - 1) * (n > 1 ? 1 + (narrow ? 4.6 : 2) * full : 0)
    return fit({ x: 28 - Math.sin(LOOK) * on, y: n < 1 ? FLOOR + 21 * Math.cbrt(n) : -18, z: -Math.cos(LOOK) * on, yaw: LOOK, pitch: 0.42 - 0.07 * many, span: (narrow ? 152 : 200) * k, tall: 112 * k, w: narrow ? 1.1 : 0.82, h: 0.7, cx: narrow ? 0.5 : 0.56, cy: narrow ? 0.6 : 0.58, soft: n > 3 ? 0.16 : 0.7, near: 0, sway: 0.02 })
  }
  return fit({})
}
