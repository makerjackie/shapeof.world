// Packs the room's meshes: node pack-mesh.mjs <repo> <in.f32...> <out.bin>. 16 bytes a corner, rounded to half a millimetre, then compressed with meshoptimizer.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, ...files] = process.argv.slice(2), out = files.pop()
const { MeshoptEncoder: E, MeshoptDecoder: D } = await import(pathToFileURL(join(repo, 'node_modules/meshoptimizer/index.js')).href); await E.ready; await D.ready
const parts = []
for (const file of files) {
  const raw = readFileSync(file), f = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), n = f.length / 11, v = new Uint8Array(n * 16), d = new DataView(v.buffer)
  for (let i = 0; i < n; i++) {
    const o = i * 11, p = i * 16; for (let k = 0; k < 3; k++) d.setUint16(p + k * 2, Math.min(65535, Math.round((f[o + k] + 4) / 8 * 65535 / 6) * 6), true)
    d.setUint8(p + 6, Math.round(f[o + 8] * 255)); d.setUint8(p + 7, f[o + 10] ? Math.round(f[o + 10]) : Math.round(f[o + 9] * 255))
    for (let k = 0; k < 3; k++) d.setInt8(p + 8 + k, Math.max(-127, Math.min(127, Math.round(f[o + 3 + k] * 127 / 6) * 6))); for (let k = 0; k < 2; k++) d.setUint16(p + 12 + k * 2, Math.min(65535, Math.round(Math.min(1, Math.max(0, f[o + 6 + k])) * 65535 / 16) * 16), true)
  }
  const seen = new Map(), index = new Uint32Array(n), keep = []
  for (let i = 0; i < n; i++) { const key = Buffer.from(v.buffer, i * 16, 16).toString('latin1'); let j = seen.get(key); if (j === undefined) { j = keep.length; seen.set(key, j); keep.push(i) } index[i] = j }
  const [remap, unique] = E.reorderMesh(index, true, true), sorted = new Uint8Array(unique * 16); keep.forEach((from, j) => { if (remap[j] !== 0xffffffff) sorted.set(v.subarray(from * 16, from * 16 + 16), remap[j] * 16) })
  const vb = E.encodeVertexBufferLevel(sorted, unique, 16, 2, 1), ib = E.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4), head = new Uint32Array([unique, index.length, vb.length, ib.length])
  // Level 3 loses bits in meshoptimizer 1.0.1, so make sure everything comes back.
  const again = new Uint8Array(unique * 16); D.decodeVertexBuffer(again, unique, 16, vb); if (Buffer.compare(again, sorted)) throw new Error('packing changed the mesh')
  parts.push(Buffer.from(head.buffer), vb, ib); console.log(file, unique, 'corners', index.length / 3, 'triangles', vb.length + ib.length, 'bytes')
}
writeFileSync(out, Buffer.concat(parts))
