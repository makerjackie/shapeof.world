/**
 * The four letters as they stand in a real double helix (1BNA), each in a frame of its own: the origin on the axis of
 * the helix, y towards the sugar, z along the strand from its 5' to its 3' end. `seat` finds where such a letter
 * stands in any other structure.
 */
import { add, cross, dot, far, fit, frame, mean, read, screw, unit } from './pdb.mjs'

const atom = (r, name) => r.atoms.find(a => a.atom === name)?.p, isSpine = name => name.includes("'") || /^O?P/.test(name)
export async function letters(cache) {
  const c = await read(cache, '1BNA'), A = c.A.residues, B = c.B.residues, pair = i => [A[i], B[11 - i]], keys = ["C1'", "C4'", "C3'", "P"], set = i => pair(i).flatMap(r => keys.map(k => atom(r, k)).filter(Boolean))
  const from = [2, 3, 4, 5, 6, 7, 8].flatMap(set), to = [3, 4, 5, 6, 7, 8, 9].flatMap(set), f = fit(from, to), s = screw(f, mean(from)); console.log('helix: turn', (s.angle * 180 / Math.PI).toFixed(1), 'rise', Math.abs(s.slide).toFixed(3))
  const out = {}, take = { A: ['A', 4], T: ['A', 6], G: ['A', 3], C: ['A', 8] }
  for (const [letter, [, i]] of Object.entries(take)) {
    const [a, b] = pair(i); let r = a, other = b; const want = `D${letter}`; if (r.comp !== want) [r, other] = [b, a]; if (r.comp !== want) throw new Error(`${letter} is not at ${i}: ${a.comp} ${b.comp}`)
    const c1 = atom(r, "C1'"), m = mean([c1, atom(other, "C1'")]), on = add(s.at, s.way, dot(add(m, s.at, -1), s.way)); let up = s.way; if (dot(add(atom(r, "O3'"), atom(r, "O5'"), -1), up) < 0) up = up.map(v => -v)
    const y = unit(add(add(c1, on, -1), up, -dot(add(c1, on, -1), up))), x = cross(y, up), go = p => { const d = add(p, on, -1); return [dot(d, x), dot(d, y), dot(d, up)] }
    out[letter] = r.atoms.map(q => ({ atom: q.atom, p: go(q.p), spine: isSpine(q.atom) }))
  }
  return out
}
const purine = c => /[AG]$/.test(c)
export function seat(r, set) {
  const own = purine(r.comp) ? 'A' : 'C', like = set[own], names = ['P', "O5'", "C5'", "C4'", "C3'", "C1'", ...(own === 'A' ? ['N9', 'C8', 'C4', 'N1', 'C6'] : ['N1', 'C6', 'C2', 'N3', 'C4'])], both = names.map(n => [like.find(q => q.atom === n)?.p, atom(r, n)]).filter(p => p[0] && p[1])
  return fit(both.map(p => p[0]), both.map(p => p[1]))
}
export const told = f => [...f.q.slice(1), f.q[0]].map(v => +v.toFixed(4)).concat(f.move.map(v => +v.toFixed(3)))
void far; void frame
