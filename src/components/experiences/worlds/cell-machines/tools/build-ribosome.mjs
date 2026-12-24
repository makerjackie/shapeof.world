/**
 * The ribosome that builds proteins, cut open, as a small file of points.
 *
 *   node src/components/experiences/worlds/cell-machines/tools/build-ribosome.mjs <folder for the downloads>
 *
 * 6Y0G  a human ribosome with a message and two tRNAs in place
 * 3J8Y  the head of human kinesin-1: the way its chain runs once it has folded
 *
 * x runs along the message, y up the tunnel through which the new chain leaves, z towards the eye. The origin is where
 * the chain is joined. The half towards the eye is left out of the file, except for what has to show.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { add, coarse, cross, dot, every, far, fit, frame, length, mean, Pack, read, unit } from './pdb.mjs'

const here = dirname(fileURLToPath(import.meta.url)), cache = resolve(process.argv[2] ?? 'node_modules/.cache/cell-machines-pdb')
const r = await read(cache, '6Y0G'), chains = Object.values(r), marks = c => c.residues.map(q => q.mark)
const message = r.A4.residues, start = mean(marks(r.C4)), codons = message.map(q => q.mark)
// Which tRNA stands where: the one nearer the far end of the message is the newcomer.
const loop = t => mean(t.residues.filter(q => q.seq >= 34 && q.seq <= 36).map(q => q.mark)), end = message.at(-1).mark, first = message[0].mark
const [a, p] = [r.B4, r.D4].sort((u, v) => far(loop(u), end) - far(loop(v), end)); console.log('A site', a.name, 'P site', p.name, 'loops apart', far(loop(a), loop(p)).toFixed(2), 'chain starts from A end', far(start, a.residues.at(-1).mark).toFixed(2), 'from P end', far(start, p.residues.at(-1).mark).toFixed(2))

// The tunnel: the roomiest way from where the chain is joined to the outside, found on a grid.
const large = chains.filter(c => c.name.startsWith('L')), atoms = large.flatMap(c => every(c.residues)), step = 0.25, reach = 11, n = Math.round(2 * reach / step), low = start.map(v => v - reach), clear = new Float32Array(n ** 3).fill(2)
for (const q of atoms) { const c = q.map((v, k) => (v - low[k]) / step); if (c.some(v => v < -8 || v > n + 8)) continue; for (let z = Math.max(0, Math.ceil(c[2] - 8)); z <= Math.min(n - 1, c[2] + 8); z++) for (let y = Math.max(0, Math.ceil(c[1] - 8)); y <= Math.min(n - 1, c[1] + 8); y++) for (let x = Math.max(0, Math.ceil(c[0] - 8)); x <= Math.min(n - 1, c[0] + 8); x++) { const d = Math.hypot(x - c[0], y - c[1], z - c[2]) * step, i = x + n * (y + n * z); if (d < clear[i]) clear[i] = d } }
// Its far end lies among the proteins uL22, uL23, uL24, uL29 and eL39.
const mouth = mean(['LP', 'LX', 'LY', 'Lh', 'Ll'].map(c => mean(marks(r[c])))), way = unit(add(mouth, start, -1)), at = i => [i % n, Math.floor(i / n) % n, Math.floor(i / n / n)].map((v, k) => low[k] + v * step)
{
  // Dijkstra with buckets: tight places cost much.
  var best = new Float32Array(n ** 3).fill(1e9), from = new Int32Array(n ** 3).fill(-1), heap = []
  const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q } }
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m } } return top }
  const s = start.map((v, k) => Math.round((v - low[k]) / step)), si = s[0] + n * (s[1] + n * s[2]); best[si] = 0; push(0, si); var exit = -1
  while (heap.length) {
    const [c, i] = pop(); if (c > best[i]) continue; const q = at(i), x = i % n, y = Math.floor(i / n) % n, z = Math.floor(i / n / n)
    const on = dot(add(q, start, -1), way); if (clear[i] >= 1.1 && on > 7.5) { exit = i; break }
    if (on < -0.6 || length(add(add(q, start, -1), way, -on)) > 2.4) continue
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy && !dz) continue; const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= n || Y >= n || Z >= n) continue; const j = X + n * (Y + n * Z), w = clear[j]; if (w < 0.24) continue; const cost = c + Math.hypot(dx, dy, dz) * step * (1 + 3 / (w * w * w)) ; if (cost < best[j]) { best[j] = cost; from[j] = i; push(cost, j) } }
  }
}
let tunnel = []; for (let i = exit; i >= 0; i = from[i]) tunnel.unshift(at(i))
for (let k = 0; k < 12; k++) tunnel = tunnel.map((q, i) => i && i < tunnel.length - 1 ? mean([tunnel[i - 1], q, tunnel[i + 1]]) : q)
console.log('tunnel', tunnel.length, 'points, straight', far(tunnel[0], tunnel.at(-1)).toFixed(1), 'nm; tightest', Math.min(...tunnel.map(q => clear[q.map((v, k) => Math.round((v - low[k]) / step)).reduce((s, v, k) => s + v * n ** k, 0)])).toFixed(2))

const up = unit(add(tunnel.at(-1), start, -1)), along = unit(add(loop(a), loop(p), -1)); console.log('message against tunnel', dot(up, along).toFixed(2))
const go = (() => { const y = up, x = unit(add(along, y, -dot(along, y))), z = cross(x, y); return q => { const d = add(q, start, -1); return [dot(d, x), dot(d, y), dot(d, z)] } })()
console.log('message', codons.map(go).map(q => q.map(v => v.toFixed(1)).join()).join('  '))
console.log('tunnel ', tunnel.filter((_, i) => i % 5 === 0).map(go).map(q => q.map(v => v.toFixed(1)).join()).join('  '))
const all = chains.filter(c => /^[LS]/.test(c.name)), box = [0, 1, 2].map(k => { const v = all.flatMap(c => marks(c)).map(go).map(q => q[k]); return [Math.min(...v).toFixed(1), Math.max(...v).toFixed(1)] }); console.log('size', JSON.stringify(box))
for (const s of ['L', 'S']) console.log(s, mean(all.filter(c => c.name[0] === s).flatMap(c => marks(c)).map(go)).map(v => v.toFixed(1)).join())

const pack = new Pack(); pack.quantum = 0.03
/** Points too far in front of the cut are never seen. */
const kept = (points, front) => points.map(go).filter(q => q[2] < front)
const rna = { large: ['L5', 'L7', 'L8'], small: ['S2'] }
for (const [name, list] of Object.entries(rna)) pack.add('body', `${name} rna`, list.flatMap(c => kept(coarse(r[c].residues), 1.6)), { tone: name === 'large' ? 0 : 2 })
for (const s of ['L', 'S']) { const own = all.filter(c => c.name[0] === s && !['L5', 'L7', 'L8', 'S2'].includes(c.name)); pack.add('body', `${s === 'L' ? 'large' : 'small'} protein`, own.flatMap(c => kept(coarse(c.residues), 1.6)), { tone: s === 'L' ? 1 : 3 }) }
const tp = p.residues, pick = tp.flatMap(q => q.atoms.map(x => x.p)), pm = mean(pick.map(go)), others = new Map(a.residues.map(q => [q.seq, q.mark])), f = fit(tp.filter(q => others.has(q.seq)).map(q => go(q.mark)), tp.filter(q => others.has(q.seq)).map(q => go(others.get(q.seq))))
console.log('tRNA P to A', f.off.toFixed(2), 'nm off, moved', far(f.go(pm), pm).toFixed(2), 'turned', (2 * Math.acos(Math.min(1, Math.abs(f.q[0]))) * 180 / Math.PI).toFixed(0))
pack.add('trna', 'trna', pick.map(go).map(q => add(q, pm, -1)), { middle: pm, turn: [...f.q.slice(1), f.q[0]], move: f.move, tip: add(go(tp.at(-1).mark), pm, -1), message: codons.map(go), seqs: message.map(q => q.seq), tunnel: tunnel.map(go) })
// The folded chain, one point for each amino acid.
const head = (await read(cache, '3J8Y')).K.residues.filter(q => q.seq <= 323), hm = mean(head.map(q => q.mark)), trace = []
for (let s = 1; s <= 323; s++) { const q = head.find(x => x.seq === s) ?? head[0]; trace.push(add(add(q.mark, hm, -1), [0, 0, s < head[0].seq ? (head[0].seq - s) * 0.3 : 0])) }
pack.add('fold', 'fold', trace)
pack.write(resolve(here, '../art/ribosome.bin'))
void length; void frame
