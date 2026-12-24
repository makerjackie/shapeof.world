/**
 * The road, the walker, its parcel and the crowd, as small files of points. The browser grows the skins (`molecules.ts`).
 *
 *   node src/components/experiences/worlds/cell-machines/tools/build-walk.mjs <folder for the downloads>
 *
 * 6DPV  a piece of microtubule (GDP), used for the tubulin and for how its rows stand. It has 14 rows, as they often do
 *       in a test tube; in human cells there are mostly 13, so the rows are closed up to 13 at the same spacing
 * 3J8Y  the head of human kinesin-1 holding ATP on tubulin, used for how the foot stands on the road
 * 3NF1  the part of the kinesin light chain that holds the cargo
 * 6WM2  human V-ATPase, 4PYP human GLUT1, 1ZBD Rab3A, 5KJ7 SNAREs and synaptotagmin: studs of the parcel
 * and the neighbours in the cytoplasm, listed below.
 *
 * x runs along the road towards its plus end, y away from its axis through the row the walker uses.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { add, coarse, cross, dot, every, fit, far, frame, length, mean, over, Pack, read, screw, unit } from './pdb.mjs'

const here = dirname(fileURLToPath(import.meta.url)), cache = resolve(process.argv[2] ?? 'node_modules/.cache/cell-machines-pdb'), open = (id, file) => read(cache, id, file)
const marks = list => list.map(r => r.mark), all = c => c.residues

// ---- the road
const mt = await open('6DPV'), alphas = Object.values(mt).filter(c => c.entity === '1'), betas = Object.values(mt).filter(c => c.entity === '2')
const partner = a => { const g = mean(a.extra.find(r => r.comp === 'GTP').atoms.map(x => x.p)); return betas.map(b => ({ b, d: far(mean(marks(all(b))), g) })).sort((u, v) => u.d - v.d)[0].b }
const dimers = alphas.map(a => { const b = partner(a); return { a, b, at: mean([...marks(all(a)), ...marks(all(b))]), way: unit(add(mean(marks(all(b))), mean(marks(all(a))), -1)) } })
const one = dimers[0], moves = dimers.slice(1).map(d => ({ d, f: over(one.a, d.a) })).map(({ d, f }) => ({ d, f, s: screw(f, one.at), deg: 2 * Math.acos(Math.min(1, Math.abs(f.q[0]))) * 180 / Math.PI, shift: length(add(d.at, one.at, -1)) }))
const side = moves.filter(m => Math.abs(m.deg - 26) < 3).sort((a, b) => a.shift - b.shift)[0], next = moves.filter(m => m.deg < 3).sort((a, b) => a.shift - b.shift)[0]
let axis = side.s.way; if (dot(axis, one.way) < 0) axis = axis.map(v => -v)
const repeat = dot(add(next.d.at, one.at, -1), axis), foot = add(side.s.at, axis, dot(add(one.at, side.s.at, -1), axis)), radius = length(add(one.at, foot, -1))
const real = radius * Math.sin(side.s.angle / 2) / Math.sin(Math.PI / 13), lift = radius - real
const upon = frame(axis, add(one.at, foot, -1), foot), stand = p => add(upon(p), [0, -lift, 0]), other = upon(side.d.at), turn = Math.atan2(other[2], other[1])
let rise = other[0]; rise -= Math.round(rise / repeat) * repeat
console.log('microtubule: repeat', repeat.toFixed(3), 'radius', radius.toFixed(2), 'with 13 rows', real.toFixed(2), 'turn', (turn * 180 / Math.PI).toFixed(2), 'rise', rise.toFixed(3), 'fit', side.f.off.toFixed(3))
const road = new Pack()
road.add('tubulin', 'alpha', every(all(one.a)).map(stand), { tone: 0, repeat: Math.abs(repeat), radius: real, turn: Math.sign(turn) * 2 * Math.PI / 13, rise: Math.sign(rise) * Math.abs(repeat) * 1.5 / 13 })
road.add('tubulin', 'beta', every(all(one.b)).map(stand), { tone: 1 })

// ---- the foot
const k = await open('3J8Y'), lay = fit([...marks(all(k.A).filter(r => all(one.a).some(q => q.seq === r.seq))), ...marks(all(k.B).filter(r => all(one.b).some(q => q.seq === r.seq)))], [...marks(all(one.a).filter(r => all(k.A).some(q => q.seq === r.seq))), ...marks(all(one.b).filter(r => all(k.B).some(q => q.seq === r.seq)))]), put = p => stand(lay.go(p))
console.log('head laid over tubulin', lay.off.toFixed(3))
const head = all(k.K), body = head.filter(r => r.seq <= 323), linker = head.filter(r => r.seq > 323), centre = mean(marks(body).map(put)), own = p => add(put(p), centre, -1)
const atp = k.K.extra.find(r => r.comp === 'ATP'), pocket = own(mean(atp.atoms.map(a => a.p)))
const arg = own(head.find(r => r.seq === 278).mark)
console.log('head centre', centre.map(v => v.toFixed(2)).join(), 'pocket', pocket.map(v => v.toFixed(2)).join(), 'linker from', own(linker[0].mark).map(v => v.toFixed(2)).join(), 'to', own(linker.at(-1).mark).map(v => v.toFixed(2)).join(), "the letter that breaks it at", arg.map(v => v.toFixed(2)).join())
road.add('head', 'body', every(body).map(own), { centre, pocket, root: own(body.at(-1).mark), tip: own(linker.at(-1).mark), weak: arg })
road.add('atp', 'atp', atp.atoms.map(a => own(a.p)).map(p => add(p, pocket, -1)), { kinds: atp.atoms.map(a => a.kind).join('') })

// ---- where it holds the parcel
const klc = await open('3NF1'); { const c = all(klc.A), m = mean(marks(c)); road.add('grip', 'grip', coarse(c).map(p => add(p, m, -1))) }

/** Lays identical chains over the first of their kind, so each kind is stored once. */
function group(pack, name, chains, change, tones, pick = coarse) {
  const kinds = new Map(); for (const c of chains) (kinds.get(c.entity) ?? kinds.set(c.entity, []).get(c.entity)).push(c)
  let t = 0
  for (const [, list] of kinds) {
    const base = { residues: list[0].residues.map(r => ({ seq: r.seq, mark: change(r.mark) })) }
    const copies = list.slice(1).map(c => over(base, { residues: c.residues.map(r => ({ seq: r.seq, mark: change(r.mark) })) })), off = Math.max(0, ...copies.map(c => c.off)); if (off > 0.25) console.log('  loose copies', name, off.toFixed(2))
    pack.add(name, `${name}${t}`, pick(list[0].residues).map(change), { tone: tones ? tones(list[0], t) : t, copies }); t++
  }
}
/** Upright in a membrane: the outside of the cell body up, the middle of the membrane at zero. */
function upright(points, way, zero) { const y = unit(way), x = unit(cross(Math.abs(y[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1], y)); return frame(x, y, zero) }

// ---- studs of the parcel; y is out of the membrane
{
  const v = await open('6WM2'), ring = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(c => mean(marks(all(v[c])))), low = mean(ring), top = mean(['A', 'B', 'C'].map(c => mean(marks(all(v[c]))))), go = upright([], add(top, low, -1), low)
  const chains = Object.values(v).filter(c => all(c).length > 40 && !['X', 'Y', 'Z'].includes(c.name)); group(road, 'pump', chains, go, c => 'ABC'.includes(c.name) ? 0 : 'DEF'.includes(c.name) ? 1 : 'HIJKLM'.includes(c.name) ? 2 : 3)
  const g = await open('4PYP'), r = all(g.A), m = mean(marks(r)), inner = mean(marks(r.filter(q => q.seq > 207 && q.seq < 270))); group(road, 'gate', [g.A], upright([], add(inner, m, -1), m), () => 0)
  const s = await open('1ZBD'), rab = all(s.A), sm = mean(marks(rab)); group(road, 'rab', [s.A, s.B], upright([], add(sm, rab.at(-1).mark, -1), rab.at(-1).mark), (c, t) => t)
  const n = await open('5KJ7'), syt = all(n.E), ym = mean(marks(syt)); group(road, 'syt', [n.E], upright([], add(ym, syt[0].mark, -1), add(syt[0].mark, unit(add(ym, syt[0].mark, -1)), -1.5)), () => 0)
}
road.write(resolve(here, '../art/road.bin'))

// ---- the crowd: some of the commonest proteins of a human cell
const crowd = new Pack()
for (const [name, id, file] of [['gapdh', '1U8F', '1U8F-assembly1.cif.gz'], ['enolase', '3B97', '3B97-assembly1.cif.gz'], ['aldolase', '4ALD', '4ALD-assembly1.cif.gz'], ['ldh', '1I10', '1I10-assembly1.cif.gz'], ['pyruvate', '1T5A', '1T5A-assembly1.cif.gz'], ['tag', '1QJB', '1QJB-assembly1.cif.gz'], ['ferritin', '1FHA', '1FHA-assembly1.cif.gz'], ['proteasome', '4R3O', '4R3O-assembly1.cif.gz'], ['tric', '7LUM'], ['hsp90', '5FWK'], ['hsp70', '1HPM']]) {
  const chains = Object.values(await open(id, file)).filter(c => all(c).length > 30), m = mean(chains.flatMap(c => marks(all(c))))
  const tones = name === 'proteasome' ? (_, t) => t % 4 : undefined
  const pick = ['tric', 'proteasome', 'ferritin', 'pyruvate'].includes(name) ? list => list.map(r => mean(r.atoms.map(a => a.p))) : coarse
  group(crowd, name, chains, p => add(p, m, -1), tones, pick)
  const reach = Math.max(...chains.flatMap(c => marks(all(c))).map(p => far(p, m))); console.log(name.padEnd(10), chains.length, 'chains, reach', reach.toFixed(1))
}
// actin: one protein and the turn to the next
{
  const f = await open('8D17'), names = Object.keys(f).slice(0, 7), a = f[names[0]], links = names.slice(1).map(c => screw(over(a, f[c]), mean(marks(all(a))))).sort((x, y) => Math.abs(x.slide) - Math.abs(y.slide)), s = links[0], m = mean(marks(all(a))), foot = add(s.at, s.way, dot(add(m, s.at, -1), s.way)), go = frame(s.way, add(m, foot, -1), foot)
  crowd.add('actin', 'actin', coarse(all(a)).map(go), { turn: s.angle, rise: s.slide }); console.log('actin turn', (s.angle * 180 / Math.PI).toFixed(1), 'rise', s.slide.toFixed(2))
}
// the vault: 39 staves to each half
{
  const f = await open('4V60'), cs = Object.values(f).filter(c => all(c).length > 700), a = cs[0], m0 = mean(marks(all(a))), step = cs.slice(1).map(c => screw(over(a, c), m0)).sort((x, y) => Math.abs(x.angle) - Math.abs(y.angle))[0], ends = marks(all(a)).map(p => dot(add(p, step.at, -1), step.way)), lo = Math.min(...ends), hi = Math.max(...ends)
  const wide = end => { const l = marks(all(a)).filter((_, i) => Math.abs(ends[i] - end) < 2); return Math.max(...l.map(p => length(add(add(p, step.at, -1), step.way, -dot(add(p, step.at, -1), step.way))))) }, waist = wide(lo) > wide(hi) ? lo : hi, way = waist === lo ? step.way : step.way.map(v => -v), foot = add(step.at, step.way, waist), go = frame(way, add(m0, step.at, -1), foot)
  crowd.add('vault', 'stave', marks(all(a)).map(go), { turn: 2 * Math.PI / 39 }); console.log('vault', cs.length, 'staves, turn', (step.angle * 180 / Math.PI).toFixed(2), 'half length', (hi - lo).toFixed(1), 'waist', wide(waist).toFixed(1))
}
crowd.write(resolve(here, '../art/crowd.bin'))
