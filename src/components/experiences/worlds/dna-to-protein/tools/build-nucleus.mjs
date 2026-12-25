/**
 * The gene and the machine that copies it, as a small file of points and poses.
 *
 *   node src/components/experiences/worlds/dna-to-protein/tools/build-nucleus.mjs <folder for the downloads> <target>
 *
 * 1BNA  the letters of a real double helix
 * 5FLM  mammalian RNA polymerase II (cow) while it writes RNA, with the DNA opened inside it
 * 2CV5  a human nucleosome, the reel on which DNA is stored
 *
 * x runs along the DNA in the direction the machine travels, y towards where the RNA leaves. The origin is where the
 * newest letter is joined.
 */
import { resolve } from 'node:path'
import { letters, seat, told } from './letters.mjs'
import { add, coarse, cross, dot, far, fine, frame, length, mean, Pack, read, unit } from './pdb.mjs'

const [cache, target] = process.argv.slice(2).map(p => resolve(p)), pack = new Pack(), set = await letters(cache); pack.quantum = 0.03
for (const [name, atoms] of Object.entries(set)) { pack.add('letter', `${name} base`, atoms.filter(a => !a.spine || a.atom === "C1'").map(a => a.p), { tone: 0 }); pack.add('letter', `${name} spine`, atoms.filter(a => a.spine && !/^OP|O4'|C2'/.test(a.atom)).map(a => a.p), { tone: 1 }) }
const c = await read(cache, '5FLM'), T = c.T.residues, N = c.N.residues, P = c.P.residues, tip = P.at(-1).mark, show = v => v.map(x => x.toFixed(1)).join()
const mids = (a, b) => a.map(([i, j]) => mean([T.find(r => r.seq === i).mark, N.find(r => r.seq === j).mark])), way = pts => unit(add(mean(pts.slice(-5)), mean(pts.slice(0, 5)), -1))
// Letters of the two strands pair up when their numbers add up to 40.
const ahead = mids([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(i => [i, 40 - i])), behind = mids([28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39].map(i => [i, 40 - i])), xw = way(ahead.toReversed()), bw = way(behind), out = unit(add(P[0].mark, tip, -1))
console.log('angle between the DNA ahead and behind', (Math.acos(dot(xw, bw)) * 180 / Math.PI).toFixed(0), 'RNA against ahead', (Math.acos(dot(xw, out)) * 180 / Math.PI).toFixed(0), 'against behind', (Math.acos(dot(bw, out)) * 180 / Math.PI).toFixed(0))
// Both arms of the DNA lie in the picture; the eye is on the side from which the bubble is seen.
const flat = unit(add(bw, xw, -dot(bw, xw))), X = xw, Y = flat, Z = cross(X, Y), go = p => { const d = add(p, tip, -1); return [dot(d, X), dot(d, Y), dot(d, Z)] }
const posed = list => Object.fromEntries(list.map(r => { const f = seat({ ...r, atoms: r.atoms.map(a => ({ ...a, p: go(a.p) })) }, set); return [r.seq, told(f)] }))
const strands = { T: posed(T), N: posed(N), P: posed(P) }; for (const k of 'TNP') console.log(k, Object.entries(strands[k]).map(([i, p]) => `${i}(${p.slice(4).map(v => v.toFixed(1)).join()})`).join(' '))
const groups = [['rpb1', ['A'], 0], ['rpb2', ['B'], 1], ['rest', ['C', 'J', 'K', 'L'], 2], ['side', ['E', 'F', 'H', 'I'], 3], ['stalk', ['D', 'G'], 4]]
for (const [name, list, tone] of groups) for (const k of list) pack.add('writer', `${name} ${k}`, fine(c[k].residues).map(go), { tone })
const box = Object.values(c).filter(q => !'TNP'.includes(q.name)).flatMap(q => q.residues.map(r => go(r.mark))); console.log('machine', [0, 1, 2].map(k => `${Math.min(...box.map(p => p[k])).toFixed(1)}..${Math.max(...box.map(p => p[k])).toFixed(1)}`).join('  '))
{ const c = await read(cache, '2CV5'), all = Object.values(c).filter(q => q.residues.length > 60), m = mean(all.flatMap(q => q.residues.map(r => r.mark))), dna = c.I.residues.map(r => add(r.mark, m, -1)), axis = unit(dna.reduce((s, p, i) => i ? add(s, cross(dna[i - 1], p)) : s, [0, 0, 0])), turn = frame(add(dna[0], axis, -dot(dna[0], axis)), axis, [0, 0, 0]), put = p => turn(add(p, m, -1))
  pack.add('reel', 'dna', [c.I, c.J].flatMap(q => coarse(q.residues)).map(put), { tone: 0 }); pack.add('reel', 'core', ['A', 'B', 'E', 'F'].flatMap(n => coarse(c[n].residues)).map(put), { tone: 1 }); pack.add('reel', 'core2', ['C', 'D', 'G', 'H'].flatMap(n => coarse(c[n].residues)).map(put), { tone: 2 })
  const ends = [c.I.residues[0], c.I.residues.at(-1)].map(r => put(r.mark)); console.log('reel ends', ends.map(show).join('  ')); pack.add('plan', 'plan', [[0, 0, 0]], { strands, reelEnds: ends.map(p => p.map(v => +v.toFixed(2))) }) }
void far; void length
pack.write(target)
