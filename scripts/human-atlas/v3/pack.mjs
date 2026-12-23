/**
 * Writes the files the page reads: node scripts/human-atlas/v3/pack.mjs <out folder> [only these, e.g. him,ch-heart]
 *   him.bin her.bin            every piece at 1 mm, with names, boxes, origin
 *   him-<system>.bin her-…     the same pieces in detail
 *   ch-<id>.bin                one close-up each, in detail
 *   concepts.bin               named groups for the search, for both bodies
 * gzip over: header length, header, meshopt streams (vertices: 3 steps of a grid + one extra value; triangles).
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder as E, MeshoptSimplifier as S } from 'meshoptimizer'
import { load, D } from './lib.mjs'
await E.ready; await S.ready
const out = process.argv[2], want = process.argv[3]?.split(','); mkdirSync(out, { recursive: true })
export const SYSTEMS = ['skeletal', 'muscular', 'cardiac', 'sensory', 'arterial', 'venous', 'nervous', 'respiratory', 'digestive', 'urinary', 'lymphatic', 'endocrine', 'reproductive', 'breast', 'integumentary', 'clothing', 'connective']
const ORIGIN = ['own', 'moved', 'mirrored', 'bent', 'drawn'], FAR = 2
function measure(p) {
  // The long direction of the part, so that muscles can be drawn with their grain.
  const P = p.pos, n = P.length / 3, c = [0, 0, 0], M = Array(9).fill(0), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; c[k] += x / n; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x }
  for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a * 3 + b] += (P[v * 3 + a] - c[a]) * (P[v * 3 + b] - c[b]) / n
  let x = [.3, 1, .2]; for (let r = 0; r < 60; r++) { const y = [0, 1, 2].map(a => M[a * 3] * x[0] + M[a * 3 + 1] * x[1] + M[a * 3 + 2] * x[2]), l = Math.hypot(...y) || 1; x = y.map(q => q / l) }
  let a = Infinity, b = -Infinity; for (let v = 0; v < n; v++) { const d = x[0] * P[v * 3] + x[1] * P[v * 3 + 1] + x[2] * P[v * 3 + 2]; a = Math.min(a, d); b = Math.max(b, d) }
  const main = [0, 1, 2].reduce((s, a) => s + x[a] * [0, 1, 2].reduce((t, b) => t + M[a * 3 + b] * x[b], 0), 0)
  p.lo = lo; p.hi = hi; p.size = Math.hypot(...hi.map((h, k) => h - lo[k])); p.grain = [...x.map(q => +q.toFixed(3)), +a.toFixed(4), +b.toFixed(4), +(main / (M[0] + M[4] + M[8] || 1)).toFixed(2)]
}
/** Surfaces that end at an open edge get lids, used only to find the inside of a cut: over each opening, or towards the root of the lung or liver they are a wedge of. */
function lids(p, idx) {
  const n = p.pos.length / 3, seen = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3], key = Math.min(a, b) * n + Math.max(a, b), s = seen.get(key); if (s) s.n++; else seen.set(key, { n: 1, a, b }) }
  const next = new Map(); for (const s of seen.values()) if (s.n === 1) next.set(s.b, s.a); if (!next.size || p.system === 'integumentary' || p.system === 'clothing') return null
  const P = [], I = []; while (next.size) { const start = next.keys().next().value, loop = []; let i = start; while (next.has(i)) { loop.push(i); const j = next.get(i); next.delete(i); i = j } if (loop.length < 3 || i !== start) continue
    const c = p.hub ?? [0, 1, 2].map(k => loop.reduce((s, v) => s + p.pos[v * 3 + k], 0) / loop.length), h = n + P.length / 3; P.push(...c); loop.forEach((v, k) => I.push(v, loop[(k + 1) % loop.length], h)) }
  return I.length ? { pos: P, idx: I } : null
}
const simplify = (p, e) => { let idx = e ? S.simplify(p.idx, p.pos, 3, 0, e, ['ErrorAbsolute'])[0] : p.idx; if (idx.length < 12) idx = p.idx.length < 600 ? p.idx : S.simplify(p.idx, p.pos, 3, 60, 1, ['ErrorAbsolute'])[0]; return idx }
const mesh = (list, low, step, error) => {
  let V = 0, C = 0; const made = list.map(p => {
    const plain = new Uint32Array(simplify(p, error(p))), lid = lids(p, plain), [re, used] = E.reorderMesh(plain, true, true); if (!lid) { const m = { p, idx: plain, re, used, lid: 0, more: [] }; V += used; C += plain.length; return m }
    const n = p.pos.length / 3, idx = new Uint32Array(plain.length + lid.idx.length); idx.set(plain); lid.idx.forEach((v, i) => { idx[plain.length + i] = v < n ? re[v] : used + v - n }); const m = { p, idx, re, used: used + lid.pos.length / 3, lid: lid.idx.length / 3, more: lid.pos, own: used }; V += m.used; C += idx.length; return m
  })
  const q = new Uint16Array(V * 4), I = new Uint32Array(C); let at = 0, base = 0
  for (const { p, idx, re, used, more, own } of made) { const k3 = p.system === 'integumentary' ? 65535 : 65535 / FAR; for (let v = 0; v < re.length; v++) if (re[v] !== 0xffffffff) { const o = (base + re[v]) * 4; for (let k = 0; k < 3; k++) q[o + k] = Math.round((p.pos[v * 3 + k] - low[k]) / step); if (p.w) q[o + 3] = Math.min(65535, Math.round(p.w[v] * k3)) } more.forEach((x, i) => { q[(base + own + Math.floor(i / 3)) * 4 + i % 3] = Math.max(0, Math.round((x - low[i % 3]) / step)) }); for (const x of idx) I[at++] = x + base; base += used }
  const a = E.encodeVertexBuffer(new Uint8Array(q.buffer), V, 8), b = E.encodeIndexBuffer(new Uint8Array(I.buffer), C, 4)
  return { info: { step, vertices: V, corners: C, bytes: [a.length, b.length], counts: made.map(m => m.used), triangles: made.map(m => m.idx.length / 3), ...(made.some(m => m.lid) ? { lids: Object.fromEntries(made.flatMap((m, i) => m.lid ? [[i, m.lid]] : [])) } : {}) }, data: [a, b] }
}
const sum = {}, write = (name, head, data) => { const j = Buffer.from(JSON.stringify(head)), s = Buffer.alloc(4); s.writeUInt32LE(j.length); const g = gzipSync(Buffer.concat([s, j, ...data]), { level: 9 }); writeFileSync(`${out}/${name}.bin`, g); sum[name] = g.length; return g.length }
const lines = []
/** The point where the wedges of a lung or liver meet. */
function hubs(list) {
  for (const [re, inward] of [[/segment.*of left lung$|^left .*segment of (upper|lower|middle) lobe/i, .3], [/segment.*of right lung$|^right .*segment of (upper|lower|middle) lobe/i, .3], [/segment of liver$|lobe of liver$/i, 0]]) {
    const l = list.filter(p => re.test(p.name) && p.system !== 'connective'), c = [0, 0, 0]; let n = 0, mid = 9; if (!l.length) continue; for (const p of l) for (let v = 0; v < p.pos.length; v += 3) { for (let k = 0; k < 3; k++) c[k] += p.pos[v + k]; n++; if (Math.abs(p.pos[v]) < Math.abs(mid)) mid = p.pos[v] }
    const hub = c.map(x => x / n); hub[0] += (mid - hub[0]) * inward; for (const p of l) p.hub = hub
  }
}
function pack(name, list, rough, fine) {
  list.forEach(measure); hubs(list); list = list.map((p, i) => [p, i]).sort((a, b) => SYSTEMS.indexOf(a[0].system) - SYSTEMS.indexOf(b[0].system) || a[1] - b[1]).map(x => x[0])
  const low = [0, 1, 2].map(k => Math.min(...list.map(p => p.lo[k])) - .001), high = [0, 1, 2].map(k => Math.max(...list.map(p => p.hi[k])) + .001), step = Math.max(...high.map((h, k) => h - low[k])) / 65535
  const systems = SYSTEMS.filter(s => list.some(p => p.system === s)), first = [], meshes = {}, sizes = {}; let tr = 0, tf = 0
  for (const s of systems) { const l = list.filter(p => p.system === s), r = mesh(l, low, fine ? Math.max(step, 1e-4) : step, rough); meshes[s] = r.info; first.push(...r.data); tr += r.info.corners / 3; if (fine) { const m = mesh(l, low, step, fine); sizes[s] = write(`${name}-${s}`, { mesh: m.info }, m.data); tf += m.info.corners / 3 } }
  const opt = (k, f) => list.some(p => p[k]) ? { [k]: Object.fromEntries(list.map((p, i) => [i, p[k]]).filter(x => x[1]).map(([i, x]) => [i, f ? f(x) : x])) } : {}
  const size = write(name, { low, systems, sizes, meshes, parts: { id: list.map(p => p.id), name: list.map(p => p.name), concept: list.map(p => p.concept === p.id ? 0 : p.concept), system: list.map(p => systems.indexOf(p.system)), box: list.map(p => [...p.lo, ...p.hi].map(x => Math.round(x * 1e5))), grain: list.map(p => p.grain), origin: list.map(p => ORIGIN.indexOf(p.origin)).join(''), ...opt('zh'), ...opt('tint'), ...opt('group') } }, first)
  lines.push(`${name}: ${list.length} pieces, ${(size / 1024).toFixed(0)} KB, ${(tr / 1000).toFixed(0)}k triangles` + (fine ? `; detail ${(Object.values(sizes).reduce((a, b) => a + b, 0) / 1048576).toFixed(2)} MB, ${(tf / 1e6).toFixed(2)}M: ` + Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}`).join(', ') : '')); console.log(lines.at(-1)); return list
}
const go = n => !want || want.includes(n)
let him, her
if (go('him') || go('concepts')) him = pack('him', load(`${D}/cache/body-him.bin`), p => p.system === 'clothing' ? 3e-4 : Math.min(1e-3, p.size * 8e-3), p => Math.min(1.2e-4, p.size * 3.5e-4))
if (go('her') || go('concepts')) her = pack('her', load(`${D}/cache/body-her.bin`), p => p.system === 'clothing' ? 3e-4 : p.group ? Math.min(1.5e-3, p.size * 2e-2) : Math.min(1e-3, p.size * 8e-3), p => p.group ? 3e-4 : Math.min(1.4e-4, p.size * 3.5e-4))
if (go('concepts')) {
  const { concepts } = JSON.parse(readFileSync(new URL('../../../public/assets/human-atlas/models/atlas.json', import.meta.url), 'utf8'))
  const at = l => { const m = new Map(); l.forEach((p, i) => { for (const k of [p.id, p.name.toLowerCase()]) m.set(k, [...m.get(k) ?? [], i]) }); return m }, A = at(him), B = at(her), names = new Map(him.map(p => [p.id, p.name.toLowerCase()]))
  // Groups her own organs belong to, where the names of the two sources differ.
  const own = { heart: p => p.system === 'cardiac', brain: p => !!p.group, liver: p => p.system === 'digestive' && /liver|hepat.*segment|lobe|segment/i.test(p.name) && !/duct/.test(p.name), pancreas: p => /pancrea|uncinate/i.test(p.name), spleen: p => /spleen/i.test(p.name), 'urinary bladder': p => /bladder|trigone/i.test(p.name) && p.system === 'urinary', trachea: p => /^trachea|tracheal|carina/i.test(p.name), 'left lung': p => p.origin === 'own' && p.system === 'respiratory' && p.lo[0] > 0 && /segment|lobe|lung/i.test(p.name), 'right lung': p => p.origin === 'own' && p.system === 'respiratory' && p.hi[0] < .02 && /segment|lobe|lung/i.test(p.name), 'left kidney': p => /kidney|renal (column|pyramid|papilla|pelvis)|calyx/i.test(p.name) && p.lo[0] > 0, 'right kidney': p => /kidney|renal (column|pyramid|papilla|pelvis)|calyx/i.test(p.name) && p.hi[0] < 0 }
  const list = concepts.map(c => { const h = [...new Set(c.elements.flatMap(e => A.get(e) ?? []))], f = own[c.name.toLowerCase()], b = [...new Set(f ? her.flatMap((p, i) => f(p) ? [i] : []) : [...c.elements.flatMap(e => [...B.get(e) ?? [], ...B.get(names.get(e)) ?? []]), ...B.get(c.name.toLowerCase()) ?? []])]; return [c.id, c.name, h, b] })
  // Groups that only her model has.
  for (const [id, name, zh, re] of [['FMA17558', 'Uterus', '子宫', /^(body|fundus|horns|lower segment|cervix|anterior wall|posterior wall) of uterus$/i], ['FMA18245', 'Uterine tube', '输卵管', /uterine tube$/i], ['FMA9601', 'Breast', '乳房', /./]]) { const old = list.findIndex(c => c[1].toLowerCase() === name.toLowerCase()); if (old >= 0) list.splice(old, 1); list.push([id, name, [], her.flatMap((p, i) => (name === 'Breast' ? p.system === 'breast' : re.test(p.name)) ? [i] : []), zh]) }
  const seen = new Set(list.map(c => c[1].toLowerCase()))
  for (const [l, k] of [[him, 2], [her, 3]]) l.forEach((p, i) => { const n = p.name.toLowerCase(); if (seen.has(n)) return; seen.add(n); const c = [p.concept || p.id, p.name, [], []]; c[2] = A.get(n) ?? []; c[3] = B.get(n) ?? []; if (p.zh) c.push(p.zh); list.push(c) })
  console.log('concepts', list.length, (write('concepts', { concepts: list }, []) / 1024).toFixed(0), 'KB', 'heart', list.find(c => c[1] === 'heart').slice(2).map(x => x.length), 'liver', list.find(c => c[1].toLowerCase() === 'liver').slice(2).map(x => x.length), 'brain', list.find(c => c[1].toLowerCase() === 'brain').slice(2).map(x => x.length))
}
for (const id of 'heart,brain,eye,lungs,liver,gut,kidneys,womb,breast,placenta,testis,node,spine,hand,foot,skull,pelvis'.split(',')) if (go('ch-' + id)) {
  const l = load(`${D}/cache/ch-${id === 'kidneys' ? 'kidney' : id}.bin`); let a = [9, 9, 9], b = [-9, -9, -9]; for (const m of l) for (let i = 0; i < m.pos.length; i++) { a[i % 3] = Math.min(a[i % 3], m.pos[i]); b[i % 3] = Math.max(b[i % 3], m.pos[i]) } const span = Math.max(...a.map((x, k) => b[k] - x))
  pack('ch-' + id, l, p => Math.min({ brain: 2.2e-4, breast: 2e-4, spine: 3e-4, pelvis: 3e-4, skull: 2.5e-4 }[id] ?? span * 6e-4, p.size * 2e-3))
}
console.log('all files', (Object.values(sum).reduce((a, b) => a + b, 0) / 1048576).toFixed(2), 'MB')
