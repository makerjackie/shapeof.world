/**
 * The recording and the arithmetic on it: what 192 electrodes in the hand area of one man's motor cortex counted
 * while he tried to write each letter, and how a pen's path is worked out from those counts.
 *
 * Willett et al., Nature 2021; data on Dryad, CC0. See SOURCE.md.
 */
import { unzlibSync } from 'fflate'

export const ELECTRODES = 192, REPEATS = 27
/** Bins of 10 ms in one attempt at a letter. The cue to start writing comes at bin GO. */
export const BINS = 201, GO = 50
const FIRST = 30, LAST = 196, WARPS = 41
export const LETTERS = 'abcdefghijklmnopqrstuvwxyz'

export type Point = [number, number]
/** An attempt at one letter, 27 times over. */
export type Letter = { name: string; counts: Uint8Array; block: Uint8Array; warp: Float32Array }
export type Path = { points: Point[]; /** Which bin each point belongs to. */ from: number; /** Bins in which the pen is off the paper, moving to the next stroke. */ lift: [number, number] | null }

function half(view: DataView, at: number) {
  const h = view.getUint16(at, true), s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023
  return e === 0 ? s * f * 2 ** -24 : e === 31 ? Number.NaN : s * (1 + f / 1024) * 2 ** (e - 15)
}
export const open = (bytes: ArrayBuffer | Uint8Array) => unzlibSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
/** A file starts with the length of a short JSON text, then the text, then the numbers. */
export function split<T>(blob: Uint8Array): [T, Uint8Array] {
  const n = new DataView(blob.buffer, blob.byteOffset).getUint32(0, true)
  return [JSON.parse(new TextDecoder().decode(blob.subarray(4, 4 + n))) as T, blob.subarray(4 + n)]
}

/** Gauss's elimination for a small full system with two right-hand sides. */
export function solve2(a: Float64Array, b: Float64Array, n: number) {
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]) > Math.abs(a[p * n + c])) p = r
    if (p !== c) { for (let k = c; k < n; k++) { const t = a[c * n + k]; a[c * n + k] = a[p * n + k]; a[p * n + k] = t } for (let k = 0; k < 2; k++) { const t = b[c * 2 + k]; b[c * 2 + k] = b[p * 2 + k]; b[p * 2 + k] = t } }
    const d = a[c * n + c] || 1e-12
    for (let r = c + 1; r < n; r++) { const f = a[r * n + c] / d; if (!f) continue; for (let k = c; k < n; k++) a[r * n + k] -= f * a[c * n + k]; b[r * 2] -= f * b[c * 2]; b[r * 2 + 1] -= f * b[c * 2 + 1] }
  }
  for (let c = n - 1; c >= 0; c--) for (let k = 0; k < 2; k++) { let s = b[c * 2 + k]; for (let j = c + 1; j < n; j++) s -= a[c * n + j] * b[j * 2 + k]; b[c * 2 + k] = s / (a[c * n + c] || 1e-12) }
  return b
}
export function smooth(x: Float32Array, wide: number, columns: number) {
  const n = x.length / columns, r = Math.ceil(wide * 3), g = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / wide) ** 2)), sum = g.reduce((a, b) => a + b, 0), out = new Float32Array(x.length)
  for (let t = 0; t < n; t++) for (let k = 0; k < columns; k++) { let s = 0; for (let i = -r; i <= r; i++) { let j = t + i; if (j < 0) j = -j - 1; if (j >= n) j = 2 * n - 1 - j; s += g[i + r] * x[Math.min(n - 1, Math.max(0, j)) * columns + k] } out[t * columns + k] = s / sum }
  return out
}

type Head = { K: number; names: string[]; window: Record<string, [number, number]>; lift: Record<string, [number, number]>; grid: number[][]; span: [number, number]; blocks: number }
/** Reads pen movement out of firing. It is worked out again for every letter, from the other letters only: it has never met the letter it is asked to draw. */
export class Mind {
  readonly head: Head
  readonly std: Float32Array
  readonly blockMean: Float32Array
  /** Spikes in one bin of 10 ms, on average. */
  readonly rate: Float32Array
  /** How each electrode answers to a moving pen: at rest, to the right, up, and to speed in any direction. In standard deviations. */
  readonly tune: Float32Array
  private mu: Float32Array
  private v: Float32Array
  private zz: Float64Array[] = []
  private zy: Float64Array[] = []
  private ready = new Map<string, Path>()
  private known = new Map<string, { w: Float32Array; c: Point }>()

  constructor(bytes: ArrayBuffer | Uint8Array) {
    const [head, body] = split<Head>(open(bytes)), view = new DataView(body.buffer, body.byteOffset, body.byteLength); let at = 0
    const take = (n: number) => { const out = new Float32Array(n); for (let i = 0; i < n; i++, at += 2) out[i] = half(view, at); return out }
    this.head = head; const { K, names, blocks, span } = head, N = K + 1
    this.std = take(ELECTRODES); this.blockMean = take(blocks * ELECTRODES); this.mu = take(ELECTRODES); this.v = take(K * ELECTRODES)
    for (let l = 0; l < names.length; l++) { const m = new Float64Array(N * N); for (let i = 0; i < N; i++) for (let j = i; j < N; j++, at += 2) m[i * N + j] = m[j * N + i] = half(view, at) * 64; this.zz.push(m) }
    for (let l = 0; l < names.length; l++) this.zy.push(Float64Array.from(take(N * 2)))
    this.tune = take(4 * ELECTRODES); this.rate = take(ELECTRODES)
    for (const n of names) { const d = take((span[1] - span[0]) * 2), [a, b] = head.window[n]; this.ready.set(n, this.path(d, a - span[0], b - span[0], span[0], n)) }
  }
  /** The path of a letter from all 27 attempts and every electrode, worked out beforehand. */
  whole(letter: string) { return this.ready.get(letter)! }
  /** Ridge regression from firing to pen speed, on every letter except this one, with only the electrodes that are switched on. */
  reader(letter: string | null, on: Uint8Array, soft = 100) {
    let key = `${letter} ${soft} `; for (let e = 0; e < ELECTRODES; e += 6) { let c = 0; for (let k = 0; k < 6; k++) c = c * 2 + (on[e + k] ? 1 : 0); key += String.fromCharCode(48 + c) }
    const had = this.known.get(key); if (had) return had
    const { K } = this.head, N = K + 1, A = new Float64Array(N * N), b = new Float64Array(N * 2), G = new Float64Array(N * N), M = new Float64Array(N * N)
    this.head.names.forEach((n, l) => { if (n === letter) return; const z = this.zz[l], y = this.zy[l]; for (let i = 0; i < z.length; i++) A[i] += z[i]; for (let i = 0; i < y.length; i++) b[i] += y[i] })
    for (let i = 0; i < K; i++) for (let j = i; j < K; j++) { let s = 0; for (let e = 0; e < ELECTRODES; e++) if (on[e]) s += this.v[i * ELECTRODES + e] * this.v[j * ELECTRODES + e]; G[i * N + j] = G[j * N + i] = s }
    G[K * N + K] = 1
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { let s = i === j ? soft : 0; for (let k = 0; k < N; k++) s += A[i * N + k] * G[k * N + j]; M[i * N + j] = s }
    const c = solve2(M, b, N), w = new Float32Array(ELECTRODES * 2), rest: Point = [c[K * 2] * 3, c[K * 2 + 1] * 3]
    for (let e = 0; e < ELECTRODES; e++) if (on[e]) for (let k = 0; k < 2; k++) { let s = 0; for (let i = 0; i < K; i++) s += this.v[i * ELECTRODES + e] * c[i * 2 + k]; w[e * 2 + k] = s; rest[k] -= s * this.mu[e] }
    const made = { w, c: rest }; if (this.known.size > 200) this.known.clear(); this.known.set(key, made); return made
  }
  /** The pen's path from the attempts numbered in `which`, heard by the electrodes that are on. */
  draw(letter: Letter, which: readonly number[], on: Uint8Array): Path {
    let live = 0; for (const o of on) live += o ? 1 : 0
    const { w, c } = this.reader(letter.name, on, Math.min(300, Math.max(6, 100 * (live / ELECTRODES)) * (REPEATS / which.length) ** 0.4)), d = new Float32Array(BINS * 2), share = 1 / which.length
    for (const r of which) for (let t = 0; t < BINS; t++) {
      const s = this.bin(letter, r, t), lo = Math.floor(s), f = s - lo, i = lo - FIRST, j = Math.min(BINS - 1, lo + 1) - FIRST; let x = 0, y = 0
      for (let e = 0; e < ELECTRODES; e++) if (on[e]) { const at = (e * REPEATS + r) * (LAST - FIRST), a = letter.counts[at + Math.min(LAST - FIRST - 1, Math.max(0, i))], b = letter.counts[at + Math.min(LAST - FIRST - 1, Math.max(0, j))], z = (a * (1 - f) + b * f - this.blockMean[letter.block[r] * ELECTRODES + e]) / this.std[e]; x += z * w[e * 2]; y += z * w[e * 2 + 1] }
      d[t * 2] += x * share; d[t * 2 + 1] += y * share
    }
    for (let t = 0; t < BINS; t++) { d[t * 2] += c[0]; d[t * 2 + 1] += c[1] }
    const [a, b] = this.head.window[letter.name]; return this.path(smooth(d, 3 + 0.8 * (Math.sqrt(REPEATS / which.length) - 1), 2), a, b, 0, letter.name)
  }
  /** Where the shared clock stands in the clock of one attempt: he was never exactly as quick twice. */
  bin(letter: Letter, repeat: number, t: number) { const x = Math.min(BINS - 1, Math.max(0, t)) / 5, i = Math.min(WARPS - 2, Math.floor(x)), f = x - i, o = repeat * WARPS; return letter.warp[o + i] * (1 - f) + letter.warp[o + i + 1] * f }
  count(letter: Letter, repeat: number, electrode: number, bin: number) { const i = Math.round(bin) - FIRST; return i < 0 || i >= LAST - FIRST ? 0 : letter.counts[(electrode * REPEATS + repeat) * (LAST - FIRST) + i] }

  /** Adds speed up to a path and brings it to a height of about 1, standing in the middle. */
  private path(d: Float32Array, a: number, b: number, shift: number, letter: string): Path {
    const from = Math.max(0, a - 4), to = Math.min(d.length / 2, b + 4), points: Point[] = []; let x = 0, y = 0
    for (let t = from; t < to; t++) { x += d[t * 2]; y += d[t * 2 + 1]; points.push([x, y]) }
    const l = this.head.lift[letter]; return { points: fitted(points), from: from + shift, lift: l ? [l[0], l[1]] : null }
  }
  static letter(name: string, bytes: ArrayBuffer | Uint8Array): Letter {
    const b = open(bytes), v = new DataView(b.buffer, b.byteOffset), warp = new Float32Array(REPEATS * WARPS), start = REPEATS + 1
    for (let i = 0; i < warp.length; i++) warp[i] = v.getUint16(start + i * 2, true) / 256
    return { name, block: b.slice(0, REPEATS), warp, counts: b.subarray(start + warp.length * 2) }
  }
}
export function fitted(points: Point[], size = 1): Point[] {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const k = size / Math.max(x1 - x0, y1 - y0, 1e-6), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return points.map(([x, y]) => [(x - cx) * k, (y - cy) * k])
}

/** A sentence he wrote while the computer typed along: every spike, and the moment each letter came up on the screen. */
export type Talk = { counts: Uint8Array; bins: number; go: number; chars: [number, string][] }
export function talk(bytes: ArrayBuffer | Uint8Array): Talk { const [h, body] = split<Omit<Talk, 'counts'>>(open(bytes)); return { ...h, counts: body } }

/** Spikes that did not happen: what these electrodes would count if he tried to write the visitor's line, going by how each of them answered to his own writing. */
export function imagine(mind: Mind, speed: Float32Array, chance: () => number) {
  const n = speed.length / 2, out = new Uint8Array(ELECTRODES * n), T = mind.tune
  for (let e = 0; e < ELECTRODES; e++) for (let t = 0; t < n; t++) {
    const x = speed[t * 2], y = speed[t * 2 + 1], z = T[e] + T[ELECTRODES + e] * x + T[ELECTRODES * 2 + e] * y + T[ELECTRODES * 3 + e] * Math.hypot(x, y), want = Math.max(0.002, mind.rate[e] + z * mind.std[e])
    let k = 0, p = Math.exp(-want), s = p; const u = chance(); while (u > s && k < 12) { k++; p *= want / k; s += p } out[e * n + t] = k
  }
  return out
}
/** Reads made-up spikes with the same reader that was trained on the real ones. */
export function reread(mind: Mind, takes: Uint8Array[], on: Uint8Array): Float32Array {
  const n = takes[0].length / ELECTRODES, { w, c } = mind.reader(null, on, 100), d = new Float32Array(n * 2)
  for (const counts of takes) for (let e = 0; e < ELECTRODES; e++) if (on[e]) for (let t = 0; t < n; t++) { const z = (counts[e * n + t] - mind.rate[e]) / mind.std[e] / takes.length; d[t * 2] += z * w[e * 2]; d[t * 2 + 1] += z * w[e * 2 + 1] }
  for (let t = 0; t < n; t++) { d[t * 2] += c[0]; d[t * 2 + 1] += c[1] }
  return smooth(d, takes.length > 6 ? 3 : 4, 2)
}
export const everyElectrode = () => new Uint8Array(ELECTRODES).fill(1)
/** The same order every time: slide down, and electrodes fall silent one by one. */
export const ORDER = (() => { const o = Array.from({ length: ELECTRODES }, (_, i) => i); let s = 20210512; for (let i = o.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [o[i], o[j]] = [o[j], o[i]] } return o })()
export const some = (n: number) => { const on = new Uint8Array(ELECTRODES); for (let i = 0; i < n; i++) on[ORDER[i]] = 1; return on }
