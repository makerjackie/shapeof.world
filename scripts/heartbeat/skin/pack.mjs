// node pack2.mjs raw/ out.bin : the skins with unwrapping, two normals and shade. Read by load.ts.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer'
await MeshoptEncoder.ready
const [src, out] = process.argv.slice(2), meta = { parts: JSON.parse(readFileSync(src + '/skins.json')) }, read = (f, T) => { const b = readFileSync(`${src}/${f}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const streams = []; let total = 0
const push = u8 => { const at = total; streams.push(Buffer.from(u8)); total += u8.length; return [at, u8.length] }
for (const p of meta.parts) {
  const f = read(p.name + '.f', Uint32Array), [remap, used] = MeshoptEncoder.reorderMesh(f, true, true), D = k => read(p.name + '.' + k, Float32Array), clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)))
  const quad = (a, per, w, pw) => { const o = new Int16Array(used * 4); for (let i = 0; i < p.n; i++) { const j = remap[i]; if (j === 0xffffffff) continue; for (let c = 0; c < 3; c++) o[j * 4 + c] = clamp(a[i * 3 + c] * per, -32768, 32767); if (w) o[j * 4 + 3] = clamp(w[i] * pw, -32768, 32767) } return MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), used, 8) }
  const oct = (a, w) => { const n = new Float32Array(used * 4); for (let i = 0; i < p.n; i++) { const j = remap[i]; if (j !== 0xffffffff) { for (let c = 0; c < 3; c++) n[j * 4 + c] = a[i * 3 + c]; if (w) n[j * 4 + 3] = w[i] } } return MeshoptEncoder.encodeVertexBuffer(MeshoptEncoder.encodeFilterOct(n, used, 4, 8), used, 4) }
  const uv = p.uv && D('u'), U = new Uint16Array(used * 2); if (uv) for (let i = 0; i < p.n; i++) { const j = remap[i]; if (j !== 0xffffffff) for (let c = 0; c < 2; c++) U[j * 2 + c] = clamp(uv[i * 2 + c] * 65535, 0, 65535) }
  Object.assign(p, { n: used, i: f.length, position: push(quad(D('v'), 256, D('a'), 32767)), normal: push(oct(D('n'))), normal2: push(oct(D('q'), p.when && D('l'))), squeeze: push(quad(D('s'), 512, p.when && D('t'), 32)), kick: push(quad(D('k'), 512, D('w'), 32767)),  index: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(f.buffer), f.length, 4)) }); if (uv) p.uv = push(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(U.buffer), used, 4)); else delete p.uv; if (p.moves) p.move = push(quad(D('m'), 512)); delete p.moves; delete p.f
}
const head = Buffer.from(JSON.stringify(meta)), size = Buffer.alloc(4); size.writeUInt32LE(head.length)
const packed = gzipSync(Buffer.concat([size, head, ...streams]), { level: 9 }); writeFileSync(out, packed); console.log('meshes', total, 'packed', packed.length)
