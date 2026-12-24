/** Where each view is seen from. Angles in degrees around the point looked at; `right` and `down` shift the picture. */
import type { ModeId } from './theatre'

export type Shot = { x: number; y: number; z: number; yaw: number; pitch: number; away: number; fov: number; right: number; down: number }
const shot = (x: number, y: number, z: number, yaw: number, pitch: number, away: number, fov = 34, right = 0, down = 0): Shot => ({ x, y, z, yaw, pitch, away, fov, right, down })

const WIDE: Record<ModeId | 'open', Shot> = {
  open: shot(0, 14.5, -24, 26, 12.5, 98, 36, 0.185, 0.02),
  watch: shot(0, 15, -26, 25, 11.5, 86, 36, 0.12, -0.03),
  block: shot(0, 15.5, -20, 27, 10.5, 77, 36, 0.13, -0.03),
  spy: shot(0, 17, -20, 27, 10.5, 78, 36, 0.13, -0.015),
  ways: shot(0, 11, -25, 15, 38, 100, 38, 0.13, 0.0),
  tune: shot(0, 16, -30, 22, 9, 78, 36, 0.08, -0.03),
}
const TALL: Record<ModeId | 'open', Shot> = {
  open: shot(1, 14, -18, 19, 19, 172, 36, 0, 0.085),
  watch: shot(1, 14, -20, 19, 17, 164, 36, 0, 0.045),
  block: shot(1, 16, -22, 22, 13, 142, 36, 0, 0.05),
  spy: shot(1, 17, -22, 22, 13, 146, 36, 0, 0.055),
  ways: shot(1, 11, -25, 15, 40, 160, 36, 0, 0.07),
  tune: shot(1, 16, -28, 19, 12, 146, 36, 0, 0.05),
}
export function shots(mode: ModeId, tall: boolean, aspect: number, opening: boolean): Shot {
  const s = (tall ? TALL : WIDE)[mode === 'watch' && opening ? 'open' : mode]
  // Pictures made for 16:10 and for a phone; step back when there is less room across.
  return { ...s, away: s.away * (tall ? Math.max(1, (0.462 / aspect) ** 0.9) * (aspect > 0.62 ? 0.8 : 1) : Math.max(1, 1.5 / aspect)) }
}
