/**
 * How a scale-graph node turns into three.js objects.
 *
 * The engine hands over one `FrameDraw` per drawn item (a node, one of its ground tiles or
 * one octree chunk of a point cloud) with a column-major model-view matrix in which the
 * camera sits at the origin and lengths are in U = 10^s metres. The renderer copies that
 * matrix verbatim onto the object (matrixAutoUpdate off): nothing here ever positions an
 * object in metres.
 *
 * Geometry is authored in the node's own units (`unitM`), relative to the draw's origin
 * (the node origin, the tile centre or the chunk centre).
 */
import type { Object3D } from 'three'
import type { FrameDraw } from '../engine/frame'
import type { View } from '../engine/relative'
import type { NodeId, ScaleGraph } from '../engine/scale-graph'
import type { Viewport } from '../engine/visibility'

export interface VisualContext {
  graph: ScaleGraph
  /** Shared {value} for point sprites: device pixels per CSS pixel. */
  pxScale: { value: number }
}

/** What a visual may look at once per frame (all doubles, computed by the renderer). */
export interface FrameContext {
  view: View
  vp: Viewport
  /** Projected radius (device px) of a node's bounding sphere; Infinity when the eye is inside. */
  pxOf(id: NodeId): number
  /** Distance (U) from the eye to a node's origin. */
  distOf(id: NodeId): number
}

export interface VisualInstance {
  object: Object3D
  /** Part of the focus sink (skin, dead cells, living cells, nucleus). */
  tissue?: boolean
  /** Called every frame the object is drawn, before rendering (size-driven weights etc.). */
  update?: (draw: FrameDraw, fc: FrameContext) => void
  dispose?: () => void
}

export type VisualFactory = (draw: FrameDraw, ctx: VisualContext) => VisualInstance | null

/** Per-object values the renderer refreshes each frame (read by every material via onBeforeRender). */
export interface ObjectState {
  sunDir: [number, number, number]
  /** rgb + mix for the dbg:k overlay. */
  dbg: [number, number, number, number]
}
