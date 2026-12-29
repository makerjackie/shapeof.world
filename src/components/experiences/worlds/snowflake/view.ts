/** Where the crystal stands in each view. x and y are its middle on the screen (-1 to 1), size is its half width as a share of half the height. */
import type { ModeId } from './theatre'

export type Shot = { x: number; y: number; size: number; yaw: number; pitch: number; sway: number }
const shot = (x: number, y: number, size: number, pitch = -0.42, yaw = 0.3, sway = 1): Shot => ({ x, y, size, yaw, pitch, sway })

const WIDE: Record<ModeId | 'open' | 'picked', Shot> = {
  open: shot(0.36, 0.08, 0.84), watch: shot(0.24, 0.17, 0.73, -0.36, 0.22), grow: shot(0.42, 0.1, 0.72, -0.34, 0.2, 0.8), inside: shot(0.3, 0.1, 0.92, -0.3, 0.15), arms: shot(0.22, 0.02, 0.66, -0.2, 0.1, 0.5), fall: shot(0.2, 0.08, 0.76), picked: shot(0.22, 0.07, 0.72, -0.34, 0.24),
}
/** On a phone the size is a share of half the width. */
const TALL: Record<ModeId | 'open' | 'picked', Shot> = {
  open: shot(0, -0.21, 0.86), watch: shot(0, -0.06, 0.84, -0.36, 0.22), grow: shot(0, 0.13, 0.68, -0.34, 0.2, 0.8), inside: shot(0, -0.1, 0.86, -0.3, 0.15), arms: shot(0, -0.19, 0.72, -0.2, 0.1, 0.5), fall: shot(0, 0, 0.8), picked: shot(0, -0.04, 0.8, -0.34, 0.24),
}
export function shots(mode: ModeId, narrow: boolean, aspect: number, opening: boolean, bare: boolean, picked: boolean, short: boolean): Shot {
  const key = mode === 'watch' && opening ? 'open' : mode === 'fall' && picked ? 'picked' : mode, s = (narrow ? TALL : WIDE)[key]
  // On a small phone the weather map takes the lower half: the crystal stands beside the words instead of behind the map.
  if (narrow && short && !bare && mode === 'grow') return { ...s, x: 0.42, y: 0.2, size: 0.4 }
  // Six tags stand around it there, below the words.
  if (narrow && short && !bare && mode === 'arms') return { ...s, y: -0.33, size: 0.47 }
  if (narrow) return { ...s, size: bare ? 0.88 : s.size / 1.16, y: bare ? 0 : s.y }
  // A phone on its side: the tabs are close to the crystal.
  if (short && !bare && mode === 'arms') return { ...s, x: 0.34, y: -0.02, size: 0.52 }
  // With the words out of the way the crystal moves to the middle.
  return { ...s, x: bare ? 0 : s.x * Math.min(1.1, aspect / 1.6), y: bare ? 0.03 : s.y, size: bare ? Math.max(s.size, 0.88) : s.size }
}
