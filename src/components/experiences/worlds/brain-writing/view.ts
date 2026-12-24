/** Where the eye stands in each view, and where the writing goes. Angles in radians, distances in millimetres; x and y are places on the screen from -1 to 1. */
import * as T from 'three'
import { MIDDLE } from './chips'

export type ModeId = 'think' | 'word' | 'dive' | 'draw' | 'talk'
export type Shot = { yaw: number; pitch: number; far: number; x: number; y: number; at: T.Vector3; /** Writing: its middle, its height and the most of the width it may take, as shares of the screen. */ ink: [x: number, y: number, tall: number, wide: number] }
const HEART = new T.Vector3(0, 6, -4), NEAR = MIDDLE.clone().add(new T.Vector3(-1, 0.5, 0.5))
const shot = (yaw: number, pitch: number, far: number, x: number, y: number, at: T.Vector3, ink: Shot['ink']): Shot => ({ yaw, pitch, far, x, y, at, ink })

const WIDE: Record<ModeId | 'open', Shot> = {
  open: shot(0.16, 0.5, 560, 0.24, -0.19, HEART, [0.7, 0.4, 0.43, 0.3]), think: shot(0.2, 0.52, 520, 0.2, -0.2, HEART, [0.68, 0.38, 0.44, 0.3]),
  word: shot(0.02, 0.72, 92, 0.36, -0.36, NEAR, [0.3, 0.33, 0.35, 0.6]), dive: shot(-0.05, 0.42, 24, 0.24, 0.02, NEAR, [0.68, 0.6, 0.4, 0.3]), draw: shot(0.02, 0.72, 118, 0.8, -0.5, NEAR, [0.3, 0.2, 0.6, 0.5]), talk: shot(0.02, 0.74, 122, 0.74, -0.44, NEAR, [0.36, 0.1, 0.62, 0.58]),
}
const TALL: Record<ModeId | 'open', Shot> = {
  open: shot(0.16, 0.5, 720, 0.02, -0.4, HEART, [0.5, 0.1, 0.23, 0.4]), think: shot(0.2, 0.52, 720, 0.02, -0.42, HEART, [0.36, 0.11, 0.21, 0.5]),
  word: shot(0.02, 0.72, 140, 0.16, -0.3, NEAR, [0, 0.27, 0.2, 0.84]), dive: shot(-0.05, 0.42, 36, 0, 0, NEAR, [0.3, 0.5, 0.26, 0.6]), draw: shot(0.02, 0.72, 190, 0.56, -0.36, NEAR, [-0.04, 0.1, 0.36, 0.78]), talk: shot(0.02, 0.74, 180, 0.3, -0.42, NEAR, [0, 0.2, 0.36, 0.86]),
}
export function shots(mode: ModeId, narrow: boolean, opening: boolean, bare: boolean, short: boolean): Shot {
  const s = (narrow ? TALL : WIDE)[mode === 'think' && opening ? 'open' : mode]
  if (short) return { ...s, far: s.far * 1.04 }
  if (bare && narrow && mode === 'think') return { ...s, far: 610, y: -0.22, ink: [0.12, 0.47, 0.32, 0.66] }
  // With the words out of the way the picture moves towards the middle.
  if (bare && mode === 'think') return { ...s, x: -0.2, y: -0.1, far: s.far * 0.93, ink: [0.58, 0.27, 0.46, 0.4] }
  if (bare && !narrow && mode === 'word') return { ...s, x: s.x * 0.4, far: s.far * 0.94, ink: [0, s.ink[1], s.ink[2] * 1.1, s.ink[3] * 1.3] }
  return s
}

/** Part of the way from one place to another. Distances shrink by equal shares, so that going in feels even. */
export function between(a: Shot, b: Shot, t: number): Shot { const m = (x: number, y: number) => x + (y - x) * t; return { yaw: m(a.yaw, b.yaw), pitch: m(a.pitch, b.pitch), far: Math.exp(m(Math.log(a.far), Math.log(b.far))), x: m(a.x, b.x), y: m(a.y, b.y), at: a.at.clone().lerp(b.at, 1 - (1 - t) ** 2.6), ink: a.ink.map((v, i) => m(v, b.ink[i])) as Shot['ink'] } }
