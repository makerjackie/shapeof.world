/** The five places of the story, and what the controls and the picture tell each other. */
import type { Group, PerspectiveCamera, Vector2 } from 'three'
import type { Light } from './light'
import type { Shot } from './rig'
import type { Airway } from './airway'
import type { Node, NodeReport } from './node'
import type { Shapes, ShapeReport, ShapeView } from './shapes'
import type { Vessel, VesselReport } from './vessel'
import type { AirwayReport } from './airway'

export const places = ['vessel', 'node', 'airway', 'shapes', 'days'] as const
export type PlaceId = typeof places[number]
export type Size = { width: number; height: number; upright: boolean; low: boolean }

export type Place = {
  group: Group
  /** Sets the lamps and the colour of the glow. */
  tint(light: Light): void
  shot(size: Size): Shot
  update(delta: number, camera: PerspectiveCamera): void
  /** A tap on the picture, from -1 to 1 each way. */
  tap?(at: Vector2, camera: PerspectiveCamera): void
  dispose(): void
}
export type Reading = { place: PlaceId; opening: boolean; node: NodeReport; vessel: VesselReport; airway: AirwayReport; shapes: ShapeReport; /** Pixels to one unit of length at the subject. */ scale: number }
export type Control = {
  place: PlaceId
  /** Which of the two pictures among the molecules. */
  view: ShapeView
  paused: boolean
  /** Where the pointer is, from -1 to 1, or null when it steers nothing. */
  pointer: { x: number; y: number } | null
  pressed: boolean
  /** Done out of sight, once the picture has sunk into the glow. */
  later: (() => void) | null
  node: Node | null
  vessel: Vessel | null
  airway: Airway | null
  shapes: Shapes | null
  turn(dx: number, dy: number): void
  zoom(by: number): void
  tap(x: number, y: number): void
  still(): void
}
