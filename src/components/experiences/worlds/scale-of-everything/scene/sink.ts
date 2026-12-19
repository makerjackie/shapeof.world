/**
 * The focus sink (pure; see renderer.ts for how the layers are drawn).
 *
 * The only device for going "inside" the skin. A microscope-like focus pull: the focal
 * plane rests on the skin surface, then sinks to the nucleus as the camera closes in.
 * Tissue is split by a plane just above the nucleus into an upper layer (the dead cells and
 * the tops of the living cells) and a lower layer. Each layer is blurred by its own circle
 * of confusion (thin lens, height of the layer vs the focal plane): first the surface
 * softens into a haze while the cells below are still out of focus; the haze only thins
 * once its blur is about a dead cell wide (so no sharp outline ever ghosts over the cells,
 * which is what read as a double exposure); then the cells come into focus.
 *
 * Every number is a function of the camera distance U (geometry) and of the focal height,
 * which follows the camera like a focus-follow. Nothing is a crossfade between pictures:
 * the same geometry is drawn throughout, only blurred and thinned.
 */
/** Focus-sink constants (metres are tissue geometry, see SOURCES.md 'skin'). */
export const SINK = {
  /** Clip plane height above the nucleus centre (just above the nucleus, 3.5 µm radius). */
  splitAboveM: 3.9e-6,
  /** Representative height of the upper layer (dead cells) above the nucleus centre. */
  upperHeightM: 13e-6,
  /** Representative height of the lower layer (the living cells around the nucleus). */
  lowerHeightM: 0,
  /** The focal plane sinks from the upper layer to the lower one over this s range (s decreasing). */
  pullFromS: -3.6,
  pullToS: -4.5,
  /** Circle-of-confusion radius per unit relative defocus, as a fraction of the focal length (a high-NA objective). */
  aperture: 1.0,
  /** The upper layer thins once its blur radius reaches a dead cell's width on screen (CSS px). */
  fadeFromPx: 90,
  fadeToPx: 320,
} as const

export interface SinkState {
  /** Split the tissue into layers this frame. */
  active: boolean
  /** Blur radii in CSS px. */
  upperBlurPx: number
  lowerBlurPx: number
  /** Opacity of the (blurred) upper layer. */
  alpha: number
  /** Focal plane height above the nucleus centre (m). */
  focalHeightM: number
}

function smooth01(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Focal plane height above the nucleus at camera distance U = 10^s. */
export function focalHeightM(s: number): number {
  const t = smooth01((s - SINK.pullFromS) / (SINK.pullToS - SINK.pullFromS))
  return SINK.upperHeightM * (1 - t) + SINK.lowerHeightM * t
}

/** CoC radius (CSS px) of a layer at height z above the nucleus, eye at height U, focal plane at zf. */
export function cocPx(z: number, zf: number, U: number, focalPx: number): number {
  const d = Math.max(U - z, U * 0.05)
  const df = U - zf
  return SINK.aperture * focalPx * Math.abs(d - df) / d
}

export function sinkFor(U: number, cssHeight: number, fovY: number): SinkState {
  const s = Math.log10(U)
  const f = cssHeight / (2 * Math.tan(fovY / 2))
  const zf = focalHeightM(s)
  const upperBlurPx = cocPx(SINK.upperHeightM, zf, U, f)
  const lowerBlurPx = cocPx(SINK.lowerHeightM, zf, U, f)
  const alpha = 1 - smooth01((upperBlurPx - SINK.fadeFromPx) / (SINK.fadeToPx - SINK.fadeFromPx))
  // Split only while something differs between the layers: the upper is blurred or see-through.
  const active = U < 1e-3 && (upperBlurPx > 0.3 || alpha < 1)
  return { active, upperBlurPx, lowerBlurPx, alpha, focalHeightM: zf }
}
