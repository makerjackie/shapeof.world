/**
 * Focus sink parameters (pure; see renderer.ts for how the layers are drawn).
 * Thin-lens circle of confusion for the tissue above the focal plane, from its depth offset.
 */
/** Focus-sink constants (metres are tissue geometry, see SOURCES.md 'skin'). */
export const SINK = {
  /** Clip plane height above the nucleus centre (just above the nucleus, 3.5 µm radius). */
  splitAboveM: 3.9e-6,
  /** Representative height of the tissue above the plane (dead layer and cell tops) over the focus. */
  upperDepthM: 13e-6,
  /** Aperture (thin-lens CoC per unit relative defocus, as a fraction of the focal length). */
  aperture: 0.03,
  /** Relative defocus that still looks sharp (deep focus everywhere else). */
  depthOfField: 0.06,
  /** Out-of-focus light rejection: opacity falls from 1 to 0 as the CoC grows (CSS px). */
  fadeFromPx: 2,
  fadeToPx: 18,
} as const

export interface SinkState {
  active: boolean
  /** CoC radius in CSS px. */
  blurPx: number
  alpha: number
}

export function sinkFor(U: number, cssHeight: number, fovY: number): SinkState {
  const rel = SINK.upperDepthM / U
  const defocus = rel / (1 - Math.min(rel, 0.95))
  const f = cssHeight / (2 * Math.tan(fovY / 2))
  const blurPx = SINK.aperture * f * Math.max(0, defocus - SINK.depthOfField)
  const t = Math.min(1, Math.max(0, (blurPx - SINK.fadeFromPx) / (SINK.fadeToPx - SINK.fadeFromPx)))
  const alpha = 1 - t * t * (3 - 2 * t)
  return { active: blurPx > 0.25, blurPx, alpha }
}

