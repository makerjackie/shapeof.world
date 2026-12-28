import type { Group, Vector3 } from 'three'

export type Beat = 'meal' | 'mouth' | 'swallow' | 'stomach' | 'intestine' | 'villus' | 'blood' | 'colon' | 'fates' | 'uptake' | 'cell' | 'breath'
export type Nutrient = 'starch' | 'protein' | 'fat' | 'fibre'
export type Vec = [number, number, number]

export interface Frame {
  beat: Beat
  /** Active animation seconds, frozen on pause. */
  time: number
  /** Seconds into this step, same clock as time. */
  age: number
  dt: number
  /** Integral of the activity blend in this shot, in seconds. */
  work: number
  nutrient: Nutrient
  /** Smoothly animated exercise blend, 0-1. */
  effort: number
  /** Smoothly animated opening from closed to open, 0-1. */
  cut: number
  /** Illustrative elapsed hours after the meal, 0-24, for 'fates'. */
  hours: number
  reduced: boolean
  /** Project the location through the closed outer wall when following C. */
  tracing?: boolean
  /** On the return trip blood carries inorganic carbon, not food. */
  returning?: boolean
  /** Currently selected subject. */
  focus: string | null
}

export interface Shot {
  /** Camera eye/target for a 36° vertical field, 1.35 aspect ratio. */
  eye: Vec
  look: Vec
  /** Destination of the push-in at the transition, same coordinates. */
  dive?: Vec
  /** Radius controlling how closely we can examine this scene. */
  min?: number
}

export type Lens = {
  root: Group
  readonly mist?: { color: string; near: number; far: number }
  /** The way home shows the same step from inside a vein. */
  shot: (beat: Beat, returning?: boolean) => Shot
  frame: (f: Frame) => void
  /** Centre and optional forward tangent in the same local coordinates.
   * Leave the tangent at zero when there is no clear direction of travel. */
  marker?: (out: Vector3, tangent?: Vector3) => boolean
  /** Clean up exceptional resources only. Engine disposes all geometry, textures, materials. */
  dispose?: () => void
}
export const pigment: Record<Nutrient, string> = {
  starch: '#ffd16a', protein: '#70decf', fat: '#ff9957', fibre: '#b7d679',
}
