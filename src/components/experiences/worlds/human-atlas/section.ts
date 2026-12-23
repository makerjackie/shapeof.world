/** The face left behind by a cut: every piece the plane goes through is sliced, and its outline is filled in. */
import { ShapeUtils, Vector2 } from 'three'
import type { Piece, Point, Surface } from './atlas-file'

/** Everything on the side `dot(p, normal) > distance` is taken away. */
export type Plane = { normal: Point; distance: number }
export type Region = { owner: number; area: number; points: Float32Array; triangles: number[][]; /** where each closed outline ends */ rings: number[] }
export type Face = { positions: Float32Array; owner: Float32Array; index: Uint32Array; /** pairs of points */ lines: Uint32Array; /** a point well inside the largest cut of each piece */ spots: Map<number, Point> }
type Loop = { points: Vector2[]; area: number; low: [number, number]; high: [number, number] }

/** Two directions lying in the plane; seen from the side that was removed, they turn left. */
export function axesOf(n: Point): [Point, Point] {
  const r: Point = Math.abs(n[1]) > .9 ? [0, 0, -1] : [0, 1, 0], u: Point = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]], l = Math.hypot(...u); u[0] /= l; u[1] /= l; u[2] /= l
  return [u, [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]]
}
export const crosses = (p: Piece, { normal: n, distance }: Plane) => Math.abs(n[0] * p.center[0] + n[1] * p.center[1] + n[2] * p.center[2] - distance) < Math.abs(n[0]) * (p.high[0] - p.low[0]) / 2 + Math.abs(n[1]) * (p.high[1] - p.low[1]) / 2 + Math.abs(n[2]) * (p.high[2] - p.low[2]) / 2

/** The closed outlines of one piece in the plane. Outlines that do not close (an open sheet) are left out. */
export function outlines(s: Surface, piece: number, { normal: n, distance }: Plane, [u, v]: [Point, Point] = axesOf(n)): Loop[] {
  const P = s.positions, I = s.index, from = s.firstTriangle[piece - s.firstPart] * 3, to = s.firstTriangle[piece - s.firstPart + 1] * 3, count = P.length / 3
  const at = new Map<number, number>(), X: number[] = [], Y: number[] = [], next: number[] = [], more: number[][] = []
  const side = (i: number) => (n[0] * P[i * 3] + n[1] * P[i * 3 + 1] + n[2] * P[i * 3 + 2] - distance) || 1e-9
  const cross = (a: number, da: number, b: number, db: number) => {
    const key = a < b ? a * count + b : b * count + a, had = at.get(key); if (had !== undefined) return had
    const t = da / (da - db), x = P[a * 3] + (P[b * 3] - P[a * 3]) * t, y = P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * t, z = P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * t, i = X.length
    X.push(u[0] * x + u[1] * y + u[2] * z); Y.push(v[0] * x + v[1] * y + v[2] * z); next.push(-1); at.set(key, i); return i
  }
  for (let t = from; t < to; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], da = side(a), db = side(b), dc = side(c), sa = da > 0, sb = db > 0, sc = dc > 0
    if (sa === sb && sb === sc) continue
    // The corner that stands alone, with the others in order.
    const [p, dp, q, dq, r, dr] = sb === sc ? [a, da, b, db, c, dc] : sa === sc ? [b, db, c, dc, a, da] : [c, dc, a, da, b, db], one = cross(p, dp, q, dq), two = cross(p, dp, r, dr), [i, j] = dp > 0 ? [one, two] : [two, one]
    if (i === j) continue
    if (next[i] < 0) next[i] = j; else (more[i] ??= []).push(j)
  }
  const used = new Uint8Array(X.length), loops: Loop[] = []
  for (let start = 0; start < X.length; start++) {
    if (used[start] || next[start] < 0) continue
    const chain: number[] = []; let i = start
    while (i >= 0 && !used[i]) { used[i] = 1; chain.push(i); const more_ = more[i]; i = next[i] >= 0 && !used[next[i]] || !more_ ? next[i] : more_.find(x => !used[x]) ?? next[i] }
    if (chain.length < 3) continue
    if (i !== start) { const k = chain.indexOf(i); if (k > 0) chain.splice(0, k); else { const gap = Math.hypot(X[chain[0]] - X[chain.at(-1)!], Y[chain[0]] - Y[chain.at(-1)!]); if (gap > .0015) continue } if (chain.length < 3) continue }
    let area = 0; const low: [number, number] = [9, 9], high: [number, number] = [-9, -9], points = chain.map((k, m) => { const o = chain[(m + 1) % chain.length]; area += X[k] * Y[o] - X[o] * Y[k]; low[0] = Math.min(low[0], X[k]); low[1] = Math.min(low[1], Y[k]); high[0] = Math.max(high[0], X[k]); high[1] = Math.max(high[1], Y[k]); return new Vector2(X[k], Y[k]) })
    loops.push({ points, area: Math.abs(area) / 2, low, high })
  }
  return loops
}
const inside = (l: Loop, { x, y }: Vector2) => {
  if (x < l.low[0] || x > l.high[0] || y < l.low[1] || y > l.high[1]) return false
  let odd = false; const q = l.points; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i].y > y !== q[j].y > y && x < (q[j].x - q[i].x) * (y - q[i].y) / (q[j].y - q[i].y) + q[i].x) odd = !odd
  return odd
}
const region = (owner: number, outer: Loop, holes: Loop[]): Region | null => {
  const ring = ShapeUtils.isClockWise(outer.points) ? outer.points.slice().reverse() : outer.points, rest = holes.map(h => ShapeUtils.isClockWise(h.points) ? h.points : h.points.slice().reverse()), all = [ring, ...rest].flat(), triangles = ShapeUtils.triangulateShape(ring, rest)
  if (!triangles.length) return null
  const points = new Float32Array(all.length * 2); all.forEach((p, i) => { points[i * 2] = p.x; points[i * 2 + 1] = p.y }); let end = 0; const rings = [ring, ...rest].map(r => end += r.length); return { owner, area: outer.area - holes.reduce((s, h) => s + h.area, 0), points, triangles, rings }
}
/** Fills the outlines of one piece. An outline inside another is a hole; `hollow` fills the holes of tubes and bags. */
export function fill(owner: number, loops: Loop[], hollow = -1): Region[] {
  const sorted = loops.filter(l => l.area > 1e-8).sort((a, b) => b.area - a.area), depth: number[] = [], out: Region[] = [], holes = new Map<number, Loop[]>()
  sorted.forEach((l, i) => { let parent = -1, d = 0; for (let j = 0; j < i; j++) if (inside(sorted[j], l.points[0])) { d++; parent = j } depth.push(d); if (d % 2) holes.set(parent, [...holes.get(parent) ?? [], l]) })
  sorted.forEach((l, i) => { const r = region(depth[i] % 2 ? hollow : owner, l, depth[i] % 2 ? [] : holes.get(i) ?? []); if (r && r.owner >= 0) out.push(depth[i] % 2 ? { ...r, area: l.area } : r) })
  return out
}
/** Only the outermost outlines, drawn in a little: the body inside its skin. */
export function shrink(loops: Loop[], by: number): Loop[] {
  const sorted = loops.filter(l => l.area > 4e-5).sort((a, b) => b.area - a.area)
  return sorted.filter((l, i) => !sorted.slice(0, i).some(o => inside(o, l.points[0]))).map(l => {
    const q = l.points, turn = ShapeUtils.isClockWise(q) ? -1 : 1, points = q.map((p, i) => { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1; return new Vector2(p.x - y / d * by * turn, p.y + x / d * by * turn) })
    return { ...l, points, area: Math.max(l.area * .99, l.area - 1e-6) }
  })
}
/** One mesh, largest regions first, so that what lies inside something else is painted over it. */
export function stack(regions: Region[], { normal: n, distance }: Plane): Face {
  const [u, v] = axesOf(n), sorted = regions.slice().sort((a, b) => b.area - a.area), V = sorted.reduce((s, r) => s + r.points.length / 2, 0), T = sorted.reduce((s, r) => s + r.triangles.length, 0)
  const positions = new Float32Array(V * 3), owner = new Float32Array(V), index = new Uint32Array(T * 3), lines = new Uint32Array(V * 2), spots: Face['spots'] = new Map(); let a = 0, b = 0, c = 0
  for (const r of sorted) {
    const base = a; for (let i = 0; i < r.points.length; i += 2) { for (let k = 0; k < 3; k++) positions[a * 3 + k] = u[k] * r.points[i] + v[k] * r.points[i + 1] + n[k] * distance; owner[a++] = r.owner }
    let first = 0; for (const end of r.rings) { for (let i = first; i < end; i++) { lines[c++] = base + i; lines[c++] = base + (i + 1 < end ? i + 1 : first) } first = end }
    let best = -1; for (const t of r.triangles) {
      index[b++] = base + t[0]; index[b++] = base + t[1]; index[b++] = base + t[2]
      if (spots.has(r.owner)) continue
      const q = r.points, [i, j, k] = t.map(x => x * 2), size = Math.abs((q[j] - q[i]) * (q[k + 1] - q[i + 1]) - (q[k] - q[i]) * (q[j + 1] - q[i + 1])), long = Math.max(Math.hypot(q[j] - q[i], q[j + 1] - q[i + 1]), Math.hypot(q[k] - q[j], q[k + 1] - q[j + 1]), Math.hypot(q[i] - q[k], q[i + 1] - q[k + 1])) || 1, fat = size / long * Math.sqrt(size)
      if (fat > best) { best = fat; const x = (q[i] + q[j] + q[k]) / 3, y = (q[i + 1] + q[j + 1] + q[k + 1]) / 3; spot = [0, 1, 2].map(m => u[m] * x + v[m] * y + n[m] * distance) as Point }
    }
    if (best >= 0 && !spots.has(r.owner)) spots.set(r.owner, spot)
  }
  return { positions, owner, index, lines, spots }
}
let spot: Point = [0, 0, 0]
