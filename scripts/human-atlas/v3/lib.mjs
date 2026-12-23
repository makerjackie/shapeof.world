// Readers for the raw data: every mesh becomes { name, path, label, pos, idx } in metres, y up, z front.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer'
await S.ready
export const D = process.env.HUMAN_ATLAS_DATA
export function weld(pos, idx, q = 1e-6) {
  const n = pos.length / 3, size = 1 << Math.ceil(Math.log2(n * 2 + 4)), table = new Int32Array(size).fill(-1), map = new Uint32Array(n), out = []; let m = 0
  const K = new Int32Array(n * 3); for (let i = 0; i < n * 3; i++) K[i] = Math.round(pos[i] / q)
  const first = new Uint32Array(n)
  for (let v = 0; v < n; v++) { const a = K[v * 3], b = K[v * 3 + 1], c = K[v * 3 + 2]; let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0 & size - 1
    for (;;) { const t = table[h]; if (t < 0) { table[h] = m; first[m] = v; map[v] = m++; break } const w = first[t]; if (K[w * 3] === a && K[w * 3 + 1] === b && K[w * 3 + 2] === c) { map[v] = t; break } h = h + 1 & size - 1 } }
  const p = new Float32Array(m * 3); for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = pos[first[i] * 3 + k]
  const I = []; for (let t = 0; t < idx.length; t += 3) { const a = map[idx[t]], b = map[idx[t + 1]], c = map[idx[t + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c) }
  return { pos: p, idx: Uint32Array.from(I) }
}
export function box(p) { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { if (p[i + k] < lo[k]) lo[k] = p[i + k]; if (p[i + k] > hi[k]) hi[k] = p[i + k] } return [lo, hi] }
const mul = (a, b) => { const r = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) for (let k = 0; k < 4; k++) r[c * 4 + w] += a[k * 4 + w] * b[c * 4 + k]; return r }
const local = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], [t, u, v] = n.translation ?? [0, 0, 0]
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, t, u, v, 1] }
export function glb(file, keep = () => true) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), at = 28 + n, out = []
  const read = (i, C, comps) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], o = at + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), s = v.byteStride && v.byteStride !== comps * T.BYTES_PER_ELEMENT ? v.byteStride : 0
    if (s) { const r = new C(a.count * comps); for (let q = 0; q < a.count; q++) for (let k = 0; k < comps; k++) r[q * comps + k] = b.readFloatLE(o + q * s + k * 4); return r }
    return C.from(new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + a.count * comps * T.BYTES_PER_ELEMENT))) }
  const walk = (i, M, path) => { const x = j.nodes[i], W = mul(M, local(x)), P = [...path, x.name]
    if (x.mesh !== undefined && keep(x.name, path)) { const pos = [], idx = []; for (const m of j.meshes[x.mesh].primitives) { const base = pos.length / 3, p = read(m.attributes.POSITION, Float32Array, 3); for (let v = 0; v < p.length; v += 3) for (let k = 0; k < 3; k++) pos.push(W[k] * p[v] + W[4 + k] * p[v + 1] + W[8 + k] * p[v + 2] + W[12 + k]); for (const q of read(m.indices, Uint32Array, 1)) idx.push(q + base) } out.push({ name: x.name, path: path.join('/'), ...weld(pos, idx) }) }
    x.children?.forEach(c => walk(c, W, P)) }
  j.scenes[j.scene ?? 0].nodes.forEach(i => walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [])); return out
}
export function stl(file) { const b = readFileSync(file), n = b.readUInt32LE(80), p = new Float32Array(n * 9); for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) p[t * 9 + k] = b.readFloatLE(84 + t * 50 + 12 + k * 4); return weld(p, Uint32Array.from({ length: n * 3 }, (_, i) => i), 1e-3) }
export const simple = (m, e) => { const idx = S.simplify(m.idx, m.pos, 3, 0, e, ['ErrorAbsolute'])[0]; return { ...m, idx: idx.length >= Math.min(60, m.idx.length) ? idx : m.idx } }
// One file holding many meshes, so that the big sources are read once.
export function save(file, list) { const head = [], data = []; for (const m of list) { const { pos, idx, ...r } = m; head.push({ ...r, v: pos.length, i: idx.length }); data.push(Buffer.from(pos.buffer, pos.byteOffset, pos.byteLength), Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength)) } const j = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (j.length + 4) % 4) % 4, 32), s = Buffer.alloc(4); s.writeUInt32LE(j.length + pad.length); writeFileSync(file, Buffer.concat([s, j, pad, ...data])) }
export function load(file) { const b = readFileSync(file), n = b.readUInt32LE(0), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); let at = 4 + n; return JSON.parse(b.subarray(4, 4 + n).toString()).map(({ v, i, w, ...r }) => { const pos = new Float32Array(buf, at, v); at += v * 4; const idx = new Uint32Array(buf, at, i); at += i * 4; if (!w) return { ...r, pos, idx }; const extra = new Float32Array(buf, at, w); at += w * 4; return { ...r, pos, idx, w: extra } }) }
export const cached = (name, make) => { const f = `${D}/cache/${name}.bin`; if (!existsSync(f)) save(f, make()); return load(f) }
export const used = m => { const map = new Int32Array(m.pos.length / 3).fill(-1), P = [], I = new Uint32Array(m.idx.length); let n = 0; m.idx.forEach((x, i) => { if (map[x] < 0) { map[x] = n++; P.push(m.pos[x * 3], m.pos[x * 3 + 1], m.pos[x * 3 + 2]) } I[i] = map[x] }); return { ...m, pos: Float32Array.from(P), idx: I } }
export const labels = sex => { const t = readFileSync(`${D}/hra/${sex}.csv`, 'utf8').split(/\r?\n/); return t }
export const hra = sex => cached('hra-' + sex, () => glb(`${D}/hra/${sex}.glb`).map(m => used(simple(m, 1e-4))))
const walkDir = d => readdirSync(d).flatMap(f => statSync(d + '/' + f).isDirectory() ? walkDir(d + '/' + f) : [d + '/' + f])
export const bones = sex => cached('bones-' + sex, () => walkDir(`${D}/bones/visible_human_3d_models/CT/Mesh/${sex === 'male' ? '01_Male' : '02_Female'}`).filter(f => f.endsWith('.stl')).map(f => used(simple({ name: f.split('/').pop().slice(0, -4), path: f.split('/').at(-2), ...stl(f) }, .1))))
