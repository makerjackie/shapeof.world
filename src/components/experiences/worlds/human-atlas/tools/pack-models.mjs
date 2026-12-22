/**
 * Packs the anatomy meshes for download: positions on a 0.01 mm grid inside each
 * part, 10-bit normals and triangles in meshopt's coding, then gzip.
 *
 *   node src/components/experiences/worlds/human-atlas/tools/pack-models.mjs <folder with the unpacked atlas>
 *
 * The folder holds the earlier atlas.json and body-*.bin.gz (Float32 positions,
 * Int16 normals, Uint32 indices per part), as in Git before 2026-12-22.
 * Read by unpackChunk() in model-download.ts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'

await MeshoptEncoder.ready
const source = process.argv[2]
const target = resolve(import.meta.dirname, '../../../../../../public/assets/human-atlas/models')
const atlas = JSON.parse(readFileSync(join(source, 'atlas.json'), 'utf8'))
mkdirSync(target, { recursive: true })
let worst = 0, before = 0, after = 0

atlas.chunks = atlas.chunks.map((chunk, number) => {
  const file = readFileSync(join(source, basename(chunk.gzip)))
  const { buffer, byteOffset, byteLength } = gunzipSync(file)
  const raw = buffer.slice(byteOffset, byteOffset + byteLength)
  const parts = atlas.parts.filter(part => part.chunk === number)
  const vertices = parts.reduce((sum, part) => sum + part.vertexCount, 0), corners = parts.reduce((sum, part) => sum + part.indexCount, 0)
  const positions = new Uint16Array(vertices * 4), normals = new Float32Array(vertices * 4), indices = new Uint32Array(corners)
  let firstVertex = 0, firstIndex = 0
  for (const part of parts) {
    const p = new Float32Array(raw, part.positions, part.vertexCount * 3), n = new Int16Array(raw, part.normals, part.vertexCount * 3)
    const order = new Uint32Array(raw.slice(part.indices, part.indices + part.indexCount * 4))
    const [remap, used] = MeshoptEncoder.reorderMesh(order, true, true)
    const low = part.bounds[0], step = Math.max(1e-5, ...part.bounds[1].map((high, axis) => (high - low[axis]) / 65535))
    for (let v = 0; v < part.vertexCount; v += 1) {
      if (remap[v] === 0xffffffff) continue
      const at = (firstVertex + remap[v]) * 4
      for (let axis = 0; axis < 3; axis += 1) {
        positions[at + axis] = Math.min(65535, Math.max(0, Math.round((p[v * 3 + axis] - low[axis]) / step)))
        normals[at + axis] = n[v * 3 + axis] / 32767
        worst = Math.max(worst, Math.abs(positions[at + axis] * step + low[axis] - p[v * 3 + axis]))
      }
    }
    for (let i = 0; i < order.length; i += 1) indices[firstIndex + i] = order[i] + firstVertex
    Object.assign(part, { step, firstVertex, firstIndex, vertexCount: used })
    delete part.positions; delete part.normals; delete part.indices
    firstVertex += used; firstIndex += part.indexCount
  }
  const streams = [
    MeshoptEncoder.encodeVertexBuffer(new Uint8Array(positions.buffer, 0, firstVertex * 8), firstVertex, 8),
    MeshoptEncoder.encodeVertexBuffer(MeshoptEncoder.encodeFilterOct(normals.subarray(0, firstVertex * 4), firstVertex, 8, 10), firstVertex, 8),
    MeshoptEncoder.encodeIndexBuffer(new Uint8Array(indices.buffer), corners, 4),
  ]
  const packed = gzipSync(Buffer.concat(streams), { level: 9 })
  writeFileSync(join(target, `body-${number}.gz`), packed)
  before += file.length; after += packed.length
  console.log(number, file.length, '→', packed.length, streams.map(stream => stream.length).join(' '))
  return { url: `/assets/human-atlas/models/body-${number}.gz`, bytes: packed.length, vertices: firstVertex, indices: corners, streams: streams.map(stream => stream.length) }
})
const round = value => Number(value.toPrecision(9))
for (const part of atlas.parts) part.bounds = part.bounds.map(corner => corner.map(round))
writeFileSync(join(target, 'atlas.json'), JSON.stringify(atlas))
console.log(`${(before / 1048576).toFixed(1)} → ${(after / 1048576).toFixed(1)} MB, positions within ${(worst * 1000).toFixed(4)} mm`)
