/**
 * Size-driven weights for luminous and line content (pure: no three.js, shared with tests).
 *
 * Nothing here is keyed to an s band. Every weight is a function of a projected size in
 * device pixels, so it changes exactly as smoothly as the picture does:
 * - a star cloud merges into its parent's look as the cloud itself shrinks on screen
 *   (its stars, and the stars that live in it, dim together from 30 px to 1.5 px radius);
 * - schematic lines (orbits, heliosphere circles) exist only while their shape is
 *   readable: they merge when the circle is a few px across, and the orbit line, which
 *   passes through the Earth, also merges when its curvature is far off screen;
 * - very distant point sets (other galaxies, the cosmic web) dim with distance from the
 *   eye in U (inverse square, full brightness inside DIM_FULL_U): the camera's exposure
 *   follows the scale, so they are invisible at their band edge and brighten continuously.
 */
import { AU_M } from '../engine/spike-graph'
import type { NodeId } from '../engine/scale-graph'
import { projectedRadiusPx, type Viewport } from '../engine/visibility'

/** Projected sizes of nodes this frame (doubles); FrameContext in the renderer, rebuilt in tests. */
export interface SizeContext {
  view: { U: number }
  vp: Viewport
  pxOf(id: NodeId): number
  distOf(id: NodeId): number
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A cloud (or a star in it) merges as the cloud's projected radius goes from 30 px to 1.5 px. */
export const MERGE_FROM_PX = 30
export const MERGE_TO_PX = 1.5
export function mergeWeight(px: number): number {
  return smoothstep(MERGE_TO_PX, MERGE_FROM_PX, px)
}

/** Whose projected size a luminous node's brightness follows (stars merge with their neighbourhood). */
export const MERGE_REF: Readonly<Record<NodeId, NodeId>> = {
  sun: 'solar-neighbourhood',
  'alpha-centauri-a': 'solar-neighbourhood',
  'solar-neighbourhood': 'solar-neighbourhood',
  'milky-way': 'milky-way',
  andromeda: 'andromeda',
}

/**
 * Inverse-square dimming for far point sets: full brightness within DIM_FULL_U[id] of the eye (U).
 * Each radius keeps the node's band start invisible (weight × colour ≤ 0.2 below 1/512):
 * - Andromeda at s = 19 is ~2400 U away: (30/2400)² · 0.2 = 3e-5;
 * - the web's nearest points at s = 21.5 are ~3200 U away (its 1e25 m hole): (200/3200)² · 0.2 = 8e-4.
 * The web fills a cone up to ~440 U deep at s = 24, so a small radius (3 U at first) left
 * s = 23.5–25.5 nearly black; with 200 U it fades in over s ≈ 21.5–23 and is full from ~23.5.
 */
export const DIM_FULL_U: Readonly<Record<NodeId, number>> = { andromeda: 30, 'observable-universe': 200 }
export const DIMMED: readonly NodeId[] = Object.keys(DIM_FULL_U)
export function distanceDim(id: NodeId, dU: number): number {
  const full = DIM_FULL_U[id]
  return full ? Math.min(1, (full / dU) ** 2) : 1
}

/** A silhouette circle (heliopause, termination shock) merges below a few px radius; none from inside the sphere. */
export function ringWeight(radiusPx: number): number {
  return Number.isFinite(radiusPx) ? smoothstep(1.5, 6, radiusPx) : 0
}

/**
 * The Earth's orbit line: readable while its radius is between ~12 px and a few thousand px
 * (beyond that it is a straight line through the Earth, far larger than the screen).
 * Log-space smoothsteps so the fade is even per decade.
 */
export function orbitLineWeight(orbitRadiusPx: number): number {
  if (!(orbitRadiusPx > 0) || !Number.isFinite(orbitRadiusPx)) return 0
  const l = Math.log10(orbitRadiusPx)
  return smoothstep(Math.log10(3), Math.log10(12), l) * (1 - smoothstep(Math.log10(4e3), Math.log10(6e4), l))
}

/** The Earth marker (reflected light) stands in for the Earth once its disc is a few px, until the orbit merges. */
export function earthMarkerWeight(earthRadiusPx: number, orbitRadiusPx: number): number {
  const small = 1 - smoothstep(1.5, 6, earthRadiusPx)
  const orbit = Number.isFinite(orbitRadiusPx) ? smoothstep(3, 12, orbitRadiusPx) : 1
  return small * orbit
}

/** Brightness weight of a luminous node (or of a star inside a cloud) from projected sizes. */
export function luminousGain(id: NodeId, c: SizeContext): number {
  const ref = MERGE_REF[id]
  return ref ? mergeWeight(c.pxOf(ref)) : 1
}

/** Weights of the heliosphere's schematic lines (outer/inner silhouette circles, the Earth's orbit, the Earth marker). */
export function heliosphereWeights(c: SizeContext, radiusM: number, holeRadiusM: number) {
  const sunDist = c.distOf('sun')
  const circlePx = (rM: number) => projectedRadiusPx(rM / c.view.U, sunDist, c.vp)
  const orbitPx = circlePx(AU_M)
  return {
    outer: ringWeight(circlePx(radiusM)),
    inner: ringWeight(circlePx(holeRadiusM)),
    line: orbitLineWeight(orbitPx),
    marker: earthMarkerWeight(c.pxOf('earth'), orbitPx),
  }
}
