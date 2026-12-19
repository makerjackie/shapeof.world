/**
 * Depth slicing (multi-frustum), so a plain 24-bit depth buffer is enough at every scale.
 *
 * Each drawn item has a view-depth range [near, far] (in U, from its bounding sphere).
 * Slices partition the occupied depth range far → near with far/near ≤ maxRatio (1e4).
 * Each slice is drawn with its own camera near/far after a depth clear. An item that
 * straddles a slice boundary is listed in every slice it touches and each copy is
 * clipped by that slice's planes, so occlusion stays exact (Cesium's multi-frustum idea;
 * Celestia's depth partitions). Sky items have no depth and are drawn before all slices.
 *
 * 24-bit depth resolution inside one slice: Δz/z ≈ z/(near·2^24) ≤ 1e4/1.7e7 ≈ 6e-4.
 */

export interface DepthItem {
  key: string
  near: number
  far: number
}

export interface Slice {
  near: number
  far: number
  keys: string[]
}

export interface SliceOptions {
  /** Largest far/near per slice. Default 1e4. */
  maxRatio?: number
  /** Nothing nearer than this (U) is drawn; bounding spheres reaching the eye are clamped. Default 1e-4. */
  minNear?: number
  /** Relative padding applied to each slice's planes so content on a boundary is not clipped. Default 1e-6. */
  pad?: number
}

export const MAX_DEPTH_RATIO = 1e4

/** View-depth range of a bounding sphere (centre depth, radius), or null if wholly behind the eye. */
export function sphereDepthRange(depth: number, radius: number): { near: number; far: number } | null {
  const far = depth + radius
  if (far <= 0) return null
  return { near: depth - radius, far }
}

/**
 * Greedy far-to-near partition. Starting from the farthest far plane F, a slice spans
 * [max(F/maxRatio, nearest member near), F]; the next slice starts at the farthest part
 * of any item still nearer than that. Empty depth gaps get no slice.
 */
export function buildSlices(items: readonly DepthItem[], opts: SliceOptions = {}): Slice[] {
  const maxRatio = opts.maxRatio ?? MAX_DEPTH_RATIO
  const minNear = opts.minNear ?? 1e-4
  const pad = opts.pad ?? 1e-6
  const live = items
    .filter((it) => it.far > minNear)
    .map((it) => ({ key: it.key, near: Math.max(it.near, minNear), far: it.far }))
  const slices: Slice[] = []
  if (!live.length) return slices
  let curFar = Math.max(...live.map((it) => it.far))
  for (let guard = 0; guard < 64; guard++) {
    const limit = curFar / maxRatio
    const members = live.filter((it) => it.near <= curFar && it.far > limit)
    const near = Math.max(limit, Math.min(...members.map((it) => it.near)))
    slices.push({ near: near * (1 - pad), far: curFar * (1 + pad), keys: members.map((it) => it.key) })
    const below = live.filter((it) => it.near < near)
    if (!below.length) break
    curFar = Math.max(...below.map((it) => Math.min(it.far, near)))
  }
  return slices
}
