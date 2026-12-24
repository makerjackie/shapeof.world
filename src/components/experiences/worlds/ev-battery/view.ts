/** Where the camera stands in each view. The target is in metres; x and y say where it sits on the screen (-1 to 1). */
import type { ModeId } from './theatre'

export type Rig = { tx: number; ty: number; tz: number; yaw: number; pitch: number; away: number; fov: number; x: number; y: number }
export function rig(mode: ModeId, narrow: boolean, aspect: number, opening: boolean, bare: boolean, short: boolean): Rig {
  void short
  if (mode === 'miles') return narrow ? { tx: -3.4, ty: 0, tz: 3.6, yaw: -1.5708, pitch: 0.86, away: 58, fov: 30, x: 0, y: -0.06 } : { tx: -3.6, ty: 0, tz: 3.4, yaw: -1.5708, pitch: 0.66, away: 41, fov: 30, x: bare ? 0 : 0.3, y: bare ? 0 : 0.05 }
  if (narrow) return { tx: 0.1, ty: 0.62, tz: 0, yaw: -0.9, pitch: 0.14, away: 9.6, fov: 42, x: 0, y: bare ? 0 : -0.16 }
  const room = Math.min(1.1, aspect / 1.6)
  if (mode === 'inside') return { tx: 0, ty: 11, tz: -5, yaw: -0.42, pitch: 0.24, away: 182, fov: 30, x: bare ? 0 : 0.27 * room, y: bare ? 0 : 0.04 }
  if (mode === 'charge') return { tx: -8, ty: 0, tz: -4, yaw: -0.36, pitch: 0.2, away: 118, fov: 30, x: bare ? 0 : 0.28 * room, y: bare ? 0 : 0.03 }
  return { tx: 0.1, ty: 0.62, tz: 0, yaw: -0.86, pitch: 0.115, away: opening ? 9 : 8.6, fov: 30, x: bare ? 0 : 0.37 * room, y: bare ? 0 : -0.16 }
}
