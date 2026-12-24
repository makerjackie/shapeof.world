/** Where the eye stands in each view, and where the writing goes. Angles in radians, distances in millimetres; x and y are places on the screen from -1 to 1. */
import * as T from 'three'
import { MIDDLE } from './chips'

export type ModeId = 'think' | 'word' | 'dive' | 'draw' | 'talk'
export type Shot = { yaw: number; pitch: number; far: number; x: number; y: number; at: T.Vector3; /** Writing: its middle, its height and the most of the width it may take, as shares of the screen. */ ink: [x: number, y: number, tall: number, wide: number] }
const HEART = new T.Vector3(0, 6, -4), NEAR = MIDDLE.clone().add(new T.Vector3(-1, 0.5, 0.5))
const shot = (yaw: number, pitch: number, far: number, x: number, y: number, at: T.Vector3, ink: Shot['ink']): Shot => ({ yaw, pitch, far, x, y, at, ink })

const WIDE: Record<ModeId | 'open', Shot> = {
  open: shot(0.16, 0.5, 560, 0.24, -0.19, HEART, [0.69, 0.44, 0.44, 0.3]), think: shot(0.2, 0.52, 520, 0.2, -0.2, HEART, [0.68, 0.42, 0.46, 0.3]),
  word: shot(0.02, 0.72, 92, 0.36, -0.36, NEAR, [0.3, 0.36, 0.36, 0.6]), dive: shot(0.02, 0.6, 40, 0.3, 0, NEAR, [0.6, 0.5, 0.3, 0.3]), draw: shot(-0.12, 0.72, 104, -0.5, -0.42, NEAR, [0.36, 0.1, 0.7, 0.6]), talk: shot(0.1, 0.7, 120, 0.42, -0.4, NEAR, [0.3, 0.36, 0.3, 0.6]),
}
const TALL: Record<ModeId | 'open', Shot> = {
  open: shot(0.16, 0.5, 720, 0.02, -0.4, HEART, [0.42, 0.1, 0.23, 0.46]), think: shot(0.2, 0.52, 700, 0.02, -0.3, HEART, [0.3, 0.2, 0.26, 0.6]),
  word: shot(0.02, 0.72, 135, 0.04, -0.24, NEAR, [0, 0.24, 0.2, 0.84]), dive: shot(0.02, 0.6, 60, 0, 0, NEAR, [0, 0.5, 0.3, 0.8]), draw: shot(-0.12, 0.72, 170, 0, -0.52, NEAR, [0, 0.06, 0.42, 0.9]), talk: shot(0.1, 0.7, 170, 0, -0.3, NEAR, [0, 0.3, 0.2, 0.84]),
}
export function shots(mode: ModeId, narrow: boolean, opening: boolean, bare: boolean, short: boolean): Shot {
  const s = (narrow ? TALL : WIDE)[mode === 'think' && opening ? 'open' : mode]
  if (short) return { ...s, far: s.far * 1.04 }
  // With the words out of the way the picture moves towards the middle.
  if (bare && !narrow) return { ...s, x: mode === 'think' ? -0.12 : s.x * 0.4, far: s.far * 0.94, ink: [mode === 'think' ? 0.5 : 0, s.ink[1], s.ink[2] * 1.1, s.ink[3] * 1.3] }
  return s
}
