/**
 * Relative positions between frames, in doubles, along the lowest-common-ancestor path.
 *
 * Nothing here ever forms an "absolute" coordinate. To place node B relative to the
 * camera anchor A we walk B → LCA and A → LCA and subtract the two results expressed in
 * the LCA's axes. Ancestors above the LCA are never touched, so their (huge) offsets
 * cancel exactly — they are simply not added. The rounding error of the result is
 * ≲ L·ε64·max|partial sum| where L ≤ 2·depth terms (ε64 ≈ 1.1e-16).
 *
 * Render space (what the GPU sees) is camera-centred and measured in U = 10^s metres:
 * the camera sits at the origin looking down −z, the focus is at distance 1.
 * A node is drawn with the model-view matrix  M = [ R·scale | t ]  where
 *   t     = node origin relative to the eye, in camera axes, divided by U,
 *   R     = node→camera rotation,
 *   scale = unitM / U (vertex coordinates are in node units).
 */
import {
  add3,
  length3,
  mat3Identity,
  mat3Mul,
  mat3MulVec,
  mat3TMulVec,
  mat3Transpose,
  scale3,
  sub3,
  type Mat3,
  type Vec3,
} from './math'
import { getNode, lowestCommonAncestor, type NodeId, type ScaleGraph } from './scale-graph'

/** A rigid placement: origin position (metres, in the target frame's axes) and rotation source→target. */
export interface Placement {
  posM: Vec3
  rot: Mat3
}

/**
 * Origin of `id` expressed in the axes of its ancestor `ancestorId`, in metres, and the
 * rotation id→ancestor. Walks up link by link:
 *   pos ← offset·unitM(parent) + R_link · pos,   rot ← R_link · rot
 * Starting from the deepest link keeps the small terms from being swamped early.
 */
export function placementInAncestor(graph: ScaleGraph, id: NodeId, ancestorId: NodeId): Placement {
  let pos: Vec3 = [0, 0, 0]
  let rot = mat3Identity()
  let cur = getNode(graph, id)
  while (cur.id !== ancestorId) {
    if (cur.parent === null) throw new Error(`relative: '${ancestorId}' is not an ancestor of '${id}'`)
    const parent = getNode(graph, cur.parent)
    pos = add3(scale3(cur.offset, parent.unitM), mat3MulVec(cur.rotM, pos))
    rot = mat3Mul(cur.rotM, rot)
    cur = parent
  }
  return { posM: pos, rot }
}

/**
 * Placement of frame `to` seen from frame `from`: origin of `to` in metres along
 * `from`'s axes (relative to `from`'s origin) and the rotation to→from.
 * Computed through the LCA only.
 */
export function relativePlacement(graph: ScaleGraph, from: NodeId, to: NodeId): Placement {
  if (from === to) return { posM: [0, 0, 0], rot: mat3Identity() }
  const lca = lowestCommonAncestor(graph, from, to)
  const a = placementInAncestor(graph, from, lca)
  const b = placementInAncestor(graph, to, lca)
  // In LCA axes: d = posB − posA. Into `from` axes: R_from→lcaᵀ · d.
  const d = sub3(b.posM, a.posM)
  return { posM: mat3TMulVec(a.rot, d), rot: mat3Mul(mat3Transpose(a.rot), b.rot) }
}

/** Rotation that takes directions in frame `from` to frame `to`. */
export function frameRotation(graph: ScaleGraph, from: NodeId, to: NodeId): Mat3 {
  return relativePlacement(graph, to, from).rot
}

/** A point given in `from` units → the same point in `to` units (doubles, via the LCA). */
export function convertPoint(graph: ScaleGraph, p: Readonly<Vec3>, from: NodeId, to: NodeId): Vec3 {
  if (from === to) return [p[0], p[1], p[2]]
  const pl = relativePlacement(graph, to, from) // origin of `from` in `to` axes, metres
  const uFrom = getNode(graph, from).unitM
  const uTo = getNode(graph, to).unitM
  const inTo = add3(pl.posM, mat3MulVec(pl.rot, scale3(p, uFrom)))
  return scale3(inTo, 1 / uTo)
}

/** A direction in `from` axes → `to` axes. */
export function convertDirection(graph: ScaleGraph, d: Readonly<Vec3>, from: NodeId, to: NodeId): Vec3 {
  return mat3MulVec(frameRotation(graph, from, to), d)
}

/** The camera for one frame, everything relative to the anchor frame. */
export interface View {
  anchor: NodeId
  /** log10 of U. */
  s: number
  /** Render unit in metres, U = 10^s = distance from eye to focus. */
  U: number
  /** Eye position: metres along anchor axes, relative to the anchor origin. */
  eyeM: Vec3
  /** Camera→anchor rotation (columns: camera x, y, z axes in anchor axes; camera looks down −z). */
  camRot: Mat3
}

/** Everything needed to draw one node (or one tile of it) for one frame. */
export interface NodeTransform {
  id: NodeId
  /** Translation in render space (camera axes, units of U). */
  t: Vec3
  /** Node→camera rotation. */
  R: Mat3
  /** Vertex scale = unitM / U. */
  scale: number
  /** Bounding radius in U (radiusM / U, or the tile radius for a tile). */
  radiusU: number
  /** |t|: distance from the eye to the node origin, in U. */
  dist: number
  /** View depth of the origin, −t.z (positive = in front of the camera), in U. */
  depth: number
}

/**
 * Camera-relative transform of node `id`: origin relative to the eye in camera axes ÷ U,
 * the node→camera rotation and scale k = unitM/U. All in doubles.
 */
export function nodeTransform(graph: ScaleGraph, view: View, id: NodeId): NodeTransform {
  const node = getNode(graph, id)
  const pl = relativePlacement(graph, view.anchor, id)
  const rel = sub3(pl.posM, view.eyeM) // metres, anchor axes, relative to the eye
  const t = scale3(mat3TMulVec(view.camRot, rel), 1 / view.U)
  return {
    id,
    t,
    R: mat3Mul(mat3Transpose(view.camRot), pl.rot),
    scale: node.unitM / view.U,
    radiusU: node.radiusM / view.U,
    dist: length3(t),
    depth: -t[2],
  }
}

/**
 * Transform of a sub-frame of a node (a tile, an instance cluster): a new origin at
 * `centre` (node units) with bounding radius `radiusU`. Composed in doubles so the GPU
 * sees small vertex coordinates relative to the tile origin.
 */
export function subFrameTransform(base: NodeTransform, centre: Readonly<Vec3>, radiusU: number): NodeTransform {
  const t = add3(base.t, scale3(mat3MulVec(base.R, centre), base.scale))
  return { ...base, t, radiusU, dist: length3(t), depth: -t[2] }
}

/**
 * Column-major 4×4 model-view matrix (three.js `Matrix4.elements` order) for a transform:
 *   M = [ R·scale | t ; 0 0 0 1 ]
 * The React layer writes this into an Object3D with matrixAutoUpdate=false while the
 * three.js camera stays at the identity, so three's modelViewMatrix equals M exactly.
 */
export function modelViewElements(tr: NodeTransform): number[] {
  const { R, scale: k, t } = tr
  return [
    R[0] * k, R[3] * k, R[6] * k, 0,
    R[1] * k, R[4] * k, R[7] * k, 0,
    R[2] * k, R[5] * k, R[8] * k, 0,
    t[0], t[1], t[2], 1,
  ]
}
