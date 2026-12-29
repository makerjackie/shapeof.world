/**
 * Turns the CC BY 4.0 triceratops by wojciechmiedziocha into the three files the last day uses.
 * node scripts/last-day/build-triceratops.mjs source.glb
 *
 * - Turns the model y-up with the head along +z, drops its eyeballs (drawn in code) and the skirts of the jaw.
 * - Writes how much each point follows the head and the jaw, and what is horn, as an extra attribute.
 * - Packs the occlusion into the blue of the normal map; 1024 px webp.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const need = createRequire(import.meta.url), store = path.resolve('node_modules/.pnpm'), sharp = need(path.join(store, fs.readdirSync(store).find(d => /^sharp@/.test(d)), 'node_modules/sharp'))
const out = 'src/components/experiences/worlds/last-day/assets/', b = fs.readFileSync(process.argv[2]), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n)
const read = i => {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], A = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], step = v.byteStride ?? size * A.BYTES_PER_ELEMENT, from = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), all = new A(a.count * size)
  for (let k = 0; k < a.count; k++) all.set(new A(bin.buffer.slice(from + k * step, from + k * step + size * A.BYTES_PER_ELEMENT)), k * size)
  return all
}
const p = j.meshes[0].primitives[0], pos = read(p.attributes.POSITION), nor = read(p.attributes.NORMAL), uv = read(p.attributes.TEXCOORD_0), index = read(p.indices), count = pos.length / 3
for (const v of [pos, nor]) for (let i = 0; i < v.length; i += 3) { const y = v[i + 1]; v[i + 1] = v[i + 2]; v[i + 2] = -y }
// connected pieces
const up = Array.from({ length: count }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
for (let t = 0; t < index.length; t += 3) { const a = root(index[t]); up[root(index[t + 1])] = a; up[root(index[t + 2])] = root(a) }
const box = new Map()
for (let i = 0; i < count; i++) { const r = root(i), q = box.get(r) ?? { lo: [9, 9, 9], hi: [-9, -9, -9], n: 0 }; q.n++; for (let k = 0; k < 3; k++) { q.lo[k] = Math.min(q.lo[k], pos[i * 3 + k]); q.hi[k] = Math.max(q.hi[k], pos[i * 3 + k]) } box.set(r, q) }
const smooth = (a, c, x) => { const t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t) }
const kindOf = q => q.lo[1] > 1.06 && q.hi[2] < 1.5 && q.n === 65 ? 'eye' : q.hi[2] - q.lo[2] > 2 || q.hi[2] < .9 ? 'body'
  : q.lo[1] > 1.1 && q.lo[2] > 1.4 || q.lo[1] > .8 && q.lo[2] > 1.7 ? 'horn' : q.hi[1] < .8 && q.lo[2] > 1.5 && q.n > 20 ? 'jaw' : q.lo[1] < .52 && q.lo[2] < 1.1 ? 'throat' : 'head'
const kinds = [...box].map(([r, q]) => [r, kindOf(q)]), kind = new Map(kinds)
console.log(Object.entries(Object.groupBy(kinds, k => k[1])).map(([k, l]) => `${k} ${l.length}`).join(', '))
const part = new Uint8Array(count * 4)
for (let i = 0; i < count; i++) {
  const k = kind.get(root(i)), z = pos[i * 3 + 2], y = pos[i * 3 + 1]
  const head = k === 'body' || k === 'throat' ? smooth(.5, 1.04, z) : 1, jaw = k === 'jaw' ? 1 : k === 'throat' ? smooth(1.24, 1.5, z) : 0
  // the beak: the front of the upper and lower jaw
  const horn = k === 'horn' ? 1 : (k === 'head' || k === 'jaw') && z > 1.74 && y < .8 ? smooth(1.74, 1.8, z) * smooth(.80, .74, y) : 0
  part.set([head * 255, jaw * 255, horn * 255, 255], i * 4)
}
const keep = []; for (let t = 0; t < index.length; t += 3) if (kind.get(root(index[t])) !== 'eye') keep.push(index[t], index[t + 1], index[t + 2])
const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]) }
// header: counts, then the box; then positions (u16 x4), normals (i8 x4), uv (u16 x2), parts (u8 x4), index (u16)
const head = Buffer.alloc(32); head.writeUInt32LE(count, 0); head.writeUInt32LE(keep.length, 4); [...lo, ...hi].forEach((v, i) => head.writeFloatLE(v, 8 + i * 4))
const P = new Uint16Array(count * 4), N = new Int8Array(count * 4), U = new Uint16Array(count * 2)
for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round((pos[i * 3 + k] - lo[k]) / (hi[k] - lo[k]) * 65535); N[i * 4 + k] = Math.round(nor[i * 3 + k] * 127) } for (let k = 0; k < 2; k++) U[i * 2 + k] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + k])) * 65535) }
fs.writeFileSync(`${out}triceratops.bin`, Buffer.concat([head, ...[P, N, U, part, Uint16Array.from(keep)].map(a => Buffer.from(a.buffer))]))
const image = i => { const v = j.bufferViews[j.images[j.textures[i].source].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) }, m = j.materials[0]
await sharp(image(m.pbrMetallicRoughness.baseColorTexture.index)).removeAlpha().webp({ quality: 84, smartSubsample: true }).toFile(`${out}triceratops-skin.webp`)
const [normal, shade] = await Promise.all([m.normalTexture.index, m.occlusionTexture.index].map(i => sharp(image(i)).removeAlpha().raw().toBuffer({ resolveWithObject: true })))
for (let i = 0; i < normal.data.length; i += 3) normal.data[i + 2] = shade.data[i]
await sharp(normal.data, { raw: { width: normal.info.width, height: normal.info.height, channels: 3 } }).webp({ quality: 90, smartSubsample: true }).toFile(`${out}triceratops-form.webp`)
for (const f of ['triceratops.bin', 'triceratops-skin.webp', 'triceratops-form.webp']) console.log(f, fs.statSync(out + f).size)
