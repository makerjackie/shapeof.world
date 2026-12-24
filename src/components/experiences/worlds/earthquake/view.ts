/** Where the camera stands in each view. */
import { TOWN_Z } from './shade'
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

export function shotFor(live: Live, narrow: boolean, wide: number, tall: number, bare: boolean, town: number): Shot {
  const flat = tall <= 510 && !narrow, room = narrow ? { w: 0.96, h: 0.5, cx: 0.5, cy: 0.56 } : bare ? { w: 0.86, h: 0.8, cx: 0.5, cy: 0.5 } : null, fit = (o: Partial<Shot>) => shot({ ...o, ...room })
  if (live.mode === 'race') return narrow ? shot({ x: 34, y: -8, z: 12, yaw: 0.3, pitch: 0.5, span: 118, tall: 70, w: 1, h: 0.4, cx: 0.5, cy: 0.5, soft: 0.8 }) : fit({ x: 38, y: -9, z: 8, yaw: 0.3, pitch: 0.44, span: 132, tall: 62, w: 0.84, h: 0.62, cx: 0.5, cy: 0.56, soft: 0.9, near: 20 })
  if (live.mode === 'push') {
    if (live.opening) return fit({ sway: 0.035 })
    if (live.apart) return narrow ? shot({ x: 4, y: -8, z: 0, yaw: 1.12, pitch: 0.2, span: 78, tall: 40, w: 0.96, h: 0.4, cx: 0.5, cy: 0.52, soft: 0.6, near: 0 }) : fit({ x: 6, y: -8, z: 0, yaw: 1.05, pitch: 0.24, span: 92, tall: 44, w: 0.62, h: 0.62, cx: 0.55, cy: 0.52, soft: 0.6, near: 0 })
    return narrow ? shot({ x: 8, y: -4, z: 6, yaw: 0.5, pitch: 0.72, span: 92, tall: 84, w: 0.98, h: 0.5, cx: 0.5, cy: 0.56, soft: 0.8 }) : fit({ x: 12, y: -4, z: 6, yaw: 0.46, pitch: 0.7, span: 112, tall: 74, w: 0.66, h: 0.78, cx: 0.57, cy: 0.52, soft: 0.8 })
  }
  void town; void TOWN_Z; void wide; void flat
  return fit({})
}
