import type { Camera, Slice, Vec3 } from '../fields'
import type { Grid } from './grid'
import type { Snapshot } from './stepper'

/** Things the solver does not hold: what lies on the pile or falls on it, and how it looks. */
export type Look = {
  log: [number, number, number, number]
  charred: number
  /** Height of the cover above the ground, metres. */
  lid: number
  wet: number
  soot: number
  steam: number
  gust: number
  /** Eyes adapt: the camp and the sky grow clearer as the fire fades. */
  night: number
  /** Falling water, six numbers a drop: position and velocity. */
  water: Float32Array
}
export type View = {
  look: Look
  camera: Camera
  slice: Slice
  blue: boolean
  light: number
  embers: number
  drift: Vec3
}
export type Surface = {
  draw(frame: Snapshot, view: View): void
  dispose(): void
}
export type SurfaceConstructor = (canvas: HTMLCanvasElement, grid: Grid) => Surface
