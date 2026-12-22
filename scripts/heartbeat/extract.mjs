// node extract.mjs ref/ out/ : the heart and its great vessels from the BodyParts3D atlas, one binary STL per part, metres → millimetres
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { MeshoptDecoder } from 'meshoptimizer'
await MeshoptDecoder.ready
const [src, out] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const atlas = JSON.parse(readFileSync(src + '/atlas.json')), sys = {}
for (const p of atlas.parts) sys[p.system] = (sys[p.system] ?? 0) + 1
console.log(sys, 'sample', JSON.stringify(atlas.parts[0]))
const want = p => p.system === 'cardiac' || /aort|pulmonary (trunk|artery|vein)|vena cava|coronary|interventricular|brachiocephalic|common carotid|subclavian|papillary/i.test(p.name)
const parts = atlas.parts.filter(want), chunks = {}
for (const c of new Set(parts.map(p => p.chunk))) {
  const chunk = atlas.chunks[c], file = `${src}/body-${c}.gz`
  try { readFileSync(file) } catch { execFileSync('curl', ['-s', '-m', '500', '--retry', '3', 'https://sow-assets.01mvp.cn' + chunk.url, '-o', file]) }
  let b = readFileSync(file); if (b[0] === 0x1f) b = gunzipSync(b); const [a, n] = chunk.streams, d = { p: new Uint16Array(chunk.vertices * 4), i: new Uint32Array(chunk.indices) }
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(d.p.buffer), chunk.vertices, 8, b.subarray(0, a)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(d.i.buffer), chunk.indices, 4, b.subarray(a + n)); chunks[c] = d
}
const list = []
for (const p of parts) {
  const d = chunks[p.chunk], tri = p.indexCount / 3, o = Buffer.alloc(84 + tri * 50); o.writeUInt32LE(tri, 80)
  for (let t = 0; t < tri; t++) for (let k = 0; k < 3; k++) { const v = d.i[p.firstIndex + t * 3 + k]; for (let a = 0; a < 3; a++) o.writeFloatLE((d.p[v * 4 + a] * p.step + p.bounds[0][a]) * 1000, 84 + t * 50 + 12 + k * 12 + a * 4) }
  const file = `${String(list.length).padStart(3, '0')}_${p.name.replace(/\W+/g, '_').slice(0, 60)}.stl`; writeFileSync(`${out}/${file}`, o)
  list.push({ file, name: p.name, id: p.id, system: p.system, tri, lo: p.bounds[0].map(v => +(v * 1000).toFixed(1)), hi: p.bounds[1].map(v => +(v * 1000).toFixed(1)) })
}
writeFileSync(out + '/list.json', JSON.stringify(list, null, 1)); for (const l of list) console.log(l.file, l.system, l.tri, l.lo.join(','), l.hi.join(','))
