/**
 * Probe vertices for precision checks: points that would really be on screen for a draw,
 * in that draw's local (float32) coordinates.
 *
 * - Rays through a 9×9 grid of screen positions are intersected with the draw's geometry
 *   (content box if the node declares `bounds`, else the bounding sphere; the z = 0 plane
 *   for tiles), so probes sit where the camera actually looks — including right under the
 *   focus, where k·v cancels t.
 * - Meshes add Fibonacci points on their bounding sphere; clouds and chunks add
 *   deterministic random points in their volume (outside any declared hole).
 * - Point sprites and impostors are probed at their origin.
 * Probes nearer than the near clip or outside the viewport are dropped.
 */
import { length3, mat3MulVec, mat3TMulVec, scale3, sub3, type Vec3 } from './math'
import { perspectiveElements, type FrameDraw } from './frame'
import { referenceScreen, vertexF32, viewPosition, type ScreenSize } from './gpu-emulation'
import { getNode, type ScaleGraph } from './scale-graph'
import { NEAR_FLOOR_U, type Viewport } from './visibility'

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function fibonacciSphere(n: number, r: number): Vec3[] {
  const out: Vec3[] = []
  const g = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const rr = Math.sqrt(1 - y * y)
    out.push([Math.cos(g * i) * rr * r, y * r, Math.sin(g * i) * rr * r])
  }
  return out
}

/** View-space ray directions through a grid of NDC positions. */
function rayDirs(vp: Viewport, n = 9): Vec3[] {
  const ty = Math.tan(vp.fovY / 2)
  const tx = ty * (vp.width / vp.height)
  const out: Vec3[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = -0.95 + (1.9 * i) / (n - 1)
      const y = -0.95 + (1.9 * j) / (n - 1)
      out.push([x * tx, y * ty, -1])
    }
  }
  // The exact centre ray (the focus) too.
  out.push([0, 0, -1])
  return out
}

/** Both intersections (λ > 0) of the ray λ·d with the sphere |p − c| = r. */
function raySphere(d: Vec3, c: Vec3, r: number): number[] {
  const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
  const b = -2 * (d[0] * c[0] + d[1] * c[1] + d[2] * c[2])
  const cc = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - r * r
  const disc = b * b - 4 * a * cc
  if (disc < 0) return []
  const sq = Math.sqrt(disc)
  return [(-b - sq) / (2 * a), (-b + sq) / (2 * a)].filter((l) => l > 0)
}

export interface Probe {
  /** Local vertex, float32-representable. */
  v: Vec3
  /** Reference window position (doubles). */
  ref: [number, number]
  /** View depth in U. */
  depth: number
}

export function probesForDraw(graph: ScaleGraph, draw: FrameDraw, vp: Viewport, max = 48): Probe[] {
  const node = getNode(graph, draw.id)
  const tr = draw.transform
  const toLocal = (p: Vec3): Vec3 => scale3(mat3TMulVec(tr.R, sub3(p, tr.t)), 1 / tr.scale)
  const random = rng(hashString(draw.key))
  const cand: Vec3[] = []
  // Hole in this draw's local coordinates (chunk draws are offset by the chunk centre).
  const localOrigin: Vec3 = draw.chunk ? draw.chunk.centre : draw.tile ? draw.tile.centre : [0, 0, 0]
  // A forced (debug) draw shows its whole geometry, so its probes may sit in the hole.
  const hole = node.hole && !draw.forced ? { c: sub3(node.hole.centre, localOrigin), r: node.hole.radiusM / node.unitM } : null
  const outsideHole = (v: Vec3) => !hole || length3(sub3(v, hole.c)) >= hole.r
  if (draw.rep === 'point' || draw.rep === 'impostor') {
    cand.push([0, 0, 0])
  } else if (draw.rep === 'tile') {
    const half = draw.tile!.half
    const n = mat3MulVec(tr.R, [0, 0, 1])
    const nt = n[0] * tr.t[0] + n[1] * tr.t[1] + n[2] * tr.t[2]
    for (const d of rayDirs(vp)) {
      const nd = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]
      if (Math.abs(nd) < 1e-12) continue
      const l = nt / nd
      if (!(l > 0)) continue
      const v = toLocal(scale3(d, l))
      if (Math.abs(v[0]) <= half && Math.abs(v[1]) <= half) cand.push([v[0], v[1], 0])
    }
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) cand.push([-half + (half * i) / 2, -half + (half * j) / 2, 0])
  } else if (draw.rep === 'chunk') {
    const h = draw.chunk!.half
    for (let i = 0; i < 64; i++) {
      const v: Vec3 = [(random() * 2 - 1) * h[0], (random() * 2 - 1) * h[1], (random() * 2 - 1) * h[2]]
      if (outsideHole(v)) cand.push(v)
    }
  } else if (draw.rep === 'full' && node.bounds) {
    // Content box: rays enter/exit through its faces (local coordinates), plus points inside.
    const { min, max } = node.bounds
    const o = toLocal([0, 0, 0])
    for (const d of rayDirs(vp)) {
      const dl = mat3TMulVec(tr.R, d)
      let t0 = 0
      let t1 = Infinity
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dl[i]) < 1e-300) {
          if (o[i] < min[i] || o[i] > max[i]) t1 = -1
          continue
        }
        const a = (min[i] - o[i]) / dl[i]
        const b = (max[i] - o[i]) / dl[i]
        t0 = Math.max(t0, Math.min(a, b))
        t1 = Math.min(t1, Math.max(a, b))
      }
      if (!(t1 >= t0)) continue
      for (const l of [t0, t1, (t0 + t1) / 2]) {
        if (l > 0 && Number.isFinite(l)) cand.push([o[0] + dl[0] * l, o[1] + dl[1] * l, o[2] + dl[2] * l])
      }
    }
    for (let i = 0; i < 48; i++) {
      cand.push([min[0] + random() * (max[0] - min[0]), min[1] + random() * (max[1] - min[1]), min[2] + random() * (max[2] - min[2])])
    }
  } else if (draw.rep === 'full') {
    const R = node.radiusM / node.unitM
    const cloud = node.renderer === 'points' || node.renderer === 'instanced' || node.renderer === 'procedural'
    for (const d of rayDirs(vp)) {
      for (const l of raySphere(d, tr.t, tr.radiusU)) {
        const v = toLocal(scale3(d, l))
        if (outsideHole(v)) cand.push(v)
      }
    }
    if (cloud) {
      for (let i = 0; i < 64; i++) {
        // Random direction, radius ∝ cbrt(u): uniform in the ball.
        const dir: Vec3 = [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]
        const v = scale3(dir, (R * Math.cbrt(random())) / (length3(dir) || 1))
        if (outsideHole(v)) cand.push(v)
      }
    } else {
      cand.push(...fibonacciSphere(48, R))
    }
  }
  const size: ScreenSize = { width: vp.width, height: vp.height }
  // Window x/y do not depend on near/far, so any planes will do for filtering.
  const proj = perspectiveElements(vp.fovY, vp.width / vp.height, 1, 2)
  const kept: Probe[] = []
  for (const c of cand) {
    const v = vertexF32(c)
    const depth = -viewPosition(draw.matrix, v)[2]
    if (depth < NEAR_FLOOR_U * (1 + 1e-9)) continue
    const ref = referenceScreen(draw.matrix, proj, v, size)
    if (!ref || ref[0] < 0 || ref[0] > vp.width || ref[1] < 0 || ref[1] > vp.height) continue
    kept.push({ v, ref, depth })
  }
  if (kept.length <= max) return kept
  const stride = kept.length / max
  return Array.from({ length: max }, (_, i) => kept[Math.floor(i * stride)])
}
