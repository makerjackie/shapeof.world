/** Opens the small files made by tools/. */
import * as T from 'three'

/** Some servers unpack .gz content on the way. */
async function unpack(data: ArrayBuffer) {
  const head = new Uint8Array(data, 0, 2)
  return head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Response(data).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}
const unfold = (v: number) => (v >>> 1) ^ -(v & 1)

export const DIRECTIONS = 1024, RINGS = 256, NEAREST = 60, REACH = 750
/** Heights of the land in metres above the lake, on rings around the eye (tools/bake_land.py). */
export async function openHeights(data: ArrayBuffer) {
  const b = new Uint8Array(await unpack(data)), n = DIRECTIONS * RINGS, out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = unfold(b[i] | (b[i + n] << 8))
  for (let i = RINGS; i < n; i++) out[i] += out[i - RINGS]
  for (let a = 0; a < DIRECTIONS; a++) for (let r = 1; r < RINGS; r++) out[a * RINGS + r] += out[a * RINGS + r - 1]
  for (let i = 0; i < n; i++) out[i] *= 2
  return out
}
export const ringAt = (ring: number) => NEAREST * REACH ** (ring / (RINGS - 1))

/** Height of the skyline in degrees for every direction, from an eye this many metres above the lake. */
export function skyline(heights: Float32Array, eye: number) {
  const out = new Float32Array(DIRECTIONS)
  for (let a = 0; a < DIRECTIONS; a++) { let top = -1; for (let r = 0; r < RINGS; r++) { const d = ringAt(r); top = Math.max(top, (Math.atan2(Math.max(0, heights[a * RINGS + r]) - eye - (d * d) / 1.2742e7, d) * 180) / Math.PI) } out[a] = top }
  return out
}

export type Thing = { points: Float32Array; normals: Float32Array; skins: Float32Array; corners: Uint16Array }
/** The figure and the rocks (tools/pack.py). */
export async function openThings(data: ArrayBuffer) {
  const raw = new Uint8Array(await unpack(data)), long = raw[0] | (raw[1] << 8) | (raw[2] << 16), list = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + long))) as Array<{ id: string; points: number; corners: number; low: number[]; size: number }>, out = new Map<string, Thing>()
  let at = 4 + long
  const pairs = (n: number) => { const v = new Uint16Array(n); for (let i = 0; i < n; i++) v[i] = raw[at + i] | (raw[at + n + i] << 8); at += n * 2; return v }
  for (const { id, points: n, corners: m, low, size } of list) {
    const p = pairs(n * 3), points = new Float32Array(n * 3), normals = new Float32Array(n * 3), skins = new Float32Array(n), corners = new Uint16Array(m)
    for (let c = 0; c < 3; c++) { let v = 0; for (let i = 0; i < n; i++) { v += unfold(p[c * n + i]); points[i * 3 + c] = low[c] + (v / 16383) * size } }
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) normals[i * 3 + c] = ((raw[at + c * n + i] << 24) >> 24) / 127
    at += n * 3; for (let i = 0; i < n; i++) skins[i] = raw[at + i]; at += n
    const t = pairs(m); let v = 0; for (let i = 0; i < m; i++) { v += unfold(t[i]); corners[i] = v }
    out.set(id, { points, normals, skins, corners })
  }
  return out
}

/** Repeating soft noise: two channels, so a third direction can be blended in. */
export function grain() {
  const n = 256, data = new Uint8Array(n * n * 4); let s = 9
  for (let i = 0; i < n * n; i++) { s = (Math.imul(s, 48271) >>> 0) % 2147483647; data[i * 4] = s & 255; data[i * 4 + 2] = (s >> 8) & 255; data[i * 4 + 3] = 255 }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[(y * n + x) * 4 + 1] = data[(((y + 239) % n) * n + ((x + 219) % n)) * 4]
  const t = new T.DataTexture(data, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true
  return t
}
/** Slopes of a small repeating patch of water. */
export function ripples() {
  const n = 256, data = new Uint8Array(n * n * 4), waves: number[][] = []; let s = 11
  const roll = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < 44; i++) { const size = 2 + 26 * roll() ** 1.6, turn = (roll() - 0.5) * 2.6 + (roll() < 0.5 ? 0 : Math.PI), x = Math.round(Math.cos(turn) * size), y = Math.round(Math.sin(turn) * size); waves.push([x, y, roll() * 6.283, 1 / (Math.hypot(x, y) || 1) ** 0.35]) }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let gx = 0, gy = 0; for (const [a, b, c, d] of waves) { const l = Math.hypot(a, b) || 1, v = Math.cos(((a * x + b * y) / n) * 2 * Math.PI + c) * d; gx += (v * a) / l; gy += (v * b) / l }
    data.set([Math.max(0, Math.min(255, 127.5 + gx * 26)), Math.max(0, Math.min(255, 127.5 + gy * 26)), 0, 255], (y * n + x) * 4)
  }
  const t = new T.DataTexture(data, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return t
}
