/** Run with Node 24 from the repository root. node scripts/lock/build.mjs */
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder as encoder } from 'meshoptimizer/encoder'
import { parts } from './mill.mjs'

const dir = 'src/components/experiences/worlds/lock/art'
mkdirSync(dir, { recursive: true })
await encoder.ready
const header = [],
  buffers = []
let triangles = 0
for (const [name, { vertices, faces }] of Object.entries(parts)) {
  const indices = new Uint32Array(faces)
  const [remap, count] = encoder.reorderMesh(indices, true, true)
  // XYZ in micrometres, integral finish, normal and edge polish in signed shorts.
  const packed = new Int16Array(count * 8)
  for (let i = 0; i < vertices.length; i++) {
    const j = remap[i]
    if (j < count) packed.set(vertices[i], j * 8)
  }
  const v = encoder.encodeVertexBuffer(new Uint8Array(packed.buffer), count, 16)
  const f = encoder.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4)
  console.log(name, count, indices.length / 3)
  header.push([name, count, v.length, indices.length, f.length])
  buffers.push(v, f)
  triangles += indices.length / 3
}
const data = Buffer.concat([Buffer.from(JSON.stringify(header) + '\n'), ...buffers])
const bytes = gzipSync(data, { level: 9 })
writeFileSync(dir + '/lock.bin', bytes)
console.log(triangles, 'triangles,', bytes.length, 'bytes')
