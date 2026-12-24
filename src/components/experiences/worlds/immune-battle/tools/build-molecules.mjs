/**
 * Turns measured protein structures into one small file of points; the skins
 * are worked out from them in the browser (`molecules.ts`).
 *
 *   node src/components/experiences/worlds/immune-battle/tools/build-molecules.mjs <folder for the downloads>
 *
 * 4FQR  haemagglutinin of influenza A/Hong Kong/1/1968 (H3N2) held by the human antibody C05
 * 4GZO  neuraminidase of influenza A/Tanzania/205/2010 (H3N2)
 * 1HZH  a complete human antibody (IgG1)
 * 1OGA  a human T cell receptor on HLA-A2 with a piece of the influenza matrix protein (GILGFVFTL)
 * 6JXR  a human T cell receptor with its CD3 partners, down through the membrane
 * 1AO7, 2BNR, 3GSN  three other human receptors that also read HLA-A2, but know other pieces
 *
 * PDB files are CC0. Lengths are nanometres. Haemagglutinin and neuraminidase
 * stand on y = 0, where the skin of the virus is; the receptor hangs from the
 * middle of the membrane of its cell at y = 0 and points up.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url)), cache = resolve(process.argv[2] ?? 'node_modules/.cache/immune-battle-pdb'), target = resolve(here, '../art/molecules.bin')
const letters = { ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V' }

async function read(id, file = `${id}.cif.gz`) {
  const path = join(cache, file)
  if (!existsSync(path)) {
    mkdirSync(cache, { recursive: true })
    const answer = await fetch(`https://files.rcsb.org/download/${file}`); if (!answer.ok) throw new Error(`${file}: ${answer.status}`)
    writeFileSync(path, Buffer.from(await answer.arrayBuffer()))
  }
  const lines = gunzipSync(readFileSync(path)).toString().split('\n'), column = {}, chains = new Map()
  let i = lines.findIndex(line => line.startsWith('_atom_site.'))
  for (let k = 0; lines[i].startsWith('_atom_site.'); i++, k++) column[lines[i].trim().slice(11)] = k
  for (; lines[i] && lines[i][0] !== '#'; i++) {
    const f = lines[i].match(/"[^"]*"|\S+/g)
    if (f[column.group_PDB] !== 'ATOM' || f[column.type_symbol] === 'H' || !['.', 'A'].includes(f[column.label_alt_id])) continue
    const name = f[column.auth_asym_id], seq = +f[column.label_seq_id]
    let chain = chains.get(name); if (!chain) chains.set(name, chain = { name, residues: [] })
    let last = chain.residues.at(-1); if (!last || last.seq !== seq) chain.residues.push(last = { seq, auth: +f[column.auth_seq_id], letter: letters[f[column.label_comp_id]] ?? 'X', atoms: [], ca: null })
    const p = [f[column.Cartn_x], f[column.Cartn_y], f[column.Cartn_z]].map(v => +v / 10), atom = f[column.label_atom_id].replaceAll('"', '')
    last.atoms.push({ atom, p }); if (atom === 'CA') last.ca = p
  }
  for (const chain of chains.values()) chain.residues = chain.residues.filter(r => r.ca)
  return Object.fromEntries(chains)
}
const add = (a, b, s = 1) => a.map((v, k) => v + b[k] * s), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => a.map(v => v / Math.hypot(...a))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mean = list => list.reduce((sum, p) => add(sum, p, 1 / list.length), [0, 0, 0])
/** The turn and shift that best lay one set of points over another (Horn 1987). */
function fit(from, to) {
  const a = mean(from), b = mean(to), m = Array.from({ length: 3 }, () => [0, 0, 0])
  from.forEach((p, i) => { const u = add(p, a, -1), v = add(to[i], b, -1); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r][c] += u[r] * v[c] })
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = m, n = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]], shift = n.flat().reduce((s, v) => s + Math.abs(v), 0)
  let q = [0.5, 0.5, 0.5, 0.5]
  for (let i = 0; i < 20000; i++) { const next = n.map((row, r) => row.reduce((s, v, c) => s + v * q[c], 0) + shift * q[r]), size = Math.hypot(...next); q = next.map(v => v / size) }
  const [w, x, y, z] = q, turn = p => { const t = cross([x, y, z], p).map(v => v * 2); return add(add(p, t, w), cross([x, y, z], t)) }, move = add(b, turn(a), -1), go = p => add(turn(p), move)
  return { go, turn, q, off: Math.sqrt(from.reduce((s, p, i) => s + add(go(p), to[i], -1).reduce((t, v) => t + v * v, 0), 0) / from.length) }
}
/** Pairs up the residues of two chains by their sequences (Needleman and Wunsch). */
function pairs(a, b) {
  const n = a.length, m = b.length, score = Array.from({ length: n + 1 }, (_, i) => new Float32Array(m + 1).fill(0).map((_, j) => -(i + j) * 0.6))
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) score[i][j] = Math.max(score[i - 1][j - 1] + (a[i - 1].letter === b[j - 1].letter ? 2 : -0.7), score[i - 1][j] - 0.6, score[i][j - 1] - 0.6)
  const found = []
  for (let i = n, j = m; i && j;) { const d = a[i - 1].letter === b[j - 1].letter ? 2 : -0.7; if (Math.abs(score[i][j] - score[i - 1][j - 1] - d) < 1e-4) { if (d > 0) found.push([a[i - 1].ca, b[j - 1].ca]); i--; j-- } else if (Math.abs(score[i][j] - score[i - 1][j] + 0.6) < 1e-4) i--; else j-- }
  return found
}
const lay = (list, label) => { let used = list; for (let round = 0; round < 4; round++) { const f = fit(used.map(p => p[0]), used.map(p => p[1])); const kept = list.filter(([a, b]) => Math.hypot(...add(f.go(a), b, -1)) < 0.3); if (kept.length < 20) { console.log(label, 'fit', f.off.toFixed(3)); return f } used = kept } const f = fit(used.map(p => p[0]), used.map(p => p[1])); console.log(label, 'laid over with', used.length, 'residues,', f.off.toFixed(3), 'nm off'); return f }
/** The axis that turns one copy into the next. */
function axis(a, b) {
  const f = fit(a.map(r => r.ca), b.map(r => r.ca)), way = unit(f.q.slice(1)), angle = 2 * Math.acos(Math.min(1, Math.abs(f.q[0])))
  const p = mean(a.map(r => r.ca)), p2 = f.go(p), middle = add(p, p2).map(v => v / 2), flat = add(add(p2, p, -1), way, -dot(add(p2, p, -1), way)), out = unit(cross(way, flat)), h = Math.hypot(...flat) / 2 / Math.tan(angle / 2)
  // The centre lies to one side of the line between the copies; whichever side is left alone by the turn is right.
  const at = [add(middle, out, h), add(middle, out, -h)].sort((u, v) => Math.hypot(...cross(add(f.go(u), u, -1), way)) - Math.hypot(...cross(add(f.go(v), v, -1), way)))[0]
  return { way, at, angle: angle * 180 / Math.PI }
}
/** Stands a direction upright, with a point of the axis at the origin. */
function upright(way, at, face) {
  const y = unit(way), x = unit(add(face, y, -dot(face, y))), z = cross(x, y)
  return p => { const d = add(p, at, -1); return [dot(d, x), dot(d, y), dot(d, z)] }
}

const parts = [], streams = []
/** `fine` keeps every atom; otherwise two points stand for each residue. */
function keep(name, residues, change, { fine = false, copies = 1, reach } = {}) {
  const points = residues.flatMap(({ atoms, ca }) => { if (fine) return atoms.map(a => a.p); const side = atoms.filter(a => !['N', 'CA', 'C', 'O'].includes(a.atom)).map(a => a.p); return side.length ? [ca, mean(side)] : [ca] }).map(change)
  parts.push({ name, count: points.length, ...(fine ? { fine } : {}), ...(copies > 1 ? { copies } : {}), ...reach })
  let last = [0, 0, 0]
  for (const p of points) { const now = p.map(v => Math.round(v / 0.01)); streams.push(now.map((v, k) => v - last[k])); last = now }
  const y = points.map(p => p[1]); console.log(name.padEnd(8), 'points', points.length, 'from y', Math.min(...y).toFixed(1), 'to', Math.max(...y).toFixed(1), 'reaching', Math.max(...points.map(p => Math.hypot(p[0], p[2]))).toFixed(1))
}

// The spike, three alike around an axis. HA2 ends at the membrane.
const ha = await read('4FQR')
const spin = axis([...ha.A.residues, ...ha.B.residues], [...ha.C.residues, ...ha.D.residues]); console.log('spike: turn of', spin.angle.toFixed(1))
const foot = ha.B.residues.at(-1).ca, head = mean(ha.A.residues.slice(120, 220).map(r => r.ca)), up = dot(add(head, foot, -1), spin.way) > 0 ? spin.way : spin.way.map(v => -v), base = add(spin.at, up, dot(add(foot, spin.at, -1), up))
const standHa = upright(up, base, add(head, base, -1))
keep('head', ha.A.residues, standHa, { copies: 3 }); keep('stem', ha.B.residues, standHa, { copies: 3 })

// The antibody: its arm is laid over the arm that was seen holding the spike.
const igg = await read('1HZH')
{
  const list = [...pairs(igg.H.residues.slice(0, 230), ha.a.residues), ...pairs(igg.L.residues, ha.b.residues)], onto = lay(list, 'antibody'), go = p => standHa(onto.go(p))
  // Kept around its hinge, with the way it stands on the spike.
  const tip = mean(igg.H.residues.slice(20, 110).map(r => r.ca))
  keep('heavy', igg.H.residues, go); keep('light', igg.L.residues, go); keep('heavy2', igg.K.residues, go); keep('light2', igg.M.residues, go)
  console.log('tip of the arm at', go(tip).map(v => v.toFixed(1)).join(' '), 'tail at', go(mean(igg.H.residues.slice(-80).map(r => r.ca))).map(v => v.toFixed(1)).join(' '))
}

// The second protein of the coat, four alike.
const na = await read('4GZO', '4GZO-assembly1.cif.gz'), four = Object.values(na); console.log('neuraminidase copies', four.length, four.map(c => c.name).join())
{
  const a = four[0].residues, middle = mean(four.flatMap(c => c.residues.map(r => r.ca)))
  let best = null; for (const other of four.slice(1)) { const x = axis(a, other.residues); if (Math.abs(x.angle - 90) < 3) best = x }
  const start = a[0].ca, way = dot(add(start, middle, -1), best.way) < 0 ? best.way : best.way.map(v => -v), low = Math.min(...a.map(r => dot(add(r.ca, best.at, -1), way)))
  keep('na', a, upright(way, add(best.at, way, low), add(mean(a.map(r => r.ca)), best.at, -1)), { copies: 4 })
}

// The receptor with its partners in the membrane, and on top of it the receptor seen holding a piece of the virus.
const whole = await read('6JXR'), held = await read('1OGA')
{
  // The stretch that crosses the membrane: the two zeta chains are almost nothing else.
  const zeta = ['a', 'b'].flatMap(c => whole[c].residues), helix = c => { const r = whole[c].residues.map(q => q.ca), k = Math.floor(r.length / 2); return unit(add(mean(r.slice(k)), mean(r.slice(0, k)), -1)) }
  const body = mean(['m', 'n'].flatMap(c => whole[c].residues.slice(0, 200).map(r => r.ca))), core = mean(zeta.map(r => r.ca)); let way = unit(add(helix('a'), helix('b'))); if (dot(way, add(body, core, -1)) < 0) way = way.map(v => -v)
  const stand = upright(way, core, add(mean(whole.n.residues.slice(0, 200).map(r => r.ca)), core, -1))
  const list = [...pairs(held.D.residues.slice(110), whole.m.residues), ...pairs(held.E.residues.slice(115), whole.n.residues)], onto = lay(list, 'receptor'), go = p => stand(onto.go(p))
  const low = (chain, limit) => whole[chain].residues.filter(r => stand(r.ca)[1] < limit)
  const cut = Math.min(...[...held.D.residues, ...held.E.residues].map(r => go(r.ca)[1])); console.log('receptor ends at', cut.toFixed(1))
  // Only the outer half differs from cell to cell; the rest is the same in all of them.
  const half = { D: 111, E: 114 }
  keep('alpha', held.D.residues.slice(half.D), go, { fine: true }); keep('beta', held.E.residues.slice(half.E), go, { fine: true })
  const tip = (name, a, b, change) => { keep(`${name}A`, a, change, { fine: true }); keep(`${name}B`, b, change, { fine: true }) }
  tip('flu', held.D.residues.slice(0, half.D), held.E.residues.slice(0, half.E), go)
  for (const [name, id, a, b] of [['tax', '1AO7', 'D', 'E'], ['eso', '2BNR', 'D', 'E'], ['cmv', '3GSN', 'A', 'B']]) {
    const other = await read(id), first = other[a].residues.slice(0, half.D), then = other[b].residues.slice(0, half.E)
    const over = lay([...pairs(first, held.D.residues.slice(0, half.D)), ...pairs(then, held.E.residues.slice(0, half.E))], id); tip(name, first, then, p => go(over.go(p)))
  }
  keep('alphaRoot', low('m', cut + 0.3), stand, { fine: true }); keep('betaRoot', low('n', cut + 0.3), stand, { fine: true })
  for (const c of ['a', 'b', 'd', 'e', 'f', 'g']) keep(`cd3${c}`, whole[c].residues, stand, { fine: true })
  keep('mhc', held.A.residues, go, { fine: true }); keep('b2m', held.B.residues, go, { fine: true }); keep('piece', held.C.residues, go, { fine: true })
  const end = go(held.A.residues.at(-1).ca); console.log('the holder ends at', end.map(v => v.toFixed(1)).join(' '), 'its piece sits at', go(mean(held.C.residues.map(r => r.ca))).map(v => v.toFixed(1)).join(' '))
}

const count = streams.length, body = Buffer.alloc(count * 6)
// Low bytes first, then high bytes, one direction after another: neighbours are alike, so it packs well.
for (let k = 0; k < 3; k++) streams.forEach((p, i) => { body[k * count + i] = p[k] & 255; body[(k + 3) * count + i] = p[k] >> 8 & 255 })
const header = Buffer.from(JSON.stringify({ quantum: 0.01, parts })), size = Buffer.alloc(4); size.writeUInt32LE(header.length)
const packed = gzipSync(Buffer.concat([size, header, body]), { level: 9 }); mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, packed); console.log(count, 'points,', packed.length, 'bytes')
