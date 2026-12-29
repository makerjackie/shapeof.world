// node scripts/ear/pinna.mjs "/path/to/pp19_3DheadMesh.ply"
// Adapted from HUTUBS (Brinkmann et al., 2019), CC BY 4.0, doi:10.14279/depositonce-8487.
// Right ear and adjacent skin only. The measurement cap is replaced by an open meatus.
// The full scan is not bundled. See src/components/experiences/worlds/ear/SOURCES.md.
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import { MeshBVH, load, each, relax, adjacency, surface, pack, save } from './mesh.mjs'
const { PI, sin, cos, abs, exp, sqrt } = Math
const raw = load(process.argv[2])
raw.scale(1000, 1000, 1000)
raw.rotateX(-PI / 2) // +X anterior, +Y superior, +Z towards the observer on the right
raw.translate(3, 0, -65)
const xyz = raw.getAttribute('position'),
  tris = raw.index.array
const keep = [],
  inRegion = each(xyz.count, (i) => {
    const x = xyz.getX(i),
      y = xyz.getY(i),
      z = xyz.getZ(i)
    if (x < -85 || x > 78 || abs(y) > 80 || z < -39) return false
    // Remove the closure deep in the concha. Leave the tragus overhang intact.
    return z > 3 || (x / 3.32) ** 2 + (y / 4.08) ** 2 > 1
  })
for (let i = 0; i < tris.length; i += 3) {
  if (inRegion[tris[i]] && inRegion[tris[i + 1]] && inRegion[tris[i + 2]]) keep.push(tris[i], tris[i + 1], tris[i + 2])
}
await MeshoptSimplifier.ready
const [indices, error] = MeshoptSimplifier.simplify(Uint32Array.from(keep), xyz.array, 3, 3 * 35500, 0.245, [
  'LockBorder',
  'ErrorAbsolute',
  'Regularize',
])
const [map, size] = MeshoptEncoder.reorderMesh(indices, true, false)
const N = 144
const points = each(N, (j) => new Vector3(3.44 * cos((2 * PI * j) / N), 4.202 * sin((2 * PI * j) / N), -2.6))
for (let i = 0; i < map.length; i++) if (map[i] < size) points[N + map[i]] = new Vector3().fromBufferAttribute(xyz, i)
const cells = Array.from(indices, (x) => x + N)
console.log(keep.length / 3, '→', indices.length / 3, 'triangles', error.toFixed(4), 'mm')
const boundary = new Map()
for (let i = 0; i < cells.length; i += 3)
  for (let k = 0; k < 3; k++) {
    const a = cells[i + k],
      b = cells[i + ((k + 1) % 3)]
    if (points[a].lengthSq() > 70 || points[b].lengthSq() > 70) continue
    if (boundary.has(b + ',' + a)) boundary.delete(b + ',' + a)
    else boundary.set(a + ',' + b, [a, b])
  }
// Walk the hole counterclockwise. Sew it to the exact ring used by the animated canal.
const next = new Map([...boundary.values()].map(([a, b]) => [b, a]))
const rim = [...next.keys()].sort((a, b) => points[a].x - points[b].x)[0]
const loop = [rim]
while (next.get(loop.at(-1)) !== rim) {
  const v = next.get(loop.at(-1))
  if (!v || loop.includes(v)) throw Error('Non-manifold cap')
  loop.push(v)
}
if (loop.length !== boundary.size) throw Error('Spare edge')
const angle = (p) => Math.atan2(p.y / 4.08, p.x / 3.32)
const offset = angle(points[rim])
const start = Math.round((N * offset) / (2 * PI))
const thread = (k) => (k + start + N) % N
let i = 0,
  j = 0
while (i < N || j < loop.length) {
  const a = thread(i),
    b = loop[j % loop.length]
  if (i < N && (j === loop.length || (i + 1) / N < (j + 1) / loop.length)) {
    cells.push(b, thread(i + 1), a)
    i++
  } else {
    cells.push(b, loop[(j + 1) % loop.length], a)
    j++
  }
}
const near = adjacency(points, cells)
const lip = new Set(loop)
relax(
  points,
  near,
  (p, k, it) => {
    if (k < N) return 0
    if (lip.has(k)) return it < 4 ? 0.45 : 0
    if (p.lengthSq() < 48) return 0.28
    if (p.z < 7 || p.x > 12 || p.x < -32) return 0.47
    return it < 2 ? 0.28 : 0
  },
  5,
)
const g = surface(points, cells),
  bvh = new MeshBVH(g)
const normal = each(points.length, (i) => new Vector3().fromBufferAttribute(g.attributes.normal, i))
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
// Integrate a broad rear window, soft light bounced by the room, and short-range
// diffuse occlusion. For light arriving THROUGH a fold, trace to the exit surface
// and check visibility beyond it. Thin free rims transmit much more than the root.
const sky = disk(52)
const key = lamp(1, 0.72, -0.32, 0.48, 0.52, 48),
  bounce = lamp(-0.24, 0.29, 1, 0.95, 1.15, 28)
const nearRay = new Ray()
let colors = points.map((p, i) => {
  const n = normal[i],
    [u, v] = basis(n)
  ray.origin.copy(p).addScaledVector(n, 0.014)
  let blocked = 0
  for (const [s, t, w] of sky) {
    direction.copy(n).multiplyScalar(w).addScaledVector(u, s).addScaledVector(v, t)
    const hit = bvh.raycastFirst(ray, DoubleSide, 0, 26)
    if (hit) blocked += 1 - hit.distance / 26
  }
  let through = 0
  function illuminance(light, transmit) {
    let total = 0
    for (const d of light) {
      const dot = n.dot(d)
      if (dot > 0) {
        direction.copy(d)
        if (!bvh.raycastFirst(ray, DoubleSide, 0, 84)) total += dot
      } else if (transmit && p.z > 4 && dot < -0.08) {
        nearRay.origin.copy(p).addScaledVector(n, -0.014)
        nearRay.direction.copy(d)
        const exit = bvh.raycastFirst(nearRay, DoubleSide, 0, 12)
        if (exit && !bvh.raycastFirst(nearRay, DoubleSide, exit.distance + 0.06, 84))
          through += -dot * exp(-exit.distance / 4.4)
      }
    }
    return total / light.length
  }
  return [1 - blocked / sky.length, illuminance(key, true), illuminance(bounce, false), through / key.length]
})
for (let i = 0; i < 3; i++)
  colors = colors.map((value, j) =>
    value.map((x, k) => {
      const w = k === 3 ? 0.47 : 0.36
      return (1 - w) * x + (w * near[j].reduce((a, b) => a + colors[b][k], 0)) / near[j].length
    }),
  )
save('pinna.bin', pack(points, cells, colors))
