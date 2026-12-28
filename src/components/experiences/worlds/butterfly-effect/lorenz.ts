/**
 * Lorenz's 1963 system, solved to about thirty decimal places.
 *
 * Copying a number to twelve places and still seeing the two runs part has to be the weather's doing, not the
 * computer's. So every value is kept as a pair of doubles (about 32 digits) and each step is a Taylor series of
 * order 22. The same start gives the same numbers, digit for digit, however long it runs.
 */

/** x, y and z, sampled every STEP model units, as [x, y, z, x, y, z, …]. */
export type Run = Float32Array

export const SIGMA = 10, RHO = 28, BETA = [8, 3] as const
/** Model time between two samples. */
export const STEP = 0.005
const ORDER = 22, SAMPLES = 10, STRIDE = STEP * SAMPLES

/* A pair [h, l] stands for h + l. These write into two shared slots, which keeps the inner loop free of garbage. */
let H = 0, L = 0
const SPLIT = 134217729
function add(ah: number, al: number, bh: number, bl: number) {
  const s = ah + bh, v = s - ah, e = (ah - (s - v)) + (bh - v) + al + bl
  H = s + e
  L = e - (H - s)
}
function mul(ah: number, al: number, bh: number, bl: number) {
  const p = ah * bh, a = SPLIT * ah, b = SPLIT * bh
  const a1 = a - (a - ah), a2 = ah - a1, b1 = b - (b - bh), b2 = bh - b1
  const e = ((a1 * b1 - p) + a1 * b2 + a2 * b1) + a2 * b2 + ah * bl + al * bh
  H = p + e
  L = e - (H - p)
}
function div(ah: number, al: number, d: number) {
  const q = ah / d
  mul(q, 0, d, 0)
  add(ah, al, -H, -L)
  const r = (H + L) / d, s = q + r
  L = r - (s - q)
  H = s
}

export type Pair = readonly [number, number]

/** A decimal written out, such as 0.506127, without the rounding a plain number would bring. */
export function decimal(text: string): Pair {
  const negative = text.startsWith('-'), [whole, part = ''] = text.replace('-', '').split('.')
  let h = 0, l = 0
  for (const digit of whole + part) { mul(h, l, 10, 0); add(H, L, Number(digit), 0); h = H; l = L }
  for (let i = 0; i < part.length; i += 1) { div(h, l, 10); h = H; l = L }
  return negative ? [-h, -l] : [h, l]
}

/** Runs the weather forward from one start. */
export function solve(x0: Pair, y0: Pair, z0: Pair, units: number): Run {
  const count = Math.round(units / STEP) + 1, out = new Float32Array(count * 3)
  const xh = new Float64Array(ORDER + 1), xl = new Float64Array(ORDER + 1)
  const yh = new Float64Array(ORDER + 1), yl = new Float64Array(ORDER + 1)
  const zh = new Float64Array(ORDER + 1), zl = new Float64Array(ORDER + 1)
  ;[xh[0], xl[0]] = x0; [yh[0], yl[0]] = y0; [zh[0], zl[0]] = z0
  out.set([xh[0], yh[0], zh[0]])
  let at = 1
  while (at < count) {
    for (let n = 0; n < ORDER; n += 1) {
      // The two products, x·z and x·y, as sums over the terms found so far.
      let ph = 0, pl = 0, qh = 0, ql = 0
      for (let k = 0; k <= n; k += 1) {
        const ah = xh[k], al = xl[k]
        mul(ah, al, zh[n - k], zl[n - k]); add(ph, pl, H, L); ph = H; pl = L
        mul(ah, al, yh[n - k], yl[n - k]); add(qh, ql, H, L); qh = H; ql = L
      }
      const d = n + 1
      add(yh[n], yl[n], -xh[n], -xl[n]); mul(H, L, SIGMA, 0); div(H, L, d); xh[d] = H; xl[d] = L
      mul(xh[n], xl[n], RHO, 0); add(H, L, -ph, -pl); add(H, L, -yh[n], -yl[n]); div(H, L, d); yh[d] = H; yl[d] = L
      mul(zh[n], zl[n], BETA[0], 0); div(H, L, BETA[1]); add(qh, ql, -H, -L); div(H, L, d); zh[d] = H; zl[d] = L
    }
    for (let i = 1; i <= SAMPLES && at < count; i += 1, at += 1) {
      const t = i * STEP
      let a = 0, b = 0, c = 0
      for (let n = ORDER; n >= 0; n -= 1) { a = a * t + xh[n]; b = b * t + yh[n]; c = c * t + zh[n] }
      out[at * 3] = a; out[at * 3 + 1] = b; out[at * 3 + 2] = c
    }
    const [sh, sl] = STRIDE_PAIR
    const next = (h: Float64Array, l: Float64Array) => {
      let a = h[ORDER], b = l[ORDER]
      for (let n = ORDER - 1; n >= 0; n -= 1) { mul(a, b, sh, sl); add(H, L, h[n], l[n]); a = H; b = L }
      h[0] = a; l[0] = b
    }
    next(xh, xl); next(yh, yl); next(zh, zl)
  }
  return out
}
const STRIDE_PAIR = decimal(STRIDE.toFixed(2))
