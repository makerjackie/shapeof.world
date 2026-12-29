// node scripts/ear/pinna.mjs from the repo root. No source model or image files.
// A cubic tensor product surface through the original ear contours. The free edge
// at the meatus continues into a sweep in the runtime model.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import * as c from './contours.mjs'

const { MeshBVH } = createRequire(import.meta.resolve('@react-three/drei'))('three-mesh-bvh')
const { cos, sin, PI, sqrt, exp } = Math,
  spokes = 24
const each = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
const rim = (z) => each(spokes, (i) => [3.48 * cos((i * PI) / 12), 4.25 * sin((i * PI) / 12), z])
const scalp = (r) =>
  each(spokes, (i) => {
    const a = ((i + 0.08) * PI) / 12,
      x = r * cos(a),
      y = r * sin(a)
    const z =
      2.5 +
      0.11 * x -
      0.0023 * x * x -
      0.0016 * y * y -
      4.7 * exp(-(((x + 13) / 21) ** 2 + ((y - 6) / 30) ** 2)) -
      6 / (1 + exp((y + 30 + 0.25 * x) / 4))
    return [x, y, z]
  })
const rings = [
  rim(-3.4),
  rim(-2.6),
  rim(-1.8),
  rim(-0.25),
  c.cavum,
  c.crus,
  c.cymba,
  c.lower_fork,
  c.ridge,
  c.fork_hollow,
  c.upper_fork,
  c.scapha,
  c.curl,
  c.lip,
  c.helix,
  c.edge,
  c.back,
  c.root,
  scalp(25),
  scalp(38),
  scalp(70),
  scalp(116),
  scalp(157),
  scalp(175),
]
function weights(t) {
  return [(1 - t) ** 3, 4 - 6 * t * t + 3 * t ** 3, 1 + 3 * t + 3 * t * t - 3 * t ** 3, t ** 3]
}
function position(u, v) {
  const row = Math.floor(v),
    col = Math.floor(u)
  const a = weights(u - col),
    b = weights(v - row)
  const result = new Vector3()
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const p = rings[Math.min(rings.length - 1, row + i - 1)][(col + j + spokes - 1) % spokes]
      const f = (a[j] * b[i]) / 36
      result.x += p[0] * f
      result.y += p[1] * f
      result.z += p[2] * f
    }
  // Small folds lost by smoothing the broad control cage. Keep the meatus
  // unchanged, so that the canal and the outer skin have the same boundary.
  if (v > 3 && v < 18) {
    const hollow = (col, row, a, b) => exp(-(((u - col) / a) ** 2 + ((v - row) / b) ** 2))
    const fold = (col, row, a, b, amt) => {
      result.z += amt * hollow(col, row, a, b)
    }
    fold(6.5, 5.47, 1.55, 0.82, 1.95) // root of the helix
    fold(6.5, 6.76, 1.53, 0.79, -2.35) // cymba
    fold(6.8, 8.04, 1.5, 0.89, 2.36) // inferior crus
    fold(6.7, 9.24, 1.08, 0.72, -2.31) // triangular fossa
    fold(7.23, 10.15, 1.23, 0.78, 2.23) // superior crus
    fold(10.7, 8.02, 2.55, 0.72, 1.11)
    fold(11.4, 10.53, 2.4, 0.9, -0.85) // scapha
    fold(15.5, 7.9, 0.63, 1.13, -0.92)
    fold(16.62, 7.35, 0.89, 1.03, 0.94) // antitragus
    fold(18.82, 8.9, 0.86, 1.5, -1.45) // intertragic notch
    fold(2.16, 8.1, 0.57, 2.6, -1.58) // supratragic notch
    result.x -= 0.101 * Math.max(0, result.y - 3) * Math.min(1, (18 - v) * 0.5)
    result.x -= 0.77 * hollow(10, 14, 1.12, 2) + 0.57 * hollow(12.8, 13.6, 0.96, 1.73)
    result.y -= 1.14 * hollow(6, 14, 1.1, 2)
    result.x -= 0.076 * (result.x + 6) * Math.min(1, (18 - v) * 0.5, (v - 3) * 0.25)
    result.x -= 0.74 * hollow(9.5, 10.84, 1.7, 0.82)
    result.y -= 1.05 * hollow(18, 13.7, 1.95, 2.12)
  }
  return result
}
const columns = 144,
  points = [],
  cells = [],
  near = []
// Concentrate samples on the folds. No crease between the ear and its attachment.
for (let row = 1; row < rings.length - 2;) {
  for (let j = 0; j < columns; j++) {
    const n = points.length
    points.push(position((j * spokes) / columns, row))
    if (n >= columns) {
      const next = j + 1 === columns ? n + 1 - columns : n + 1
      cells.push(n - columns, n, next, next, next - columns, n - columns)
    }
  }
  row += 1 / (row < 3 ? 3 : row < 17 ? 7 : 3)
}
const surface = new BufferGeometry()
surface.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap((p) => p.toArray())), 3))
surface.setIndex(cells)
surface.computeVertexNormals()
const normals = points.map((_, i) => new Vector3().fromBufferAttribute(surface.attributes.normal, i))
const bvh = new MeshBVH(surface)
const ray = new Ray(),
  direction = ray.direction
function basis(n) {
  const u = new Vector3(n.y, -n.x, 0)
  if (u.lengthSq() < 1e-6) u.set(1, 0, 0)
  return [u.normalize(), new Vector3().crossVectors(n, u)]
}
function disk(count) {
  return each(count, (i) => {
    const r = sqrt((i + 0.5) / count),
      a = i * 2.39996323
    return [r * cos(a), r * sin(a), sqrt(1 - r * r)]
  })
}
function lamp(x, y, z, width, height, count) {
  const n = new Vector3(x, y, z).normalize(),
    [u, v] = basis(n)
  return disk(count).map(([s, t]) =>
    n
      .clone()
      .addScaledVector(u, width * s)
      .addScaledVector(v, height * t)
      .normalize(),
  )
}
const dome = disk(56),
  key = lamp(0.69, 0.76, 0.32, 0.26, 0.43, 46),
  edge = lamp(-0.94, 0.41, -0.63, 0.43, 0.6, 24)
function irradiance(n, source) {
  let total = 0
  for (const d of source) {
    const dot = n.dot(d)
    if (dot <= 0) continue
    direction.copy(d)
    if (!bvh.raycastFirst(ray, DoubleSide, 0, 82)) total += dot
  }
  return total / source.length
}
// Bake the visibility of a diffuse sky, a broad window and its backlit edge.
// Microgeometry, transmitted colour and wet specular response are view dependent.
let light = points.map((p, i) => {
  const n = normals[i],
    [u, v] = basis(n)
  ray.origin.copy(p).addScaledVector(n, 0.015)
  let blocked = 0
  for (const [s, t, w] of dome) {
    direction.copy(n).multiplyScalar(w).addScaledVector(u, s).addScaledVector(v, t)
    const hit = bvh.raycastFirst(ray, DoubleSide, 0, 28)
    if (hit) blocked += 1 - hit.distance / 28
  }
  near.push([
    i % columns === 0 ? i + columns - 1 : i - 1,
    (i + 1) % columns === 0 ? i - columns + 1 : i + 1,
    Math.max(i - columns, 0),
    Math.min(i + columns, points.length - 1),
  ])
  return [1 - blocked / dome.length, irradiance(n, key), irradiance(n, edge)]
})
for (let k = 0; k < 3; k++) {
  light = light.map((values, i) =>
    values.map((x, j) => 0.44 * x + 0.14 * near[i].reduce((sum, f) => sum + light[f][j], 0)),
  )
}
// Pack 1/128 mm positions and the three illumination integrals. Reconstruct smooth
// normals after decompression. Gzip after Meshopt also compresses the regular strips.
const count = points.length,
  data = new Uint8Array(count * 12),
  coords = new Int16Array(data.buffer)
for (let i = 0; i < count; i++)
  for (let j = 0; j < 3; j++) {
    coords[i * 6 + j] = Math.round(points[i].getComponent(j) * 128)
    data[i * 12 + 8 + j] = Math.round(light[i][j] * 255)
  }
await MeshoptEncoder.ready
const vertices = MeshoptEncoder.encodeVertexBuffer(data, count, 12)
const triangles = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(Uint32Array.from(cells).buffer), cells.length, 4)
const header = new Uint32Array([count, cells.length, vertices.length])
const bytes = gzipSync(Buffer.concat([Buffer.from(header.buffer), vertices, triangles]), { level: 9 })
writeFileSync(new URL('../../src/components/experiences/worlds/ear/art/pinna.bin', import.meta.url), bytes)
console.log(count, 'vertices,', cells.length / 3, 'triangles,', bytes.length, 'bytes')
