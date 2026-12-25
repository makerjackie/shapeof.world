/** Reads structures from the Protein Data Bank (CC0) and lays them over one another. Lengths are nanometres. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

export const add = (a, b, s = 1) => a.map((v, k) => v + b[k] * s), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], length = a => Math.hypot(...a), unit = a => a.map(v => v / length(a))
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mean = list => list.reduce((sum, p) => add(sum, p, 1 / list.length), [0, 0, 0])
export const far = (a, b) => length(add(a, b, -1))

const split = line => line.match(/'(?:[^']|'(?=\S))*'|"[^"]*"|\S+/g)
/** Chains by their author names. `residues` holds the polymer, `extra` everything bound to it except water. */
export async function read(cache, id, file = `${id}.cif.gz`) {
  const path = join(cache, file)
  if (!existsSync(path)) { mkdirSync(cache, { recursive: true }); const answer = await fetch(`https://files.rcsb.org/download/${file}`); if (!answer.ok) throw new Error(`${file}: ${answer.status}`); writeFileSync(path, Buffer.from(await answer.arrayBuffer())) }
  const lines = gunzipSync(readFileSync(path)).toString().split('\n'), col = {}, chains = {}
  let i = lines.findIndex(line => line.startsWith('_atom_site.'))
  for (let k = 0; lines[i].startsWith('_atom_site.'); i++, k++) col[lines[i].trim().slice(11)] = k
  for (; lines[i] && lines[i][0] !== '#'; i++) {
    const f = split(lines[i]), comp = f[col.label_comp_id]
    if (f[col.type_symbol] === 'H' || comp === 'HOH' || !['.', '?', 'A'].includes(f[col.label_alt_id])) continue
    const chain = chains[f[col.auth_asym_id]] ??= { name: f[col.auth_asym_id], entity: f[col.label_entity_id], residues: [], extra: [] }
    const list = f[col.label_seq_id] === '.' ? chain.extra : chain.residues, seq = +f[col.auth_seq_id]
    let last = list.at(-1); if (!last || last.seq !== seq || last.comp !== comp) list.push(last = { seq, comp, atoms: [] })
    last.atoms.push({ atom: f[col.label_atom_id].replaceAll('"', ''), kind: f[col.type_symbol], p: [+f[col.Cartn_x] / 10, +f[col.Cartn_y] / 10, +f[col.Cartn_z] / 10] })
  }
  for (const c of Object.values(chains)) for (const r of c.residues) r.mark = (r.atoms.find(a => a.atom === 'CA') ?? r.atoms.find(a => a.atom === "C4'") ?? r.atoms[0]).p
  return chains
}

/** The turn and shift that best lay one set of points over another (Horn 1987). */
export function fit(from, to) {
  const a = mean(from), b = mean(to), m = [0, 1, 2].map(() => [0, 0, 0])
  from.forEach((p, i) => { const u = add(p, a, -1), v = add(to[i], b, -1); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r][c] += u[r] * v[c] })
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = m, n = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]], shift = n.flat().reduce((s, v) => s + Math.abs(v), 0)
  let q = [0.5, 0.5, 0.5, 0.5]
  for (let i = 0; i < 20000; i++) { const next = n.map((row, r) => row.reduce((s, v, c) => s + v * q[c], 0) + shift * q[r]), size = Math.hypot(...next); q = next.map(v => v / size) }
  const [w, ...v] = q, turn = p => { const t = cross(v, p).map(x => x * 2); return add(add(p, t, w), cross(v, t)) }, move = add(b, turn(a), -1), go = p => add(turn(p), move)
  return { go, turn, q, move, off: Math.sqrt(from.reduce((s, p, i) => s + far(go(p), to[i]) ** 2, 0) / from.length) }
}
/** Pairs of marks of the residues two chains share by number. */
export const shared = (a, b) => { const at = new Map(b.residues.map(r => [r.seq, r])); return a.residues.filter(r => at.has(r.seq)).map(r => [r.mark, at.get(r.seq).mark]) }
export const over = (a, b) => { const p = shared(a, b); return fit(p.map(x => x[0]), p.map(x => x[1])) }
/** The axis that turns one copy into the next, and how far it slides along it. */
export function screw({ q, go }, p) {
  const way = unit(q.slice(1)), angle = 2 * Math.atan2(Math.hypot(...q.slice(1)), q[0]), p2 = go(p), slide = dot(add(p2, p, -1), way), flat = add(add(p2, p, -1), way, -slide), out = unit(cross(way, flat)), h = length(flat) / 2 / Math.tan(angle / 2)
  return { way, angle, slide, at: add(add(add(p, way, 0), flat, 0.5), out, h) }
}
/** A frame of three directions: `x`, then as near to `y` as it can be. */
export function frame(x, y, at) { const a = unit(x), b = unit(add(y, a, -dot(a, y))), c = cross(a, b); return p => { const d = add(p, at, -1); return [dot(d, a), dot(d, b), dot(d, c)] } }

/** Collects points by part and writes them small: steps from one point to the next, low bytes first. */
export class Pack {
  quantum = 0.02; parts = []; steps = []; places = []
  /** `copies` are turns and moves of further places the same part stands in. */
  add(group, name, points, { tone = 0, copies = [], ...more } = {}) {
    this.parts.push({ group, name, tone, count: points.length, ...(copies.length ? { copies: copies.length } : {}), ...more })
    let last = [0, 0, 0]; for (const p of points) { const now = p.map(v => Math.round(v / this.quantum)); this.steps.push(now.map((v, k) => v - last[k])); last = now }
    for (const c of copies) this.places.push(...c.q.slice(1), c.q[0], ...c.move)
  }
  write(target) {
    const n = this.steps.length, body = Buffer.alloc(n * 6), places = Buffer.from(new Float32Array(this.places).buffer)
    for (let k = 0; k < 3; k++) this.steps.forEach((p, i) => { body[k * n + i] = p[k] & 255; body[(k + 3) * n + i] = p[k] >> 8 & 255 })
    const header = Buffer.from(JSON.stringify({ quantum: this.quantum, parts: this.parts })), size = Buffer.alloc(4); size.writeUInt32LE(header.length)
    const out = gzipSync(Buffer.concat([size, header, body, places]), { level: 9 }); writeFileSync(target, out); console.log(target.split('/').at(-1), n, 'points', this.parts.length, 'parts', out.length, 'bytes')
  }
}
/** A tighter cloud for the close views: four points for a nucleotide, three for a large amino acid. */
export const fine = residues => residues.flatMap(r => {
  const side = r.atoms.filter(a => !spine.has(a.atom)).map(a => a.p)
  if (r.atoms.some(a => a.atom === "C1'")) { const sugar = r.atoms.filter(a => a.atom.includes("'")).map(a => a.p), p = r.atoms.find(a => a.atom === 'P'), s = mean(sugar), far_ = side.length ? side.reduce((m, q) => far(q, s) > far(m, s) ? q : m) : null; return [...(p ? [p.p] : []), s, ...(side.length ? [mean(side), mean([far_, mean(side)])] : [])] }
  if (!side.length) return [r.mark]
  if (side.length < 5) return [r.mark, mean(side)]
  const tip = side.reduce((m, q) => far(q, r.mark) > far(m, r.mark) ? q : m); return [r.mark, mean(side.filter(q => q !== tip)), tip]
})
const spine = new Set(['N', 'CA', 'C', 'O', 'OXT', 'P', 'OP1', 'OP2', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "O2'", "C1'"])
/** Every atom. */
export const every = residues => residues.flatMap(r => r.atoms.map(a => a.p))
/** Two points for each residue: the spine and the middle of the side chain; nucleotides get phosphate, sugar and base. */
export const coarse = residues => residues.flatMap(r => {
  const side = r.atoms.filter(a => !spine.has(a.atom)).map(a => a.p)
  if (r.atoms.some(a => a.atom === "C1'")) { const sugar = r.atoms.filter(a => a.atom.includes("'")).map(a => a.p), p = r.atoms.find(a => a.atom === 'P'); return [...(p ? [p.p] : []), mean(sugar), ...(side.length ? [mean(side)] : [])] }
  return side.length ? [r.mark, mean(side)] : [r.mark]
})
