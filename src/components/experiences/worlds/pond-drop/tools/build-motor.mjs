/**
 * Turns the measured structures of a bacterial flagellar motor into one small file.
 *
 *   node src/components/experiences/worlds/pond-drop/tools/build-motor.mjs [cache folder]
 *
 * 8WO5 is the motor turning counter-clockwise, 8WOE the same motor turning
 * clockwise (Salmonella, Tan et al. 2024); 6YKM is a stator unit (Campylobacter,
 * Santiveri et al. 2020); 9GO6 is the joint between the hook and the filament
 * (Salmonella, Einenkel et al. 2025). PDB files are CC0. Each kind of protein
 * becomes one smooth surface and a list of places. The ring that changes shape
 * between the two directions also keeps how far every point of its surface moves.
 *
 * Lengths are nanometres. The shaft is the y axis, out of the cell is up, and
 * y = 0 is 60 nm along the axis of 8WOE.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { across, before, facing, fold, halfway, net, steps, unpack } from '../protein.ts'

const here = dirname(fileURLToPath(import.meta.url))
const cache = resolve(process.argv[2] ?? 'node_modules/.cache/pond-drop-pdb')
const target = resolve(here, '../../../../../../public/assets/pond-drop/motor-v2.bin.gz')

async function read(id) {
  const file = join(cache, `${id}.cif.gz`)
  if (!existsSync(file)) {
    mkdirSync(cache, { recursive: true })
    const answer = await fetch(`https://files.rcsb.org/download/${id}.cif.gz`)
    if (!answer.ok) throw new Error(`${id}: ${answer.status}`)
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()))
  }
  const lines = gunzipSync(readFileSync(file)).toString().split('\n')
  let i = lines.findIndex(line => line.startsWith('_atom_site.'))
  const column = {}
  for (let k = 0; lines[i].startsWith('_atom_site.'); i++, k++) column[lines[i].trim().slice(11)] = k
  const chains = new Map()
  for (; lines[i] && lines[i][0] !== '#'; i++) {
    const field = lines[i].match(/"[^"]*"|\S+/g)
    if (field[column.group_PDB] !== 'ATOM' || field[column.type_symbol] === 'H') continue
    const name = field[column.auth_asym_id]
    let chain = chains.get(name)
    if (!chain) chains.set(name, chain = { name, entity: +field[column.label_entity_id], atoms: [], residues: [], ca: new Map() })
    const point = [+field[column.Cartn_x], +field[column.Cartn_y], +field[column.Cartn_z]]
    chain.atoms.push(point)
    chain.residues.push(+field[column.auth_seq_id])
    if (field[column.label_atom_id] === 'CA') chain.ca.set(+field[column.auth_seq_id], point)
  }
  return [...chains.values()]
}

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const turnBy = ([x, y, z, w], p) => { const t = cross([x, y, z], p).map(v => v * 2); return add(add(p, t, w), cross([x, y, z], t)) }
const mean = list => list.reduce((sum, p) => add(sum, p, 1 / list.length), [0, 0, 0])
const turnY = ([x, y, z], angle) => { const c = Math.cos(angle), s = Math.sin(angle); return [x * c + z * s, y, -x * s + z * c] }
const place = (chain, change) => ({
  ...chain, atoms: chain.atoms.map(change), ca: new Map([...chain.ca].map(([k, p]) => [k, change(p)])),
})

/** The rotation and shift that best lay one set of points over another (Horn 1987). */
function fit(from, to) {
  const a = mean(from), b = mean(to), m = Array.from({ length: 3 }, () => [0, 0, 0])
  from.forEach((p, i) => { const u = add(p, a, -1), v = add(to[i], b, -1); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r][c] += u[r] * v[c] })
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = m
  const n = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]]
  const shift = n.flat().reduce((sum, value) => sum + Math.abs(value), 0)
  let q = [0.5, 0.5, 0.5, 0.5]
  for (let i = 0; i < 6000; i++) {
    const next = n.map((row, r) => row.reduce((sum, value, c) => sum + value * q[c], 0) + shift * q[r])
    const size = Math.hypot(...next)
    q = next.map(value => value / size)
  }
  const [w, x, y, z] = q
  const turn = p => { const t = cross([x, y, z], p).map(v => v * 2); return add(add(p, t, w), cross([x, y, z], t)) }
  const move = add(b, turn(a), -1)
  const off = Math.sqrt(from.reduce((sum, p, i) => sum + add(add(turn(p), move), to[i], -1).reduce((s, v) => s + v * v, 0), 0) / from.length)
  return { quaternion: [x, y, z, w], move, off }
}
function overlay(from, to) {
  const shared = [...from.ca.keys()].filter(key => to.ca.has(key))
  return fit(shared.map(key => from.ca.get(key)), shared.map(key => to.ca.get(key)))
}

/** A smooth skin around atoms: surface nets on a blurred density. */
function skin(chains, { grid = 0.42, blur = 0.33, level = 5.2 } = {}) {
  const atoms = chains.flatMap((chain, c) => chain.atoms.map((p, i) => ({ p, residue: chain.residues[i], c })))
  const low = [0, 1, 2].map(k => Math.min(...atoms.map(({ p }) => p[k])) - blur * 3 - grid * 2)
  const size = [0, 1, 2].map(k => Math.ceil((Math.max(...atoms.map(({ p }) => p[k])) + blur * 3 + grid * 2 - low[k]) / grid) + 1)
  const [nx, ny, nz] = size, density = new Float32Array(nx * ny * nz), at = (x, y, z) => x + nx * (y + ny * z)
  const reach = Math.ceil(blur * 3 / grid)
  for (const { p } of atoms) {
    const c = p.map((v, k) => Math.round((v - low[k]) / grid))
    for (let z = c[2] - reach; z <= c[2] + reach; z++) for (let y = c[1] - reach; y <= c[1] + reach; y++) for (let x = c[0] - reach; x <= c[0] + reach; x++) {
      const d = (low[0] + x * grid - p[0]) ** 2 + (low[1] + y * grid - p[1]) ** 2 + (low[2] + z * grid - p[2]) ** 2
      density[at(x, y, z)] += Math.exp(-d / (2 * blur * blur))
    }
  }
  const inside = Uint8Array.from(density, value => +(value > level)), { cells, index, box } = net(inside, size)
  const sample = p => {
    const g = p.map((v, k) => Math.min(size[k] - 1.001, Math.max(0, (v - low[k]) / grid))), f = g.map(Math.floor), t = g.map((v, k) => v - f[k])
    let sum = 0
    for (let i = 0; i < 8; i++) sum += density[at(f[0] + (i & 1), f[1] + (i >> 1 & 1), f[2] + (i >> 2))] * (i & 1 ? t[0] : 1 - t[0]) * (i >> 1 & 1 ? t[1] : 1 - t[1]) * (i >> 2 ? t[2] : 1 - t[2])
    return sum
  }
  const slope = p => unit([0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] -= grid * 0.8; b[k] += grid * 0.8; return sample(a) - sample(b) }))
  const positions = cells.map(cell => {
    const x = cell % nx, y = Math.floor(cell / nx) % ny, z = Math.floor(cell / nx / ny), sum = [0, 0, 0]
    let crossings = 0
    for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) {
      if (a >> k & 1) continue
      const b = a | 1 << k, da = density[at(x + (a & 1), y + (a >> 1 & 1), z + (a >> 2))], db = density[at(x + (b & 1), y + (b >> 1 & 1), z + (b >> 2))]
      if (da > level === db > level) continue
      const t = (level - da) / (db - da)
      for (let i = 0; i < 3; i++) sum[i] += (a >> i & 1) + (i === k ? t : 0)
      crossings++
    }
    // Rounded here to what the file can hold, so that everything measured on the skin belongs to the skin that is drawn.
    return [x, y, z].map((v, k) => low[k] + (v + Math.round(sum[k] / crossings * steps.fine) / steps.fine) * grid)
  })
  return { positions, normals: positions.map(slope), index, atoms, inside, cells, box, size, low, grid }
}

/** How much each point of a skin moves when its atoms move. */
function shiftWith(surface, moved) {
  const near = new Map(), box = p => p.map(v => Math.floor(v / 1.2)).join()
  surface.atoms.forEach((atom, i) => { const to = moved[atom.c]?.get(atom.residue), from = atom.from; if (!to || !from) return; const key = box(atom.p); (near.get(key) ?? near.set(key, []).get(key)).push({ p: atom.p, d: add(to, from, -1) }) })
  return surface.positions.map(p => {
    const c = p.map(v => Math.floor(v / 1.2)); let weight = 1e-9, sum = [0, 0, 0]
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const { p: q, d } of near.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) {
      const w = Math.exp(-((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) / 0.32)
      weight += w; sum = add(sum, d, w)
    }
    return sum.map(v => v / weight)
  })
}

const [ccw, cw, stator, joint] = [await read('8WO5'), await read('8WOE'), await read('6YKM'), await read('9GO6')]
// The parts that stay the same in both lay one motor over the other along the axis.
const rodHeight = list => mean(list.filter(c => c.entity === 1).flatMap(c => [...c.ca.values()]))[2]
const lift = rodHeight(cw) - rodHeight(ccw)
const upright = (x, y, up) => ([a, b, c]) => [(a - x) / 10, (c + up - 600) / 10, -(b - y) / 10]
// The rings sit on the exact axis of the map; the rod and hook lean a little and are laid over it by their own middle.
const cwAll = cw.map(chain => place(chain, upright(504, 504, 0)))
const ccwAll = ccw.map(chain => place(chain, upright(440, 440, lift)))
const kinds = new Map()
const kind = (name, chains, options = {}) => kinds.set(name, { chains, ...options })
const of = entity => cwAll.filter(chain => chain.entity === entity)
const radius = chain => { const m = mean([...chain.ca.values()]); return Math.hypot(m[0], m[2]) }
const height = chain => mean([...chain.ca.values()])[1]

kind('rod', of(1), { grid: 0.5 })
kind('lring', of(2)); kind('pring', of(12))
kind('hook', of(11), { grid: 0.68, blur: 0.4 })
const fliF = of(6).filter(chain => chain.ca.size > 80)
kind('collar', fliF.filter(chain => chain.ca.size === 164))
kind('mring', fliF.filter(chain => chain.ca.size !== 164 && chain.ca.size < 130), { grid: 0.5 })
kind('mringOuter', fliF.filter(chain => chain.ca.size === 155 || chain.ca.size === 160), { grid: 0.5 })
for (const [name, entity] of [['shaftB', 3], ['shaftE', 4], ['shaftF', 5], ['shaftC', 10], ['gateQ', 7], ['gateR', 8], ['gateP', 9]]) kind(name, of(entity), { grid: 0.56 })

/** The ring that switches: one of its 34 slices, in both shapes. */
const slices = 34, slice = Math.PI * 2 / slices
const angleOf = chain => { const m = mean([...chain.ca.values()]); return Math.atan2(-m[2], m[0]) }
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const sort = (list, count) => {
  // Same height and radius means same place in the slice.
  const groups = []
  for (const chain of list) {
    const r = radius(chain), y = height(chain), size = chain.ca.size
    const group = groups.find(g => Math.hypot(g.r - r, g.y - y) < 0.35 && Math.abs(g.size - size) < 3)
    if (group) group.chains.push(chain); else groups.push({ r, y, size, chains: [chain] })
  }
  return groups.filter(g => g.chains.length === slices).slice(0, count).sort((a, b) => a.r - b.r || a.y - b.y)
}
const ringKinds = [['fliG', 14, 14, 1], ['fliM', 16, 15, 1], ['fliN', 13, 13, 3]]
const moves = distance => distance.reduce((sum, d) => sum + d, 0) / distance.length
const pairs = []
for (const [name, cwEntity, ccwEntity, count] of ringKinds) {
  const a = sort(ccwAll.filter(c => c.entity === ccwEntity), count), b = sort(cwAll.filter(c => c.entity === cwEntity), count)
  if (a.length !== count || b.length !== count) throw new Error(`${name}: found ${a.length} and ${b.length} places in the slice`)
  a.forEach((group, i) => pairs.push({ name: count > 1 ? `${name}${i + 1}` : name, from: group.chains, to: b[i].chains }))
}
// The end of the inner ring that is built into the switch ring.
{
  const small = list => sort(list.filter(c => c.entity === 6 && c.ca.size < 60 && height(c) < -9), 1)
  const a = small(ccwAll), b = small(cwAll)
  if (a.length && b.length) pairs.push({ name: 'fliFend', from: a[0].chains, to: b[0].chains })
}
const first = pairs[0].from.reduce((best, chain) => Math.abs(wrap(angleOf(chain))) < Math.abs(wrap(angleOf(best))) ? chain : best)
const distances = (a, b, turn) => [...a.ca].filter(([k]) => b.ca.has(k)).map(([k, p]) => Math.hypot(...add(p, turnY(b.ca.get(k), turn), -1)))
// Turn the second shape as a whole so that the switch moves everything as little as possible.
let bestTurn = 0, least = Infinity
for (let i = 0; i < 60; i++) {
  const turn = (i / 60 - 0.5) * slice
  let total = 0
  for (const { from, to } of pairs.slice(0, 2)) { const one = from.reduce((best, c) => Math.abs(wrap(angleOf(c) - angleOf(first))) < Math.abs(wrap(angleOf(best) - angleOf(first))) ? c : best); total += Math.min(...to.map(c => moves(distances(one, c, turn)))) }
  if (total < least) { least = total; bestTurn = turn }
}
for (const { name, from, to } of pairs) {
  const one = from.reduce((best, c) => Math.abs(wrap(angleOf(c) - angleOf(first))) < Math.abs(wrap(angleOf(best) - angleOf(first))) ? c : best)
  const other = to.reduce((best, c) => { const d = moves(distances(one, c, bestTurn)); return d < best.d ? { d, c } : best }, { d: Infinity, c: null })
  console.log(name, 'moves', other.d.toFixed(2), 'nm on average')
  kinds.set(name, { chains: [one], ring: true, moved: new Map([...other.c.ca].map(([k, p]) => [k, turnY(p, bestTurn)])) })
}
// The signal protein that holds the ring in its second shape.
{
  const [group] = sort(of(15), 1), one = group.chains.reduce((best, c) => Math.abs(wrap(angleOf(c) - angleOf(first))) < Math.abs(wrap(angleOf(best) - angleOf(first))) ? c : best)
  kinds.set('cheY', { chains: [place(one, p => turnY(p, bestTurn))], ring: true, grid: 0.46 })
}

/** Everything as a coarse fog, to darken what lies deep inside. */
const fogOf = (chains, low, n) => {
  const step = 1, grid = new Float32Array(n[0] * n[1] * n[2])
  for (const chain of chains) for (const p of chain.atoms) {
    const g = p.map((v, k) => Math.round((v - low[k]) / step)); if (g.some((v, k) => v < 0 || v >= n[k])) continue
    grid[g[0] + n[0] * (g[1] + n[1] * g[2])] += 1 / 55
  }
  return p => { const g = p.map((v, k) => Math.round((v - low[k]) / step)); return g.some((v, k) => v < 0 || v >= n[k]) ? 0 : Math.min(1, grid[g[0] + n[0] * (g[1] + n[1] * g[2])]) }
}
const motorFog = fogOf([...cwAll.filter(c => c.entity <= 12), ...ccwAll.filter(c => c.entity >= 13)], [-32, -34, -32], [64, 84, 64])
const directions = Array.from({ length: 26 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)] })
const openness = (p, n, fog = motorFog) => {
  let seen = 0, weight = 0
  for (const d of directions) {
    const facing = dot(d, n); if (facing < 0.1) continue
    let light = 1
    for (const far of [1.4, 2.6, 4, 6, 9]) light *= 1 - 0.55 * fog(add(p, d, far))
    seen += light * facing; weight += facing
  }
  return seen / weight
}

const parts = [], streams = { runs: [], fine: [], lean: [], light: [], shift: [], places: [] }, made = []
const quantum = 0.004
const long = (stream, value) => { for (; value > 127; value = Math.floor(value / 128)) streams[stream].push(value & 127 | 128); streams[stream].push(value) }
const small = (stream, value) => { const byte = fold(value); if (byte > 255) throw new Error(`${stream}: ${value} does not fit`); streams[stream].push(byte) }
const word = value => { if (Math.abs(value) > 32767) throw new Error(`places: ${value} does not fit`); streams.places.push(value & 255, value >> 8 & 255) }
function write(name, surface, { ring, places } = {}) {
  const { inside, cells, box, size, low, grid, index } = surface, count = cells.length, points = surface.positions.flat()
  if (count > 65535) throw new Error(`${name}: too many points`)
  for (let at = 0, flip = 0; at < inside.length; flip ^= 1) { let run = 0; while (at < inside.length && (inside[at] ^ (inside[at - size[0]] ?? 0)) === flip) { run++; at++ } long('runs', run) }
  const plain = facing(points, index), light = surface.normals.map((_, i) => Math.round((surface.light?.[i] ?? 1) * steps.light))
  const guess = (list, i) => { const near = before(box, cells[i], size); return near.length ? Math.round(near.reduce((sum, j) => sum + list[j], 0) / near.length) : 0 }
  let sideways = 0
  for (let i = 0; i < count; i++) {
    const first = halfway(inside, cells[i], size), cell = [cells[i] % size[0], Math.floor(cells[i] / size[0]) % size[1], Math.floor(cells[i] / size[0] / size[1])]
    for (let k = 0; k < 3; k++) small('fine', Math.round(((points[i * 3 + k] - low[k]) / grid - cell[k]) * steps.fine) - first[k])
    const n = [...plain.slice(i * 3, i * 3 + 3)], straight = dot(n, surface.normals[i]); if (straight < 0.2) sideways++
    for (const side of across(...n)) small('lean', Math.round(Math.max(-3, Math.min(3, dot(side, surface.normals[i]) / Math.max(0.2, straight))) * steps.lean))
    small('light', light[i] - guess(light, i))
  }
  if (sideways > count * 0.01) throw new Error(`${name}: ${sideways} of ${count} points face away from their triangles`)
  if (surface.shift) {
    const moved = [0, 1, 2].map(k => surface.shift.map(p => Math.round(p[k] / steps.shift)))
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) long('shift', fold(moved[k][i] - guess(moved[k], i)))
  }
  for (let i = 0; i < (places?.length ?? 0); i++) word(Math.round(places[i] / (i % 7 < 4 ? 1 / steps.face : steps.move)))
  parts.push({ name, size, low: low.map(v => +v.toFixed(5)), grid, ...(ring ? { ring } : {}), ...(surface.shift ? { shift: true } : {}), ...(places ? { copies: places.length / 7 } : {}) })
  made.push(surface)
  console.log(name.padEnd(11), 'points', count, 'triangles', index.length / 3, 'copies', places ? places.length / 7 : 1)
}
/** A helix goes on: the last eleven copies again and again, each lot straight above the one before. */
function goOn(chains, places, times) {
  const shape = chains.map(c => mean([...c.ca.values()])).map((p, i) => ({ p, i })).sort((a, b) => a.p[1] - b.p[1])
  const steps = shape.slice(0, -11).map(({ p }, i) => { const q = shape[i + 11].p; return { up: q[1] - p[1], turn: wrap(Math.atan2(-q[2], q[0]) - Math.atan2(-p[2], p[0])) } })
  const up = steps.reduce((s, v) => s + v.up, 0) / steps.length, turn = steps.reduce((s, v) => s + v.turn, 0) / steps.length
  console.log('   repeats every', up.toFixed(2), 'nm, turned', (turn * 180 / Math.PI).toFixed(1), 'degrees; spread', Math.max(...steps.map(v => Math.abs(v.up - up))).toFixed(2), Math.max(...steps.map(v => Math.abs(v.turn - turn))).toFixed(3))
  for (const { i } of shape.slice(-11)) for (let k = 1; k <= times; k++) {
    const a = turn * k / 2, [x, y, z, w] = places.slice(i * 7, i * 7 + 4), c = Math.cos(a), s = Math.sin(a), move = turnY(places.slice(i * 7 + 4, i * 7 + 7), turn * k)
    places.push(c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y, move[0], move[1] + up * k, move[2])
  }
}
/** Every copy of the hook, bottom to top, as points that can be compared with another structure. */
let hook = []
for (const [name, { chains, ring, moved, ...options }] of kinds) {
  // The chain closest to the average of its kind stands for all of them.
  const model = chains.length === 1 ? chains[0] : [...chains].sort((a, b) => b.ca.size - a.ca.size)[0]
  const surface = skin([model], options)
  surface.light = surface.positions.map((p, i) => openness(p, surface.normals[i]))
  if (moved) { surface.atoms.forEach(atom => { atom.from = model.ca.get(atom.residue) }); surface.shift = shiftWith(surface, [moved]) }
  if (ring) { write(name, surface, { ring: true }); continue }
  const places = []; let worst = 0
  for (const chain of chains) { const { quaternion, move, off } = overlay(model, chain); worst = Math.max(worst, off); places.push(...quaternion, ...move) }
  if (name === 'hook') {
    // The measured piece is the lower part of the hook. The rest repeats it: every eleventh copy sits almost straight above.
    goOn(chains, places, 6)
    hook = Array.from({ length: places.length / 7 }, (_, i) => place(model, p => add(turnBy(places.slice(i * 7, i * 7 + 4), p), places.slice(i * 7 + 4, i * 7 + 7)))).sort((a, b) => height(a) - height(b))
  }
  if (worst > 0.6) console.log('  ', name, 'copies differ by up to', worst.toFixed(2), 'nm')
  write(name, surface, { places })
}

// The stator unit: five MotA around two MotB, stood upright with its cell-inside end down.
{
  const motA = stator.filter(c => c.entity === 1), motB = stator.filter(c => c.entity === 2)
  const centres = motA.map(c => mean([...c.ca.values()])), middle = mean(centres)
  const up = unit(motB.reduce((sum, c) => add(sum, add(c.ca.get(48), c.ca.get(20), -1)), [0, 0, 0]))
  let axis = [0, 0, 0]
  // Around a five-fold axis, neighbours' cross products all point along it.
  const order = [...centres].map(p => add(p, middle, -1)), side = unit(order[0]), third = cross(up, side)
  order.sort((a, b) => Math.atan2(dot(a, third), dot(a, side)) - Math.atan2(dot(b, third), dot(b, side)))
  order.forEach((p, i) => { axis = add(axis, cross(p, order[(i + 1) % 5])) })
  axis = unit(axis); if (dot(axis, up) < 0) axis = axis.map(v => -v)
  const x = unit(add(order[0], axis, -dot(order[0], axis))), z = cross(x, axis)
  const stand = p => { const d = add(p, middle, -1); return [dot(d, x) / 10, dot(d, axis) / 10, dot(d, z) / 10] }
  const a = motA.map(c => place(c, stand)), b = motB.map(c => place(c, stand))
  const heights = a.flatMap(c => [...c.ca.values()].map(p => p[1]))
  const low = Math.min(...heights)
  console.log('stator height', low.toFixed(2), Math.max(...heights).toFixed(2), 'lowest tips at radius', a.map(c => [...c.ca.values()].reduce((best, p) => p[1] < best[1] ? p : best)).map(p => Math.hypot(p[0], p[2]).toFixed(2)).join(' '))
  const helix = [...a[0].ca].map(([k, p]) => `${k}:${p[1].toFixed(1)}/${Math.hypot(p[0], p[2]).toFixed(1)}`).filter((_, i) => i % 8 === 0).join(' ')
  console.log(helix)
  write('motA', skin(a, { grid: 0.46 }), {}); write('motB', skin(b, { grid: 0.42 }), {})
}

// The joint: eleven FlgK and eleven FlgL between the last of the hook and the first of the filament, measured in one piece.
{
  const whole = entity => joint.filter(c => c.entity === entity && c.ca.size > 200)
  // Each protein of a helix is the one before it, turned about the axis and lifted along it. That finds the axis.
  const climb = chains => [...chains].sort((a, b) => mean([...a.ca.values()])[2] - mean([...b.ca.values()])[2])
  const screws = [1, 2, 3, 4].flatMap(entity => { const list = climb(whole(entity)); return list.slice(1).map((c, i) => {
    const { quaternion, move } = overlay(list[i], c), size = Math.hypot(...quaternion.slice(0, 3)), sign = quaternion[2] < 0 ? -1 : 1
    const axis = quaternion.slice(0, 3).map(v => v / size * sign), flat = add(move, axis, -dot(move, axis))
    return { axis, on: add(flat, cross(axis, flat), quaternion[3] / size * sign).map(v => v / 2) }
  }) })
  const middle = list => [0, 1, 2].map(k => list.map(v => v[k]).sort((a, b) => a - b)[list.length >> 1])
  const line = unit(middle(screws.map(v => v.axis))), on = middle(screws.map(v => v.on))
  const up = dot(add(mean(whole(4).flatMap(c => [...c.ca.values()])), mean(whole(1).flatMap(c => [...c.ca.values()])), -1), line) < 0 ? line.map(v => -v) : line
  const x = unit(add([1, 0, 0], up, -up[0])), z = cross(x, up)
  const stand = p => { const d = add(p, on, -1); return [dot(d, x) / 10, dot(d, up) / 10, dot(d, z) / 10] }
  const parts = joint.map(c => place(c, stand)), some = entity => parts.filter(c => c.entity === entity && c.ca.size > 200).sort((a, b) => height(a) - height(b))
  // It brings the top of the hook along. Laid over the top of ours, it can only turn about the shaft and slide along it.
  const theirs = some(1), ours = hook.slice(-theirs.length)
  const shared = theirs.flatMap((c, i) => [...c.ca].filter(([k]) => ours[i].ca.has(k)).map(([k, p]) => [p, ours[i].ca.get(k)]))
  const turn = Math.atan2(shared.reduce((s, [p, q]) => s + p[2] * q[0] - p[0] * q[2], 0), shared.reduce((s, [p, q]) => s + p[0] * q[0] + p[2] * q[2], 0))
  const lift = shared.reduce((s, [p, q]) => s + q[1] - p[1], 0) / shared.length, seat = p => add(turnY(p, turn), [0, lift, 0])
  console.log('joint: axis', up.map(v => v.toFixed(4)).join(' '), 'through', on.map(v => v.toFixed(1)).join(' '), '; its', theirs.length, 'hook proteins lie', Math.sqrt(shared.reduce((s, [p, q]) => s + add(seat(p), q, -1).reduce((t, v) => t + v * v, 0), 0) / shared.length).toFixed(2), 'nm from ours')
  const seated = parts.map(c => place(c, seat)), dim = fogOf([...hook.slice(-30), ...seated], [-16, 40, -16], [32, 80, 32])
  for (const [name, entity, times] of [['flgK', 2, 0], ['flgL', 3, 0], ['fliC', 4, 3]]) {
    const chains = seated.filter(c => c.entity === entity && c.ca.size > 200).sort((a, b) => height(a) - height(b)), most = Math.max(...chains.map(c => c.ca.size)), model = chains.find(c => c.ca.size > most * 0.97)
    const surface = skin([model], { grid: 0.68, blur: 0.4 }), places = []; let worst = 0
    surface.light = surface.positions.map((p, i) => openness(p, surface.normals[i], dim))
    for (const chain of chains) { const { quaternion, move, off } = overlay(model, chain); worst = Math.max(worst, off); places.push(...quaternion, ...move) }
    if (times) goOn(chains, places, times)
    const tall = chains.flatMap(c => c.atoms.map(p => p[1])), wide = chains.flatMap(c => c.atoms.map(p => Math.hypot(p[0], p[2])))
    console.log(name, 'from', Math.min(...tall).toFixed(1), 'to', tall.reduce((a, b) => Math.max(a, b)).toFixed(1), 'nm, radius up to', wide.reduce((a, b) => Math.max(a, b)).toFixed(1), '; copies differ by up to', worst.toFixed(2), 'nm; residues', chains.map(c => c.ca.size).join(' '))
    write(name, surface, { places })
  }
}

const g = kinds.get('fliG'), torque = [281, 288, 289, 297]
console.log('the rim meets the stators at', JSON.stringify([g.chains[0].ca, g.moved].map(ca => mean(torque.map(k => ca.get(k)).filter(Boolean)).map(v => +v.toFixed(2)))))
const offsets = {}, body = []
let offset = 0
for (const [name, bytes] of Object.entries(streams)) { offsets[name] = offset; offset += bytes.length; body.push(Buffer.from(bytes)); console.log(name.padEnd(7), (gzipSync(body.at(-1), { level: 9 }).length / 1024).toFixed(1), 'KB') }
const head = Buffer.from(JSON.stringify({ slices, quantum, streams: offsets, parts })), length = Buffer.alloc(4); length.writeUInt32LE(head.length)
const file = gzipSync(Buffer.concat([length, head, ...body]), { level: 9 })

// Read it back the way the browser will, and compare with what was measured.
const degrees = [], off = []
unpack(gunzipSync(file)).parts.forEach((part, p) => made[p].normals.forEach((n, i) => {
  degrees.push(Math.acos(Math.min(1, dot(unit([...part.out.slice(i * 4, i * 4 + 3)]), n))) * 180 / Math.PI)
  off.push(Math.hypot(...made[p].positions[i].map((v, k) => v - part.at[i * 4 + k] * quantum)))
}))
const worst = (list, share) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * share)]
console.log('after unpacking: facing off by', worst(degrees, 0.5).toFixed(2), 'degrees, 99 of 100 below', worst(degrees, 0.99).toFixed(1), '; places off by at most', worst(off, 1).toFixed(4), 'nm')
mkdirSync(dirname(target), { recursive: true })
writeFileSync(target, file)
console.log(target, (file.length / 1024).toFixed(1), 'KB')
