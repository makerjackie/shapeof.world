/**
 * Unpacks the measured proteins and grows a skin around their atoms. The files hold nothing but
 * points in nanometres (see `tools/`), so one small file gives the close view and the far one.
 */
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from 'three'

export type Vec = [number, number, number]
type Told = { group: string; name: string; tone: number; count: number; /** Whatever else a builder wrote down about it. */ [more: string]: unknown }
export type Part = Told & { points: Float32Array; copies: Matrix4[] }

export async function unpack(url: string): Promise<Map<string, Part[]>> {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  let raw = new Uint8Array(await answer.arrayBuffer())
  // Some servers unpack it on the way.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const start = 4 + new DataView(raw.buffer).getUint32(0, true), { quantum, parts } = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as { quantum: number; parts: (Told & { copies?: number })[] }
  const total = parts.reduce((sum, part) => sum + part.count, 0), places = new Float32Array(raw.slice(start + total * 6).buffer), found = new Map<string, Part[]>()
  let at = 0, place = 0
  for (const part of parts) {
    const points = new Float32Array(part.count * 3), copies: Matrix4[] = [new Matrix4()]
    for (let k = 0; k < 3; k++) for (let i = 0, sum = 0; i < part.count; i++) { sum += (raw[start + k * total + at + i] | raw[start + (k + 3) * total + at + i] << 8) << 16 >> 16; points[i * 3 + k] = sum * quantum }
    for (let c = 0; c < (part.copies ?? 0); c++, place += 7) copies.push(new Matrix4().compose(new Vector3(places[place + 4], places[place + 5], places[place + 6]), new Quaternion(places[place], places[place + 1], places[place + 2], places[place + 3]), new Vector3(1, 1, 1)))
    at += part.count; const made = { ...part, points, copies } as Part
    found.set(part.group, [...found.get(part.group) ?? [], made])
  }
  return found
}

/** What a skin is made of: its corners, the way each one faces, how open it lies, its colour, and how far it is from the natural skin where a knife went through (1 on the cut, 0 off it). */
export type Skin = { at: number[]; out: number[]; open: number[]; tone: number[]; cut: number[]; index: number[] }
export const bare = (): Skin => ({ at: [], out: [], open: [], tone: [], cut: [], index: [] })

type Look = { step: number; blur: number; level?: number; /** Cuts everything away where this is negative. */ cut?: (x: number, y: number, z: number) => number; /** A shape given by a rule instead of a cloud: how deep inside it a place is. `points` then are two far corners. */ form?: (x: number, y: number, z: number) => number }
/** Grows the skin around one set of points: surface nets over a cloud of soft balls. */
export function skin(points: ArrayLike<number>, { step, blur, level = 0.5, cut, form }: Look, into: Skin, tone = 0) {
  const low: Vec = [1e9, 1e9, 1e9], high: Vec = [-1e9, -1e9, -1e9], edge = blur * 2.2 + step * 2
  for (let i = 0; i < points.length; i++) { const k = i % 3; if (points[i] < low[k]) low[k] = points[i]; if (points[i] > high[k]) high[k] = points[i] }
  for (let k = 0; k < 3; k++) low[k] -= edge
  const nx = Math.ceil((high[0] + edge - low[0]) / step) + 1, ny = Math.ceil((high[1] + edge - low[1]) / step) + 1, nz = Math.ceil((high[2] + edge - low[2]) / step) + 1, sheet = nx * ny, field = new Float32Array(sheet * nz), reach = Math.ceil(blur * 2.4 / step), s = step * step / (2 * blur * blur)
  if (form) for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) field[i] = form(low[0] + x * step, low[1] + y * step, low[2] + z * step) + level
  else for (let i = 0; i < points.length; i += 3) {
    const px = (points[i] - low[0]) / step, py = (points[i + 1] - low[1]) / step, pz = (points[i + 2] - low[2]) / step, cx = Math.round(px), cy = Math.round(py), cz = Math.round(pz)
    for (let z = Math.max(0, cz - reach); z <= Math.min(nz - 1, cz + reach); z++) { const ez = Math.exp(-((z - pz) ** 2) * s); for (let y = Math.max(0, cy - reach); y <= Math.min(ny - 1, cy + reach); y++) { const ey = ez * Math.exp(-((y - py) ** 2) * s), row = nx * y + sheet * z; for (let x = Math.max(0, cx - reach); x <= Math.min(nx - 1, cx + reach); x++) field[row + x] += ey * Math.exp(-((x - px) ** 2) * s) } }
  }
  const dense = field.slice()
  for (let i = 0; i < field.length; i++) field[i] -= level
  if (cut) for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) { const c = cut(low[0] + x * step, low[1] + y * step, low[2] + z * step); if (c < field[i]) field[i] = c }
  const box = new Int32Array(field.length).fill(-1), corner = Array.from({ length: 8 }, (_, a) => (a & 1) + (a >> 1 & 1) * nx + (a >> 2) * sheet), first = into.at.length / 3
  const thick = (x: number, y: number, z: number) => { const i = Math.round((x - low[0]) / step), j = Math.round((y - low[1]) / step), l = Math.round((z - low[2]) / step); return i < 0 || j < 0 || l < 0 || i >= nx || j >= ny || l >= nz ? 0 : Math.min(1, Math.max(0, dense[i + nx * j + sheet * l] / level)) }
  for (let z = 1; z < nz - 2; z++) for (let y = 1; y < ny - 2; y++) for (let x = 1; x < nx - 2; x++) {
    const at = x + y * nx + z * sheet
    let inside = 0; for (let a = 0; a < 8; a++) if (field[at + corner[a]] > 0) inside |= 1 << a
    if (inside === 0 || inside === 255) continue
    let sx = 0, sy = 0, sz = 0, cuts = 0
    for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) {
      if (a >> k & 1) continue
      const b = a | 1 << k; if ((inside >> a & 1) === (inside >> b & 1)) continue
      const fa = field[at + corner[a]], fb = field[at + corner[b]], t = fa / (fa - fb)
      sx += (a & 1) + (k === 0 ? t : 0); sy += (a >> 1 & 1) + (k === 1 ? t : 0); sz += (a >> 2) + (k === 2 ? t : 0); cuts++
    }
    sx /= cuts; sy /= cuts; sz /= cuts; box[at] = into.at.length / 3
    // The way it faces is the way the cloud thins out.
    let gx = 0, gy = 0, gz = 0; for (let a = 0; a < 8; a++) { const f = field[at + corner[a]], wx = a & 1 ? sx : 1 - sx, wy = a & 2 ? sy : 1 - sy, wz = a & 4 ? sz : 1 - sz; gx -= f * (a & 1 ? 1 : -1) * wy * wz; gy -= f * (a & 2 ? 1 : -1) * wx * wz; gz -= f * (a & 4 ? 1 : -1) * wx * wy }
    const g = Math.hypot(gx, gy, gz) || 1, X = low[0] + (x + sx) * step, Y = low[1] + (y + sy) * step, Z = low[2] + (z + sz) * step; gx /= g; gy /= g; gz /= g
    let sheer = 0; if (cut) { let d = -level; for (let a = 0; a < 8; a++) d += dense[at + corner[a]] * (a & 1 ? sx : 1 - sx) * (a & 2 ? sy : 1 - sy) * (a & 4 ? sz : 1 - sz); sheer = Math.min(1, Math.max(0, 0.5 + (d - cut(X, Y, Z)) * 2)) }
    const flat = sheer > 0.5
    let shut = 0; if (!flat) for (const d of [2.2 * blur, 4.4 * blur, 8 * blur]) shut += thick(X + gx * d, Y + gy * d, Z + gz * d)
    into.at.push(X, Y, Z); into.out.push(gx, gy, gz); into.open.push(Math.max(0.1, 1 - shut * 0.4)); into.tone.push(tone); into.cut.push(sheer)
  }
  const ahead = [1, nx, sheet], u = [nx, sheet, 1], v = [sheet, 1, nx]
  for (let z = 2; z < nz - 2; z++) for (let y = 2; y < ny - 2; y++) for (let x = 2; x < nx - 2; x++) {
    const at = x + y * nx + z * sheet, a = field[at] > 0
    for (let k = 0; k < 3; k++) {
      if (a === field[at + ahead[k]] > 0) continue
      const q0 = box[at], q1 = box[at - u[k]], q2 = box[at - u[k] - v[k]], q3 = box[at - v[k]]; if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue
      if (a) into.index.push(q0, q1, q2, q0, q2, q3); else into.index.push(q0, q3, q2, q0, q2, q1)
    }
  }
  return first
}
/** Stands the corners from `first` on, and their triangles from `face` on, in another place as well. */
function again(into: Skin, first: number, last: number, face: number, end: number, m: Matrix4) {
  const e = m.elements, base = into.at.length / 3
  for (let i = first; i < last; i++) {
    const x = into.at[i * 3], y = into.at[i * 3 + 1], z = into.at[i * 3 + 2], u = into.out[i * 3], v = into.out[i * 3 + 1], w = into.out[i * 3 + 2]
    into.at.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); into.out.push(e[0] * u + e[4] * v + e[8] * w, e[1] * u + e[5] * v + e[9] * w, e[2] * u + e[6] * v + e[10] * w); into.open.push(into.open[i]); into.tone.push(into.tone[i]); into.cut.push(into.cut[i])
  }
  for (let i = face; i < end; i++) into.index.push(into.index[i] - first + base)
}
/** A whole molecule: every part with its own skin, and every copy of it. */
export function grow(parts: Part[], look: Look, tones?: (part: Part, copy: number) => number, into = bare()) {
  for (const part of parts) {
    const first = into.at.length / 3, face = into.index.length; skin(part.points, look, into, part.tone); const last = into.at.length / 3, end = into.index.length
    part.copies.forEach((m, c) => { if (c) again(into, first, last, face, end, m) })
    if (tones) part.copies.forEach((_, c) => { for (let i = 0; i < last - first; i++) into.tone[first + c * (last - first) + i] = tones(part, c) })
  }
  return into
}
/** Irons the creases out of a skin grown over scattered points: a step towards the neighbours, then a slightly longer one back, so that nothing shrinks. */
export function iron({ at, out, index }: Skin, rounds: number) {
  const n = at.length / 3, sum = new Float32Array(n * 3), near = new Uint16Array(n)
  const pass = (share: number) => {
    sum.fill(0); near.fill(0)
    for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { const a = index[i + e], b = index[i + (e + 1) % 3]; near[a]++; near[b]++; for (let k = 0; k < 3; k++) { sum[a * 3 + k] += at[b * 3 + k]; sum[b * 3 + k] += at[a * 3 + k] } }
    for (let i = 0; i < n; i++) if (near[i]) for (let k = 0; k < 3; k++) at[i * 3 + k] += share * (sum[i * 3 + k] / near[i] - at[i * 3 + k])
  }
  for (let r = 0; r < rounds; r++) { pass(0.5); pass(-0.53) }
  sum.fill(0)
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2], face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) sum[p + k] += face[k]
  }
  // The way it faces is evened out a little further, so that light runs along a limb without breaking up.
  const evened = new Float32Array(sum.length)
  for (let r = 0; r < 6; r++) { evened.set(sum); for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { const a = index[i + e] * 3, c = index[i + (e + 1) % 3] * 3; for (let k = 0; k < 3; k++) { evened[a + k] += sum[c + k]; evened[c + k] += sum[a + k] } } for (let i = 0; i < sum.length; i++) sum[i] = evened[i] / 8 }
  for (let i = 0; i < n; i++) { const long = Math.hypot(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]); if (long > 0) for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[i * 3 + k] / long }
}
export function geometry({ at, out, open, tone, cut, index }: Skin) {
  const made = new BufferGeometry(), n = at.length / 3, faces = new Int8Array(n * 4), marks = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { faces[i * 4] = out[i * 3] * 127; faces[i * 4 + 1] = out[i * 3 + 1] * 127; faces[i * 4 + 2] = out[i * 3 + 2] * 127; marks[i * 4] = open[i] * 255; marks[i * 4 + 1] = Math.round(tone[i]); marks[i * 4 + 2] = cut[i] * 255 }
  made.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); made.setAttribute('normal', new BufferAttribute(faces, 4, true)); made.setAttribute('aMark', new BufferAttribute(marks, 4))
  made.setIndex(n > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1))
  return made
}
