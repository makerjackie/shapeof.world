/**
 * The focus sink (pure; see renderer.ts for how the layers are drawn).
 *
 * The only device for going "inside", used three times and always the same way: a
 * microscope-like focus pull. The tissue is cut by planes parallel to the skin into layers;
 * the focal plane rests on one layer and then sinks to the next as the camera closes in.
 * Each layer is blurred by its own circle of confusion (thin lens: its height against the
 * focal plane, seen from the eye), and a layer above the focal plane dims as its blur grows
 * (as in a confocal microscope, out-of-focus light is rejected). The upper layer's softening
 * and the lower layer's sharpening overlap, so recognisable structure is on screen throughout.
 *
 *   A  dead layer (skin surface)  → living cells        s −3.75 … −4.25
 *   B  living cells (cell tops)   → nucleus envelope    s −4.45 … −4.85
 *   C  nucleus envelope (pores)   → chromatin           s −5.30 … −5.75
 *
 * Heights are measured above HOME along the skin normal (engine/inward-graph.ts). Every number
 * is a function of the eye's height U and the focal height, which follows the camera like a
 * focus-follow. Nothing is a crossfade between pictures: the same geometry is drawn
 * throughout, only blurred and dimmed.
 */
import { HEIGHT_ABOVE_HOME } from '../engine/inward-graph'

const H = HEIGHT_ABOVE_HOME

export const SINK = {
  /** Representative height of each layer above HOME (m), top to bottom. */
  layerHeightM: [H.skinSurface, H.cellTops, H.envelope, H.chromatinTop],
  /** Cut planes between layers (m above HOME): below the dead layer, above the nucleus, above the chromatin. */
  splitHeightM: [H.cellTops + 0.4e-6, H.envelope + 0.4e-6, 0.15e-6],
  /** Layers that cover the whole view when opaque (whatever is below them is hidden). */
  covering: [true, true, false, true],
  /** Focus pulls: s range over which the focal plane moves from layer i to layer i + 1. */
  pulls: [
    [-3.75, -4.25],
    [-4.45, -4.85],
    [-5.3, -5.75],
  ] as [number, number][],
  /** Circle-of-confusion radius per unit relative defocus, as a fraction of the focal length. */
  aperture: 0.15,
  /** A layer above the focal plane dims from this blur radius (CSS px) to this one. */
  fadeFromPx: 10,
  fadeToPx: 60,
  /** The sink works only between these eye heights. */
  maxU: 1e-3,
  minU: 1e-7,
} as const

export interface SinkLayer {
  blurPx: number
  alpha: number
}

export interface SinkState {
  /** Split the tissue into layers this frame. */
  active: boolean
  /** Top to bottom; each with its blur radius (CSS px) and opacity. */
  layers: SinkLayer[]
  /** Layers to draw this frame, bottom first: [bottom, top] indices (top ≤ bottom). */
  top: number
  bottom: number
  /** Focal plane height above HOME (m). */
  focalHeightM: number
}

function smooth01(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Focal plane height above HOME at camera distance U = 10^s. */
export function focalHeightM(s: number): number {
  const z = SINK.layerHeightM
  let h = z[0]
  SINK.pulls.forEach(([from, to], i) => {
    const t = smooth01((s - from) / (to - from))
    if (t > 0) h = z[i] * (1 - t) + z[i + 1] * t
  })
  return h
}

/** CoC radius (CSS px) of a layer at height z above HOME, eye at height U, focal plane at zf. */
export function cocPx(z: number, zf: number, U: number, focalPx: number): number {
  const d = Math.max(U - z, U * 0.05)
  const df = Math.max(U - zf, U * 0.05)
  return (SINK.aperture * focalPx * Math.abs(d - df)) / d
}

export function sinkFor(U: number, cssHeight: number, fovY: number): SinkState {
  const s = Math.log10(U)
  const f = cssHeight / (2 * Math.tan(fovY / 2))
  const zf = focalHeightM(s)
  const layers = SINK.layerHeightM.map((z) => {
    const blurPx = cocPx(z, zf, U, f)
    // Above the focal plane (or above the eye): dims with its blur.
    const above = z > zf + 1e-12
    const alpha = above ? 1 - smooth01((blurPx - SINK.fadeFromPx) / (SINK.fadeToPx - SINK.fadeFromPx)) : 1
    return { blurPx, alpha: z >= U ? 0 : alpha }
  })
  let top = layers.findIndex((l) => l.alpha > 0.002)
  if (top < 0) top = layers.length - 1
  let bottom = top
  while (bottom < layers.length - 1 && !(layers[bottom].alpha >= 0.999 && SINK.covering[bottom])) bottom++
  const inRange = U < SINK.maxU && U > SINK.minU
  const differs = layers.slice(top, bottom + 1).some((l) => l.blurPx > 0.3 || l.alpha < 0.999) || top > 0
  return { active: inRange && differs, layers, top, bottom, focalHeightM: zf }
}

/** Topmost layer that still hides what is below it (alpha ≥ 0.5), for the HUD label; 99 if none. */
export function opaqueLayerOf(st: SinkState): number {
  const i = st.layers.findIndex((l) => l.alpha >= 0.5)
  return i < 0 ? 99 : i
}
