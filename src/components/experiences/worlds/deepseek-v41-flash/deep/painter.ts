import type { Told, Under } from './state'
import type { Room } from './ink'

export interface Scene {
  /** Takes the new state. `reduced` lands at once instead of travelling. */
  set(told: Told, p: Under, reduced: boolean): void
  /** Draws one frame. True while something is still on its way. */
  draw(g: CanvasRenderingContext2D, room: Room, now: number, dt: number): boolean
  /** A press on the picture. True if it takes the pointer. */
  grab?(x: number, y: number): boolean
  drag?(x: number, y: number): void
  drop?(): void
  /** Arrow keys on the picture. */
  nudge?(by: number, big: boolean): void
  /** Plays the step for someone who only presses the button. */
  play?(): void
}
/** Finds a word on the page around the drawing, in the drawing's own pixels. */
export type Find = (selector: string) => { left: number; right: number; top: number; bottom: number; x: number; y: number } | null
