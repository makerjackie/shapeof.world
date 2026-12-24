/** Where the camera stands in each view. The target is in the units of that view; x and y say where it sits on the screen (-1 to 1). */
import type { ModeId } from './theatre'

export type Rig = { tx: number; ty: number; tz: number; yaw: number; pitch: number; away: number; fov: number; x: number; y: number }
/** Far enough back for something `wide` units across to fit into this part of the screen's width. */
const fit = (wide: number, fov: number, aspect: number, part = 1) => wide / 2 / (Math.tan((fov * Math.PI) / 360) * aspect * part)
export function rig(mode: ModeId, narrow: boolean, aspect: number, opening: boolean, bare: boolean, short: boolean): Rig {
  const side = (v: number) => (bare ? 0 : v * Math.min(1.1, aspect / 1.6)), lift = (v: number) => (bare ? 0 : v)
  if (narrow) {
    if (mode === 'miles') return { tx: -3.4, ty: 0, tz: 4.6, yaw: -1.5708, pitch: 0.86, away: Math.max(56, fit(27, 30, aspect)), fov: 30, x: 0, y: lift(-0.34) }
    if (mode === 'inside') return { tx: 0, ty: 7, tz: -5, yaw: -0.36, pitch: 0.2, away: fit(122, 30, aspect), fov: 30, x: 0, y: lift(0.12) }
    if (mode === 'charge') return { tx: -6, ty: 0, tz: -4, yaw: -0.3, pitch: 0.18, away: fit(80, 30, aspect), fov: 30, x: 0, y: lift(-0.22) }
    return { tx: 0.05, ty: 0.62, tz: 0, yaw: -0.96, pitch: 0.13, away: Math.max(8.6, fit(4.85, 34, aspect)), fov: 34, x: 0, y: bare ? -0.13 : opening ? -0.31 : -0.2 }
  }
  if (mode === 'miles') return { tx: -3.6, ty: 0, tz: 4.4, yaw: -1.5708, pitch: 0.7, away: short ? 62 : 50, fov: 30, x: side(short ? 0.4 : 0.3), y: lift(short ? -0.16 : -0.1) }
  if (mode === 'inside') return { tx: 0, ty: 9, tz: -5, yaw: -0.42, pitch: 0.24, away: short ? 230 : 214, fov: 30, x: side(short ? 0.36 : 0.24), y: lift(short ? 0.06 : 0.09) }
  if (mode === 'charge') return { tx: -8, ty: 0, tz: -4, yaw: -0.36, pitch: 0.2, away: 128, fov: 30, x: side(0.33), y: lift(0.05) }
  return { tx: 0.1, ty: 0.62, tz: 0, yaw: -0.86, pitch: 0.115, away: bare ? 7.7 : opening ? 9 : 8.6, fov: 30, x: side(0.37), y: bare ? -0.13 : -0.16 }
}
