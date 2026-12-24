/**
 * A walking person and the nerves inside, as a small file of points.
 *
 *   node src/components/experiences/worlds/cell-machines/tools/build-body.mjs <folder for the downloads>
 *
 * The body is the MakeHuman base mesh (hm08, released as CC0 in September 2020), put into mid-stride and filled with
 * points two centimetres apart. The nerves are drawn by hand along its joints: where the main ones run, not a survey.
 * One unit is ten centimetres; y is up, and the person looks along +z.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { add, dot, far, length, Pack } from './pdb.mjs'

const here = dirname(fileURLToPath(import.meta.url)), cache = resolve(process.argv[2] ?? 'node_modules/.cache/cell-machines-pdb'), file = resolve(cache, 'makehuman-base.obj'), mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t)
if (!existsSync(file)) { mkdirSync(cache, { recursive: true }); const answer = await fetch('https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj'); if (!answer.ok) throw new Error(answer.status); writeFileSync(file, Buffer.from(await answer.arrayBuffer())) }
const corners = [], groups = {}; let open = ''
for (const line of readFileSync(file, 'utf8').split('\n')) { const p = line.trim().split(/\s+/); if (p[0] === 'v') corners.push(p.slice(1, 4).map(Number)); else if (p[0] === 'g') open = p[1]; else if (p[0] === 'f') (groups[open] ??= []).push(p.slice(1).map(q => +q.split('/')[0] - 1)) }
const J = name => { const s = [...new Set(groups[`joint-${name}`].flat())]; return s.reduce((a, i) => add(a, corners[i], 1 / s.length), [0, 0, 0]) }

// ---- mid-stride: the left leg and the right arm swing forward
const rad = Math.PI / 180, rx = a => p => { const c = Math.cos(a * rad), s = Math.sin(a * rad); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c] }, rz = a => p => { const c = Math.cos(a * rad), s = Math.sin(a * rad); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]] }
const about = (at, ...turns) => p => add(turns.reduceRight((v, t) => t(v), add(p, at, -1)), at), same = p => p, then = (outer, inner) => p => outer(inner(p))
const bones = [], bone = (from, to, thick, go) => { bones.push({ from, to, thick, go }); return go }
bone(J('pelvis'), J('spine-3'), 1.15, same); bone(J('spine-3'), J('spine-1'), 1.2, same); bone(J('spine-1'), J('neck'), 1, same); bone(J('neck'), J('head-2'), 0.9, about(J('neck'), rx(3)))
for (const [s, side, hip, knee, ankle, swing, bend] of [['l', 1, -25, 9, 2, 24, 14], ['r', -1, 17, 30, -14, -20, 20]]) {
  bone(J('pelvis'), mix(J('pelvis'), J(`${s}-upper-leg`), 0.8), 0.95, same); bone(J('spine-1'), J(`${s}-scapula`), 0.75, same)
  const thigh = bone(J(`${s}-upper-leg`), J(`${s}-knee`), 0.8, about(J(`${s}-upper-leg`), rx(hip))), shin = bone(J(`${s}-knee`), J(`${s}-ankle`), 0.5, then(thigh, about(J(`${s}-knee`), rx(knee)))); bone(J(`${s}-ankle`), J(`${s}-toe-3-1`), 0.42, then(shin, about(J(`${s}-ankle`), rx(ankle))))
  const arm = bone(J(`${s}-shoulder`), J(`${s}-elbow`), 0.45, about(J(`${s}-shoulder`), rx(swing), rz(-27 * side))), fore = bone(J(`${s}-elbow`), J(`${s}-hand`), 0.33, then(arm, about(J(`${s}-elbow`), rx(bend)))); for (const f of [1, 3, 5]) bone(J(`${s}-hand`), J(`${s}-finger-${f}-4`), 0.3, fore)
}
const reach = (p, { from, to }) => { const d = add(to, from, -1), t = Math.min(1, Math.max(0, dot(add(p, from, -1), d) / dot(d, d))); return far(p, add(from, d, t)) }
const pulls = p => bones.map(b => (Math.max(reach(p, b), 0.02) / b.thick) ** -7), pose = p => { const w = pulls(p), all = w.reduce((a, v) => a + v, 0); return w.reduce((sum, v, i) => v / all < 0.004 ? sum : add(sum, bones[i].go(p), v / all), [0, 0, 0]).map(v => v / w.reduce((a, x) => a + (x / all < 0.004 ? 0 : x / all), 0)) }
const used = [...new Set(groups.body.flat())], stood = []; for (const i of used) stood[i] = pose(corners[i])
const low = Math.min(...used.map(i => stood[i][1])), drop = p => [p[0], p[1] - low, p[2]]; for (const i of used) stood[i] = drop(stood[i])
const foot = s => { const list = used.filter(i => reach(corners[i], { from: J(`${s}-ankle`), to: J(`${s}-toe-3-4`) }) < 0.5).map(i => stood[i][1]); return Math.min(...list).toFixed(2) }; console.log('lowest: left', foot('l'), 'right', foot('r'), 'tall', Math.max(...used.map(i => stood[i][1])).toFixed(2))

// ---- fill it with points
const sides = groups.body.flatMap(f => f.length === 4 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f]), cell = 0.1, columns = new Map(), key = (x, z) => x * 4096 + z
for (const t of sides) { const p = t.map(i => stood[i]), x0 = Math.floor(Math.min(...p.map(v => v[0])) / cell), x1 = Math.floor(Math.max(...p.map(v => v[0])) / cell), z0 = Math.floor(Math.min(...p.map(v => v[2])) / cell), z1 = Math.floor(Math.max(...p.map(v => v[2])) / cell); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = key(x + 2048, z + 2048); columns.has(k) ? columns.get(k).push(p) : columns.set(k, [p]) } }
/** Counts the skin passed on the way up, with its direction, so that folds that overlap do no harm. */
const inside = ([x, y, z]) => { let turns = 0; for (const [a, b, c] of columns.get(key(Math.floor(x / cell) + 2048, Math.floor(z / cell) + 2048)) ?? []) { const area = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]); if (!area) continue; const u = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / area, v = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / area; if (u < 0 || v < 0 || u + v > 1) continue; if (a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v > y) turns += Math.sign(area) } return turns !== 0 }
let seed = 7; const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const wide = [0, 1, 2].map(k => [Math.min(...used.map(i => stood[i][k])), Math.max(...used.map(i => stood[i][k]))]), gap = 0.2, near = new Map(), spot = p => p.map(v => Math.floor(v / gap) + 512), points = []
for (let i = 0; i < 1600000; i++) { const p = wide.map(([a, b]) => a + (b - a) * random()), [x, y, z] = spot(p); let free = true; for (let a = -1; a < 2 && free; a++) for (let b = -1; b < 2 && free; b++) for (let c = -1; c < 2 && free; c++) for (const q of near.get((x + a) * 1048576 + (y + b) * 1024 + z + c) ?? []) if (far(p, q) < gap) { free = false; break } if (!free || !inside(p)) continue; const k = x * 1048576 + y * 1024 + z; near.has(k) ? near.get(k).push(p) : near.set(k, [p]); points.push(p) }
const curl = p => { const [x, y, z] = p.map(v => Math.floor((v + 12) / 0.4)); let m = 0; for (let b = 0; b < 7; b++) m += ((x >> b & 1) + (y >> b & 1) * 2 + (z >> b & 1) * 4) * 8 ** b; return m }
points.sort((a, b) => curl(a) - curl(b)); console.log('points', points.length, 'litres', (points.length * gap ** 3 / 0.7).toFixed(0), wide.map(v => v.map(x => x.toFixed(2)).join('..')).join('  '))

// ---- the nerves
const pack = new Pack(); pack.quantum = 0.004; pack.add('body', 'person', points)
const run = (name, thick, list) => { const go = [], on = i => list[Math.max(0, Math.min(list.length - 1, i))]; for (let i = 0; i < list.length - 1; i++) { const n = Math.max(1, Math.round(far(list[i], list[i + 1]) / 0.45)), [a, b, c, d] = [on(i - 1), on(i), on(i + 1), on(i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; go.push(b.map((v, q) => v + 0.5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * v + 4 * c[q] - d[q] + t * (3 * (v - c[q]) + d[q] - a[q]))))) } } go.push(list.at(-1)); pack.add('nerve', name, go.map(p => drop(pose(p))), { thick }) }
const torso = used.filter(i => { const w = pulls(corners[i]); return w.indexOf(Math.max(...w)) < 3 }).map(i => corners[i]), girth = y => Math.max(...torso.filter(p => Math.abs(p[1] - y) < 0.25).map(p => Math.abs(p[0]))), front = y => Math.max(...torso.filter(p => Math.abs(p[1] - y) < 0.25 && Math.abs(p[0]) < 0.8).map(p => p[2])), back = y => Math.min(...torso.filter(p => Math.abs(p[1] - y) < 0.25).map(p => p[2]))
const cord = y => [0, y, back(y) + 0.42]
run('cord', 0.17, [[0, 6.9, -0.05], [0, 6.2, -0.3], cord(5.2), cord(4.2), cord(3.2), cord(2.2), cord(1.4)])
for (const [s, side] of [['l', 1], ['r', -1]]) {
  const at = (x, y, z) => [x * side, y, z], j = (n, x = 0, y = 0, z = 0) => add(J(`${s}-${n}`), [x * side, y, z])
  run(`long-${s}`, 0.12, [cord(1.4), at(0.18, 1, -0.55), at(0.62, 0.35, -0.75), at(1.02, -0.45, -0.5), j('knee', -0.12, 1.9, -0.45), j('knee', 0, 0.1, -0.42), j('ankle', -0.35, 1.9, -0.55), j('ankle', -0.22, 0.25, -0.35), j('ankle', -0.1, -0.42, -0.05), j('toe-1-1', 0.05, 0.05, -0.2), j('toe-1-3')])
  run(`shin-${s}`, 0.075, [j('knee', 0, 0.35, -0.42), j('knee', 0.42, -0.35, 0), j('ankle', 0.12, 2, 0.35), j('ankle', 0, 0.3, 0.38), j('toe-3-1', 0, 0.16), j('toe-3-4')]); for (const t of [2, 4, 5]) run(`toe${t}-${s}`, 0.045, [j('ankle', 0, 0.12, 0.45), j(`toe-${t}-1`, 0, 0.12), j(`toe-${t}-4`)])
  run(`thigh-${s}`, 0.085, [cord(1.9), at(0.6, 1.3, 0.1), at(1, 0.4, 0.75), at(1.25, -1.1, 0.95), j('knee', -0.2, 0.75, 0.5)]); run(`outer-${s}`, 0.05, [at(0.8, 0.9, 0.5), at(1.6, -0.4, 0.7), j('knee', 0.35, 1.5, 0.35)]); run(`skin-${s}`, 0.045, [at(1.2, -0.7, 0.9), j('knee', -0.35, -0.5, 0.35), j('ankle', -0.3, 0.8, 0.2)])
  for (const [k, a, b] of [['median', 0.1, 0.12], ['ulnar', -0.22, -0.1], ['radial', 0.3, 0.02]]) run(`${k}-${s}`, 0.085, [cord(5.3 + a), at(0.6, 5.35 + a * 0.6, 0.05), j('shoulder', -0.35, -0.2 + a * 0.5, b), j('shoulder', 0.6, -0.75 + a, b), j('elbow', -0.1 + a * 0.6, 0.05 + a * 0.5, b * 1.5), j('hand', a * 0.6, 0.1 + a * 0.5, 0)])
  for (let f = 1; f <= 5; f++) run(`finger${f}-${s}`, 0.045, [j('hand', 0, 0.06, 0), j(`finger-${f}-1`), j(`finger-${f}-2`), j(`finger-${f}-4`)])
  for (let i = 0; i < 10; i++) { const y = 4.75 - i * 0.33, w = girth(Math.min(y - 0.25, 4.2)) * 0.86; run(`rib${i}-${s}`, 0.045, [cord(y), at(w * 0.62, y - 0.02, back(y) + 0.35), at(w, y - 0.28, 0.1), at(w * 0.82, y - 0.5, front(y - 0.5) * 0.62), at(0.22, y - 0.62, front(y - 0.62) - 0.2)]) }
  run(`face-${s}`, 0.05, [at(0.1, 6.75, 0.1), at(0.5, 6.7, 0.7), at(0.42, 6.75, 1.25)]); run(`jaw-${s}`, 0.045, [at(0.1, 6.6, 0.1), at(0.5, 6.35, 0.6), at(0.25, 6.2, 1.2)]); run(`eye-${s}`, 0.05, [at(0.08, 7.15, 0.5), at(0.3, 7.27, 1.05)])
}
// The brain, as one long thread wound up.
const wound = []; for (let i = 0; i <= 260; i++) { const t = i / 260, h = 1 - 2 * t, r = Math.sqrt(1 - h * h), a = i * 0.4, w = 1 + 0.09 * Math.sin(i * 2.1) + 0.05 * Math.sin(i * 0.77); wound.push([Math.cos(a) * r * 0.58 * w, 7.6 + h * 0.6 * w, 0.32 + Math.sin(a) * r * 0.68 * w]) }
pack.add('nerve', 'brain', wound.map(p => drop(pose(p))), { thick: 0.075 })
void length; pack.write(resolve(here, '../art/body.bin'))
