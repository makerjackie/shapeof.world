import type { PerspectiveCamera, Scene } from 'three'
import type { Air } from './press'

export const modes = ['walk', 'make', 'copy', 'whole'] as const
export type ModeId = typeof modes[number]
export type Letter = 'A' | 'U' | 'G' | 'C'
/** Everything the visitor has set. The picture reads it; the controls write it. */
export type Live = {
  mode: ModeId; started: boolean; still: boolean
  /** Steps a second the walker takes by itself; 0 waits for a bite of ATP. */
  rate: number
  /** The view with the crowd and the shaking left in. */
  real: boolean
  /** The piece of the message that can be changed, and where on it the ribosome is. */
  letters: string
  /** Copying: a short piece in RNA, or everything. */
  copy: 'short' | 'all'
  /** How far out: one cell, the longest nerve, or all of you. */
  far: 'cell' | 'nerve' | 'you'
  /** The time of day in hours; -1 is now. */
  hour: number
}
/** Where the eye stands: around a point, turned and raised, so many nanometres away. `x` and `y` move the subject off the middle, in shares of the picture. */
export type View = { yaw: number; pitch: number; far: number; at: [number, number, number]; fov: number; x: number; y: number }
export type Frame = { width: number; height: number; tall: boolean; small: boolean }

/** One place in the cell. The theatre shows one at a time and passes through haze from one to the next. */
export interface Place {
  scene: Scene; air: Air; ready: boolean
  /** Where the camera would like to be now. */
  aim(live: Live, frame: Frame): View
  step(dt: number, time: number, live: Live, camera: PerspectiveCamera, frame: Frame): void
  /** Returns true to take the finger for itself; otherwise dragging turns the view. */
  down?(x: number, y: number): boolean
  move?(x: number, y: number): void
  /** Whether there is something under the pointer that can be pulled. */
  over?(x: number, y: number): boolean
  up?(): void
  /** 0 while it is hidden in haze between two of its own pictures. */
  seen?: number
  /** Set after such a change: the camera starts afresh. */
  moved?: boolean
  /** How much the world behind the subject rushes past, in nanometres a frame. */
  rush?: number
  dispose(): void
}
