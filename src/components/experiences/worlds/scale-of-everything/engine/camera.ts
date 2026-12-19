/**
 * Camera model: pure state, no three.js.
 *
 * State `{ anchor, focus, s, yaw, pitch }`:
 * - `s`      log10 of the distance (m) from the eye to the focus. U = 10^s is also the
 *            render unit, so the focus is always at distance 1 and the eye at the origin.
 * - `anchor` the frame the camera state is expressed in: the deepest node on the zoom
 *            axis whose unit is not too small for the current U (`anchorFor`).
 * - `focus`  the look-at point in anchor units, derived from the focus path (`focusAt`).
 * - `yaw`, `pitch` orbit angles (radians) around the focus, measured in ONE canonical
 *            frame (`viewFrame`, e.g. the ground patch). At yaw = pitch = 0 the camera
 *            looks straight down the canonical frame's −z with +y up. Because orientation
 *            lives in a fixed frame, re-anchoring converts positions only and the view
 *            never turns while zooming.
 *
 * Focus path: each axis node may pan the look-at point from its axis child's focus to
 * its own `focusPoint` over an s-window (smoothstep). This is a lateral pan of the
 * camera target — geometry, not an opacity weight; nothing fades.
 * Screen pan rate is |ΔF|·w'(s)/10^s per decade, bounded because windows start at
 * s ≥ log10|ΔF| + 0.5 (the target is at most ~17° off-axis when the pan starts).
 */
import { add3, clamp, lerp3, mat3Mul, mat3MulVec, mat3RotX, mat3RotZ, scale3, smoothstep, type Mat3, type Vec3 } from './math'
import { convertPoint, frameRotation, type View } from './relative'
import { getNode, type NodeId, type ScaleGraph } from './scale-graph'

export interface CameraState {
  anchor: NodeId
  /** Focus (look-at point) in anchor units. */
  focus: Vec3
  s: number
  yaw: number
  pitch: number
}

/** The anchor stays valid while U ≤ 10^ANCHOR_SPAN_UP · unitM (positions near the focus stay ≲ 1e3 anchor units). */
export const ANCHOR_SPAN_UP = 3
/** Orbit pitch limit (radians): never tip past ~80° from straight down. */
export const PITCH_LIMIT = (80 * Math.PI) / 180

/** Deepest axis node with s ≤ log10(unitM) + ANCHOR_SPAN_UP; the root has no upper limit. */
export function anchorFor(graph: ScaleGraph, s: number): NodeId {
  for (let i = graph.axis.length - 1; i > 0; i--) {
    const n = getNode(graph, graph.axis[i])
    if (s <= Math.log10(n.unitM) + ANCHOR_SPAN_UP) return n.id
  }
  return graph.root
}

/** s at which the anchor changes (ascending). Useful for continuity tests and debugging. */
export function anchorEdges(graph: ScaleGraph): number[] {
  return graph.axis
    .slice(1)
    .map((id) => Math.log10(getNode(graph, id).unitM) + ANCHOR_SPAN_UP)
    .sort((a, b) => a - b)
}

/** Pan weight of each axis node with a focus window at s (0 = not panned to it yet, 1 = settled on it). */
export function focusWeights(graph: ScaleGraph, s: number): { id: NodeId; w: number; window: [number, number] }[] {
  const out: { id: NodeId; w: number; window: [number, number] }[] = []
  for (const id of graph.axis) {
    const win = getNode(graph, id).focusWindow
    if (win) out.push({ id, w: smoothstep(win[0], win[1], s), window: win })
  }
  return out
}

/**
 * Focus at s, in `anchor` units. Starts from the highest axis level that is fully panned
 * to (or the leaf's focus point) and applies the single partially-active window, if any.
 * Levels far above the current scale are never converted, so no precision is lost.
 */
export function focusAt(graph: ScaleGraph, s: number, anchor: NodeId): Vec3 {
  const axis = graph.axis
  let start = axis.length - 1
  for (let i = 0; i < axis.length - 1; i++) {
    const win = getNode(graph, axis[i]).focusWindow
    if (win && s >= win[1]) {
      start = i
      break
    }
  }
  const startNode = getNode(graph, axis[start])
  let F = convertPoint(graph, startNode.focusPoint, startNode.id, anchor)
  for (let i = start - 1; i >= 0; i--) {
    const node = getNode(graph, axis[i])
    if (!node.focusWindow) continue
    const w = smoothstep(node.focusWindow[0], node.focusWindow[1], s)
    if (w <= 0) continue
    F = lerp3(F, convertPoint(graph, node.focusPoint, node.id, anchor), w)
  }
  return F
}

/** Camera→anchor rotation: canonical frame → anchor, then orbit yaw (about +z) and pitch (about camera +x). */
export function cameraRotation(graph: ScaleGraph, viewFrame: NodeId, anchor: NodeId, yaw: number, pitch: number): Mat3 {
  const base = frameRotation(graph, viewFrame, anchor)
  return mat3Mul(base, mat3Mul(mat3RotZ(yaw), mat3RotX(clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT))))
}

/** Full camera state for (s, yaw, pitch). `anchor` can be forced (tests; anchor-independence checks). */
export function cameraAt(graph: ScaleGraph, s: number, yaw = 0, pitch = 0, anchor?: NodeId): CameraState {
  const a = anchor ?? anchorFor(graph, s)
  return { anchor: a, focus: focusAt(graph, s, a), s, yaw, pitch: clamp(pitch, -PITCH_LIMIT, PITCH_LIMIT) }
}

/**
 * Move to a new s / orbit. Re-anchors when s leaves the anchor's range; the change is a
 * pure change of coordinates (the eye does not move), see `reanchor`.
 */
export function stepCamera(graph: ScaleGraph, prev: CameraState, s: number, yaw = prev.yaw, pitch = prev.pitch): CameraState & { reanchored: boolean } {
  const next = cameraAt(graph, s, yaw, pitch)
  return { ...next, reanchored: next.anchor !== prev.anchor }
}

/** Express the same camera in another frame (doubles; a one-time conversion, nothing visible changes). */
export function reanchor(graph: ScaleGraph, state: CameraState, anchor: NodeId): CameraState {
  if (anchor === state.anchor) return state
  return { ...state, anchor, focus: convertPoint(graph, state.focus, state.anchor, anchor) }
}

/** The per-frame view: eye position (metres, anchor axes), camera rotation and U. */
export function viewOf(graph: ScaleGraph, state: CameraState, viewFrame: NodeId): View {
  const U = 10 ** state.s
  const camRot = cameraRotation(graph, viewFrame, state.anchor, state.yaw, state.pitch)
  const unit = getNode(graph, state.anchor).unitM
  // Eye = focus + (camera +z axis)·U.
  const eyeM = add3(scale3(state.focus, unit), scale3(mat3MulVec(camRot, [0, 0, 1]), U))
  return { anchor: state.anchor, s: state.s, U, eyeM, camRot }
}

/** The axis node a HUD should name at s: the deepest one whose radius is ≥ U/10. */
export function currentLevel(graph: ScaleGraph, s: number): NodeId {
  for (let i = graph.axis.length - 1; i > 0; i--) {
    const n = getNode(graph, graph.axis[i])
    if (n.renderer !== 'frame' && Math.log10(n.radiusM) >= s - 1) return n.id
  }
  return graph.root
}
