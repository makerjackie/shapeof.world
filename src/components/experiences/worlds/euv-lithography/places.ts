/** The four places of the story, and what the controls and the picture tell each other. */
import type { Object3D, PerspectiveCamera, Vector2 } from 'three'
import type { Shot } from './rig'
import type { Machine, MachineReport } from './machine'
import type { PrintPlace, PrintReport } from './print'
import type { SizePlace, SizeReport } from './size'
import type { Tin, TinReport } from './tin'

export const places = ['tin', 'light', 'print', 'size'] as const
export type PlaceId = typeof places[number]
export type Size = { width: number; height: number; upright: boolean; low: boolean }

export type Place = {
  group: Object3D
  near: number
  far: number
  /** Soft shadows in corners, for places built of solid parts. */
  corners?: number
  /** Called when the place comes on and goes off the screen. */
  enter?(): void
  leave?(): void
  shot(size: Size): Shot
  update(delta: number, camera: PerspectiveCamera, size: Size): void
  /** A tap on the picture, from -1 to 1 each way. */
  tap?(at: Vector2, camera: PerspectiveCamera): void
  /** A finger drawing on the picture; true when the place takes it instead of turning. */
  draw?(at: Vector2, camera: PerspectiveCamera, step: 'down' | 'move' | 'up'): boolean
  /** Places that zoom in their own way take the wheel and the two fingers. */
  zoom?(by: number): void
  dispose(): void
}
export type Reading = { place: PlaceId; tin?: TinReport; light?: MachineReport; print?: PrintReport; size?: SizeReport }
export type Control = {
  place: PlaceId
  opening: boolean
  paused: boolean
  /** Done out of sight, once the picture has gone dark. */
  later: (() => void) | null
  tin: Tin | null
  light: Machine | null
  print: PrintPlace | null
  size: SizePlace | null
  turn(dx: number, dy: number): void
  zoom(by: number): void
  tap(x: number, y: number): void
  draw(x: number, y: number, step: 'down' | 'move' | 'up'): boolean
  still(): void
}
