/**
 * Packs the anatomy again for a quick start:
 *
 *   node scripts/human-atlas/pack.mjs <folder with atlas.json and body-N.gz of v1> <out folder>
 *
 * first.bin          all parts, simplified to 1 mm, with names: enough for the whole body on screen
 * <system>.bin       the same parts in full detail (at most 0.1 mm off, less for small ones)
 * concepts.bin       every named concept and its parts, for the search
 *
 * Seams in the source meshes are welded and normals are left out; the browser works them out again.
 * Each file is gzip over: header length, header, meshopt streams. Read by atlas-file.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer'
import { decode } from './decode.mjs'
await E.ready; await S.ready
const [src, out] = process.argv.slice(2), atlas = await decode(src); mkdirSync(out, { recursive: true })
const SYSTEMS = ['skeletal', 'muscular', 'cardiac', 'sensory', 'arterial', 'venous', 'nervous', 'respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'reproductive', 'integumentary', 'connective']
// The published sorting put some muscles among the bones, the brain's ventricles in the heart and the blocks of the liver among the veins.
const MOVE = [
  [/^(left |right )?(fibularis|subscapularis|tibialis|levator scapulae)|pharyngeal constrictor|palatopharyngeus|salpingopharyngeus|stylopharyngeus/i, 'muscular'], [/iliotibial tract|flexor retinaculum|costal cartilage|intervertebral disk/i, 'connective'],
  [/^hepatovenous segment/i, 'digestive'], [/lateral ventricle|third ventricle|fourth ventricle|interventricular foramen|choroid plexus of cerebral/i, 'nervous'], [/lacrimal bone|inferior nasal concha/i, 'skeletal'],
]
for (const p of atlas.parts) { const to = MOVE.find(([re]) => re.test(p.name)); if (to && to[1] !== p.system) p.system = to[1] }
const parts = atlas.parts.slice().sort((a, b) => SYSTEMS.indexOf(a.system) - SYSTEMS.indexOf(b.system) || a.chunk - b.chunk || a.firstVertex - b.firstVertex)
const low = [0, 1, 2].map(k => Math.min(...parts.map(p => p.bounds[0][k])) - .01), high = [0, 1, 2].map(k => Math.max(...parts.map(p => p.bounds[1][k])) + .01), span = Math.max(...high.map((h, k) => h - low[k]))
// The figure wears plain shorts. They are a mesh of our own, wrapped around the hips like a taut cloth, and the skin under them is left out.
{
  const skin = parts.find(p => p.name === 'Skin'), TOP = .985, SPLIT = .8, HEM = .7, N = 96, rows = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)
  const points = []; for (let v = 0; v < skin.vertexCount; v++) { const [x, y, z] = skin.p.subarray(v * 3, v * 3 + 3); if (y < HEM - .03 || y > TOP + .03) continue
    const t = Math.min(1, Math.max(0, (y - .84) / .07)); if (Math.abs(x) < .055 && y > .73 && y < .91 && z > .066 + .02 * t) continue; if (Math.abs(x) < .045 && y < .81 && z > .02) continue
    points.push([x, y, z]) }
  // Hands hang beside the hips, always further out than 18 cm.
  const slice = (y, side) => points.filter(p => Math.abs(p[1] - y) < .014 && Math.abs(p[0]) < .18 && (!side || p[0] * side > 0))
  const tube = (ys, side) => {
    const rings = ys.map(y => { const q = slice(y, side), cx = side ? q.reduce((s, p) => s + p[0], 0) / q.length : 0, zs = q.map(p => p[2]), cz = (Math.min(...zs) + Math.max(...zs)) / 2
      const reach = Array.from({ length: N * 4 }, (_, i) => { const t = i / N / 4 * Math.PI * 2; return Math.max(...q.map(p => (p[0] - cx) * Math.cos(t) + (p[2] - cz) * Math.sin(t))) })
      // Distance to the taut outline in each direction, from its supporting lines.
      return { y, cx, cz, r: Array.from({ length: N }, (_, i) => { const t = i / N * Math.PI * 2; let r = 9; reach.forEach((h, j) => { const c = Math.cos(j / N / 4 * Math.PI * 2 - t); if (c > .05) r = Math.min(r, h / c) }); return r }) } })
    const mix = (k, f) => { const a = rings[Math.max(0, k - 1)], b = rings[k], c = rings[Math.min(rings.length - 1, k + 1)]; return (f(a) + 2 * f(b) + f(c)) / 4 }
    return rings.map((g, k) => ({ y: g.y, at: g.r.map((_, i) => { const r = mix(k, q => (q.r[(i + N - 1) % N] + 2 * q.r[i] + q.r[(i + 1) % N]) / 4) + .004, t = i / N * Math.PI * 2; return [mix(k, q => q.cx) + r * Math.cos(t), mix(k, q => q.cz) + r * Math.sin(t)] }) }))
  }
  const hip = tube(rows(TOP, SPLIT, 24)), legs = [-1, 1].map(s => tube(rows(SPLIT + .004, HEM, 16), s)), P = [], I = []
  const inOutline = (ring, x, z) => { let odd = false; const q = ring.at; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > z !== q[j][1] > z && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) odd = !odd; return odd }
  const covered = (x, y, z) => { if (Math.abs(x) > .18 || y > TOP - .004 || y < HEM + .004) return false; const set = y > SPLIT ? [hip] : legs; return set.some(t => inOutline(t.reduce((a, b) => Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a), x, z)) || y < .92 && y > .73 && Math.abs(x) < .06 && z > -.02 }
  const loft = t => { const base = P.length / 3; for (const g of t) for (const [x, z] of g.at) P.push(x, g.y, z); for (let k = 0; k + 1 < t.length; k++) for (let i = 0; i < N; i++) { const a = base + k * N + i, b = base + k * N + (i + 1) % N; I.push(a, b, a + N, b, b + N, a + N) } }
  loft(hip); legs.forEach(loft)
  const last = hip.at(-1), mid = P.length / 3; P.push(0, SPLIT + .003, 0); for (const [x, z] of last.at) P.push(x * .995, SPLIT + .003, z * .995); for (let i = 0; i < N; i++) I.push(mid, mid + 1 + i, mid + 1 + (i + 1) % N)
  const keep = []; for (let t = 0; t < skin.i.length; t += 3) { const c = [0, 1, 2].map(k => (skin.p[skin.i[t] * 3 + k] + skin.p[skin.i[t + 1] * 3 + k] + skin.p[skin.i[t + 2] * 3 + k]) / 3); if (!covered(...c)) keep.push(skin.i[t], skin.i[t + 1], skin.i[t + 2]) }
  console.log('shorts', I.length / 3, 'triangles; skin', skin.i.length / 3, '->', keep.length / 3, 'widest', Math.max(...hip.flatMap(g => g.at.map(p => Math.abs(p[0])))).toFixed(3))
  const was = skin.vertexCount; skin.p = Float32Array.from([...skin.p, ...P]); skin.vertexCount += P.length / 3; skin.i = Uint32Array.from([...keep, ...I.map(x => x + was)])
  // Unused points would confuse the grain and the size; point them at a used one.
  const used = new Uint8Array(skin.vertexCount); for (const x of skin.i) used[x] = 1; const spare = skin.i[0]; for (let v = 0; v < skin.vertexCount; v++) if (!used[v]) for (let k = 0; k < 3; k++) skin.p[v * 3 + k] = skin.p[spare * 3 + k]
}
for (const p of parts) {
  const seen = new Map(), map = new Uint32Array(p.vertexCount); for (let v = 0; v < p.vertexCount; v++) { const k = `${p.p[v * 3].toFixed(6)},${p.p[v * 3 + 1].toFixed(6)},${p.p[v * 3 + 2].toFixed(6)}`; if (!seen.has(k)) seen.set(k, seen.size); map[v] = seen.get(k) }
  p.pos = new Float32Array(seen.size * 3); for (let v = 0; v < p.vertexCount; v++) for (let k = 0; k < 3; k++) p.pos[map[v] * 3 + k] = p.p[v * 3 + k]
  p.idx = Uint32Array.from(p.i, x => map[x]); p.size = Math.hypot(...p.bounds[1].map((h, k) => h - p.bounds[0][k]))
  // The long direction of the part, so that muscles can be drawn with their grain.
  const n = seen.size, c = [0, 0, 0], M = Array(9).fill(0); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) c[k] += p.pos[v * 3 + k] / n
  for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a * 3 + b] += (p.pos[v * 3 + a] - c[a]) * (p.pos[v * 3 + b] - c[b]) / n
  let x = [.3, 1, .2]; for (let r = 0; r < 60; r++) { const y = [0, 1, 2].map(a => M[a * 3] * x[0] + M[a * 3 + 1] * x[1] + M[a * 3 + 2] * x[2]), l = Math.hypot(...y) || 1; x = y.map(q => q / l) }
  let a = Infinity, b = -Infinity; for (let v = 0; v < n; v++) { const d = x[0] * p.pos[v * 3] + x[1] * p.pos[v * 3 + 1] + x[2] * p.pos[v * 3 + 2]; a = Math.min(a, d); b = Math.max(b, d) }
  const main = [0, 1, 2].reduce((s, a) => s + x[a] * [0, 1, 2].reduce((t, b) => t + M[a * 3 + b] * x[b], 0), 0)
  p.grain = [...x.map(q => +q.toFixed(3)), +a.toFixed(4), +b.toFixed(4), +(main / (M[0] + M[4] + M[8] || 1)).toFixed(2)]
}
const mesh = (list, step, error) => {
  let V = 0, C = 0; const made = list.map(p => {
    let idx = error(p) ? S.simplify(p.idx, p.pos, 3, 0, error(p), ['ErrorAbsolute'])[0] : p.idx; if (idx.length < 12) idx = p.idx.length < 600 ? p.idx : S.simplify(p.idx, p.pos, 3, 60, 1, ['ErrorAbsolute'])[0]
    idx = new Uint32Array(idx); const [re, used] = E.reorderMesh(idx, true, true), m = { p, idx, re, used, at: V }; V += used; C += idx.length; return m
  })
  const q = new Uint16Array(V * 4), I = new Uint32Array(C); let at = 0
  for (const { p, idx, re, at: base } of made) { for (let v = 0; v < re.length; v++) if (re[v] !== 0xffffffff) for (let k = 0; k < 3; k++) q[(base + re[v]) * 4 + k] = Math.round((p.pos[v * 3 + k] - low[k]) / step); for (const x of idx) I[at++] = x + base }
  const a = E.encodeVertexBuffer(new Uint8Array(q.buffer), V, 8), b = E.encodeIndexBuffer(new Uint8Array(I.buffer), C, 4)
  return { info: { step, vertices: V, corners: C, bytes: [a.length, b.length], counts: made.map(m => m.used), triangles: made.map(m => m.idx.length / 3) }, data: [a, b] }
}
let total = 0
const write = (name, head, data) => { const j = Buffer.from(JSON.stringify(head)), s = Buffer.alloc(4); s.writeUInt32LE(j.length); const g = gzipSync(Buffer.concat([s, j, ...data]), { level: 9 }); writeFileSync(`${out}/${name}.bin`, g); total += g.length; console.log(name, (g.length / 1024).toFixed(0), 'KB', head.mesh ? head.mesh.corners / 3 + ' tris' : ''); return g.length }
const first = [], meshes = {}, sizes = {}, fine = span / 65535
for (const s of SYSTEMS) { const list = parts.filter(p => p.system === s); const m = mesh(list, fine, p => Math.min(1e-4, p.size * 3e-4)); sizes[s] = write(s, { mesh: m.info }, m.data); const l = mesh(list, 1e-4, p => Math.min(1e-3, p.size * 8e-3)); meshes[s] = l.info; first.push(...l.data) }
write('first', { low, systems: SYSTEMS, sizes, meshes, parts: { id: parts.map(p => p.id), name: parts.map(p => p.name), concept: parts.map(p => p.conceptId), system: parts.map(p => SYSTEMS.indexOf(p.system)), box: parts.map(p => [...p.bounds[0], ...p.bounds[1]].map(x => Math.round(x * 1e4))), grain: parts.map(p => p.grain) } }, first)
const at = new Map(parts.map((p, i) => [p.id, i])); write('concepts', { concepts: atlas.concepts.map(c => [c.id, c.name, c.elements.map(e => at.get(e))]) }, [])
console.log('total', (total / 1048576).toFixed(2), 'MB')
