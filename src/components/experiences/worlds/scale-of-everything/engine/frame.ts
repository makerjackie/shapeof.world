/**
 * One call per rendered frame: camera state → everything the React/three.js layer draws.
 *
 * The React layer should copy these numbers verbatim:
 * - keep the three.js camera at the identity (position 0, no rotation, matrixAutoUpdate off);
 * - for each draw, `object.matrix.fromArray(draw.matrix)`, `matrixWorld` likewise,
 *   `matrixAutoUpdate = false` (three then computes modelViewMatrix = I · matrix exactly);
 * - draw `sky` first with depthWrite off (rotation-only matrices: the sky is at infinity);
 * - then for each slice, far → near: clear depth, set camera near/far (or the given
 *   projection) and draw the slice's keys.
 * The float32 emulation test replays exactly these matrices.
 */
import type { CameraState } from './camera'
import { viewOf } from './camera'
import { modelViewElements, type View } from './relative'
import type { NodeId, ScaleGraph } from './scale-graph'
import { buildSlices, sphereDepthRange, type SliceOptions } from './slices'
import { focalOffset, NEAR_FLOOR_U, selectVisible, type DrawItem, type Viewport, type VisibilityOptions } from './visibility'

export interface FrameOptions extends VisibilityOptions, SliceOptions {
  /** Canonical orientation frame for yaw/pitch (see camera.ts). */
  viewFrame: NodeId
}

export interface FrameDraw extends DrawItem {
  /** Column-major model-view matrix (three.js Matrix4.elements order). */
  matrix: number[]
  /** View-depth range of the bounding sphere (U); sky: [Infinity, Infinity]. */
  near: number
  far: number
  /** Origin depth minus the focal depth (1), in U: > 0 behind the focal plane. Drives the focus sink. */
  focalOffset: number
}

export interface FrameSlice {
  near: number
  far: number
  /** Column-major projection matrix for this slice (three.js makePerspective). */
  projection: number[]
  keys: string[]
}

export interface Frame {
  s: number
  U: number
  anchor: NodeId
  view: View
  sky: FrameDraw[]
  draws: Map<string, FrameDraw>
  /** Far → near. */
  slices: FrameSlice[]
  overLimit: { id: NodeId; kEff: number }[]
  merged: NodeId[]
  culled: NodeId[]
  resident: NodeId[]
}

/**
 * three.js PerspectiveCamera projection (no zoom/filmOffset/view offset), column-major:
 *   x = 1/(aspect·tan(fov/2)), y = 1/tan(fov/2), c = −(f+n)/(f−n), d = −2fn/(f−n).
 * Computed the same way three does (via top/left at the near plane) so numbers match.
 */
export function perspectiveElements(fovY: number, aspect: number, near: number, far: number): number[] {
  const top = near * Math.tan(fovY / 2)
  const height = 2 * top
  const width = aspect * height
  const left = -0.5 * width
  const right = left + width
  const bottom = top - height
  const x = (2 * near) / (right - left)
  const y = (2 * near) / (top - bottom)
  const a = (right + left) / (right - left)
  const b = (top + bottom) / (top - bottom)
  const c = -(far + near) / (far - near)
  const d = (-2 * far * near) / (far - near)
  return [x, 0, 0, 0, 0, y, 0, 0, a, b, c, -1, 0, 0, d, 0]
}

export function buildFrame(graph: ScaleGraph, camera: CameraState, vp: Viewport, opts: FrameOptions): Frame {
  const view = viewOf(graph, camera, opts.viewFrame)
  const vis = selectVisible(graph, view, vp, opts)
  const sky: FrameDraw[] = []
  const draws = new Map<string, FrameDraw>()
  for (const item of vis.draws) {
    if (item.rep === 'sky') {
      const m = modelViewElements({ ...item.transform, scale: 1, t: [0, 0, 0] })
      sky.push({ ...item, matrix: m, near: Infinity, far: Infinity, focalOffset: Infinity })
      continue
    }
    const range = sphereDepthRange(item.transform.depth, item.transform.radiusU)
    if (!range) continue
    draws.set(item.key, {
      ...item,
      matrix: modelViewElements(item.transform),
      near: range.near,
      far: range.far,
      focalOffset: focalOffset(item.transform),
    })
  }
  const aspect = vp.width / vp.height
  const slices = buildSlices([...draws.values()], { ...opts, minNear: opts.minNear ?? NEAR_FLOOR_U }).map((sl) => ({
    ...sl,
    projection: perspectiveElements(vp.fovY, aspect, sl.near, sl.far),
  }))
  return { s: camera.s, U: view.U, anchor: camera.anchor, view, sky, draws, slices, overLimit: vis.overLimit, merged: vis.merged, culled: vis.culled, resident: vis.resident }
}
