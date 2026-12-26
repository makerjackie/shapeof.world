// node pack.mjs raw/ heart.bin : whole steps of 1/256 mm, meshopt coding, then gzip. Read by load.ts.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'
await MeshoptEncoder.ready
const [src, out] = process.argv.slice(2), meta = JSON.parse(readFileSync(src + '/meta.json')), read = (f, T) => { const b = readFileSync(`${src}/${f}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const streams = []; let total = 0
const push = u8 => { const at = total; streams.push(Buffer.from(u8)); total += u8.length; return [at, u8.length] }
meta.parts = [] // the walls and valves come from skin/ now
for (const p of meta.parts) {
  const f = read(p.name + '.f', Uint32Array), [remap, used] = MeshoptEncoder.reorderMesh(f, true, true), D = Object.fromEntries('vnskmt'.split('').map(k => [k, read(p.name + '.' + k, Float32Array)]))
  const quad = (a, per, w) => { const o = new Int16Array(used * 4); for (let i = 0; i < p.n; i++) { const j = remap[i]; if (j === 0xffffffff) continue; for (let c = 0; c < 3; c++) o[j * 4 + c] = Math.max(-32768, Math.min(32767, Math.round(a[i * 3 + c] * per))); if (w) o[j * 4 + 3] = Math.round(w[i] * 32) } return MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), used, 8) }
  const n4 = new Float32Array(used * 4); for (let i = 0; i < p.n; i++) { const j = remap[i]; if (j !== 0xffffffff) for (let c = 0; c < 3; c++) n4[j * 4 + c] = D.n[i * 3 + c] }
  Object.assign(p, { n: used, i: f.length, position: push(quad(D.v, 256, D.t)), normal: push(MeshoptEncoder.encodeVertexBuffer(MeshoptEncoder.encodeFilterOct(n4, used, 4, 8), used, 4)), squeeze: push(quad(D.s, 64)), kick: push(quad(D.k, 64)), index: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(f.buffer), f.length, 4)) })
  if (p.moves) p.move = push(quad(D.m, 128)); delete p.f; delete p.moves
}
const head = Buffer.from(JSON.stringify(meta)), size = Buffer.alloc(4); size.writeUInt32LE(head.length)
const packed = gzipSync(Buffer.concat([size, head, ...streams]), { level: 9 }); writeFileSync(out, packed); console.log('header', head.length, 'meshes', total, 'packed', packed.length)
