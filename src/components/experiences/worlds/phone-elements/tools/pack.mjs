// node pack.mjs <repo> <folder with .v and .i> <out.bin> <bytes a corner> [parts…]: joins the parts into one file, squeezed with meshoptimizer.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const [repo, dir, out, size, ...only] = process.argv.slice(2), stride = Number(size), { MeshoptEncoder: E } = await import(pathToFileURL(`${repo}/node_modules/meshoptimizer/index.js`).href); await E.ready
const names = only.length ? only : Object.keys(JSON.parse(readFileSync(`${dir}/parts.json`, 'utf8'))), list = [], chunks = []; let at = 0
for (const name of names) {
  const v = new Uint8Array(readFileSync(`${dir}/${name}.v`)), raw = readFileSync(`${dir}/${name}.i`), index = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), [remap, count] = E.reorderMesh(index, true, true), sorted = new Uint8Array(count * stride)
  for (let i = 0; i < v.length / stride; i++) if (remap[i] !== 0xffffffff) sorted.set(v.subarray(i * stride, (i + 1) * stride), remap[i] * stride)
  const vb = E.encodeVertexBuffer(sorted, count, stride), ib = E.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4); list.push([name, count, index.length, vb.length, ib.length]); chunks.push(vb, ib); at += vb.length + ib.length
}
const extra = `${dir}/bits.bin`; if (existsSync(extra)) { const b = readFileSync(extra); list.push(['bits', b.length / 16, 0, b.length, 0]); chunks.push(b); at += b.length }
const head = Buffer.from(JSON.stringify(list)); writeFileSync(out, Buffer.concat([Buffer.from(new Uint32Array([head.length]).buffer), head, ...chunks])); console.log(out, at + head.length, 'bytes'); for (const l of list) console.log(l.join(' '))
