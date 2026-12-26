import type { Camera, Slice, Vec3 } from '../fields'
import type { Grid } from './grid'
import type { Snapshot } from './stepper'

export type View = {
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
