/**
 * Haemoglobin, plain and with the changed letter, as a small file of points and poses.
 *
 *   node src/components/experiences/worlds/dna-to-protein/tools/build-blood.mjs <folder for the downloads> <target>
 *
 * 2HHB  human haemoglobin without oxygen
 * 2DN1  human haemoglobin with oxygen
 * 2HBS  haemoglobin S without oxygen: the double strand that makes up its fibres
 *
 * The origin is the middle of the molecule and z the axis that turns one half into the other.
 */
import { resolve } from 'node:path'
import { add, cross, dot, far, fit, frame, mean, Pack, read, screw, unit } from './pdb.mjs'

const [cache, target] = process.argv.slice(2).map(p => resolve(p)), pack = new Pack(), marks = c => c.residues.map(r => r.mark), brief = f => [...f.q.slice(1), f.q[0]].map(v => +v.toFixed(5)).concat(f.move.map(v => +v.toFixed(3))); pack.quantum = 0.02
const d = await read(cache, '2HHB'), half = c => [...marks(c.A), ...marks(c.B)], other = c => [...marks(c.C), ...marks(c.D)], s = screw(fit(half(d), other(d)), mean(half(d))), centre = mean([...half(d), ...other(d)]), on = add(s.at, s.way, dot(add(centre, s.at, -1), s.way))
const x = add(mean(half(d)), on, -1), go0 = frame(s.way, x, on), go = p => { const [z, a, b] = go0(p); return [a, b, z] }; console.log('dyad turns', (s.angle * 180 / Math.PI).toFixed(1), 'slides', s.slide.toFixed(3))
const heavy = list => list.flatMap(r => r.atoms.map(a => a.p)), haem = c => c.extra.filter(r => r.comp === 'HEM')
pack.add('half', 'alpha', heavy(d.A.residues).map(go), { tone: 0 }); pack.add('half', 'beta', heavy(d.B.residues).map(go), { tone: 1 }); pack.add('half', 'haem', [...heavy(haem(d.A)), ...heavy(haem(d.B))].map(go), { tone: 2 })
// Without its first and last few atoms it is the same half in every state, only turned.
const h0 = half(d).map(go), poses = { deoxy: [fit(h0, h0), fit(h0, other(d).map(go))] }
{ const o = await read(cache, '2DN1', '2DN1-assembly1.cif.gz'), num = c => new Map(c.residues.map(r => [r.seq, r.mark])), own = ['A', 'B'], pairs = ks => own.flatMap((k, i) => { const m = num(o[ks[i]]); return d[k].residues.filter(r => m.has(r.seq)).map(r => [go(r.mark), m.get(r.seq)]) }), one = pairs(['A', 'B']), two = pairs(['A-2', 'B-2'])
  const all = fit([...one.map(p => p[1]), ...two.map(p => p[1])], [...one.map(p => p[0]), ...two.map(p => poses.deoxy[1].go(p[0]))]); poses.oxy = [one, two].map(l => fit(l.map(p => p[0]), l.map(p => all.go(p[1])))); console.log('oxygen: halves fit within', poses.oxy.map(f => f.off.toFixed(2)).join(), 'turned', poses.oxy.map((f, i) => { const a = f.q, b = poses.deoxy[i].q, w = Math.abs(a.reduce((s, v, k) => s + v * b[k], 0)); return (2 * Math.acos(Math.min(1, w)) * 180 / Math.PI).toFixed(1) }).join()) }
const at = (c, seq, name) => c.residues.find(r => r.seq === seq).atoms.find(a => a.atom === name)?.p ?? c.residues.find(r => r.seq === seq).mark, side = (c, seq) => mean(c.residues.find(r => r.seq === seq).atoms.filter(a => !['N', 'C', 'O', 'CA'].includes(a.atom)).map(a => a.p))
console.log('sixth', d.B.residues.find(r => r.seq === 6).comp, 'fits pocket', d.B.residues.find(r => r.seq === 85).comp, d.B.residues.find(r => r.seq === 88).comp)

// ---- the double strand
const h = await read(cache, '2HBS'), sets = [['A', 'B', 'C', 'D'], ['E', 'F', 'G', 'H']], whole = ks => ks.flatMap(k => marks(h[k])), seats = sets.map(ks => fit([...h0, ...h0.map(poses.deoxy[1].go)], whole(ks))), cell = 6.3344
const mid = mean(seats.map(f => f.move)), z = [1, 0, 0], apart = add(seats[1].move, seats[0].move, -1), xs = unit(add(apart, z, -dot(apart, z))), ys = cross(z, xs), strandGo = p => { const e = add(p, mid, -1); return [dot(e, xs), dot(e, ys), dot(e, z)] }
const placed = sets.map(ks => fit([...h0, ...h0.map(poses.deoxy[1].go)], whole(ks).map(strandGo))); console.log('sickle halves fit within', placed.map(f => f.off.toFixed(2)).join(), 'middles', placed.map(f => f.move.map(v => v.toFixed(2)).join()).join('  '), 'sixth is', h.B.residues.find(r => r.seq === 6).comp)
const touch = []; for (const [i, a] of sets.entries()) for (const ka of [a[1], a[3]]) for (const [j, b] of sets.entries()) for (const kb of [b[1], b[3]]) for (const k of [-2, -1, 0, 1, 2]) { if (i === j && k === 0) continue; const v = side(h[ka], 6), w = add(mean([side(h[kb], 85), side(h[kb], 88)]), [cell * k, 0, 0]), l = far(v, w); if (l < 1.4) touch.push({ from: [i, ka], to: [j, kb, k], l: +l.toFixed(2), p: strandGo(v).map(q => +q.toFixed(2)) }) }
console.log('valine 6 in a pocket:', JSON.stringify(touch))
{ // The fold of the beta chain, one point for each amino acid, with the first methionine put back in front.
  const line = marks(d.B).map(go), first = add(line[0], unit(add(line[0], line[1], -1)), 0.38); pack.add('plan', 'plan', [first, ...line], { cell, poses: Object.fromEntries(Object.entries(poses).map(([k, l]) => [k, l.map(brief)])), strand: placed.map(brief), sixth: go(side(d.B, 6)).map(v => +v.toFixed(3)), pocket: go(mean([side(d.B, 85), side(d.B, 88)])).map(v => +v.toFixed(3)), touch }) }
void at
pack.write(target)
