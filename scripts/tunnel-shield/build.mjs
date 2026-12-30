// Run from the project root. Optional names let you rebuild just one part.
import { writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createRequire } from 'node:module'
import { BufferGeometry, Float32BufferAttribute, DoubleSide, Ray, Vector3, Quaternion } from 'three'

import { MeshoptEncoder as encoder } from 'meshoptimizer/encoder'
import { model, seed } from './solids.mjs'
import { machine } from './machine.mjs'
import { street } from './street.mjs'
import { cat } from './cat.mjs'
import { table } from './table.mjs'
import { yard } from './yard.mjs'
import { railway } from './railway.mjs'

// Use the copy already included by drei. Only the baked vertex values ship.
const { MeshBVH } = createRequire(import.meta.resolve('@react-three/drei'))('three-mesh-bvh')
const files = { ...machine, ...street, ...table, ...cat, ...yard, ...railway }
const args = process.argv.slice(2)
function occlusion({ points, normals, faces }, distance, samples) {
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setIndex(faces)
  const bvh = new MeshBVH(geo)
  const ray = new Ray(),
    n = new Vector3(),
    up = new Vector3(0, 0, 1),
    q = new Quaternion()
  const dirs = Array.from({ length: samples }, (_, i) => {
    const a = i * 2.3999632,
      r = Math.sqrt((i + 0.5) / samples)
    return new Vector3(Math.sin(a) * r, Math.cos(a) * r, Math.sqrt(1 - r * r))
  })
  const values = new Uint8Array(points.length / 3)
  for (let i = 0; i < values.length; i++) {
    n.fromArray(normals, i * 3)
    ray.origin.fromArray(points, i * 3).addScaledVector(n, distance * 0.002)
    q.setFromUnitVectors(up, n)
    let blocked = 0
    for (const dir of dirs) {
      ray.direction.copy(dir).applyQuaternion(q)
      const hit = bvh.raycastFirst(ray, DoubleSide, 0.00001, distance)
      if (hit) blocked += (1 - hit.distance / distance) ** 2
    }
    values[i] = Math.round(255 * (1 - blocked / samples))
  }
  return values
}
const destination = 'src/components/experiences/worlds/tunnel-shield/art'
mkdirSync(destination, { recursive: true })
await encoder.ready
for (const name of args.length ? args : Object.keys(files)) {
  const [build, radius, samples = 18] = files[name]
  seed(429)
  const data = model(build)
  const { points, normals, colors, faces } = data
  console.log(name, colors.length, 'vertices,', faces.length / 3, 'triangles')
  const ambient = radius ? occlusion(data, radius, samples) : null
  const indices = new Uint32Array(faces)
  const [order, count] = encoder.reorderMesh(indices, true, true)
  // Signed xyz in units of 1 / scale. A millimetre is fine for the buildings,
  // but a porcelain lip, for example, has finer steps.
  const bounds = [0, 0, 0]
  for (let i = 0; i < points.length; i++) bounds[i % 3] = Math.max(bounds[i % 3], Math.abs(points[i]))
  const scale = bounds.map((r) => 2 ** Math.floor(Math.log2(32766 / Math.max(r, 0.001))))
  const packed = new Uint8Array(count * 16),
    pos = new Int16Array(packed.buffer)
  for (let i = 0; i < colors.length; i++) {
    const dst = order[i]
    if (dst >= count) continue
    const at = dst * 16,
      c = colors[i]
    for (let k = 0; k < 3; k++) {
      pos[dst * 8 + k] = Math.round(points[i * 3 + k] * scale[k])
      packed[at + 6 + k] = Math.round(normals[i * 3 + k] * 127)
      packed[at + 10 + k] = (c >> (16 - 8 * k)) & 255
    }
    packed[at + 9] = ambient?.[i] ?? 255
    packed[at + 13] = c >>> 24
  }
  const vertices = encoder.encodeVertexBuffer(packed, count, 16)
  const triangles = encoder.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4)
  const header = new Uint32Array([count, indices.length, vertices.length, ...scale])
  const bytes = gzipSync(Buffer.concat([new Uint8Array(header.buffer), vertices, triangles]), { level: 9 })
  console.log(name, bytes.length, 'bytes')
  writeFileSync(destination + '/' + name + '.bin', bytes)
}
