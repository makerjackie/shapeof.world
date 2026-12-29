/** Machined surfaces. Y up, +Z faces the viewer. Weld only vertices which
 * share a finish and a normal, including at the seam of a turned edge. */
import { ShapeUtils, Vector2, Vector3 } from 'three'

export const X = (y, z, x) => [x, y, z]
export const Y = (x, z, y) => [x, y, z]
export const Z = (x, y, z) => [x, y, z]
export const PI = Math.PI
export function steps(n, f) {
  return Array.from({ length: n + 1 }, (_, i) => f(i / n, i))
}
export const arc = (x, y, r, start, end, n) =>
  steps(n, t => {
    const a = start + t * (end - start)
    return [x + r * Math.cos(a), y + r * Math.sin(a)]
  })
const next = (points, i) => points[(i + points.length) % points.length]
const line = (a, b) => new Vector2(...b).sub(new Vector2(...a)).normalize()
export function round(points, r, segments = 7) {
  return points.flatMap(([x, y], i) => {
    const p = points[i],
      a = next(points, i - 1),
      b = next(points, i + 1)
    const v = line(p, a).multiplyScalar(Math.min(Math.hypot(a[0] - x, a[1] - y) * 0.44, r))
    const w = line(p, b).multiplyScalar(Math.min(Math.hypot(b[0] - x, b[1] - y) * 0.44, r))
    return steps(segments, t => [x + v.x * (1 - t) ** 2 + w.x * t * t, y + v.y * (1 - t) ** 2 + w.y * t * t])
  })
}
// Outward normals and miter offsets, also for the inside lip of a pocket.
function outline(points) {
  const dir = ShapeUtils.isClockWise(points.map(p => new Vector2(...p))) ? -1 : 1
  return points.map(([x, y], i) => {
    const a = line(next(points, i - 1), points[i]),
      b = line(points[i], next(points, i + 1))
    const m = new Vector2(a.y + b.y, -a.x - b.x).normalize().multiplyScalar(dir)
    const k = 1 / Math.max(0.25, Math.abs(m.x * a.y - m.y * a.x))
    return { x, y, m, k }
  })
}
export const offset = (points, distance) =>
  outline(points).map(({ x, y, m, k }) => [x + m.x * k * distance, y + m.y * k * distance])
const snapped = ([p]) => new Vector3(...p).multiplyScalar(1000).round()
export class Stock {
  vertices = []
  faces = []
  ids = new Map()
  vertex([p, n, polish = 0], mat) {
    const v = [...p.map(x => Math.round(x * 1000)), mat, ...n.map(x => Math.round(x * 8192)), Math.round(polish * 1000)]
    if (v.some(x => !Number.isFinite(x) || Math.abs(x) > 32767)) throw Error('Invalid vertex ' + v)
    const key = v.join()
    if (!this.ids.has(key)) {
      this.ids.set(key, this.vertices.length)
      this.vertices.push(v)
    }
    return this.ids.get(key)
  }
  tri(a, b, c, mat) {
    // Drop the last sliver at the runout if its vertices coincide after
    // packing in micrometres. Use the packed positions to orient the face.
    const origin = snapped(a)
    const normal = snapped(b).sub(origin).cross(snapped(c).sub(origin))
    if (normal.lengthSq() === 0) return
    const outward = new Vector3(...a[1]).add(new Vector3(...b[1])).add(new Vector3(...c[1]))
    if (normal.dot(outward) < 0) [b, c] = [c, b]
    this.faces.push(this.vertex(a, mat), this.vertex(b, mat), this.vertex(c, mat))
  }
  bridge(a, b, mat, closed = false) {
    for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % a.length
      this.tri(a[i], a[j], b[j], mat)
      this.tri(a[i], b[j], b[i], mat)
    }
  }
  plane(map, d, sign, border, holes, mat, polish = 0) {
    const rings = [border, ...holes].map(r => r.map(v => new Vector2(...v)))
    const tris = ShapeUtils.triangulateShape(rings[0], rings.slice(1))
    const shape = rings.flat().map(v => [map(v.x, v.y, d), map(0, 0, sign), polish])
    for (const [a, b, c] of tris) this.tri(shape[a], shape[b], shape[c], mat)
  }
  // Profile is axial distance, radius, angle of normal from radial in degrees, polish.
  lathe(y, path, mat, start = 0, end = 2 * PI, count = 128) {
    let last
    for (const [x, r, angle, polish = 0] of path) {
      const a = (angle * PI) / 180,
        v = Math.sin(a),
        u = Math.cos(a)
      const ring = steps(count, t => {
        const theta = start + t * (end - start),
          c = Math.cos(theta),
          s = Math.sin(theta)
        return [[x, y + c * r, s * r], [v, c * u, s * u], polish]
      })
      if (last) this.bridge(last, ring, mat)
      last = ring
    }
  }
  // Tool depth, outward offset, normal along and across the face, polish.
  lip(map, points, profile, mat) {
    const path = outline(points)
    let last
    for (const [d, r, n, s, shine = 0] of profile) {
      const ring = path.flatMap(({ x, y, m, k }, i) => {
        const a = line(next(points, i - 1), points[i]),
          b = line(points[i], next(points, i + 1))
        const p = map(x + m.x * r * k, y + m.y * r * k, d)
        return [a, b].map(v => {
          const q = Math.sign(m.x * v.y - m.y * v.x)
          return [p, a.dot(b) > 0.965 ? map(m.x * s, m.y * s, n) : map(v.y * q * s, -v.x * q * s, n), shine]
        })
      })
      if (last) this.bridge(last, ring, mat, true)
      last = ring
    }
  }
}
