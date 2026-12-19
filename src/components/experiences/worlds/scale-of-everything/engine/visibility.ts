/**
 * Which nodes to draw at the current camera, and how.
 *
 * 1. Band: a node is a candidate while s ∈ node.band (s-ranges are authored per node).
 * 2. Projected size px = f·r/√(d² − r²) with f = H / (2·tan(fovY/2)) (sphere silhouette).
 *    < lod.pointBelowPx (1.5 px): merges into the parent's look (luminous nodes stay a point sprite);
 *    < lod.impostorBelowPx (48 px): impostor / lowest LOD; otherwise full mesh/LOD.
 *    This is the ONLY size-driven switch; there are no opacity crossfades keyed to s.
 * 3. Precision invariant for geometry drawn in node units (full meshes, tiles, clouds):
 *      kEff = kRadius / max(zNear, NEAR_FLOOR_U) ≤ K_MAX
 *    where kRadius = radiusM / U and zNear is the distance (in U) from the eye to the
 *    nearest drawn content (bounding-sphere near side, or a declared hole's wall).
 *    Why: a float32 vertex transform k·v + t carries an absolute error ≈ c·ε32·(k|v| + |t|)
 *    (ε32 = 2^-24, c ≈ 2–3 roundings), so the screen error at view distance z is
 *    ≈ c·ε32·(kRadius + |t|)/z · f px, f = focal length in px. Nothing nearer than
 *    NEAR_FLOOR_U is drawn (it is the near clip of the nearest slice), so judging at
 *    max(zNear, NEAR_FLOOR_U) bounds the error of every drawn vertex.
 *    Holes and content boxes keep zNear honest (the hand mesh has the skin patch cut out,
 *    the Earth sphere the ground patch, …). A node that still breaks the invariant is
 *    DRAWN anyway and listed in `overLimit` (dbg:k tints it red): the k limit is a
 *    precision budget, never a reason to remove visible surface (that would pop).
 * 4. `tiles` nodes (a ground patch) are split into a quadtree of sub-frames, each with its
 *    own origin, until every visible tile meets the invariant.
 * 5. `farSky` star clouds whose nearest point is farther than SKY_DEPTH_U are drawn at
 *    infinity (rotation-only matrix, before all slices): that is the night sky. The switch
 *    to 3D draws of the same points happens where parallax is ≤ ~0.1 px at 4K.
 */
import { add3, length3, mat3MulVec, mat3TMulVec, scale3, type Vec3 } from './math'
import { nodeTransform, subFrameTransform, relativePlacement, type NodeTransform, type View } from './relative'
import type { NodeId, ScaleGraph, ScaleNode } from './scale-graph'

export interface Viewport {
  /** Drawing-buffer size in device pixels. */
  width: number
  height: number
  /** Vertical field of view in radians. */
  fovY: number
}

/**
 * Largest effective k for geometry drawn in node units.
 * Measured with the float32 replay (precision.test.ts, Earth sphere with probes through the
 * focus, 3840×2160, fov 40°): worst error ≈ 4.4e-4 px per unit of k —
 * k 250 → 0.14 px, 500 → 0.20 px, 1000 → 0.44 px (fails the 0.25 px bar), 4000 → 1.8 px.
 * The design note's 1e3 is therefore lowered to 300 (≈0.15 px, 1.7× margin at 4K).
 */
export const K_MAX = 300

/**
 * Nearest drawn depth, in U (= the near clip of the nearest slice). Content nearer than 5%
 * of the focus distance is clipped: it would be ≥ 20× magnified and, in the inward zoom,
 * belongs to the blurred upper layer of the focus sink anyway.
 */
export const NEAR_FLOOR_U = 0.05

/**
 * A farSky cloud is drawn at infinity while its nearest point is farther than this (in U).
 * The eye is within ~U of the cloud's sky origin (the Sun) whenever a far cloud is in view,
 * so the parallax error is ≤ 1/SKY_DEPTH_U rad: 3.3e-5 rad = 0.1 px at 4K (fov 40°).
 */
export const SKY_DEPTH_U = 3e4

export type Representation = 'full' | 'impostor' | 'point' | 'tile' | 'chunk' | 'sky'

export interface TileRef {
  level: number
  ix: number
  iy: number
  /** Tile origin in node units (on the node's z = 0 plane). */
  centre: Vec3
  /** Half side length in node units. */
  half: number
}

export interface ChunkRef {
  /** Octree level below the base grid (0 = base cell). */
  level: number
  ix: number
  iy: number
  iz: number
  /** Chunk origin (cell centre) in node units. */
  centre: Vec3
  /** Cell half extents in node units. */
  half: Vec3
}

export interface DrawItem {
  /** Unique per draw: the node id, or `id#level/ix/iy` for a tile. */
  key: string
  id: NodeId
  rep: Representation
  transform: NodeTransform
  /** Projected radius in px (Infinity if the eye is inside the bounding sphere). */
  px: number
  /** Effective k (see header). */
  kEff: number
  tile?: TileRef
  chunk?: ChunkRef
  /** Drawn because a debug control forced it (its hole is not honoured: the bigmesh control). */
  forced?: boolean
}

export interface VisibilityOptions {
  kMax?: number
  /** Draw these nodes as 'full' even if they break the invariant (the `bigmesh` control). */
  force?: readonly NodeId[]
  /** Keep a node resident (loaded) this many decades outside its band. Default 1. */
  preload?: number
  /** Quadtree depth limit for tiles. Default 24. */
  maxTileDepth?: number
  /** Cull bounding spheres outside the view cone. Default true. */
  frustumCull?: boolean
}

export interface Visibility {
  draws: DrawItem[]
  /** Drawn items that break the invariant (dbg:k overlay; drawn anyway). */
  overLimit: { id: NodeId; kEff: number }[]
  /** Candidates below 1.5 px that merged into their parent's look. */
  merged: NodeId[]
  /** In-band candidates outside the view cone. */
  culled: NodeId[]
  /** Nodes whose band ± preload contains s (load these). */
  resident: NodeId[]
}

/** Focal length in px: H / (2·tan(fovY/2)). */
export function focalLengthPx(vp: Viewport): number {
  return vp.height / (2 * Math.tan(vp.fovY / 2))
}

/** Silhouette radius in px of a sphere of radius r at distance d (Infinity when d ≤ r). */
export function projectedRadiusPx(radiusU: number, dist: number, vp: Viewport): number {
  if (dist <= radiusU) return Infinity
  return (focalLengthPx(vp) * radiusU) / Math.sqrt(dist * dist - radiusU * radiusU)
}

/** kEff = kRadius / max(zNear, NEAR_FLOOR_U). */
export function effectiveK(kRadius: number, zNear: number): number {
  return kRadius / Math.max(zNear, NEAR_FLOOR_U)
}

/** Sphere vs view cone (the cone circumscribing the frustum). */
export function inViewCone(t: Readonly<Vec3>, radiusU: number, vp: Viewport): boolean {
  const d = length3(t)
  if (d <= radiusU) return true
  const tanY = Math.tan(vp.fovY / 2)
  const half = Math.atan(tanY * Math.hypot(1, vp.width / vp.height))
  const centreAngle = Math.acos(Math.max(-1, Math.min(1, -t[2] / d)))
  return centreAngle - Math.asin(radiusU / d) <= half
}

/** Representation by projected size (no s-banded fading). */
export function chooseRepresentation(node: ScaleNode, px: number): Representation | 'merged' | 'none' {
  if (node.renderer === 'frame') return 'none'
  if (node.renderer === 'sky') return 'sky'
  if (px < node.lod.pointBelowPx) return node.luminous ? 'point' : 'merged'
  if (px < node.lod.impostorBelowPx) return 'impostor'
  return 'full'
}

/**
 * Distance (U) from the eye to the nearest drawn content of a node: the bounding sphere's
 * near side, or — if the eye is inside the node's `hole` — the hole's wall.
 */
export function nearestContentU(graph: ScaleGraph, view: View, node: ScaleNode, tr: NodeTransform): number {
  let z = tr.dist - tr.radiusU
  if (node.bounds) z = Math.max(z, boundsDistanceU(node, tr))
  if (node.hole) {
    const c = add3(tr.t, scale3(mat3MulVec(tr.R, node.hole.centre), tr.scale))
    const clear = node.hole.radiusM / view.U - length3(c)
    z = Math.max(z, clear)
  }
  return z
}

/** Distance (U) from the eye to the node's content box (0 when the eye is inside it). */
export function boundsDistanceU(node: ScaleNode, tr: NodeTransform): number {
  if (!node.bounds) return 0
  // Eye in node units: v = Rᵀ·(0 − t)/scale.
  const e = mat3TMulVec(tr.R, [-tr.t[0], -tr.t[1], -tr.t[2]])
  const { min, max } = node.bounds
  let d2 = 0
  for (let i = 0; i < 3; i++) {
    const v = e[i] / tr.scale
    const d = v < min[i] ? min[i] - v : v > max[i] ? v - max[i] : 0
    d2 += d * d
  }
  return Math.sqrt(d2) * tr.scale
}

function tileKey(id: NodeId, level: number, ix: number, iy: number) {
  return `${id}#${level}/${ix}/${iy}`
}

/** Height (≤ 0) of a sphere of radius R tangent at the origin, at squared distance d2 from the axis (no cancellation). */
export function sphereDrop(R: number, d2: number): number {
  return -d2 / (R + Math.sqrt(Math.max(0, R * R - d2)))
}

/**
 * Quadtree tiles of a `tiles` node: the square |x|,|y| ≤ R/√2 (node units) on its z = 0
 * plane, R = radiusM / unitM. A tile is split while it is visible and kEff > kMax.
 */
export function selectTiles(node: ScaleNode, base: NodeTransform, vp: Viewport, kMax = K_MAX, maxDepth = 24): { items: DrawItem[]; overLimit: number } {
  const items: DrawItem[] = []
  let overLimit = 0
  const h0 = node.radiusM / node.unitM / Math.SQRT2
  const Rn = node.tileSphereM ? node.tileSphereM / node.unitM : 0
  const visit = (level: number, ix: number, iy: number) => {
    const half = h0 / 2 ** level
    const cx = -h0 + (2 * ix + 1) * half
    const cy = -h0 + (2 * iy + 1) * half
    // On a sphere: the tile origin sits on the surface; the bounding radius covers the sag.
    const cz = Rn ? sphereDrop(Rn, cx * cx + cy * cy) : 0
    const sag = Rn ? (2 * Math.hypot(cx, cy) * half + 2 * half * half) / (2 * Rn) : 0
    const tr = subFrameTransform(base, [cx, cy, cz], Math.hypot(half * Math.SQRT2, sag) * base.scale)
    if (!inViewCone(tr.t, tr.radiusU, vp)) return
    const kEff = effectiveK(tr.radiusU, tr.dist - tr.radiusU)
    if (kEff > kMax) {
      if (level < maxDepth) {
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) visit(level + 1, ix * 2 + dx, iy * 2 + dy)
        return
      }
      overLimit++ // still drawn: never punch a hole
    }
    items.push({
      key: tileKey(node.id, level, ix, iy),
      id: node.id,
      rep: 'tile',
      transform: tr,
      px: projectedRadiusPx(tr.radiusU, tr.dist, vp),
      kEff,
      tile: { level, ix, iy, centre: [cx, cy, cz], half },
    })
  }
  visit(0, 0, 0)
  return { items, overLimit }
}

/**
 * Octree chunks of a point cloud (`node.chunks`): a base grid of cells, each refined into
 * 8 children while it is visible and still breaks the invariant. The content is meant to be
 * bucketed once into a static octree (every cell holds all points inside it, Potree-style),
 * so drawing a parent cell or its 8 children shows exactly the same points — refinement
 * never pops. Each drawn cell has its own origin at its centre. Cells wholly inside the
 * node's hole are skipped; cells still over the limit at `maxDepth` are reported.
 */
export function selectChunks(node: ScaleNode, base: NodeTransform, view: View, vp: Viewport, kMax = K_MAX, maxDepth = 16): { items: DrawItem[]; overLimit: number } {
  const items: DrawItem[] = []
  let overLimit = 0
  const spec = node.chunks!
  const [nx, ny, nz] = spec.grid
  const holeC = node.hole ? add3(base.t, scale3(mat3MulVec(base.R, node.hole.centre), base.scale)) : null
  const holeR = node.hole ? node.hole.radiusM / view.U : 0
  const holeClear = holeC ? holeR - length3(holeC) : -Infinity
  const visit = (level: number, ix: number, iy: number, iz: number) => {
    const n = 2 ** level
    const half: Vec3 = [spec.half[0] / (nx * n), spec.half[1] / (ny * n), spec.half[2] / (nz * n)]
    const centre: Vec3 = [
      -spec.half[0] + (2 * ix + 1) * half[0],
      -spec.half[1] + (2 * iy + 1) * half[1],
      -spec.half[2] + (2 * iz + 1) * half[2],
    ]
    const tr = subFrameTransform(base, centre, Math.hypot(half[0], half[1], half[2]) * base.scale)
    if (!inViewCone(tr.t, tr.radiusU, vp)) return
    let zNear = tr.dist - tr.radiusU
    if (holeC) {
      const dHole = length3([tr.t[0] - holeC[0], tr.t[1] - holeC[1], tr.t[2] - holeC[2]])
      if (dHole + tr.radiusU <= holeR) return // wholly inside the hole: no content
      zNear = Math.max(zNear, holeClear)
    }
    const kEff = effectiveK(tr.radiusU, zNear)
    if (kEff > kMax) {
      if (level < maxDepth) {
        for (let c = 0; c < 8; c++) visit(level + 1, ix * 2 + (c & 1), iy * 2 + ((c >> 1) & 1), iz * 2 + ((c >> 2) & 1))
        return
      }
      overLimit++ // still drawn
    }
    items.push({
      key: `${node.id}@${level}/${ix}/${iy}/${iz}`,
      id: node.id,
      rep: 'chunk',
      transform: tr,
      px: projectedRadiusPx(tr.radiusU, tr.dist, vp),
      kEff,
      chunk: { level, ix, iy, iz, centre, half },
    })
  }
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) visit(0, ix, iy, iz)
  return { items, overLimit }
}

/** Pick and classify everything to draw for one view. Visits every node (the graph is small). */
export function selectVisible(graph: ScaleGraph, view: View, vp: Viewport, opts: VisibilityOptions = {}): Visibility {
  const kMax = opts.kMax ?? K_MAX
  const preload = opts.preload ?? 1
  const cull = opts.frustumCull ?? true
  const force = new Set(opts.force ?? [])
  const out: Visibility = { draws: [], overLimit: [], merged: [], culled: [], resident: [] }
  const s = view.s
  for (const node of graph.nodes.values()) {
    const [lo, hi] = node.band
    if (s >= lo - preload && s <= hi + preload) out.resident.push(node.id)
    if (node.renderer === 'frame') continue
    if (!(s >= lo && s <= hi) && !force.has(node.id)) continue
    const tr = nodeTransform(graph, view, node.id)
    if (node.renderer === 'sky' || (node.farSky && !force.has(node.id) && nearestContentU(graph, view, node, tr) > SKY_DEPTH_U)) {
      out.draws.push({ key: node.id, id: node.id, rep: 'sky', transform: tr, px: Infinity, kEff: 0 })
      continue
    }
    if (cull && !inViewCone(tr.t, tr.radiusU, vp)) {
      out.culled.push(node.id)
      continue
    }
    const px = projectedRadiusPx(tr.radiusU, tr.dist, vp)
    const rep = force.has(node.id) ? 'full' : chooseRepresentation(node, px)
    if (rep === 'none') continue
    if (rep === 'merged') {
      out.merged.push(node.id)
      continue
    }
    const forced = force.has(node.id) || undefined
    if (rep !== 'full') {
      out.draws.push({ key: node.id, id: node.id, rep, transform: tr, px, kEff: 0, forced })
      continue
    }
    if (node.renderer === 'tiles' && !force.has(node.id)) {
      const tiles = selectTiles(node, tr, vp, kMax, opts.maxTileDepth ?? 24)
      out.draws.push(...tiles.items)
      if (tiles.overLimit) out.overLimit.push({ id: node.id, kEff: Infinity })
      continue
    }
    if (node.chunks && !force.has(node.id)) {
      const chunks = selectChunks(node, tr, view, vp, kMax)
      out.draws.push(...chunks.items)
      if (chunks.overLimit) out.overLimit.push({ id: node.id, kEff: Infinity })
      continue
    }
    // A forced draw shows its whole geometry (the bigmesh control ignores the hole too).
    const kEff = effectiveK(tr.radiusU, forced ? Math.max(0, tr.dist - tr.radiusU) : nearestContentU(graph, view, node, tr))
    if (kEff > kMax) out.overLimit.push({ id: node.id, kEff })
    out.draws.push({ key: node.id, id: node.id, rep: 'full', transform: tr, px, kEff, forced })
  }
  return out
}

/** Position (metres, anchor axes) of node `id`'s origin — convenience for HUD/probes. */
export function nodeOriginInAnchor(graph: ScaleGraph, view: View, id: NodeId): Vec3 {
  return relativePlacement(graph, view.anchor, id).posM
}

/** Signed distance (U) of a node's origin from the focal plane (depth 1): > 0 = behind the focus. */
export function focalOffset(tr: NodeTransform): number {
  return tr.depth - 1
}
