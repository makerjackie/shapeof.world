/**
 * A human ribosome at work, as a small file of points and poses.
 *
 *   node src/components/experiences/worlds/dna-to-protein/tools/build-ribosome.mjs <folder for the downloads> <target>
 *
 * 6Y0G  both tRNAs upright in their places, before the step (the shape everything else is laid over)
 * 6Y57  the small half has turned and the tRNAs lean over, half a step on
 * 6Y2L  after the step
 * 8G5Z  a new tRNA comes in, held by eEF1A
 * 6Z6M  eEF2, which pushes the step through
 * 1BNA  the shape of a letter, to find how each one stands in the message
 *
 * x runs along the message in the direction it is read, y up the tunnel through which the new chain leaves, z towards
 * the eye. The origin is where the chain is joined.
 */
import { resolve } from 'node:path'
import { letters as standard, seat as stand, told as brief } from './letters.mjs'
import { add, cross, dot, every, far, fine, fit, length, mean, Pack, read, unit } from './pdb.mjs'

const [cache, target] = process.argv.slice(2).map(p => resolve(p)), r = await read(cache, '6Y0G'), chains = Object.values(r), marks = c => c.residues.map(q => q.mark)
const start = mean(marks(r.C4)), loop = t => mean(t.residues.filter(q => q.seq >= 34 && q.seq <= 36).map(q => q.mark)), end = r.A4.residues.at(-1).mark
const [a, p] = [r.B4, r.D4].sort((u, v) => far(loop(u), end) - far(loop(v), end)); console.log('A site', a.name, 'P site', p.name)

// ---- the tunnel: the roomiest way from where the chain is joined to the outside, found on a grid
const large = chains.filter(c => c.name.startsWith('L')), atoms = large.flatMap(c => every(c.residues)), step = 0.25, reach = 11, n = Math.round(2 * reach / step), low = start.map(v => v - reach), clear = new Float32Array(n ** 3).fill(2)
for (const q of atoms) { const c = q.map((v, k) => (v - low[k]) / step); if (c.some(v => v < -8 || v > n + 8)) continue; for (let z = Math.max(0, Math.ceil(c[2] - 8)); z <= Math.min(n - 1, c[2] + 8); z++) for (let y = Math.max(0, Math.ceil(c[1] - 8)); y <= Math.min(n - 1, c[1] + 8); y++) for (let x = Math.max(0, Math.ceil(c[0] - 8)); x <= Math.min(n - 1, c[0] + 8); x++) { const d = Math.hypot(x - c[0], y - c[1], z - c[2]) * step, i = x + n * (y + n * z); if (d < clear[i]) clear[i] = d } }
const mouth = mean(['LP', 'LX', 'LY', 'Lh', 'Ll'].map(c => mean(marks(r[c])))), way = unit(add(mouth, start, -1)), at = i => [i % n, Math.floor(i / n) % n, Math.floor(i / n / n)].map((v, k) => low[k] + v * step)
const best = new Float32Array(n ** 3).fill(1e9), from = new Int32Array(n ** 3).fill(-1), heap = []; let exit = -1
{
  const push = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q } }
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m } } return top }
  const s = start.map((v, k) => Math.round((v - low[k]) / step)), si = s[0] + n * (s[1] + n * s[2]); best[si] = 0; push(0, si)
  while (heap.length) {
    const [c, i] = pop(); if (c > best[i]) continue; const q = at(i), x = i % n, y = Math.floor(i / n) % n, z = Math.floor(i / n / n), on = dot(add(q, start, -1), way); if (clear[i] >= 1.1 && on > 7.5) { exit = i; break }
    if (on < -0.6 || length(add(add(q, start, -1), way, -on)) > 2.4) continue
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy && !dz) continue; const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= n || Y >= n || Z >= n) continue; const j = X + n * (Y + n * Z), w = clear[j]; if (w < 0.24) continue; const cost = c + Math.hypot(dx, dy, dz) * step * (1 + 3 / (w * w * w)); if (cost < best[j]) { best[j] = cost; from[j] = i; push(cost, j) } }
  }
}
let tunnel = []; for (let i = exit; i >= 0; i = from[i]) tunnel.unshift(at(i))
for (let k = 0; k < 12; k++) tunnel = tunnel.map((q, i) => i && i < tunnel.length - 1 ? mean([tunnel[i - 1], q, tunnel[i + 1]]) : q)
const up = unit(add(tunnel.at(-1), start, -1)), along = unit(add(loop(a), loop(p), -1)), Y = up, X = unit(add(along, Y, -dot(along, Y))), Z = cross(X, Y), go = q => { const d = add(q, start, -1); return [dot(d, X), dot(d, Y), dot(d, Z)] }
const show = v => v.map(x => x.toFixed(1)).join(); console.log('tunnel', far(tunnel[0], tunnel.at(-1)).toFixed(1), 'nm straight:', tunnel.filter((_, i) => i % 6 === 0).map(go).map(show).join('  '))

// ---- the other states, each laid over the large half
const laid = {}
for (const id of ['6Y57', '6Y2L', '8G5Z', '6Z6M']) {
  const c = await read(cache, id), ref = new Map(r.L5.residues.map(q => [q.seq, q.mark])), own = c.L5.residues.filter((q, i) => i % 4 === 0 && ref.has(q.seq)), l = fit(own.map(q => q.mark), own.map(q => ref.get(q.seq)))
  laid[id] = { c, go: q => go(l.go(q)), off: l.off }
}
const small = r.S2.residues, moved = (id, list) => { const other = new Map(laid[id].c.S2.residues.map(q => [q.seq, laid[id].go(q.mark)])), l = list.filter(q => other.has(q.seq)); return fit(l.map(q => go(q.mark)), l.map(q => other.get(q.seq))) }
const every3 = list => list.filter((_, i) => i % 3 === 0), body0 = every3(small.filter(q => q.seq > 30 && q.seq < 1150)), head0 = every3(small.filter(q => q.seq > 1240 && q.seq < 1660)), halves = {}
for (const id of Object.keys(laid)) { halves[id] = { body: moved(id, body0), head: moved(id, head0) }; console.log(id, 'laid over within', laid[id].off.toFixed(2), 'nm; body turns', (2 * Math.acos(Math.min(1, Math.abs(halves[id].body.q[0]))) * 180 / Math.PI).toFixed(1), 'head', (2 * Math.acos(Math.min(1, Math.abs(halves[id].head.q[0]))) * 180 / Math.PI).toFixed(1)) }
// A nucleotide or protein of the small half goes with whichever of the two it follows better from one state to the next.
const follows = (points, there) => { let b = 0, h = 0; points.forEach((q, i) => { b += far(halves['6Y57'].body.go(q), there[i]); h += far(halves['6Y57'].head.go(q), there[i]) }); return h < b }
const turned = new Map(laid['6Y57'].c.S2.residues.map(q => [q.seq, laid['6Y57'].go(q.mark)])), isHead = small.map(q => { if (!turned.has(q.seq)) return q.seq > 1200 && q.seq < 1690; const m = go(q.mark), t = turned.get(q.seq); return follows([m], [t]) && q.seq > 1190 && q.seq < 1700 }), headRange = small.filter((_, i) => isHead[i]).map(q => q.seq); console.log('head of the small half: letters', headRange[0], 'to', headRange.at(-1), headRange.length)

// ---- the tRNA in all its places
const tp = p.residues, shape = tp.flatMap(q => q.atoms.map(x => x.p)).map(go), middle = mean(shape), at0 = new Map(tp.map(q => [q.seq, add(go(q.mark), middle, -1)]))
const seat = (list, map) => { const l = list.filter(q => at0.has(q.seq)), f = fit(l.map(q => at0.get(q.seq)), l.map(q => map(q.mark))); return { f, off: f.off } }
const c57 = laid['6Y57'], c2l = laid['6Y2L'], c5z = laid['8G5Z'], places = { p: seat(tp, go), a: seat(a.residues, go), ap: null, pe: null, post: seat(c2l.c.B4.residues, c2l.go), t: seat(c5z.c.At.residues, c5z.go) }
{ const two = ['B4', 'D4'].map(k => c57.c[k]).sort((u, v) => far(c57.go(loop(u)), go(loop(a))) - far(c57.go(loop(v)), go(loop(a)))); places.ap = seat(two[0].residues, c57.go); places.pe = seat(two[1].residues, c57.go) }
{ // No structure here holds the leaving tRNA after the step: its foot goes back with the head of the small half, its other end stays.
  const back = q => halves['6Y2L'].head.go(invert(halves['6Y57'].head)(q)), l = tp.filter(q => at0.has(q.seq)), f = places.pe.f; places.e = { f: null }
  const goal = l.map(q => { const v = f.go(at0.get(q.seq)); return q.seq > 24 && q.seq < 46 ? back(v) : v }); places.e.f = fit(l.map(q => at0.get(q.seq)), goal); places.e.off = places.e.f.off
}
function invert(f) { const [w, x, y, z] = f.q, q = [w, -x, -y, -z], turn = v => { const u = q.slice(1), t = cross(u, v).map(k => k * 2); return add(add(v, t, q[0]), cross(u, t)) }; return v => turn(add(v, f.move, -1)) }
const foot = add(go(loop(p)), middle, -1), tip = add(go(tp.at(-1).mark), middle, -1); for (const [k, v] of Object.entries(places)) console.log('tRNA', k.padEnd(4), 'fits within', v.off.toFixed(2), 'foot', show(v.f.go(foot)), 'tip', show(v.f.go(tip)))

// ---- the message: where each letter stands in each state, numbered from the first letter of the middle place
const set = await standard(cache), placed = (q, map) => stand({ ...q, atoms: q.atoms.map(x => ({ ...x, p: map(x.p) })) }, set)
const letters = (chain, map, sites) => { const list = chain.residues.map(q => ({ f: placed(q, map), base: map(mean(q.atoms.filter(x => !x.atom.includes("'") && !x.atom.includes('P')).map(x => x.p))) })), near = list.map((q, i) => [far(q.base, sites), i]).sort((u, v) => u[0] - v[0])[0]; return { list, zero: near[1] - 1, d: near[0] } }
const tapes = {}
for (const [k, chain, map, t, tr] of [['pre', r.A4, go, places.p, tp], ['hybrid', c57.c.A4, c57.go, places.pe, null], ['post', c2l.c.A4, c2l.go, places.post, null], ['new', c5z.c.mR, c5z.go, null, c5z.c.Pt.residues]]) {
  const site = t ? t.f.go(add(mean(tp.filter(q => q.seq === 35).flatMap(q => q.atoms.filter(x => !x.atom.includes("'") && !x.atom.includes('P')).map(x => go(x.p)))), middle, -1)) : map(mean(tr.filter(q => q.seq === 35).flatMap(q => q.atoms.filter(x => !x.atom.includes("'") && !x.atom.includes('P')).map(x => x.p))))
  const l = letters(chain, map, site); tapes[k] = l; console.log('message', k, l.list.length, 'letters, first of the middle word is', l.zero, 'pair', l.d.toFixed(2), l.list.map(q => show(q.base)).join('  '))
}

const pack = new Pack(); pack.quantum = 0.03
const all = chains.filter(c => /^[LS]/.test(c.name)), rna = new Set(['L5', 'L7', 'L8', 'S2'])
pack.add('large', 'rna', ['L5', 'L7', 'L8'].flatMap(k => fine(r[k].residues)).map(go), { tone: 0 })
for (const c of all.filter(c => c.name[0] === 'L' && !rna.has(c.name))) pack.add('large', c.name, fine(c.residues).map(go), { tone: 1 })
pack.add('body', 'rna', fine(small.filter((_, i) => !isHead[i])).map(go), { tone: 2 }); pack.add('head', 'rna', fine(small.filter((_, i) => isHead[i])).map(go), { tone: 2 })
for (const c of all.filter(c => c.name[0] === 'S' && !rna.has(c.name))) {
  const there = laid['6Y57'].c[c.name], map = new Map((there?.residues ?? []).map(q => [q.seq, laid['6Y57'].go(q.mark)])), l = c.residues.filter(q => map.has(q.seq)), up_ = l.length ? follows(l.map(q => go(q.mark)), l.map(q => map.get(q.seq))) : false; pack.add(up_ ? 'head' : 'body', c.name, fine(c.residues).map(go), { tone: 3 })
}
const cut3 = v => v.map(x => +x.toFixed(3)), told = f => ({ turn: [...f.q.slice(1), f.q[0]].map(x => +x.toFixed(5)), move: cut3(f.move) })
pack.add('trna', 'trna', every(tp).map(go).map(q => add(q, middle, -1)), { foot: cut3(foot), tip: cut3(tip), places: Object.fromEntries(Object.entries(places).map(([k, v]) => [k, told(v.f)])) })
{ const m = mean(marks(c5z.c.EF).map(c5z.go)); pack.add('carrier', 'eEF1A', fine(c5z.c.EF.residues).map(c5z.go).map(q => add(q, m, -1)), { middle: cut3(m) }) }
{ const c = laid['6Z6M'], m = mean(marks(c.c.CB).map(c.go)); pack.add('pusher', 'eEF2', fine(c.c.CB.residues).map(c.go).map(q => add(q, m, -1)), { middle: cut3(m) }); console.log('eEF2 middle', show(m), 'eEF1A middle', show(mean(marks(c5z.c.EF).map(c5z.go)))) }
pack.add('plan', 'plan', [[0, 0, 0]], {
  tunnel: tunnel.filter((_, i) => i % 2 === 0 || i === tunnel.length - 1).map(go).map(cut3), halves: Object.fromEntries(Object.entries(halves).map(([k, v]) => [k, { body: told(v.body), head: told(v.head) }])),
  tapes: Object.fromEntries(Object.entries(tapes).map(([k, v]) => [k, { zero: v.zero, poses: v.list.map(q => brief(q.f)) }])),
})
pack.write(target)
