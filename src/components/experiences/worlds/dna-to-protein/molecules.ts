/**
 * Unpacks the measured molecules and grows a skin around their atoms. The files hold nothing but points in nanometres
 * (see `tools/`), so one small file gives the close view and the far one. This part runs in a worker (`growth.ts`).
 */
export type Vec = [number, number, number]
/** A turn (x, y, z, w) and then a move. */
export type Pose = number[]
type Head = { group: string; name: string; tone: number; count: number }
/** Whatever else a builder wrote down stays on it. */
export type Facts = Head & { points: Float32Array }
export type Part = Facts & { copies: Float32Array[] }

export async function unpack(url: string): Promise<Part[]> {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  let raw = new Uint8Array(await answer.arrayBuffer())
  // Some servers unpack it on the way.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const start = 4 + new DataView(raw.buffer).getUint32(0, true), { quantum, parts } = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as { quantum: number; parts: (Head & { copies?: number })[] }
  const total = parts.reduce((sum, part) => sum + part.count, 0), places = new Float32Array(raw.slice(start + total * 6).buffer)
  let at = 0, place = 0
  return parts.map(part => {
    const points = new Float32Array(part.count * 3), copies: Float32Array[] = []
    for (let k = 0; k < 3; k++) for (let i = 0, sum = 0; i < part.count; i++) { sum += (raw[start + k * total + at + i] | raw[start + (k + 3) * total + at + i] << 8) << 16 >> 16; points[i * 3 + k] = sum * quantum }
    for (let c = 0; c < (part.copies ?? 0); c++, place += 7) copies.push(places.slice(place, place + 7))
    at += part.count; return { ...part, points, copies } as Part
  })
}

/** `step` is the finest detail, `blur` how soft each atom is, `level` how much of it takes to be solid. `hollow` keeps the space around a line free: x, y, z and how wide. */
export type Look = { step: number; blur: number; level?: number; hollow?: number[]; /** A shape given by a rule instead of a cloud: above zero is solid. `points` then are its two far corners. */ form?: (x: number, y: number, z: number) => number }
export type Skin = { at: number[]; out: number[]; open: number[]; tone: number[]; more: number[]; index: number[] }
export const bare = (): Skin => ({ at: [], out: [], open: [], tone: [], more: [], index: [] })

/** Grows the skin around one set of points: surface nets over a cloud of soft balls. */
export function skin(points: ArrayLike<number>, { step, blur, level = 0.8, hollow, form }: Look, into: Skin, tone = 0, more = 0) {
  const low: Vec = [1e9, 1e9, 1e9], high: Vec = [-1e9, -1e9, -1e9], edge = blur * 2.2 + step * 2
  for (let i = 0; i < points.length; i++) { const k = i % 3; if (points[i] < low[k]) low[k] = points[i]; if (points[i] > high[k]) high[k] = points[i] }
  for (let k = 0; k < 3; k++) low[k] -= edge
  const nx = Math.ceil((high[0] + edge - low[0]) / step) + 1, ny = Math.ceil((high[1] + edge - low[1]) / step) + 1, nz = Math.ceil((high[2] + edge - low[2]) / step) + 1, sheet = nx * ny, field = new Float32Array(sheet * nz), reach = Math.ceil(blur * 2.4 / step), s = step * step / (2 * blur * blur)
  const ex = new Float32Array(reach * 2 + 2)
  if (form) for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) field[i] = form(low[0] + x * step, low[1] + y * step, low[2] + z * step) + level
  else for (let i = 0; i < points.length; i += 3) {
    const px = (points[i] - low[0]) / step, py = (points[i + 1] - low[1]) / step, pz = (points[i + 2] - low[2]) / step, cx = Math.round(px), cy = Math.round(py), cz = Math.round(pz), x0 = Math.max(0, cx - reach), x1 = Math.min(nx - 1, cx + reach)
    for (let x = x0; x <= x1; x++) ex[x - x0] = Math.exp(-((x - px) ** 2) * s)
    for (let z = Math.max(0, cz - reach); z <= Math.min(nz - 1, cz + reach); z++) { const ez = Math.exp(-((z - pz) ** 2) * s); for (let y = Math.max(0, cy - reach); y <= Math.min(ny - 1, cy + reach); y++) { const ey = ez * Math.exp(-((y - py) ** 2) * s), row = nx * y + sheet * z; for (let x = x0; x <= x1; x++) field[row + x] += ey * ex[x - x0] } }
  }
  if (hollow) for (let i = 0; i < hollow.length; i += 4) {
    const w = hollow[i + 3], r = Math.ceil((w + blur) / step), cx = Math.round((hollow[i] - low[0]) / step), cy = Math.round((hollow[i + 1] - low[1]) / step), cz = Math.round((hollow[i + 2] - low[2]) / step)
    for (let z = Math.max(0, cz - r); z <= Math.min(nz - 1, cz + r); z++) for (let y = Math.max(0, cy - r); y <= Math.min(ny - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(nx - 1, cx + r); x++) { const d = Math.hypot(low[0] + x * step - hollow[i], low[1] + y * step - hollow[i + 1], low[2] + z * step - hollow[i + 2]), most = level * Math.max(0, 1 + (d - w) / blur * 1.4), at = x + nx * y + sheet * z; if (field[at] > most) field[at] = most }
  }
  const box = new Int32Array(field.length).fill(-1), corner = Array.from({ length: 8 }, (_, a) => (a & 1) + (a >> 1 & 1) * nx + (a >> 2) * sheet), first = into.at.length / 3
  const thick = (x: number, y: number, z: number) => { const i = Math.round((x - low[0]) / step), j = Math.round((y - low[1]) / step), l = Math.round((z - low[2]) / step); return i < 0 || j < 0 || l < 0 || i >= nx || j >= ny || l >= nz ? 0 : Math.min(1, Math.max(0, field[i + nx * j + sheet * l] / level)) }
  for (let z = 1; z < nz - 2; z++) for (let y = 1; y < ny - 2; y++) for (let x = 1; x < nx - 2; x++) {
    const at = x + y * nx + z * sheet
    let inside = 0; for (let a = 0; a < 8; a++) if (field[at + corner[a]] > level) inside |= 1 << a
    if (inside === 0 || inside === 255) continue
    let sx = 0, sy = 0, sz = 0, cuts = 0
    for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) {
      if (a >> k & 1) continue
      const b = a | 1 << k; if ((inside >> a & 1) === (inside >> b & 1)) continue
      const fa = field[at + corner[a]] - level, fb = field[at + corner[b]] - level, t = fa / (fa - fb)
      sx += (a & 1) + (k === 0 ? t : 0); sy += (a >> 1 & 1) + (k === 1 ? t : 0); sz += (a >> 2) + (k === 2 ? t : 0); cuts++
    }
    sx /= cuts; sy /= cuts; sz /= cuts; box[at] = into.at.length / 3
    // The way it faces is the way the cloud thins out.
    let gx = 0, gy = 0, gz = 0; for (let a = 0; a < 8; a++) { const f = field[at + corner[a]], wx = a & 1 ? sx : 1 - sx, wy = a & 2 ? sy : 1 - sy, wz = a & 4 ? sz : 1 - sz; gx -= f * (a & 1 ? 1 : -1) * wy * wz; gy -= f * (a & 2 ? 1 : -1) * wx * wz; gz -= f * (a & 4 ? 1 : -1) * wx * wy }
    const g = Math.hypot(gx, gy, gz) || 1, X = low[0] + (x + sx) * step, Y = low[1] + (y + sy) * step, Z = low[2] + (z + sz) * step; gx /= g; gy /= g; gz /= g
    let shut = 0; for (const d of [2.6 * blur, 5 * blur, 9 * blur]) shut += thick(X + gx * d, Y + gy * d, Z + gz * d)
    into.at.push(X, Y, Z); into.out.push(gx, gy, gz); into.open.push(Math.max(0.1, 1 - shut * 0.4)); into.tone.push(tone); into.more.push(more)
  }
  const ahead = [1, nx, sheet], u = [nx, sheet, 1], v = [sheet, 1, nx]
  for (let z = 1; z < nz - 2; z++) for (let y = 1; y < ny - 2; y++) for (let x = 1; x < nx - 2; x++) {
    const at = x + y * nx + z * sheet, a = field[at] > level
    for (let k = 0; k < 3; k++) {
      if (a === field[at + ahead[k]] > level) continue
      const q0 = box[at], q1 = box[at - u[k]], q2 = box[at - u[k] - v[k]], q3 = box[at - v[k]]; if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue
      if (a) into.index.push(q0, q1, q2, q0, q2, q3); else into.index.push(q0, q3, q2, q0, q2, q1)
    }
  }
  return first
}
const turned = (q: ArrayLike<number>, x: number, y: number, z: number): Vec => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx] }
/** Stands the corners from `first` on, and their triangles from `face` on, in another place as well. */
function again(into: Skin, first: number, last: number, face: number, end: number, m: ArrayLike<number>, more: number) {
  const base = into.at.length / 3
  for (let i = first; i < last; i++) { const p = turned(m, into.at[i * 3], into.at[i * 3 + 1], into.at[i * 3 + 2]), n = turned(m, into.out[i * 3], into.out[i * 3 + 1], into.out[i * 3 + 2]); into.at.push(p[0] + m[4], p[1] + m[5], p[2] + m[6]); into.out.push(...n); into.open.push(into.open[i]); into.tone.push(into.tone[i]); into.more.push(more) }
  for (let i = face; i < end; i++) into.index.push(into.index[i] - first + base)
}
/** A whole molecule: every part with its own skin, and every copy of it. `whole` gives a part one skin with the others of its tone. */
export function grow(parts: Part[], look: Look, whole = false, copies?: ArrayLike<number>[]) {
  const into = bare()
  if (whole) { const tones = new Map<number, number[]>(); for (const p of parts) { const l = tones.get(p.tone) ?? []; for (let i = 0; i < p.points.length; i++) l.push(p.points[i]); tones.set(p.tone, l) } for (const [tone, points] of tones) skin(points, look, into, tone, tone) }
  else parts.forEach((part, i) => { const first = into.at.length / 3, face = into.index.length; skin(part.points, look, into, part.tone, i); if (copies) return; const last = into.at.length / 3, end = into.index.length; part.copies.forEach((m, c) => again(into, first, last, face, end, m, i + (c + 1) * parts.length)) })
  if (copies) { const last = into.at.length / 3, end = into.index.length; copies.forEach((m, c) => { if (c) again(into, 0, last, 0, end, m, c) }) }
  return into
}
export type Flesh = { at: Float32Array; out: Int8Array | Int16Array; marks: Uint8Array; index: Uint16Array | Uint32Array }
/** `fine` keeps the ways it faces precisely, for large smooth walls. */
export function flesh({ at, out, open, tone, more, index }: Skin, fine = false): Flesh {
  const n = at.length / 3, faces = fine ? new Int16Array(n * 4) : new Int8Array(n * 4), full = fine ? 32767 : 127, marks = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { faces[i * 4] = out[i * 3] * full; faces[i * 4 + 1] = out[i * 3 + 1] * full; faces[i * 4 + 2] = out[i * 3 + 2] * full; marks[i * 4] = open[i] * 255; marks[i * 4 + 1] = Math.round(tone[i]); marks[i * 4 + 2] = more[i] }
  return { at: new Float32Array(at), out: faces, marks, index: n > 65535 ? new Uint32Array(index) : new Uint16Array(index) }
}
