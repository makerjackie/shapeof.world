/**
 * The scale graph: a tree of nested coordinate frames, one per object or level.
 *
 * Why a tree of frames: no single double can span 1e-15 m … 1e27 m with sub-pixel
 * precision everywhere (ulp at 4.4e26 m is ~6e10 m). Each node stores the position
 * of its own origin in its PARENT's units, so every number is "local" and small.
 * Positions between two nodes are always computed along the path through their
 * lowest common ancestor (see `relative.ts`), so shared ancestors cancel exactly.
 *
 * Frame maths for one link (child c, parent p):
 *   point in parent units = offset_c + R_c · (point in child units · unitM_c / unitM_p)
 * where `R_c` (from `rot`) is the child→parent rotation.
 *
 * Link-ratio rule: parent.unitM / child.unitM ≤ 1e6. The per-link double error of a
 * child origin is about ε64·|offset|·ratio child units; with |offset| ≲ 10 parent
 * units and ratio ≤ 1e6 that is ≲ 1e-9 child units, far below a pixel even when the
 * child fills a 4K screen. Larger gaps get a `renderer: 'frame'` node that draws nothing.
 */
import { IDENTITY_QUAT, mat3FromQuat, mat3MulVec, type Mat3, type Quat, type Vec3 } from './math'

export type NodeId = string

/** How a node is drawn. `frame` never draws; `sky` is drawn at infinity, before all slices. */
export type Renderer = 'mesh' | 'tiles' | 'instanced' | 'points' | 'impostor' | 'procedural' | 'sky' | 'frame'

export interface Label {
  zh: string
  en: string
}

export interface LodSpec {
  /** Below this projected radius (px) a node merges into its parent's look (luminous nodes become a point sprite). Default 1.5 px. */
  pointBelowPx: number
  /** Below this projected radius (px) a node is drawn as an impostor / lowest LOD. Default 48 px. */
  impostorBelowPx: number
}

/** Authoring form of a node (what `spike-graph.ts` writes). */
export interface ScaleNodeSpec {
  id: NodeId
  parent: NodeId | null
  /** Frame unit in metres. Vertex coordinates of this node's meshes are in these units. A power of ten near radiusM. */
  unitM: number
  /** Bounding radius in metres (sourced). */
  radiusM: number
  /** The size people are told (diameter, height, width…) in metres; defaults to 2·radiusM. */
  sizeM?: number
  /** Origin of this frame in PARENT units. Default [0,0,0]. */
  offset?: Vec3
  /** Orientation of this frame relative to the parent (child→parent), quaternion [x,y,z,w]. Default identity. */
  rot?: Quat
  /**
   * s-range (log10 metres from camera to focus) in which the node may be drawn.
   * Default [log10 r − 4, log10 r + 3.5]: at the upper edge the node is < 1.5 px at 4K/40°,
   * so leaving the band is never visible (the size rule has already merged it).
   */
  band?: [number, number]
  /** Next node on the zoom axis (the Powers-of-Ten pivot). */
  axisChild?: NodeId
  /** Where the camera centres when settled at this level, in this node's units. Default: origin. */
  focusPoint?: Vec3
  /**
   * s-window over which the focus pans from the axis child's focus to this node's focusPoint
   * (a lateral pan of the look-at point, never an opacity weight). 'none' = never pan to this node:
   * the focus stays wherever the levels below put it. Default: derived from the pan distance.
   */
  focusWindow?: [number, number] | 'none'
  renderer: Renderer
  /** Stars and other light sources stay visible as points however small they get. */
  luminous?: boolean
  /**
   * A star cloud that is drawn at infinity (directions only, before all slices) while its
   * nearest content is farther than SKY_DEPTH_U: parallax there is ≤ 0.1 px at 4K, so the
   * switch to 3D draws of the same points cannot be seen. This IS the night sky.
   */
  farSky?: boolean
  /**
   * A sphere (centre in node units, radius in metres) that holds none of this node's
   * drawn content — e.g. the galaxy's star points leave out the solar neighbourhood,
   * whose own node supplies the local stars. Lets the precision rule judge clouds by
   * their nearest real content instead of their bounding sphere.
   */
  hole?: { centre: Vec3; radiusM: number }
  /**
   * For large point clouds: the content is pre-split into a fixed grid of chunks inside the
   * box |x|,|y|,|z| ≤ half (node units), each chunk with its own origin at its cell centre,
   * so vertex coordinates stay small near the camera (same idea as tiles).
   */
  chunks?: { half: Vec3; grid: [number, number, number] }
  /** `tiles` nodes: the tiles lie on a sphere of this radius (m) tangent to the node's z = 0 plane at its origin. */
  tileSphereM?: number
  /**
   * Tighter content box (node units, node axes) than the bounding sphere, e.g. a skin
   * layer is a thin slab. Used to judge how near the eye the real content is.
   */
  bounds?: { min: Vec3; max: Vec3 }
  lod?: Partial<LodSpec>
  sources: string[]
  label: Label
  /** e.g. "示意 / schematic" flags. */
  note?: Label
}

/** Resolved node: every default filled in, rotation pre-converted to a matrix. */
export interface ScaleNode extends Required<Omit<ScaleNodeSpec, 'axisChild' | 'note' | 'luminous' | 'farSky' | 'lod' | 'focusWindow' | 'hole' | 'chunks' | 'bounds' | 'tileSphereM'>> {
  farSky: boolean
  tileSphereM?: number
  axisChild?: NodeId
  note?: Label
  luminous: boolean
  hole?: { centre: Vec3; radiusM: number }
  chunks?: { half: Vec3; grid: [number, number, number] }
  bounds?: { min: Vec3; max: Vec3 }
  lod: LodSpec
  /** null = 'none' (never pan to this node). */
  focusWindow: [number, number] | null
  /** child→parent rotation matrix from `rot`. */
  rotM: Mat3
  /** 0 for the root. */
  depth: number
  children: NodeId[]
}

export interface ScaleGraph {
  nodes: ReadonlyMap<NodeId, ScaleNode>
  root: NodeId
  /** The zoom axis, root first, following `axisChild` links to the leaf. */
  axis: readonly NodeId[]
  axisIndex: ReadonlyMap<NodeId, number>
}

export const MAX_LINK_RATIO = 1e6
export const DEFAULT_LOD: Readonly<LodSpec> = { pointBelowPx: 1.5, impostorBelowPx: 48 }

/** Look a node up or throw (ids come from static data, so a miss is a programming error). */
export function getNode(graph: ScaleGraph, id: NodeId): ScaleNode {
  const node = graph.nodes.get(id)
  if (!node) throw new Error(`scale-graph: unknown node '${id}'`)
  return node
}

/**
 * Resolve specs into a graph. Throws on structural errors (duplicate id, missing parent,
 * zero or several roots, cycles, broken axis chain). Rule violations that are not
 * structural (ratios, sizes, windows) are reported by `validateScaleGraph`.
 */
export function buildScaleGraph(specs: readonly ScaleNodeSpec[]): ScaleGraph {
  const nodes = new Map<NodeId, ScaleNode>()
  for (const spec of specs) {
    if (nodes.has(spec.id)) throw new Error(`scale-graph: duplicate id '${spec.id}'`)
    const logR = Math.log10(spec.radiusM)
    const rot = spec.rot ?? ([...IDENTITY_QUAT] as Quat)
    nodes.set(spec.id, {
      id: spec.id,
      parent: spec.parent,
      unitM: spec.unitM,
      radiusM: spec.radiusM,
      sizeM: spec.sizeM ?? 2 * spec.radiusM,
      offset: spec.offset ?? [0, 0, 0],
      rot,
      rotM: mat3FromQuat(rot),
      band: spec.band ?? [logR - 4, logR + 3.5],
      axisChild: spec.axisChild,
      focusPoint: spec.focusPoint ?? [0, 0, 0],
      focusWindow: spec.focusWindow === 'none' ? null : spec.focusWindow ?? null,
      renderer: spec.renderer,
      luminous: spec.luminous ?? false,
      farSky: spec.farSky ?? false,
      hole: spec.hole,
      chunks: spec.chunks,
      bounds: spec.bounds,
      tileSphereM: spec.tileSphereM,
      lod: { ...DEFAULT_LOD, ...spec.lod },
      sources: spec.sources,
      label: spec.label,
      note: spec.note,
      depth: 0,
      children: [],
    })
  }
  const roots = [...nodes.values()].filter((n) => n.parent === null)
  if (roots.length !== 1) throw new Error(`scale-graph: expected exactly one root, found ${roots.length}`)
  for (const node of nodes.values()) {
    if (node.parent === null) continue
    const parent = nodes.get(node.parent)
    if (!parent) throw new Error(`scale-graph: '${node.id}' has missing parent '${node.parent}'`)
    parent.children.push(node.id)
  }
  // Depths by BFS from the root; any node not reached sits on a cycle.
  const root = roots[0].id
  const queue = [root]
  let seen = 0
  while (queue.length) {
    const id = queue.shift()!
    seen++
    const node = nodes.get(id)!
    for (const c of node.children) {
      nodes.get(c)!.depth = node.depth + 1
      queue.push(c)
    }
  }
  if (seen !== nodes.size) throw new Error('scale-graph: cycle or detached subtree')
  // Axis: follow axisChild from the root.
  const axis: NodeId[] = [root]
  for (let cur = nodes.get(root)!; cur.axisChild; ) {
    const next = nodes.get(cur.axisChild)
    if (!next || next.parent !== cur.id) throw new Error(`scale-graph: axisChild of '${cur.id}' must be one of its children`)
    axis.push(next.id)
    cur = next
  }
  // Default focus windows for axis nodes that did not set one (and did not say 'none').
  for (let i = 0; i < axis.length - 1; i++) {
    const spec = specs.find((s) => s.id === axis[i])!
    if (spec.focusWindow !== undefined) continue
    const parent = nodes.get(axis[i])!
    const child = nodes.get(axis[i + 1])!
    // Distance (metres) between the parent's focus point and the child's focus point.
    const cf = mat3MulVec(child.rotM, child.focusPoint)
    const r = child.unitM / parent.unitM
    const d = Math.hypot(
      (child.offset[0] + cf[0] * r - parent.focusPoint[0]) * parent.unitM,
      (child.offset[1] + cf[1] * r - parent.focusPoint[1]) * parent.unitM,
      (child.offset[2] + cf[2] * r - parent.focusPoint[2]) * parent.unitM,
    )
    // Pan only if the parent's focus is far enough to matter (> 1% of the parent radius).
    parent.focusWindow = d > parent.radiusM * 0.01 ? [Math.log10(d) + 0.5, Math.log10(d) + 1.5] : null
  }
  return { nodes, root, axis, axisIndex: new Map(axis.map((id, i) => [id, i])) }
}

/**
 * Rule checks. Returns human-readable problems (empty = OK):
 * - unitM, radiusM finite and > 0; radius/unit within [1e-3, 1e3] so vertex coordinates stay O(1);
 * - link ratio parent.unitM / child.unitM ≤ 1e6 (and child not more than 1e3× its parent's unit);
 * - band lo < hi;
 * - focus windows on the axis ascend from leaf to root and do not overlap;
 * - every node has zh/en labels and at least one source key.
 */
export function validateScaleGraph(graph: ScaleGraph, maxLinkRatio = MAX_LINK_RATIO): string[] {
  const problems: string[] = []
  for (const n of graph.nodes.values()) {
    if (!(n.unitM > 0 && Number.isFinite(n.unitM))) problems.push(`${n.id}: bad unitM`)
    if (!(n.radiusM > 0 && Number.isFinite(n.radiusM))) problems.push(`${n.id}: bad radiusM`)
    const k = n.radiusM / n.unitM
    if (k < 1e-3 || k > 1e3) problems.push(`${n.id}: radius/unit = ${k} outside [1e-3, 1e3]`)
    if (!(n.band[0] < n.band[1])) problems.push(`${n.id}: band ${n.band} is empty`)
    if (!n.label.zh || !n.label.en) problems.push(`${n.id}: missing label`)
    if (!n.sources.length) problems.push(`${n.id}: no sources`)
    if (n.offset.some((v) => !Number.isFinite(v))) problems.push(`${n.id}: non-finite offset`)
    if (n.parent !== null) {
      const p = getNode(graph, n.parent)
      const ratio = p.unitM / n.unitM
      if (ratio > maxLinkRatio) problems.push(`${n.id}: link ratio ${p.id}/${n.id} = ${ratio.toExponential(2)} > ${maxLinkRatio}`)
      if (ratio < 1e-3) problems.push(`${n.id}: unit is more than 1e3× its parent's`)
    }
  }
  // Focus windows: walking from the leaf up, each window must start at or after the previous one ends.
  let prevHi = -Infinity
  for (let i = graph.axis.length - 1; i >= 0; i--) {
    const w = getNode(graph, graph.axis[i]).focusWindow
    if (!w) continue
    if (!(w[0] < w[1])) problems.push(`${graph.axis[i]}: empty focus window`)
    if (w[0] < prevHi) problems.push(`${graph.axis[i]}: focus window ${w} overlaps the one below (ends ${prevHi})`)
    prevHi = w[1]
  }
  return problems
}

/** `id`, its parent, …, the root. */
export function ancestors(graph: ScaleGraph, id: NodeId): NodeId[] {
  const out: NodeId[] = []
  for (let cur: NodeId | null = id; cur !== null; cur = getNode(graph, cur).parent) out.push(cur)
  return out
}

/** True if `a` is `b` or one of b's ancestors. */
export function isAncestorOrSelf(graph: ScaleGraph, a: NodeId, b: NodeId): boolean {
  for (let cur: NodeId | null = b; cur !== null; cur = getNode(graph, cur).parent) if (cur === a) return true
  return false
}

/** Lowest common ancestor (deepest node that is an ancestor-or-self of both). */
export function lowestCommonAncestor(graph: ScaleGraph, a: NodeId, b: NodeId): NodeId {
  let x = getNode(graph, a)
  let y = getNode(graph, b)
  while (x.depth > y.depth) x = getNode(graph, x.parent!)
  while (y.depth > x.depth) y = getNode(graph, y.parent!)
  while (x.id !== y.id) {
    x = getNode(graph, x.parent!)
    y = getNode(graph, y.parent!)
  }
  return x.id
}

/** Every node of the subtree rooted at `id` (pre-order, `id` first). */
export function descendants(graph: ScaleGraph, id: NodeId): NodeId[] {
  const out: NodeId[] = []
  const stack = [id]
  while (stack.length) {
    const cur = stack.pop()!
    out.push(cur)
    stack.push(...getNode(graph, cur).children)
  }
  return out
}
