#!/usr/bin/env node
/**
 * Offline builder for the inward molecular assets (no dependencies; run on a Mac, not in the browser).
 *
 *   SRC=~/sow-assets/scale-of-everything/v1/inward-src node tools/build-inward.mjs
 *
 * Inputs (PDB archive, CC0 1.0 — https://www.rcsb.org/pages/usage-policy):
 *   1KX5.cif  nucleosome core particle NCP147, 1.9 Å (Davey, Sargent, Luger, Mäder, Richmond 2002, J Mol Biol 319:1097)
 *   1BNA.cif  B-DNA dodecamer CGCGAATTCGCG (Drew, Wing, Takano, Broka, Tanaka, Itakura, Dickerson 1981, PNAS 78:2179)
 * Download: https://files.rcsb.org/download/1KX5.cif, https://files.rcsb.org/download/1BNA.cif
 *
 * Outputs (src/components/experiences/worlds/scale-of-everything/assets/inward/):
 *   nucleosome.bin   every heavy polymer atom of 1KX5 (model 1, first altloc), in the nucleosome's own
 *                    frame: x = superhelix axis, z = dyad axis (pointing at the central base pair), origin
 *                    = centroid of the DNA. Layout (little endian): Int16 x[N], y[N], z[N] in pm;
 *                    Uint8 element[N] (0 C, 1 N, 2 O, 3 P, 4 S); Uint8 group[N] (0 DNA backbone,
 *                    1 DNA base, 2 H3, 3 H4, 4 H2A, 5 H2B); Uint16 residue[N] (running residue index).
 *   nucleosome.json  counts, the HOME carbon (index and position), the two DNA end base-pair frames
 *                    (for attaching linker DNA), and two B-DNA base-pair templates from 1BNA in a helix
 *                    frame (z = helix axis, origin on the axis) with the measured rise and twist.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const SRC = (process.env.SRC ?? '~/sow-assets/scale-of-everything/v1/inward-src').replace(/^~/, homedir())
const OUT = process.env.OUT ? resolve(process.env.OUT) : resolve(here, '../assets/inward')
mkdirSync(OUT, { recursive: true })

// ---------- mmCIF ----------
function tokens(line) {
  const out = []
  let i = 0
  while (i < line.length) {
    const c = line[i]
    if (c === ' ' || c === '\t') { i++; continue }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < line.length && !(line[j] === c && (j + 1 === line.length || line[j + 1] === ' '))) j++
      out.push(line.slice(i + 1, j))
      i = j + 1
    } else {
      let j = i
      while (j < line.length && line[j] !== ' ' && line[j] !== '\t') j++
      out.push(line.slice(i, j))
      i = j
    }
  }
  return out
}

function atomSite(path) {
  const lines = readFileSync(path, 'utf8').split('\n')
  const cols = []
  const rows = []
  let inLoop = false
  for (const l of lines) {
    if (l.startsWith('_atom_site.')) { cols.push(l.trim().slice(11)); inLoop = true; continue }
    if (inLoop && (l.startsWith('ATOM') || l.startsWith('HETATM'))) {
      const t = tokens(l)
      const r = {}
      cols.forEach((c, k) => (r[c] = t[k]))
      rows.push(r)
    } else if (inLoop && cols.length && l.startsWith('#')) inLoop = false
  }
  return rows
}

// ---------- small linear algebra ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => Math.hypot(a[0], a[1], a[2])
const unit = (a) => mul(a, 1 / norm(a))
const centroid = (ps) => mul(ps.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / ps.length)
const matVec = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]]
const transpose = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]]
const matMul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]))

/** Symmetric eigen-decomposition (Jacobi). Returns {values, vectors (columns)}. */
function eigSym(A) {
  const n = A.length
  const a = A.map((r) => r.slice())
  const v = a.map((_, i) => a.map((_, j) => (i === j ? 1 : 0)))
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2
    if (off < 1e-22) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-30) continue
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q])
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q]
          v[k][p] = c * vkp - s * vkq
          v[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  return { values: a.map((r, i) => r[i]), vectors: v }
}

/** Best rotation R and translation t with R·p + t ≈ q (Horn's quaternion method). */
function kabsch(P, Q) {
  const cp = centroid(P), cq = centroid(Q)
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  for (let i = 0; i < P.length; i++) {
    const p = sub(P[i], cp), q = sub(Q[i], cq)
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += p[a] * q[b]
  }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ]
  const { values, vectors } = eigSym(N)
  let best = 0
  for (let i = 1; i < 4; i++) if (values[i] > values[best]) best = i
  const [w, x, y, z] = [0, 1, 2, 3].map((k) => vectors[k][best])
  const R = [
    [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z],
  ]
  const t = sub(cq, matVec(R, cp))
  let rms = 0
  for (let i = 0; i < P.length; i++) rms += norm(sub(add(matVec(R, P[i]), t), Q[i])) ** 2
  return { R, t, rms: Math.sqrt(rms / P.length) }
}

/** Screw axis of a rigid motion x → R·x + t: unit direction u, a point on the axis, rotation angle, slide along u. */
function screw(R, t) {
  const angle = Math.acos(Math.max(-1, Math.min(1, (R[0][0] + R[1][1] + R[2][2] - 1) / 2)))
  const u = unit([R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]])
  const slide = dot(t, u)
  // (I − R)·p = t − slide·u, solved in the plane ⟂ u (least squares with a tiny ridge along u).
  const b = sub(t, mul(u, slide))
  const A = [[1 - R[0][0], -R[0][1], -R[0][2]], [-R[1][0], 1 - R[1][1], -R[1][2]], [-R[2][0], -R[2][1], 1 - R[2][2]]]
  const AtA = matMul(transpose(A), A).map((r, i) => r.map((v, j) => v + (i === j ? 0 : 0) + u[i] * u[j]))
  const Atb = matVec(transpose(A), b)
  const p = solve3(AtA, Atb)
  return { u, point: p, angle, slide }
}

function solve3(M, b) {
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  const D = det(M)
  return [0, 1, 2].map((k) => det(M.map((r, i) => r.map((v, j) => (j === k ? b[i] : v)))) / D)
}

// ---------- shared definitions ----------
const ELEMENT = { C: 0, N: 1, O: 2, P: 3, S: 4 }
const BACKBONE = new Set(['P', 'OP1', 'OP2', 'OP3', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "C1'"])
const SUGAR_FIT = ['P', 'OP1', 'OP2', "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "C1'"]
const xyz = (r) => [+r.Cartn_x / 10, +r.Cartn_y / 10, +r.Cartn_z / 10] // Å → nm

function polymerAtoms(rows) {
  return rows.filter((r) => r.group_PDB === 'ATOM' && (r.pdbx_PDB_model_num ?? '1') === '1' && (r.label_alt_id === '.' || r.label_alt_id === 'A') && r.type_symbol !== 'H')
}

// ---------- 1BNA: base-pair templates and the B-DNA step ----------
const bnaRows = polymerAtoms(atomSite(resolve(SRC, '1BNA.cif')))
const nt = (rows, chain, seq) => rows.filter((r) => r.auth_asym_id === chain && +r.auth_seq_id === seq)
const bnaPair = (k) => ({ a: nt(bnaRows, 'A', k), b: nt(bnaRows, 'B', 25 - k) })
const fitAtoms = (pair) => {
  const pts = []
  const names = []
  for (const [tag, list] of [['a', pair.a], ['b', pair.b]]) {
    for (const n of SUGAR_FIT) {
      const r = list.find((x) => x.auth_atom_id === n)
      if (r) { pts.push(xyz(r)); names.push(`${tag}:${n}`) }
    }
  }
  return { pts, names }
}
function matched(A, B) {
  const P = [], Q = []
  A.names.forEach((n, i) => {
    const j = B.names.indexOf(n)
    if (j >= 0) { P.push(A.pts[i]); Q.push(B.pts[j]) }
  })
  return { P, Q }
}

const steps = []
for (let k = 3; k <= 9; k++) {
  const { P, Q } = matched(fitAtoms(bnaPair(k)), fitAtoms(bnaPair(k + 1)))
  const f = kabsch(P, Q)
  steps.push({ k, rms: f.rms, ...screw(f.R, f.t) })
}
const rise = steps.reduce((s, x) => s + x.slide, 0) / steps.length
const twist = steps.reduce((s, x) => s + x.angle, 0) / steps.length
console.log('1BNA steps (nm, deg):', steps.map((x) => `${x.k}:${x.slide.toFixed(3)}/${((x.angle * 180) / Math.PI).toFixed(1)} rms ${x.rms.toFixed(3)}`).join('  '))
console.log(`mean rise ${rise.toFixed(4)} nm, twist ${((twist * 180) / Math.PI).toFixed(2)}°`)

/** A base-pair template in its helix frame: z = local helix axis (5'→3' of strand a), origin on the axis, x toward the C1'–C1' midpoint. */
function template(k) {
  const lo = steps.find((x) => x.k === k - 1)
  const hi = steps.find((x) => x.k === k)
  const u = unit(add(mul(lo.u, Math.sign(lo.slide)), mul(hi.u, Math.sign(hi.slide))))
  const pair = bnaPair(k)
  const c1a = xyz(pair.a.find((r) => r.auth_atom_id === "C1'"))
  const c1b = xyz(pair.b.find((r) => r.auth_atom_id === "C1'"))
  const mid = mul(add(c1a, c1b), 0.5)
  const axisPt = mul(add(lo.point, hi.point), 0.5)
  const origin = add(axisPt, mul(u, dot(sub(mid, axisPt), u)))
  const x = unit(sub(sub(mid, origin), mul(u, dot(sub(mid, origin), u))))
  const y = cross(u, x)
  const toLocal = (p) => { const d = sub(p, origin); return [dot(d, x), dot(d, y), dot(d, u)] }
  const atoms = []
  for (const [strand, list] of [[0, pair.a], [1, pair.b]]) {
    for (const r of list) {
      if (!(r.type_symbol in ELEMENT)) continue
      const p = toLocal(xyz(r))
      atoms.push({ name: `${strand ? 'b' : 'a'}:${r.auth_atom_id}`, p: p.map((v) => +v.toFixed(4)), el: ELEMENT[r.type_symbol], g: BACKBONE.has(r.auth_atom_id) ? 0 : 1 })
    }
  }
  return { bp: `${pair.a[0].auth_comp_id}-${pair.b[0].auth_comp_id}`, atoms }
}
const templates = [template(4), template(6)]
console.log('templates:', templates.map((t) => `${t.bp} ${t.atoms.length} atoms`).join(', '))

// ---------- 1KX5: the nucleosome ----------
const kxRows = polymerAtoms(atomSite(resolve(SRC, '1KX5.cif')))
const GROUP_BY_ENTITY = { 3: 2, 4: 3, 5: 4, 6: 5 }
const dnaRows = kxRows.filter((r) => r.label_entity_id === '1' || r.label_entity_id === '2')
const centre = centroid(dnaRows.map(xyz))
const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
for (const r of dnaRows) {
  const d = sub(xyz(r), centre)
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cov[a][b] += d[a] * d[b]
}
const E = eigSym(cov)
let small = 0
for (let i = 1; i < 3; i++) if (E.values[i] < E.values[small]) small = i
let axisX = [0, 1, 2].map((k) => E.vectors[k][small])
const pairAt = (seq) => ({ a: nt(kxRows, 'I', seq), b: nt(kxRows, 'J', -seq) })
const dyadPair = pairAt(0)
const dyadPt = centroid([...dyadPair.a, ...dyadPair.b].map(xyz))
let axisZ = sub(dyadPt, centre)
axisZ = unit(sub(axisZ, mul(axisX, dot(axisZ, axisX))))
const axisY = cross(axisZ, axisX)
const local = (p) => { const d = sub(p, centre); return [dot(d, axisX), dot(d, axisY), dot(d, axisZ)] }

const resIndex = new Map()
const atoms = kxRows.filter((r) => r.type_symbol in ELEMENT).map((r) => {
  const rk = `${r.auth_asym_id}:${r.auth_seq_id}`
  if (!resIndex.has(rk)) resIndex.set(rk, resIndex.size)
  const dna = r.label_entity_id === '1' || r.label_entity_id === '2'
  return {
    p: local(xyz(r)),
    el: ELEMENT[r.type_symbol],
    g: dna ? (BACKBONE.has(r.auth_atom_id) ? 0 : 1) : GROUP_BY_ENTITY[r.label_entity_id],
    res: resIndex.get(rk),
    name: r.auth_atom_id,
    chain: r.auth_asym_id,
    seq: +r.auth_seq_id,
  }
})
const ext = [0, 1, 2].map((k) => [Math.min(...atoms.map((a) => a.p[k])), Math.max(...atoms.map((a) => a.p[k]))])
console.log(`1KX5: ${atoms.length} heavy atoms, ${resIndex.size} residues; extent (nm) x ${ext[0].map((v) => v.toFixed(2))} y ${ext[1].map((v) => v.toFixed(2))} z ${ext[2].map((v) => v.toFixed(2))}`)

// HOME: a DNA sugar carbon on the outer face of the particle with nothing above it, "above"
// being radially outward from the superhelix axis through that carbon (the particle will stand
// on its edge with this stretch of DNA on top). Line of sight must hold at every zoom level:
// no other atom may reach into the cone of half-angle ~55° above the carbon.
const VDW = [0.17, 0.155, 0.152, 0.18, 0.18]
let home = null
for (let i = 0; i < atoms.length; i++) {
  const c = atoms[i]
  if (c.g !== 0 || c.el !== 0 || !/^C[1-5]'$/.test(c.name)) continue
  const up = unit([0, c.p[1], c.p[2]])
  const e1 = [1, 0, 0]
  const e2 = cross(up, e1)
  let worst = -Infinity
  for (let j = 0; j < atoms.length; j++) {
    if (j === i) continue
    const d = sub(atoms[j].p, c.p)
    const dz = dot(d, up)
    if (dz <= 0) continue
    const rho = Math.hypot(dot(d, e1), dot(d, e2))
    // The column above the carbon (widening with slope 0.35) must be free of every other atom.
    worst = Math.max(worst, VDW[atoms[j].el] + 0.35 * dz - rho)
  }
  // Prefer clear carbons near the middle of the DNA (the dyad side), but clearance first.
  const score = -Math.max(0, worst) * 10 - Math.abs(c.seq) * 0.002 - Math.abs(c.p[0]) * 0.05
  if (!home || score > home.score) home = { i, score, worst, up, name: c.name, chain: c.chain, seq: c.seq, p: c.p }
}
console.log(`HOME carbon: ${home.chain} ${home.seq} ${home.name} index ${home.i} at (${home.p.map((v) => v.toFixed(3)).join(', ')}) nm; up (${home.up.map((v) => v.toFixed(3))}); cone clearance ${(-home.worst).toFixed(3)} nm; radius from axis ${Math.hypot(home.p[1], home.p[2]).toFixed(3)}`)

// DNA end base-pair frames (template convention), z pointing out of the particle.
function endFrame(seqI) {
  const pair = pairAt(seqI)
  const fitPair = { a: pair.a, b: pair.b }
  const tmplFit = { pts: [], names: [] }
  for (const a of templates[0].atoms) if (SUGAR_FIT.includes(a.name.slice(2))) { tmplFit.pts.push(a.p); tmplFit.names.push(a.name) }
  const tgt = { pts: [], names: [] }
  for (const [tag, list] of [['a', fitPair.a], ['b', fitPair.b]]) for (const r of list) if (SUGAR_FIT.includes(r.auth_atom_id)) { tgt.pts.push(local(xyz(r))); tgt.names.push(`${tag}:${r.auth_atom_id}`) }
  const { P, Q } = matched(tmplFit, tgt)
  const f = kabsch(P, Q)
  // Columns of R are the template axes in nucleosome coordinates; origin = t.
  const zAxis = [f.R[0][2], f.R[1][2], f.R[2][2]]
  const out = dot(zAxis, f.t) > 0 ? 1 : -1
  return { seq: seqI, origin: f.t.map((v) => +v.toFixed(4)), R: f.R.map((r) => r.map((v) => +v.toFixed(6))), outward: out, rms: +f.rms.toFixed(4) }
}
const ends = [endFrame(-73), endFrame(73)]
console.log('ends:', ends.map((e) => `seq ${e.seq} origin ${e.origin} outward ${e.outward} rms ${e.rms} nm`).join(' | '))

// Coarse parts for the far 'puck' look: one sphere per 2 bp of DNA (both strands; I k pairs with J −k),
// and one blob per histone chain. resPart[r] = part of residue r (0..73 DNA, 74.. histone chains).
const HISTONE_CHAINS = [...new Set(atoms.filter((a) => a.g >= 2).map((a) => a.chain))].sort()
const resPart = new Array(resIndex.size).fill(0)
for (const a of atoms) {
  if (a.g >= 2) resPart[a.res] = 74 + HISTONE_CHAINS.indexOf(a.chain)
  else resPart[a.res] = Math.min(73, Math.floor(((a.chain === 'I' ? a.seq : -a.seq) + 73) / 2))
}
console.log(`parts: 74 DNA + ${HISTONE_CHAINS.length} histone chains (${HISTONE_CHAINS.join('')})`)

// ---------- write ----------
const N = atoms.length
const buf = Buffer.alloc(N * 10)
let o = 0
for (const k of [0, 1, 2]) for (const a of atoms) { buf.writeInt16LE(Math.round(a.p[k] * 1000), o); o += 2 }
for (const a of atoms) buf.writeUInt8(a.el, o++)
for (const a of atoms) buf.writeUInt8(a.g, o++)
for (const a of atoms) { buf.writeUInt16LE(a.res, o); o += 2 }
writeFileSync(resolve(OUT, 'nucleosome.bin'), buf)
const meta = {
  source: '1KX5 (PDB, CC0 1.0); base-pair templates from 1BNA (PDB, CC0 1.0); built by tools/build-inward.mjs',
  atoms: N,
  residues: resIndex.size,
  frame: 'x = DNA superhelix axis, z = dyad axis (toward the central base pair), origin = DNA centroid; nm',
  home: { index: home.i, chain: home.chain, seq: home.seq, name: home.name, p: home.p.map((v) => +v.toFixed(4)), up: home.up.map((v) => +v.toFixed(6)), clearanceNm: +(-home.worst).toFixed(4) },
  ends,
  resPart,
  rise: +rise.toFixed(5),
  twistRad: +twist.toFixed(5),
  templates: templates.map((t) => ({ bp: t.bp, atoms: t.atoms.map((a) => [...a.p, a.el, a.g]) })),
}
writeFileSync(resolve(OUT, 'nucleosome.json'), JSON.stringify(meta))
console.log(`wrote nucleosome.bin (${buf.length} B) and nucleosome.json (${JSON.stringify(meta).length} B)`)
