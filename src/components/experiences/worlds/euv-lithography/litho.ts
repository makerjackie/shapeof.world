/**
 * How the picture on the mask lands on the wafer: diffraction by Abbe's method. Light falls on the mask from many
 * directions; for each one the lens (here, mirrors) lets through only the orders that fit its aperture, and the
 * pictures of all directions add up in brightness. Then photons are counted, the resist smears a little, and it is
 * developed. Left out: polarisation, the thickness of the mask, aberrations. Everything is 320 nm on a side and repeats.
 */
import { clamp, seeded, smooth } from './math'
import { machines, photons, type Machine } from './model'

/** Side of the patch, nanometres; pixels on a side; and of the coarse grid that already holds every order a lens can pass. */
export const patch = 320, grid = 256, coarse = 64
export const nanometres = patch / grid
/** Lines that fit the patch: that many pairs of a line and a gap. */
export const pairs = { least: 3, most: 26 } as const
export const lineWidth = (count: number) => patch / (2 * count)
/** Dose, millijoules per square centimetre; the share a thin resist takes up; how far electrons smear it (nm, rms); and between which brightnesses the edge may be put. */
export const resist = { dose: 30, absorbs: 0.3, blur: 1.9, least: 0.2, most: 0.45, soft: 0.085 } as const

/** Fast Fourier transform of n × n numbers in place. */
export function fourier(re: Float32Array, im: Float32Array, n: number, back = false) {
  const line = (start: number, step: number) => {
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const a = start + i * step, b = start + j * step, r = re[a]!, m = im[a]!; re[a] = re[b]!; im[a] = im[b]!; re[b] = r; im[b] = m } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, turn = (back ? 2 : -2) * Math.PI / size, wr = Math.cos(turn), wi = Math.sin(turn)
      for (let i = 0; i < n; i += size) { let cr = 1, ci = 0; for (let k = 0; k < half; k++) { const a = start + (i + k) * step, b = a + half * step, r = re[b]! * cr - im[b]! * ci, m = re[b]! * ci + im[b]! * cr; re[b] = re[a]! - r; im[b] = im[a]! - m; re[a] = re[a]! + r; im[a] = im[a]! + m; const next = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = next } }
    }
  }
  for (let y = 0; y < n; y++) line(y * n, 1)
  for (let x = 0; x < n; x++) line(x, n)
}

/** Directions the light comes from, in parts of the aperture. Two poles suit straight lines, a ring suits everything. Only half of them: the other half gives the same picture. */
export function directions(kind: 'poles' | 'ring', rings = 3) {
  const all: [number, number][] = []
  for (let i = 0; i < rings; i++) { const s = 0.72 + (i + 0.5) / rings * 0.23; if (kind === 'poles') for (const a of [-0.42, -0.14, 0.14, 0.42]) all.push([Math.cos(a) * s, Math.sin(a) * s]); else for (let k = 0; k < 9; k++) { const a = (k + 0.5 + i / rings) / 9 * Math.PI; all.push([Math.cos(a) * s, Math.sin(a) * s]) } }
  return all
}

export type Print = { /** Brightness on the wafer, 1 on an open patch. */ light: Float32Array; /** Resist left standing, 0 to 1. */ left: Float32Array; contrast: number; /** Share of the area that came out wrong. */ wrong: number }
export function createPrinter() {
  const re = new Float32Array(grid * grid), im = new Float32Array(grid * grid), mr = new Float32Array(coarse * coarse), mi = new Float32Array(coarse * coarse), er = new Float32Array(coarse * coarse), ei = new Float32Array(coarse * coarse), sum = new Float32Array(coarse * coarse), spare = new Float32Array(grid * grid)
  const light = new Float32Array(grid * grid), left = new Float32Array(grid * grid), order = (k: number, n: number) => k < n / 2 ? k : k - n
  /** Averages over a round spot that wraps around the edges. */
  const smear = (data: Float32Array, wide: number) => {
    const far = Math.ceil(wide * 2.6), weights = Array.from({ length: far * 2 + 1 }, (_, i) => Math.exp(-(((i - far) / wide) ** 2) / 2)), total = weights.reduce((a, b) => a + b, 0)
    for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) { let s = 0; for (let i = -far; i <= far; i++) s += data[y * grid + ((x + i) & (grid - 1))]! * weights[i + far]!; spare[y * grid + x] = s / total }
    for (let y = 0; y < grid; y++) for (let x = 0; x < grid; x++) { let s = 0; for (let i = -far; i <= far; i++) s += spare[((y + i) & (grid - 1)) * grid + x]! * weights[i + far]!; data[y * grid + x] = s / total }
  }
  return (mask: Float32Array, machine: Machine, kind: 'poles' | 'ring', rings = 3): Print => {
    const { wave, aperture } = machines[machine], reach = aperture / wave * patch, from = directions(kind, rings)
    re.set(mask); im.fill(0); fourier(re, im, grid)
    for (let y = 0; y < coarse; y++) for (let x = 0; x < coarse; x++) { const u = order(x, coarse), v = order(y, coarse), a = ((v + grid) % grid) * grid + (u + grid) % grid, b = y * coarse + x, inside = Math.abs(u) < coarse / 2 && Math.abs(v) < coarse / 2; mr[b] = inside ? re[a]! / (grid * grid) : 0; mi[b] = inside ? im[a]! / (grid * grid) : 0 }
    sum.fill(0)
    for (const [sx, sy] of from) {
      for (let y = 0; y < coarse; y++) for (let x = 0; x < coarse; x++) { const b = y * coarse + x, u = order(x, coarse) + sx * reach, v = order(y, coarse) + sy * reach, open = clamp((reach - Math.hypot(u, v)) * 2 + 0.5); er[b] = mr[b]! * open; ei[b] = mi[b]! * open }
      fourier(er, ei, coarse, true); for (let b = 0; b < sum.length; b++) sum[b] = sum[b]! + (er[b]! ** 2 + ei[b]! ** 2) / from.length
    }
    // From the coarse grid to the fine one without losing or adding anything.
    er.set(sum); ei.fill(0); fourier(er, ei, coarse); re.fill(0); im.fill(0)
    for (let y = 0; y < coarse; y++) for (let x = 0; x < coarse; x++) { const u = order(x, coarse), v = order(y, coarse); if (Math.abs(u) === coarse / 2 || Math.abs(v) === coarse / 2) continue; const a = ((v + grid) % grid) * grid + (u + grid) % grid, b = y * coarse + x; re[a] = er[b]! / (coarse * coarse); im[a] = ei[b]! / (coarse * coarse) }
    fourier(re, im, grid, true); light.set(re)
    // Photons come one at a time, so the dose is never quite even.
    const random = seeded(5), each = photons(resist.dose, wave) * resist.absorbs * nanometres ** 2; let high = 0, low = 9
    for (let i = 0; i < light.length; i++) { const mean = Math.max(0, light[i]!) * each, bell = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()); left[i] = Math.max(0, mean + bell * Math.sqrt(mean)) / each }
    smear(left, resist.blur / nanometres)
    // As in a fab, the dose is set so that what stays standing covers as much as was asked for.
    const steps = 200, heap = new Uint32Array(steps); let asked = 0; for (let i = 0; i < left.length; i++) { asked += mask[i]!; heap[Math.min(steps - 1, Math.floor(left[i]! * steps / 1.6))]!++ }
    let edge = steps - 1; for (let above = 0; edge > 0 && above < asked; edge--) above += heap[edge]!
    const threshold = clamp((edge + 1) * 1.6 / steps, resist.least, resist.most)
    let wrong = 0
    for (let i = 0; i < left.length; i++) { const seen = light[i]!; if (seen > high) high = seen; if (seen < low) low = seen; if (left[i]! > threshold !== mask[i]! > 0.5) wrong++; left[i] = smooth(threshold - resist.soft, threshold + resist.soft, left[i]!) }
    return { light, left, contrast: (high - low) / Math.max(1e-6, high + low), wrong: wrong / left.length }
  }
}

/* ---- What is on the mask: 1 where it reflects, 0 where it is covered ---- */

/** Fills a rectangle, with soft pixels at its edges; the patch wraps around. */
function fill(mask: Float32Array, x0: number, y0: number, x1: number, y1: number) {
  for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) { const part = clamp(Math.min(x + 1, x1) - Math.max(x, x0)) * clamp(Math.min(y + 1, y1) - Math.max(y, y0)), i = ((y % grid + grid) % grid) * grid + (x % grid + grid) % grid; mask[i] = Math.min(1, mask[i]! + part) }
}
export function drawLines(mask: Float32Array, count: number) { mask.fill(0); const w = grid / (2 * count); for (let i = 0; i < count; i++) fill(mask, (i * 2 + 0.5) * w, 0, (i * 2 + 1.5) * w, grid) }
/** Wires on straight tracks, broken here and there and joined by short bridges, like one metal layer of a chip. */
export function drawCircuit(mask: Float32Array, count: number) {
  mask.fill(0); const w = grid / (2 * count), random = seeded(29 + count), cells = count * 2
  for (let i = 0; i < count; i++) {
    let from = Math.floor(random() * 5); const start = from
    while (from < start + cells) { const long = Math.min(3 + Math.floor(random() * 9), start + cells - from - 1.4); if (long > 1.5) fill(mask, (i * 2 + 0.5) * w, from * w, (i * 2 + 1.5) * w, (from + long) * w); if (long > 4 && random() < 0.45) { const at = from + 1 + Math.floor(random() * (long - 2)); fill(mask, (i * 2 + 1.4) * w, at * w, (i * 2 + 2.6) * w, (at + 1) * w) } from += long + 1.4 }
  }
}
/** A round pen, from one point to the next, in parts of the patch. */
export function drawStroke(mask: Float32Array, from: readonly [number, number], to: readonly [number, number], wide: number, value = 1) {
  const ax = from[0] * grid, ay = from[1] * grid, bx = to[0] * grid - ax, by = to[1] * grid - ay, r = wide / 2 / nanometres, l = bx * bx + by * by
  for (let y = Math.max(0, Math.floor(Math.min(ay, ay + by) - r - 1)); y <= Math.min(grid - 1, Math.max(ay, ay + by) + r + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, ax + bx) - r - 1)); x <= Math.min(grid - 1, Math.max(ax, ax + bx) + r + 1); x++) {
    const px = x + 0.5 - ax, py = y + 0.5 - ay, t = l ? clamp((px * bx + py * by) / l) : 0, on = clamp(r - Math.hypot(px - bx * t, py - by * t) + 0.5), i = y * grid + x
    mask[i] = value ? Math.max(mask[i]!, on) : Math.min(mask[i]!, 1 - on)
  }
}
