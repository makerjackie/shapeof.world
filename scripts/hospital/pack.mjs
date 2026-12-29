// node pack.mjs <repo> <arrays dir> <world dir> [map size] : arrays from export.py to the two files the page loads
import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, src, out, mapSize = '2048', quality = '84'] = process.argv.slice(2)
const { MeshoptEncoder: E, MeshoptDecoder: D } = await import(pathToFileURL(join(repo, 'node_modules/meshoptimizer/index.js')).href); await E.ready; await D.ready
const sharp = createRequire(join(repo, 'package.json'))(join(repo, 'node_modules/.pnpm/sharp@0.34.5/node_modules/sharp'))
const f32 = n => { const b = readFileSync(join(src, n)); return new Float32Array(b.buffer, b.byteOffset, b.length / 4) }, u32 = n => { const b = readFileSync(join(src, n)); return new Uint32Array(b.buffer, b.byteOffset, b.length / 4) }
// Walls to a millimetre, furniture to four.
const place = (d, o, p, g = 1) => { d.setUint16(o, Math.round((p[0] + 32) / 64 * 65535 / g) * g, true); d.setUint16(o + 2, Math.round((p[1] + 8) / 64 * 65535 / g) * g, true); d.setUint16(o + 4, Math.round((p[2] + 32) / 64 * 65535 / g) * g, true) }
const near = (d, o, p) => { for (let k = 0; k < 3; k++) d.setUint16(o + k * 2, Math.round((p[k] + 2) / 4 * 65535 / 8) * 8, true) }
const writers = {
  // position, light map place, colour, tag, lamp group
  shell: [10, (d, o, r) => { place(d, o, r); d.setUint16(o + 6, Math.round(r[3] * 65535), true); d.setUint16(o + 8, Math.round(r[4] * 65535), true); for (let k = 0; k < 3; k++) d.setUint8(o + 10 + k, r[5 + k]); d.setUint8(o + 13, r[8]); d.setUint8(o + 14, r[9]) }],
  // position, light on it, lamp group, colour, what glows
  props: [11, (d, o, r) => { place(d, o, r, 4); for (let k = 0; k < 3; k++) d.setUint8(o + 6 + k, Math.min(255, Math.round(r[3 + k] / 6) * 6)); d.setUint8(o + 9, r[6]); for (let k = 0; k < 3; k++) d.setUint8(o + 10 + k, r[7 + k]); d.setUint8(o + 13, r[10]) }],
  // position, limb, which side, two joints, normal, part
  figure: [14, (d, o, r) => { near(d, o, r); d.setUint8(o + 6, r[6]); for (let k = 0; k < 3; k++) d.setUint8(o + 7 + k, Math.round(r[7 + k])); for (let k = 0; k < 3; k++) d.setInt8(o + 10 + k, Math.max(-127, Math.min(127, Math.round(r[3 + k] * 127)))); d.setUint8(o + 13, r[10]) }],
  // position, colour, normal
  trolley: [14, (d, o, r) => { near(d, o, r); for (let k = 0; k < 3; k++) d.setUint8(o + 6 + k, r[11 + k]); for (let k = 0; k < 3; k++) d.setInt8(o + 10 + k, Math.max(-127, Math.min(127, Math.round(r[3 + k] * 127)))) }],
}
const files = { building: ['shell', 'man', 'woman', 'staff', 'elder', 'lying', 'trolley', 'lower'], middle: ['middle'], wards: ['upper'] }
for (const [file, names] of Object.entries(files)) {
const parts = []
for (const name of names) {
  const half = ['lower', 'middle', 'upper'].includes(name), from = half ? 'props' : name, [width, write] = writers[from] ?? writers.figure, f = f32(from + '.f32')
  let idx = u32(from + '.u32')
  // Furniture comes by storey: the emergency department and the basement, the laboratory and theatre, the wards.
  if (half) { const keep = []; for (let i = 0; i < idx.length; i += 3) { const y = Math.max(f[idx[i] * width + 1], f[idx[i + 1] * width + 1], f[idx[i + 2] * width + 1]); if (name === (y >= 11.3 ? 'upper' : y >= 3.9 ? 'middle' : 'lower')) keep.push(idx[i], idx[i + 1], idx[i + 2]) } idx = new Uint32Array(keep) }
  const n = f.length / width, v = new Uint8Array(n * 16), d = new DataView(v.buffer)
  for (let i = 0; i < n; i++) write(d, i * 16, f.subarray(i * width, i * width + width))
  const seen = new Map(), index = new Uint32Array(idx.length), keep = [], used = new Uint8Array(n); for (const i of idx) used[i] = 1
  const id = new Uint32Array(n); for (let i = 0; i < n; i++) if (used[i]) { const key = Buffer.from(v.buffer, i * 16, 16).toString('latin1'); let j = seen.get(key); if (j === undefined) { j = keep.length; seen.set(key, j); keep.push(i) } id[i] = j }
  for (let i = 0; i < idx.length; i++) index[i] = id[idx[i]]
  const [remap, unique] = E.reorderMesh(index, true, true), sorted = new Uint8Array(unique * 16); keep.forEach((from, j) => { if (remap[j] !== 0xffffffff) sorted.set(v.subarray(from * 16, from * 16 + 16), remap[j] * 16) })
  const vb = E.encodeVertexBufferLevel(sorted, unique, 16, 2, 1), ib = E.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4), again = new Uint8Array(unique * 16); D.decodeVertexBuffer(again, unique, 16, vb); if (Buffer.compare(again, sorted)) throw new Error('packing changed ' + name)
  parts.push(Buffer.from(new Uint32Array([unique, index.length, vb.length, ib.length]).buffer), vb, ib); console.log(name, unique, 'corners', index.length / 3, 'triangles', vb.length + ib.length, 'bytes')
}
writeFileSync(join(out, file + '.bin'), Buffer.concat(parts))
}
const meta = JSON.parse(readFileSync(join(src, 'meta.json'), 'utf8')), S = meta.size, m = +mapSize
let im = sharp(readFileSync(join(src, 'map.rgb')), { raw: { width: S, height: S, channels: 3 } }); if (m !== S) im = im.resize(m, m, { kernel: 'lanczos3' })
await im.webp({ quality: +quality, smartSubsample: true, effort: 6 }).toFile(join(out, 'light.webp'))
const probe = readFileSync(join(src, 'probe.u8'))
writeFileSync(join(out, 'layout.json'), JSON.stringify({ levels: meta.levels, bays: meta.bays, bedZ: meta.bedz, seats: meta.seats.map(s => s.map(n => +n.toFixed(2))), extra: [meta.extra, meta.extraz], probe: probe.toString('base64') }) + '\n')
for (const f of ['building.bin', 'middle.bin', 'wards.bin', 'light.webp', 'layout.json']) console.log(f, statSync(join(out, f)).size)
