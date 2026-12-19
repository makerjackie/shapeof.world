/**
 * Point clouds: the cosmic web, the Milky Way, Andromeda and the solar neighbourhood. All
 * procedural and deterministic (示意 / schematic), generated once.
 *
 * The night sky is the Milky Way and neighbourhood clouds themselves: while a cloud's nearest
 * point is far (visibility.ts SKY_DEPTH_U) it is drawn at infinity from the unit directions
 * of its points as seen from the Sun (the cloud's hole centre), and in 3D afterwards. Same
 * points, same colours, same sprite sizes: the switch moves nothing by more than ~0.1 px.
 *
 * Large clouds (`node.chunks`) are bucketed Potree-style: one master list of positions in
 * doubles (node units); a drawn octree cell gets exactly the master points inside it,
 * re-based to the cell centre in doubles before the float32 upload. Drawing a cell or its
 * eight children shows the same points, so refinement never pops.
 */
import { BufferAttribute, BufferGeometry, Points } from 'three'
import type { FrameDraw } from '../engine/frame'
import type { Vec3 } from '../engine/math'
import { rng } from '../engine/probes'
import { getNode, type ScaleNode } from '../engine/scale-graph'
import { pointMaterial } from './shaders'
import type { FrameContext, VisualContext, VisualFactory, VisualInstance } from './visual-types'
import { DIM_FULL_U, DIMMED, luminousGain } from './weights'

export interface Cloud {
  /** xyz in node units (doubles). */
  pos: Float64Array
  /** Linear rgb, brightness folded in. */
  col: Float32Array
  /** Sprite diameter in CSS px. */
  size: Float32Array
  count: number
}

function makeCloud(n: number): Cloud {
  return { pos: new Float64Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), count: 0 }
}

function push(c: Cloud, x: number, y: number, z: number, r: number, g: number, b: number, size: number) {
  const i = c.count++
  c.pos[i * 3] = x
  c.pos[i * 3 + 1] = y
  c.pos[i * 3 + 2] = z
  c.col[i * 3] = r
  c.col[i * 3 + 1] = g
  c.col[i * 3 + 2] = b
  c.size[i] = size
}

function gauss(r: () => number): number {
  let u = 0
  while (u === 0) u = r()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

function insideHole(node: ScaleNode, x: number, y: number, z: number): boolean {
  if (!node.hole) return false
  const R = node.hole.radiusM / node.unitM
  const c = node.hole.centre
  return (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 < R * R * 1.0001
}

function insideChunkBox(node: ScaleNode, x: number, y: number, z: number): boolean {
  if (!node.chunks) return true
  const h = node.chunks.half
  return Math.abs(x) < h[0] && Math.abs(y) < h[1] && Math.abs(z) < h[2]
}

// ---- Generators (node units) ----

/** Milky Way, unit 1e20 m: bar + four logarithmic arms + inter-arm disk. Sun at (−2.52, 0, 0.006). */
function milkyWay(node: ScaleNode): Cloud {
  const N = 200_000
  const c = makeCloud(N)
  const r = rng(20201)
  const pitch = (12.5 * Math.PI) / 180
  const barAngle = (27 * Math.PI) / 180
  let guard = 0
  while (c.count < N && guard++ < N * 4) {
    const kind = r()
    let x: number
    let y: number
    let z: number
    let col: [number, number, number]
    let size = 1.5
    if (kind < 0.14) {
      // Bar / bulge: elongated Gaussian.
      const a = gauss(r) * 0.42
      const b = gauss(r) * 0.16
      x = a * Math.cos(barAngle) - b * Math.sin(barAngle)
      y = a * Math.sin(barAngle) + b * Math.cos(barAngle)
      z = gauss(r) * 0.12
      col = [1.0, 0.78, 0.5]
      size = 1.7
    } else {
      // Exponential disk (scale length 0.85 units ≈ 2.6 kpc), cut at 4.8 units.
      let rad = -0.85 * Math.log(1 - r() * 0.997)
      if (rad > 4.8) rad = 4.8 * r()
      if (rad < 0.35) rad = 0.35 + r() * 0.3
      let theta: number
      if (kind < 0.72) {
        const arm = Math.floor(r() * 4)
        theta = (arm * Math.PI) / 2 + Math.log(rad / 0.6) / Math.tan(pitch) + gauss(r) * 0.22
        col = [0.72, 0.82, 1.0]
      } else {
        theta = r() * Math.PI * 2
        col = [1.0, 0.9, 0.78]
      }
      x = rad * Math.cos(theta)
      y = rad * Math.sin(theta)
      z = gauss(r) * 0.03 * (1 + rad * 0.15)
    }
    if (!insideChunkBox(node, x, y, z) || insideHole(node, x, y, z)) continue
    const k = 0.05 + r() * 0.1
    push(c, x, y, z, col[0] * k, col[1] * k, col[2] * k, size)
  }
  return c
}

/** Andromeda (unit 1e20 m, radius 7.2 units): two-armed disk, inclined 77°. */
function andromeda(): Cloud {
  const N = 40_000
  const c = makeCloud(N)
  const r = rng(31)
  const inc = (77 * Math.PI) / 180
  const pa = (38 * Math.PI) / 180
  for (let i = 0; i < N; i++) {
    const bulge = r() < 0.22
    let x: number
    let y: number
    let z: number
    if (bulge) {
      x = gauss(r) * 0.5
      y = gauss(r) * 0.5
      z = gauss(r) * 0.35
    } else {
      const rad = Math.min(7, -1.6 * Math.log(1 - r() * 0.99))
      const th = (Math.floor(r() * 2) * Math.PI) + Math.log((rad + 0.3) / 0.8) / Math.tan(0.3) + gauss(r) * 0.35
      x = rad * Math.cos(th)
      y = rad * Math.sin(th)
      z = gauss(r) * 0.08
    }
    // Incline about x, then rotate by the position angle about z.
    const y1 = y * Math.cos(inc) - z * Math.sin(inc)
    const z1 = y * Math.sin(inc) + z * Math.cos(inc)
    const x2 = x * Math.cos(pa) - y1 * Math.sin(pa)
    const y2 = x * Math.sin(pa) + y1 * Math.cos(pa)
    const k = 0.05 + r() * 0.08
    const col: [number, number, number] = bulge ? [1, 0.8, 0.55] : [0.8, 0.86, 1]
    push(c, x2, y2, z1, col[0] * k, col[1] * k, col[2] * k, 1.6)
  }
  return c
}

/** Cosmic web (unit 1e26 m, ball of radius 4.4 with a 0.1 hole): filaments between random nodes. */
function cosmicWeb(node: ScaleNode): Cloud {
  const N = 160_000
  const c = makeCloud(N)
  const r = rng(7741)
  const R = 4.4
  const nodes: Vec3[] = []
  while (nodes.length < 1400) {
    const p: Vec3 = [(r() * 2 - 1) * R, (r() * 2 - 1) * R, (r() * 2 - 1) * R]
    if (Math.hypot(p[0], p[1], p[2]) < R) nodes.push(p)
  }
  const edges: [number, number][] = []
  for (let i = 0; i < nodes.length; i++) {
    const d = nodes.map((q, j) => ({ j, d: (q[0] - nodes[i][0]) ** 2 + (q[1] - nodes[i][1]) ** 2 + (q[2] - nodes[i][2]) ** 2 }))
    d.sort((a, b) => a.d - b.d)
    for (let k = 1; k <= 3; k++) if (d[k].j > i) edges.push([i, d[k].j])
  }
  let guard = 0
  while (c.count < N && guard++ < N * 4) {
    const t = r()
    let p: Vec3
    if (t < 0.62) {
      const [a, b] = edges[Math.floor(r() * edges.length)]
      const u = r()
      const A = nodes[a]
      const B = nodes[b]
      const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2])
      const s = len * 0.035
      p = [A[0] + (B[0] - A[0]) * u + gauss(r) * s, A[1] + (B[1] - A[1]) * u + gauss(r) * s, A[2] + (B[2] - A[2]) * u + gauss(r) * s]
    } else if (t < 0.88) {
      const A = nodes[Math.floor(r() * nodes.length)]
      const s = 0.03 + r() * 0.03
      p = [A[0] + gauss(r) * s, A[1] + gauss(r) * s, A[2] + gauss(r) * s]
    } else {
      p = [(r() * 2 - 1) * R, (r() * 2 - 1) * R, (r() * 2 - 1) * R]
    }
    if (Math.hypot(p[0], p[1], p[2]) > R || insideHole(node, p[0], p[1], p[2]) || !insideChunkBox(node, p[0], p[1], p[2])) continue
    const k = 0.06 + r() * 0.1
    push(c, p[0], p[1], p[2], 0.95 * k, 0.88 * k, 1.0 * k, 1.5)
  }
  return c
}

/** Solar neighbourhood (unit 1e17 m): 300 stars between the hole (0.4) and 1 unit. */
function neighbourhood(node: ScaleNode): Cloud {
  const N = 300
  const c = makeCloud(N)
  const r = rng(4242)
  while (c.count < N) {
    const p: Vec3 = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]
    const d = Math.hypot(p[0], p[1], p[2])
    if (d > 1 || insideHole(node, p[0], p[1], p[2])) continue
    const t = r()
    const col: [number, number, number] = t < 0.7 ? [1, 0.62, 0.42] : t < 0.9 ? [1, 0.9, 0.75] : [0.75, 0.85, 1]
    const k = t < 0.7 ? 0.35 : 0.9
    push(c, p[0], p[1], p[2], col[0] * k, col[1] * k, col[2] * k, t < 0.7 ? 2.2 : 3.2)
  }
  return c
}

// ---- Chunk bucketing ----

interface Bucketed {
  cloud: Cloud
  node: ScaleNode
  /** Indices per base cell. */
  base: Map<string, Int32Array>
  /** Indices per refined cell (key `level/ix/iy/iz`). */
  cache: Map<string, Int32Array>
}

function cellKey(level: number, ix: number, iy: number, iz: number) {
  return `${level}/${ix}/${iy}/${iz}`
}

function bucket(node: ScaleNode, cloud: Cloud): Bucketed {
  const spec = node.chunks!
  const [nx, ny, nz] = spec.grid
  const lists = new Map<string, number[]>()
  for (let i = 0; i < cloud.count; i++) {
    const x = cloud.pos[i * 3]
    const y = cloud.pos[i * 3 + 1]
    const z = cloud.pos[i * 3 + 2]
    const ix = Math.min(nx - 1, Math.max(0, Math.floor(((x + spec.half[0]) / (2 * spec.half[0])) * nx)))
    const iy = Math.min(ny - 1, Math.max(0, Math.floor(((y + spec.half[1]) / (2 * spec.half[1])) * ny)))
    const iz = Math.min(nz - 1, Math.max(0, Math.floor(((z + spec.half[2]) / (2 * spec.half[2])) * nz)))
    const k = cellKey(0, ix, iy, iz)
    let l = lists.get(k)
    if (!l) lists.set(k, (l = []))
    l.push(i)
  }
  const base = new Map<string, Int32Array>()
  for (const [k, l] of lists) base.set(k, Int32Array.from(l))
  return { cloud, node, base, cache: new Map() }
}

/** Indices of the master points inside an octree cell (children filter their parent's list). */
function cellIndices(b: Bucketed, level: number, ix: number, iy: number, iz: number): Int32Array {
  if (level === 0) return b.base.get(cellKey(0, ix, iy, iz)) ?? new Int32Array(0)
  const key = cellKey(level, ix, iy, iz)
  const hit = b.cache.get(key)
  if (hit) return hit
  const parent = cellIndices(b, level - 1, ix >> 1, iy >> 1, iz >> 1)
  const spec = b.node.chunks!
  const n = 2 ** level
  const cell = (axis: number, v: number, count: number) => Math.min(count * n - 1, Math.max(0, Math.floor(((v + spec.half[axis]) / (2 * spec.half[axis])) * count * n)))
  const out: number[] = []
  for (let j = 0; j < parent.length; j++) {
    const i = parent[j]
    if (cell(0, b.cloud.pos[i * 3], spec.grid[0]) === ix && cell(1, b.cloud.pos[i * 3 + 1], spec.grid[1]) === iy && cell(2, b.cloud.pos[i * 3 + 2], spec.grid[2]) === iz) out.push(i)
  }
  const arr = Int32Array.from(out)
  if (b.cache.size > 4000) b.cache.clear()
  b.cache.set(key, arr)
  return arr
}

/** Float32 geometry of a set of master points, re-based to `origin` (node units) in doubles. */
function geometryFor(cloud: Cloud, indices: Int32Array | null, origin: Readonly<Vec3>): BufferGeometry {
  const n = indices ? indices.length : cloud.count
  const pos = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  const size = new Float32Array(n)
  for (let j = 0; j < n; j++) {
    const i = indices ? indices[j] : j
    pos[j * 3] = cloud.pos[i * 3] - origin[0]
    pos[j * 3 + 1] = cloud.pos[i * 3 + 1] - origin[1]
    pos[j * 3 + 2] = cloud.pos[i * 3 + 2] - origin[2]
    col[j * 3] = cloud.col[i * 3]
    col[j * 3 + 1] = cloud.col[i * 3 + 1]
    col[j * 3 + 2] = cloud.col[i * 3 + 2]
    size[j] = cloud.size[i]
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aColor', new BufferAttribute(col, 3))
  g.setAttribute('aSize', new BufferAttribute(size, 1))
  return g
}

const clouds = new Map<string, Bucketed | Cloud>()

function cloudFor(id: string, node: ScaleNode): Cloud {
  const hit = clouds.get(id)
  if (hit) return 'cloud' in hit ? hit.cloud : hit
  const c = id === 'milky-way' ? milkyWay(node) : id === 'andromeda' ? andromeda() : id === 'observable-universe' ? cosmicWeb(node) : neighbourhood(node)
  clouds.set(id, node.chunks ? bucket(node, c) : c)
  return c
}

function bucketFor(id: string, node: ScaleNode): Bucketed {
  cloudFor(id, node)
  return clouds.get(id) as Bucketed
}

/** A single star-like sprite at the node origin (luminous nodes below 1.5 px). */
export function pointSprite(ctx: VisualContext, rgb: [number, number, number], size: number, id?: string): VisualInstance {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0]), 3))
  g.setAttribute('aColor', new BufferAttribute(new Float32Array(rgb), 3))
  g.setAttribute('aSize', new BufferAttribute(new Float32Array([size]), 1))
  const m = pointMaterial(ctx.pxScale, 1, id && DIMMED.includes(id) ? DIM_FULL_U : 0)
  const p = new Points(g, m)
  return {
    object: p,
    update: id ? (_d, fc) => void (m.uniforms.uGain.value = luminousGain(id, fc)) : undefined,
    dispose: () => (g.dispose(), m.dispose()),
  }
}

const sharedMaterials = new Map<string, ReturnType<typeof pointMaterial>>()
function cloudMaterial(ctx: VisualContext, id: string, sky = false) {
  const key = sky ? `${id}~sky` : id
  let m = sharedMaterials.get(key)
  if (!m) {
    m = pointMaterial(ctx.pxScale, 1, !sky && DIMMED.includes(id) ? DIM_FULL_U : 0)
    if (sky) m.depthTest = false
    sharedMaterials.set(key, m)
  }
  return m
}

/** Unit directions of a cloud's points as seen from its sky origin (the hole centre: the Sun), in doubles. */
function skyGeometry(cloud: Cloud, origin: Readonly<Vec3>): BufferGeometry {
  const n = cloud.count
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const x = cloud.pos[i * 3] - origin[0]
    const y = cloud.pos[i * 3 + 1] - origin[1]
    const z = cloud.pos[i * 3 + 2] - origin[2]
    const l = Math.hypot(x, y, z) || 1
    pos[i * 3] = x / l
    pos[i * 3 + 1] = y / l
    pos[i * 3 + 2] = z / l
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('aColor', new BufferAttribute(cloud.col.slice(0, n * 3), 3))
  g.setAttribute('aSize', new BufferAttribute(cloud.size.slice(0, n), 1))
  return g
}
const skyGeometries = new Map<string, BufferGeometry>()

const SPRITE: Record<string, [number, number, number]> = {
  'milky-way': [0.9, 0.85, 0.75],
  andromeda: [0.85, 0.85, 0.95],
  'solar-neighbourhood': [1, 0.9, 0.8],
  'observable-universe': [0.9, 0.9, 1],
}

/** Factory for every point-cloud node. */
export const cloudVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const id = draw.id
  if (draw.rep === 'point') return pointSprite(ctx, SPRITE[id] ?? [1, 1, 1], 2.4, id)
  const sky = draw.rep === 'sky'
  const m = cloudMaterial(ctx, id, sky)
  const update = (_d: FrameDraw, fc: FrameContext) => void (m.uniforms.uGain.value = luminousGain(id, fc))
  if (sky) {
    // Directions from the Sun; the geometry is kept for the session (it is the night sky).
    let g = skyGeometries.get(id)
    if (!g) skyGeometries.set(id, (g = skyGeometry(cloudFor(id, node), node.hole?.centre ?? [0, 0, 0])))
    return { object: new Points(g, m), update }
  }
  if (draw.rep === 'chunk' && draw.chunk && node.chunks) {
    const b = bucketFor(id, node)
    const { level, ix, iy, iz, centre } = draw.chunk
    const g = geometryFor(b.cloud, cellIndices(b, level, ix, iy, iz), centre)
    const p = new Points(g, m)
    return { object: p, update, dispose: () => g.dispose() }
  }
  // Whole cloud about the node origin (impostor / forced / naive).
  const g = geometryFor(cloudFor(id, node), null, [0, 0, 0])
  const p = new Points(g, m)
  return { object: p, update, dispose: () => g.dispose() }
}
