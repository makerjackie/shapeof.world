/**
 * The machines that copy DNA, as a small file of points.
 *
 *   node src/components/experiences/worlds/cell-machines/tools/build-copier.mjs <folder for the downloads>
 *
 * 7PFO  the human machine that opens the double helix (CMG helicase with its companions)
 * 9B8T  human DNA polymerase epsilon with its clamp: follows the opened strand without a break
 * 6TNY  human DNA polymerase delta with its clamp: copies the other strand in pieces
 * 5FLM  mammalian RNA polymerase II (cow) while it writes RNA
 * 2CV5  a human nucleosome, the reel on which DNA is stored
 *
 * In each, x runs along the DNA in the direction the machine travels, through the middle of the double helix, and the
 * origin is where the letters are being joined (for 7PFO, where the two strands part).
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { add, coarse, cross, dot, far, frame, length, mean, Pack, read, unit } from './pdb.mjs'

const here = dirname(fileURLToPath(import.meta.url)), cache = resolve(process.argv[2] ?? 'node_modules/.cache/cell-machines-pdb'), pack = new Pack(); pack.quantum = 0.03
const base = r => mean(r.atoms.filter(a => !a.atom.includes("'") && !a.atom.includes('P')).map(a => a.p)), sugar = r => r.atoms.find(a => a.atom === "C1'")?.p ?? r.mark
/** Middles of the base pairs between two strands, in the order of the first. */
function pairs(a, b) { return a.flatMap(r => { const near = b.map(q => ({ q, d: far(base(r), base(q)) })).sort((u, v) => u.d - v.d)[0]; return near && near.d < 0.75 && far(sugar(r), sugar(near.q)) < 1.2 && far(sugar(r), sugar(near.q)) > 0.9 ? [{ seq: r.seq, p: mean([sugar(r), sugar(near.q)]) }] : [] }) }
/** The straight line through a row of points, from the first to the last. */
function line(points) { let w = unit(add(points.at(-1), points[0], -1)); const m = mean(points), d = points.map(p => add(p, m, -1)); for (let i = 0; i < 40; i++) w = unit(d.reduce((s, v) => add(s, v, dot(v, w)), [0, 0, 0])); if (dot(w, add(points.at(-1), points[0], -1)) < 0) w = w.map(v => -v); return { way: w, at: m, on: p => add(m, w, dot(add(p, m, -1), w)) } }
const marks = list => list.map(r => r.mark), put = (group, name, chains, go, tone, pick = coarse) => pack.add(group, name, chains.flatMap(c => pick(c.residues)).map(go), { tone })
const report = (name, chains, go) => { const p = chains.flatMap(c => marks(c.residues)).map(go); console.log(name.padEnd(9), [0, 1, 2].map(k => `${Math.min(...p.map(v => v[k])).toFixed(1)}..${Math.max(...p.map(v => v[k])).toFixed(1)}`).join('  ')) }

{ // ---- the opener
  const c = await read(cache, '7PFO'), pr = pairs(c.M.residues, c.N.residues), ring = ['2', '3', '4', '5', '6', '7'], hub = mean(ring.flatMap(n => marks(c[n].residues)))
  // The pair nearest the ring is where the strands part.
  const row = far(pr[0].p, hub) < far(pr.at(-1).p, hub) ? pr : pr.toReversed(), l = line(row.map(q => q.p)), start = l.on(row[0].p); console.log('fork: pairs', pr.length, 'hub', dot(add(hub, start, -1), l.way).toFixed(1), 'off axis', length(add(add(hub, start, -1), l.way, -dot(add(hub, start, -1), l.way))).toFixed(1))
  const arm = mean(['A', 'B'].flatMap(n => marks(c[n].residues))), go = frame(l.way, add(arm, start, -1).map(v => -v), start)
  ring.forEach((n, i) => put('opener', `mcm${n}`, [c[n]], go, i % 2)); put('opener', 'cdc45', [c.C], go, 2); put('opener', 'gins', [c.D, c.E, c.F, c.G], go, 3); put('opener', 'tail', [c.A, c.B], go, 4); put('opener', 'and1', [c.H, c.I, c.J], go, 5); put('opener', 'timeless', [c.K, c.L, c.Q], go, 6)
  report('opener', Object.values(c).filter(q => q.name !== 'M' && q.name !== 'N'), go); for (const n of ['A', 'B', 'C', 'D', 'H', 'K', '2', '7']) report(' ' + n, [c[n]], go)
  const m = c.M.residues.map(r => go(r.mark)); console.log('template', m.map(p => p.map(v => v.toFixed(1)).join()).join('  ')); console.log('other', c.N.residues.map(r => go(r.mark)).map(p => p.map(v => v.toFixed(1)).join()).join('  '))
}
for (const [group, id, body, clamp, primer, template] of [['leader', '9B8T', ['A'], ['B', 'C', 'D'], 'P', 'T'], ['lagger', '6TNY', ['A', 'B', 'C', 'D'], ['E', 'F', 'G'], 'P', 'T']]) {
  const c = await read(cache, id), pr = pairs(c[primer].residues, c[template].residues), l = line(pr.map(q => q.p)), hub = mean(marks(c[body[0]].residues)), end = l.on(sugar(c[primer].residues.at(-1))), go = frame(l.way, add(hub, end, -1), end)
  put(group, 'body', [c[body[0]]], go, 0); if (body.length > 1) put(group, 'arm', body.slice(1).map(n => c[n]), go, 1); clamp.forEach((n, i) => put(group, `clamp${i}`, [c[n]], go, 2 + i % 2)); report(group, body.map(n => c[n]), go); report(' clamp', clamp.map(n => c[n]), go); console.log(' pairs', pr.length)
}
{ // ---- the writer: ahead of it the double helix is still closed
  const c = await read(cache, '5FLM'), pr = pairs(c.T.residues, c.N.residues), rna = c.P.residues, tip = rna.at(-1).mark, hub = mean(marks(c.A.residues))
  const ends = [pr[0], pr.at(-1)].map(q => far(q.p, tip)), row = ends[0] < ends[1] ? pr : pr.toReversed(), run = []; for (const q of row) if (!run.length || far(q.p, run.at(-1).p) < 0.6) run.push(q)
  // The template is numbered from the end the machine is heading for, so it travels from the last pair of the run towards the first.
  const l = line(run.toReversed().map(q => q.p)), start = l.on(tip), out = add(rna[0].mark, tip, -1), go = frame(l.way, out, start); console.log('writer pairs', pr.length, run.length, 'rna', rna.map(r => go(r.mark)).map(p => p.map(v => v.toFixed(1)).join()).join('  ')); console.log('pairs at', pr.map(q => go(q.p)).map(p => p.map(v => v.toFixed(1)).join()).join('  '))
  put('writer', 'rpb1', [c.A], go, 0); put('writer', 'rpb2', [c.B], go, 1); put('writer', 'rest', ['C', 'J', 'K', 'L'].map(n => c[n]), go, 2); put('writer', 'side', ['E', 'F', 'H', 'I'].map(n => c[n]), go, 3); put('writer', 'stalk', ['D', 'G'].map(n => c[n]), go, 4); report('writer', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].map(n => c[n]), go); void hub
}
{ // ---- the reel
  const c = await read(cache, '2CV5'), all = Object.values(c).filter(q => q.residues.length > 60), m = mean(all.flatMap(q => marks(q.residues))), go = p => add(p, m, -1)
  put('reel', 'dna', [c.I, c.J], go, 0); put('reel', 'core', ['A', 'B', 'E', 'F'].map(n => c[n]), go, 1); put('reel', 'core2', ['C', 'D', 'G', 'H'].map(n => c[n]), go, 2)
}
pack.write(resolve(here, '../art/copier.bin'))
