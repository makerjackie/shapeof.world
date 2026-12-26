import * as T from 'three'

/** Mission elapsed time, in seconds after range zero. */
export const h = (hours: number, minutes = 0, seconds = 0) => hours * 3600 + minutes * 60 + seconds
export const RAD = Math.PI / 180
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** 0 before `a`, 1 after `b`, smooth between. */
export const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
/** The same "random" numbers every time. */
export function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
/** Reads a table of [when, value...] rows with straight lines between them. */
export function read(table: readonly (readonly number[])[], at: number, column = 1) {
  if (at <= table[0][0]) return table[0][column]
  for (let i = 1; i < table.length; i++) if (at <= table[i][0]) return mix(table[i - 1][column], table[i][column], (at - table[i - 1][0]) / (table[i][0] - table[i - 1][0]))
  return table[table.length - 1][column]
}
/** Reads the same kind of table along a smooth curve. */
export function glide(table: readonly (readonly number[])[], at: number, column = 1) {
  const n = table.length; if (at <= table[0][0]) return table[0][column]; if (at >= table[n - 1][0]) return table[n - 1][column]
  let i = 1; while (at > table[i][0]) i++
  const a = table[i - 1], b = table[i], w = b[0] - a[0], t = (at - a[0]) / w, slope = (j: number) => j <= 0 || j >= n - 1 ? 0 : (table[j + 1][column] - table[j - 1][column]) / (table[j + 1][0] - table[j - 1][0])
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[column] + (t3 - 2 * t2 + t) * w * slope(i - 1) + (3 * t2 - 2 * t3) * b[column] + (t3 - t2) * w * slope(i)
}
export async function inflate(bytes: Uint8Array<ArrayBuffer>) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) }
/** Smooth value noise for the pictures painted at start. Repeats every `wrap` steps. */
export function noise2(seed: number, wrap = 256) {
  const roll = dice(seed), table = Float32Array.from({ length: wrap * wrap }, roll), at = (x: number, y: number) => table[(((y % wrap) + wrap) % wrap) * wrap + (((x % wrap) + wrap) % wrap)]
  return (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v) }
}
