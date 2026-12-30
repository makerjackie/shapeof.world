// Metres, +Y up. A lathe revolves a profile about X. Angles run from +Y to +Z.
import * as T from 'three'

export const { PI, sin, cos, sqrt } = Math
export const tau = PI * 2,
  deg = PI / 180
export const V = (x, y, z) => new T.Vector3(x, y, z)
export const pt = (x, r, a) => [x, r * cos(a), r * sin(a)]
export const unit = [1, 1, 1],
  zero = [0, 0, 0]
let state = 31
export function seed(s) {
  state = s
}
export function random(a = 0, b = 1) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return a + ((b - a) * state) / 4294967296
}
export const pick = (a) => a[Math.floor(random(0, a.length))]
export function tint(c, s) {
  const val = (k) => Math.min(255, Math.round(((c >> k) & 255) * s))
  return (c & 0xff000000) | (val(16) << 16) | (val(8) << 8) | val(0)
}
// The top byte selects the finish in finish.ts. No material changes per bolt.
const finish = (type) => (color) => (type << 24) | color
export const steel = finish(1),
  paint = finish(2),
  cement = finish(3),
  lamp = finish(4),
  dirt = finish(5)
export const wood = finish(6),
  china = finish(7),
  milk = finish(8),
  pastry = finish(9),
  fabric = finish(10)
export const brick = finish(11),
  glass = finish(12),
  leaf = finish(13),
  bark = finish(14),
  fur = finish(15)
export const coal = steel(0x2d3033),
  nickel = steel(0xb2b1a7),
  bright = steel(0xd5dad6)
export const cream = paint(0xe0ddca),
  ochre = paint(0xf89923),
  orange = paint(0xbf5123)
export const iron = steel(0x676363),
  black = 0x212120,
  brass = steel(0xb68b54)
export const stone = cement(0xb3a998)

let body,
  matrix = new T.Matrix4(),
  normal = new T.Matrix3()
export function model(build) {
  body = { points: [], normals: [], colors: [], faces: [] }
  build()
  return body
}
export function frame(p, rotation, draw, scale = unit) {
  const saved = matrix
  const q = rotation instanceof T.Quaternion ? rotation : new T.Quaternion().setFromEuler(new T.Euler(...rotation))
  matrix = matrix.clone().multiply(new T.Matrix4().compose(V(...p), q, V(...scale)))
  normal.getNormalMatrix(matrix)
  draw()
  matrix = saved
  normal.getNormalMatrix(matrix)
}
const d = new T.Vector3()
function vertex(c, p, n) {
  d.fromArray(p).applyMatrix4(matrix).toArray(body.points, body.points.length)
  d.fromArray(n).applyNormalMatrix(normal).toArray(body.normals, body.normals.length)
  return body.colors.push(c) - 1
}
export function mesh(c, geo, center = zero) {
  const { position, normal } = geo.attributes
  const offset = body.colors.length
  for (let i = 0; i < position.count; i++) {
    vertex(
      Array.isArray(c) ? c[i] : c,
      [position.getX(i) + center[0], position.getY(i) + center[1], position.getZ(i) + center[2]],
      [normal.getX(i), normal.getY(i), normal.getZ(i)],
    )
  }
  const indices = geo.index?.array
  for (let i = 0; i < (indices?.length ?? position.count); i++) body.faces.push(offset + (indices?.[i] ?? i))
}
function tri(a, b, c) {
  const v = body.points,
    n = body.normals
  const i = a * 3,
    j = b * 3,
    k = c * 3
  const ux = v[j] - v[i],
    uy = v[j + 1] - v[i + 1],
    uz = v[j + 2] - v[i + 2]
  const vx = v[k] - v[i],
    vy = v[k + 1] - v[i + 1],
    vz = v[k + 2] - v[i + 2]
  const side =
    (uy * vz - uz * vy) * (n[i] + n[j] + n[k]) +
    (uz * vx - ux * vz) * (n[i + 1] + n[j + 1] + n[k + 1]) +
    (ux * vy - uy * vx) * (n[i + 2] + n[j + 2] + n[k + 2])
  if (side > 0) body.faces.push(a, b, c)
  if (side < 0) body.faces.push(a, c, b)
}
function quad(a, b, c, d) {
  tri(a, b, c)
  tri(c, d, a)
}

/** A chamfer shares its vertices with the flat faces, so the highlight rolls across the bevel. */
export function box(c, p, size, b = 0) {
  const start = body.colors.length,
    half = size.map((x) => x / 2)
  b = Math.min(b, ...half.map((x) => x * 0.96))
  for (let k = 0; k < 8; k++) {
    const signs = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]
    const offset = body.colors.length
    for (let i = 0; i < 3; i++) {
      vertex(
        c,
        p.map((v, j) => v + (half[j] - (i === j ? 0 : b)) * signs[j]),
        signs.map((v, j) => (i === j ? v : 0)),
      )
    }
    if (b) tri(offset, offset + 1, offset + 2)
  }
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3,
      k = (i + 2) % 3
    for (const flip of [0, 1]) {
      const v = start + (flip << i) * 3 + i,
        s = 3 << j,
        t = 3 << k
      quad(v, v + s, v + s + t, v + t)
      if (b)
        for (const other of [0, 1]) {
          const u = v + (other << j) * 3
          quad(u, u + j - i, u + j - i + t, u + t)
        }
    }
  }
}
export function ellipsoid(c, p, radii, segments = 16, rings = 10) {
  mesh(c, new T.SphereGeometry(1, segments, rings).scale(...radii), p)
}

/** Profiles follow the positive X direction along the outside and come back along the inside. */
export function lathe(c, profile, count = 48, from = 0, to = tau, caps = false) {
  const close = to - from > tau - 1e-5
  // Wide shell plates need samples between their occluded ends, too.
  if (profile.some(([x, r], i) => i && r > 2.5 && Math.abs(x - profile[i - 1][0]) > 0.97)) {
    const list = []
    for (let i = 0; i < profile.length - 1; i++) {
      const [x, r, col] = profile[i],
        [y, s] = profile[i + 1]
      list.push(profile[i])
      if (r === s && Math.abs(x - y) > 0.97) {
        for (const t of [0.068, 0.32, 0.68, 0.932]) list.push([x + (y - x) * t, r, col])
      }
    }
    profile = [...list, profile.at(-1)]
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [x, r] = profile[i],
      [y, s] = profile[i + 1],
      col = profile[i][2] ?? c
    const first = body.colors.length
    for (let j = 0; j < (close ? count : count + 1); j++) {
      const a = from + ((to - from) * j) / count
      const n = pt(r - s, y - x, a)
      vertex(col, pt(x, r, a), n)
      vertex(col, pt(y, s, a), n)
    }
    for (let j = 0; j < count; j++) {
      const a = first + j * 2,
        b = j === count - 1 && close ? first : a + 2
      quad(a, a + 1, b + 1, b)
    }
  }
  if (caps && !close)
    for (const angle of [from, to]) {
      const side = angle === from ? -1 : 1
      const idx = profile
        .slice(0, -1)
        .map(([x, r]) => vertex(c, pt(x, r, angle), [0, -sin(angle) * side, cos(angle) * side]))
      for (let j = 1; j < idx.length - 1; j++) tri(idx[0], idx[j], idx[j + 1])
    }
}

export function ring(c, x, length, r, hole = 0, b = 0, segments = 48, from = 0, to = tau) {
  const edge = Math.min(b, length * 0.48, (r - hole) * 0.48)
  const a = x - length / 2,
    z = x + length / 2,
    e = edge
  const profile =
    e > 0
      ? [
          [a + e, r],
          [z - e, r],
          [z, r - e],
          [z, hole + e],
          [z - e, hole],
          [a + e, hole],
          [a, hole + e],
          [a, r - e],
          [a + e, r],
        ]
      : [
          [a, r],
          [z, r],
          [z, hole],
          [a, hole],
          [a, r],
        ]
  lathe(c, profile, segments, from, to, true)
}
export function along(a, b, draw) {
  const u = V(...a),
    dir = V(...b).sub(u),
    length = dir.length()
  const q = new T.Quaternion().setFromUnitVectors(V(1, 0, 0), dir.normalize())
  frame(u.addScaledVector(dir, length / 2).toArray(), q, () => draw(length))
}
export function rod(c, a, b, r, segments = 12, bevel = 0) {
  along(a, b, (length) => ring(c, 0, length, r, 0, bevel, segments))
}
export function beam(c, a, b, width, depth = width, edge = 0) {
  along(a, b, (length) => box(c, zero, [length, width, depth], edge))
}
export function pipe(c, points, r, steps = points.length * 3, facets = 7) {
  mesh(c, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => V(...p))), steps, r, facets, false))
}
export function disk(c, center, r, height, segments = 48, bevel = 0) {
  const [x, y, z] = center
  rod(c, [x, y - height / 2, z], [x, y + height / 2, z], r, segments, bevel)
}
export function torus(c, p, r, wire, segments = 48, sides = 6) {
  mesh(c, new T.TorusGeometry(r, wire, sides, segments).rotateY(PI / 2), p)
}
export function sheet(c, u, v, fn) {
  for (let j = 0; j <= v; j++)
    for (let i = 0; i <= u; i++) {
      const [p, n, color = c] = fn(i / u, j / v)
      const ix = vertex(color, p, n)
      if (i && j) quad(ix - u - 2, ix - u - 1, ix, ix - 1)
    }
}
export function bolt(x, y, z, r, positive = true) {
  frame([x, y, z], positive ? zero : [0, PI, 0], () => {
    ring(coal, 0.1 * r, 0.2 * r, r * 1.24, 0, 0, 10)
    ring(nickel, 0.5 * r, 0.84 * r, r, 0, 0, 6)
  })
}
