/** The four places of the story, and what the controls and the picture tell each other. */
import type { Group, PerspectiveCamera } from 'three'
import type { Shot } from './rig'

export const places = ['pupil', 'retina', 'myopia', 'blind'] as const
export type PlaceId = typeof places[number]
export const steps = ['long', 'near', 'glasses', 'laser'] as const
export type StepId = typeof steps[number]
export type Size = { width: number; height: number; upright: boolean; low: boolean }

/** What the visitor has set. The pictures read it every frame. */
export type Settings = {
  place: PlaceId; opening: boolean
  /** Brightness of the scene on the slider, 0 to 1. */
  light: number
  /** On the retina: the picture as it lands, or what goes to the brain; and whether the brain has filled it in. */
  signal: boolean; filled: boolean
  step: StepId; length: number; near: number; glasses: number; cut: number
  /** Which eye looks for its blind spot, where the moon is (share of the width), and whether it has been found. */
  side: 'right' | 'left'; moon: number; found: boolean; hold: boolean
}
export const start: Settings = { place: 'pupil', opening: true, light: 0.62, signal: false, filled: false, step: 'long', length: 24.086, near: 0, glasses: 0, cut: 0, side: 'right', moon: 0, found: false, hold: false }
export type PinSpot = { id: string; x: number; y: number }
export type Place = {
  group: Group
  shot(size: Size): Shot
  update(delta: number, camera: PerspectiveCamera, size: Size): void
  /** Drawn straight onto the finished picture. */
  over?(size: Size, dpr: number, camera: PerspectiveCamera): void
  /** Points of the picture that can be named, in pixels. */
  pins?(camera: PerspectiveCamera, size: Size): PinSpot[]
  /** Colour left to the rods, exposure and glow. */
  mood?(): { rods?: number; gain?: number; glow?: number }
  dispose(): void
}
export type Control = {
  set: Settings; paused: boolean
  /** Where the pointer is, from -1 to 1. */
  pointer: { x: number; y: number }; pressed: boolean
  /** Seconds left of the flight through the pupil. */
  flight: number
  turn(dx: number, dy: number): void
  zoom(by: number): void
  still(): void
}

export type Circle = { x: number; y: number; r: number }
/** Where things stand in the third place: the cut eye (its middle, and pixels to a millimetre), the round window, and the loupe. */
export function layout({ width: w, height: h, upright, low }: Size): { eye: { x: number; y: number; mm: number }; view: Circle; loupe: Circle } {
  if (upright) { const mm = Math.min(w / 41, h / 84); return { eye: { x: w * 0.47, y: h * 0.615, mm }, view: { x: w * 0.71, y: h * 0.345, r: Math.min(w * 0.235, h * 0.115) }, loupe: { x: w * 0.2, y: h * 0.40, r: Math.min(w * 0.12, 52) } } }
  if (low) { const mm = h / 33; return { eye: { x: w * 0.47, y: h * 0.45, mm }, view: { x: w * 0.83, y: h * 0.36, r: h * 0.24 }, loupe: { x: w * 0.72, y: h * 0.66, r: h * 0.1 } } }
  const mm = Math.min(h / 47, w / 76); return { eye: { x: w * 0.435, y: h * 0.51, mm }, view: { x: w * 0.825, y: h * 0.385, r: Math.min(h * 0.255, w * 0.155) }, loupe: { x: w * 0.765, y: h * 0.755, r: Math.min(h * 0.09, 92) } }
}
/** The sky of the last place: where the star stands, how far the moon can be from it, and how large it is. In pixels. */
export function sky({ width: w, height: h, upright, low }: Size, side: Settings['side']) {
  const s = side === 'right' ? 1 : -1, across = upright ? 0.41 : 0.31, star = 0.5 - s * across
  const y = upright ? h * 0.58 : low ? h * 0.5 : h * 0.60, reach = w * (upright ? 0.80 : 0.72), least = upright ? 0.5 : 0.34
  return { star: { x: w * star, y }, /** Distance for a moon at `k`, from 0 to 1. */ away: (k: number) => s * reach * (least + (1 - least) * k), back: (x: number) => ((x - w * star) * s / reach - least) / (1 - least), r: upright ? w * 0.056 : Math.min(58, w * 0.038) }
}
