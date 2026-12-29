// node scripts/ear/ossicles.mjs path/to/ZETA/meshes
// OpenEar v2, Sieber et al. 2019, doi:10.5281/zenodo.1473724. CC BY 4.0.
// See ear/SOURCES.md. Work in a frame with the stapes footplate facing -Z.
import { join } from 'node:path'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { MeshBVH, load, each, surface, adjacency, relax, pack, save } from './mesh.mjs'

const files = ['03_Malleus', '04_Incus', '05_Stapes']
const z = new Vector3(-0.753, -0.36, 0.579).normalize()
const x = new Vector3().crossVectors(new Vector3(0, 1, 0), z).normalize()
const y = new Vector3().crossVectors(z, x)
const origin = new Vector3(24 - 0.95, 21 + 1.23, 31 + 0.89)
const transformed = (p) => {
  const q = new Vector3(p.z, -p.y, p.x)
  return new Vector3(q.dot(x), q.dot(y) - 1.42, q.dot(z)).multiplyScalar(0.9)
}
// One subdivision of the original segmentations, preserving both articular surfaces.
function part(file) {
  const shape = load(join(process.argv[2], file + '.ply'))
  const pos = shape.getAttribute('position')
  const points = each(pos.count, (i) => transformed(new Vector3().fromBufferAttribute(pos, i).sub(origin)))
  const edges = new Map(),
    cells = []
  function split(i, j) {
    const key = Math.min(i, j) * pos.count + Math.max(i, j)
    if (edges.has(key)) return edges.get(key)
    const k = points.length
    edges.set(key, k)
    points.push(points[i].clone().lerp(points[j], 0.5))
    return k
  }
  const t = shape.index.array
  const area = new Vector3()
  let volume = 0
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i],
      b = t[i + 1],
      c = t[i + 2]
    const ab = split(a, b),
      bc = split(b, c),
      ca = split(c, a)
    cells.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
    volume += points[a].dot(area.crossVectors(points[b], points[c])) / 6
  }
  if (volume < 0) cells.reverse()
  const near = adjacency(points, cells)
  relax(points, near, (_, i, it) => (i < pos.count ? (it === 0 ? 0.23 : 0.12) : 0.41), 3)
  const index = Uint32Array.from(cells)
  const [map] = MeshoptEncoder.reorderMesh(index, true, false)
  const sorted = []
  points.forEach((p, i) => {
    sorted[map[i]] = p
  })
  console.log(file, Math.abs(volume).toFixed(3), 'mm³', points.length, 'vertices')
  return { points: sorted, indices: index }
}
const parts = files.map(part)

// The two segmentations share part of a voxel along the saddle joint.
// Clear just that interface for the layer of cartilage, symmetrically.
function clearances(a, b) {
  const mesh = surface(a.points, a.indices),
    other = surface(b.points, b.indices.slice())
  const tree = new MeshBVH(other),
    near = adjacency(a.points, a.indices)
  const n = mesh.getAttribute('normal')
  let offsets = a.points.map((p, i) => {
    const hit = tree.closestPointToPoint(p, {}, 0, 0.42)
    if (!hit) return 0
    const verts = other.index.array
    const normal = new Vector3().fromBufferAttribute(other.attributes.normal, verts[3 * hit.faceIndex])
    const signed = Math.sign(p.clone().sub(hit.point).dot(normal)) * hit.distance
    return Math.max(0, 0.052 - signed)
  })
  for (let i = 0; i < 5; i++) {
    offsets = offsets.map(
      (x, j) => 0.52 * x + 0.48 * Math.max(x * 0.66, near[j].reduce((a, k) => a + offsets[k], 0) / near[j].length),
    )
  }
  const step = 0.67
  console.log('max correction in this pass (mm)', step * Math.max(...offsets))
  return a.points.map((p, i) => p.clone().addScaledVector(new Vector3().fromBufferAttribute(n, i), -step * offsets[i]))
}
for (let i = 0; i < 2; i++) {
  const m = clearances(parts[0], parts[1]),
    b = clearances(parts[1], parts[0])
  parts[0].points = m
  parts[1].points = b
}
const all = parts.flatMap((o) => o.points)
let start = 0
const normals = parts.flatMap(({ points, indices }) => {
  const g = surface(points, indices)
  return each(points.length, (j) => new Vector3().fromBufferAttribute(g.attributes.normal, j))
})
const cells = parts.flatMap((o) => {
  const triangles = Array.from(o.indices, (i) => i + start)
  start += o.points.length
  return triangles
})
const tree = new MeshBVH(surface(all, cells))
const ray = new Ray(),
  d = ray.direction
const disk = each(54, (i) => {
  const a = i * 2.39996323,
    r = Math.sqrt((i + 0.5) / 54)
  return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)]
})
function light(p, i) {
  const n = normals[i],
    u = new Vector3().crossVectors(n, Math.abs(n.z) < 0.92 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).normalize()
  const v = new Vector3().crossVectors(n, u)
  ray.origin.copy(p).addScaledVector(n, 0.005)
  let ao = 1,
    key = 0,
    sky = 0
  for (const [a, b, c] of disk) {
    d.copy(n).multiplyScalar(c).addScaledVector(u, a).addScaledVector(v, b)
    const hit = tree.raycastFirst(ray, DoubleSide, 0, 5)
    if (hit) ao -= (1 - hit.distance / 5) / disk.length
    d.set(0.46 + 0.48 * a, 0.56 + 0.42 * b, 0.73).normalize()
    if (n.dot(d) > 0 && !tree.raycastFirst(ray, DoubleSide, 0, 15)) key += n.dot(d) / disk.length
    d.set(-0.76, 0.59 + 0.49 * a, -0.16 + 0.59 * b).normalize()
    if (n.dot(d) > 0 && !tree.raycastFirst(ray, DoubleSide, 0, 15)) sky += n.dot(d) / disk.length
  }
  const reverse = n.clone().negate()
  const exit = tree.raycastFirst(new Ray(p.clone().addScaledVector(n, -0.005), reverse), DoubleSide, 0, 2)
  return [ao, key, sky, exit ? Math.exp(-exit.distance / 0.59) : 0]
}
const colors = all.map(light)
const buffers = []
start = 0
for (const { points, indices } of parts) {
  const encoded = pack(points, indices, colors.slice(start, start + points.length), 2048)
  start += points.length
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32LE(encoded.length)
  buffers.push(bytes, encoded)
}
save('ossicles.bin', Buffer.concat(buffers))
