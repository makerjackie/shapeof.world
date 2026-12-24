// Packs a mesh of bare positions: node pack-mesh.mjs <repo> <name without ending> <out.bin>. Six bytes a corner over 4 metres, then meshoptimizer.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, name, out] = process.argv.slice(2), { MeshoptEncoder: E } = await import(pathToFileURL(join(repo, 'node_modules/meshoptimizer/index.js')).href); await E.ready
const read = (end, Kind) => { const raw = readFileSync(name + end); return new Kind(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) }
const f = read('.f32', Float32Array), t = read('.u32', Uint32Array), n = f.length / 3, v = new Uint8Array(n * 8), d = new DataView(v.buffer)
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d.setUint16(i * 8 + k * 2, Math.round(Math.min(1, Math.max(0, (f[i * 3 + k] + 2) / 4)) * 65535 / 4) * 4, true)
const seen = new Map(), same = new Uint32Array(n), keep = []
for (let i = 0; i < n; i++) { const key = Buffer.from(v.buffer, i * 8, 8).toString('latin1'); let j = seen.get(key); if (j === undefined) { j = keep.length; seen.set(key, j); keep.push(i) } same[i] = j }
const index = []; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [same[t[i]], same[t[i + 1]], same[t[i + 2]]]; if (a !== b && b !== c && a !== c) index.push(a, b, c) }
const list = new Uint32Array(index), [remap, unique] = E.reorderMesh(list, true, true), sorted = new Uint8Array(unique * 8); keep.forEach((from, j) => { if (remap[j] !== 0xffffffff) sorted.set(v.subarray(from * 8, from * 8 + 8), remap[j] * 8) })
const vb = E.encodeVertexBuffer(sorted, unique, 8), ib = E.encodeIndexBuffer(new Uint8Array(list.buffer), list.length, 4)
writeFileSync(out, Buffer.concat([Buffer.from(new Uint32Array([unique, list.length, vb.length, ib.length]).buffer), vb, ib])); console.log(unique, 'corners', list.length / 3, 'triangles', vb.length + ib.length, 'bytes')
