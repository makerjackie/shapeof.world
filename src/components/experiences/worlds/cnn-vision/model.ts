/**
 * The network, computed in the browser: three rounds of looking at small patches, then one vote.
 * Trained by tools/train.py; tools/pack.py writes the files this reads. No picture code here.
 */
import { SIDE } from './strokes'

export const ONE = 9, TWO = 16, THREE = 36, SIDE2 = 14, SIDE3 = 7
/** Every number the network has learned. */
export const NUMBERS = ONE * 26 + TWO * (ONE * 25 + 1) + THREE * (TWO * 9 + 1) + 10 * (THREE + 1)

type Layer = { weights: Float32Array; bias: Float32Array }
export type Net = { one: Layer; two: Layer; three: Layer; vote: Layer }
const SHAPES = [[ONE, 25], [TWO, ONE * 25], [THREE, TWO * 9], [10, THREE]] as const
const HEAD = SHAPES.reduce((n, [out]) => n + out * 8, 0), BYTES = Math.ceil((HEAD + SHAPES.reduce((n, [out, each]) => n + out * each, 0)) / 4) * 4

/** One set of weights: a scale and a threshold for each detector, then the weights in eight bits. */
export function openNet(data: ArrayBuffer, at = 0): Net {
  const head = new DataView(data, at, HEAD), small = new Int8Array(data, at + HEAD, BYTES - HEAD); let h = 0, k = 0
  const layers = SHAPES.map(([out, each]) => {
    const weights = new Float32Array(out * each), bias = new Float32Array(out)
    for (let o = 0; o < out; o++, h += 8) { const scale = head.getFloat32(h, true); bias[o] = head.getFloat32(h + 4, true); for (let i = 0; i < each; i++) weights[o * each + i] = small[k++] * scale }
    return { weights, bias }
  })
  return { one: layers[0], two: layers[1], three: layers[2], vote: layers[3] }
}
export type School = { seen: number[]; right: number[]; nets: Net[] }
/** Snapshots from the training run: how many digits it had been shown, its score on 10,000 unseen ones, and its weights then. */
export function openSchool(data: ArrayBuffer): School {
  const view = new DataView(data), n = view.getUint32(0, true), list = (at: number) => Array.from({ length: n }, (_, i) => i * 4 + at)
  return { seen: list(4).map(i => view.getUint32(i, true)), right: list(4 + n * 4).map(i => view.getFloat32(i, true)), nets: Array.from({ length: n }, (_, i) => openNet(data, 4 + n * 8 + i * BYTES)) }
}

function look(from: Float32Array, maps: number, side: number, { weights, bias }: Layer, outs: number, k: number, to: Float32Array) {
  const half = k >> 1, area = side * side, each = maps * k * k
  for (let o = 0; o < outs; o++) {
    const base = o * area; to.fill(bias[o], base, base + area)
    for (let m = 0; m < maps; m++) for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const w = weights[o * each + (m * k + j) * k + i], dy = j - half, dx = i - half, x0 = Math.max(0, -dx), x1 = Math.min(side, side - dx)
      for (let y = Math.max(0, -dy), end = Math.min(side, side - dy); y < end; y++) { const a = base + y * side, b = m * area + (y + dy) * side + dx; for (let x = x0; x < x1; x++) to[a + x] += w * from[b + x] }
    }
    for (let i = base; i < base + area; i++) if (to[i] < 0) to[i] = 0
  }
}
function halve(from: Float32Array, maps: number, side: number, to: Float32Array) {
  const half = side >> 1
  for (let m = 0; m < maps; m++) for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) { const a = m * side * side + y * 2 * side + x * 2; to[m * half * half + y * half + x] = Math.max(from[a], from[a + 1], from[a + side], from[a + side + 1]) }
}

export type Thought = {
  one: Float32Array; oneSmall: Float32Array; two: Float32Array; twoSmall: Float32Array; three: Float32Array
  /** The strongest answer of each of the last detectors, and where on its map. */
  top: Float32Array; where: Uint8Array
  /** What the votes add up to, and the same as shares of 1. */
  sums: Float32Array; shares: Float32Array
}
export const blankThought = (): Thought => ({ one: new Float32Array(ONE * SIDE * SIDE), oneSmall: new Float32Array(ONE * SIDE2 * SIDE2), two: new Float32Array(TWO * SIDE2 * SIDE2), twoSmall: new Float32Array(TWO * SIDE3 * SIDE3), three: new Float32Array(THREE * SIDE3 * SIDE3), top: new Float32Array(THREE), where: new Uint8Array(THREE), sums: new Float32Array(10), shares: new Float32Array(10) })

export function think(net: Net, sheet: Float32Array, t = blankThought()): Thought {
  look(sheet, 1, SIDE, net.one, ONE, 5, t.one); halve(t.one, ONE, SIDE, t.oneSmall)
  look(t.oneSmall, ONE, SIDE2, net.two, TWO, 5, t.two); halve(t.two, TWO, SIDE2, t.twoSmall)
  look(t.twoSmall, TWO, SIDE3, net.three, THREE, 3, t.three)
  for (let k = 0; k < THREE; k++) { let best = 0, at = 0; for (let i = 0; i < 49; i++) if (t.three[k * 49 + i] > best) { best = t.three[k * 49 + i]; at = i } t.top[k] = best; t.where[k] = at }
  count(net, t.top, t.sums, t.shares); return t
}
/** Each of the last detectors adds to or takes from each digit; the shares are forced to add up to 1. */
export function count(net: Net, top: Float32Array, sums: Float32Array, shares: Float32Array) {
  for (let d = 0; d < 10; d++) { let s = net.vote.bias[d]; for (let k = 0; k < THREE; k++) s += net.vote.weights[d * THREE + k] * top[k]; sums[d] = s }
  const most = Math.max(...sums); let all = 0; for (let d = 0; d < 10; d++) all += shares[d] = Math.exp(sums[d] - most); for (let d = 0; d < 10; d++) shares[d] /= all
}
export function ranked(shares: Float32Array) { return [...shares.keys()].sort((a, b) => shares[b] - shares[a]) }

/** The small window goes back and forth, row by row. Cell number `i` is looked at as step number `order[i]`. */
export const order = Uint16Array.from({ length: SIDE * SIDE }, (_, i) => { const y = Math.floor(i / SIDE), x = i % SIDE; return y * SIDE + (y % 2 ? SIDE - 1 - x : x) })
/** The first step after which a later cell can be worked out, because everything it looks at has been looked at. */
function ready(before: Uint16Array, side: number, half: number, pooled: boolean) {
  const from = pooled ? side >> 1 : side, small = pooled ? Uint16Array.from({ length: from * from }, (_, i) => { const y = Math.floor(i / from) * 2, x = (i % from) * 2; return Math.max(before[y * side + x], before[y * side + x + 1], before[(y + 1) * side + x], before[(y + 1) * side + x + 1]) }) : before
  return Uint16Array.from({ length: from * from }, (_, i) => { const y = Math.floor(i / from), x = i % from; let last = 0; for (let v = Math.max(0, y - half); v <= Math.min(from - 1, y + half); v++) for (let u = Math.max(0, x - half); u <= Math.min(from - 1, x + half); u++) last = Math.max(last, small[v * from + u]); return last })
}
export const readyTwo = ready(order, SIDE, 2, true), readyThree = ready(readyTwo, SIDE2, 1, true)

/** The votes when only the first `step` steps have been taken. */
export function countSoFar(net: Net, t: Thought, step: number, sums: Float32Array, shares: Float32Array, top = new Float32Array(THREE)) {
  for (let k = 0; k < THREE; k++) { let best = 0; for (let i = 0; i < 49; i++) if (readyThree[i] < step && t.three[k * 49 + i] > best) best = t.three[k * 49 + i]; top[k] = best }
  count(net, top, sums, shares)
}

/** How many cells of the sheet one small look takes in, for each of the three rounds. */
export const reach = [5, 14, 24] as const
export type Favourite = { sheet: Float32Array; x: number; y: number }
/** The places in these drawings that set each detector of round two and three off the most, one for each drawing. */
export function favourites(net: Net, sheets: readonly Float32Array[], most = 6): Favourite[][][] {
  const found = [TWO, THREE].map(n => Array.from({ length: n }, () => [] as (Favourite & { power: number })[]))
  for (const sheet of sheets) {
    const t = think(net, sheet);
    [t.two, t.three].forEach((from, l) => { const side = l ? SIDE3 : SIDE2, step = l ? 4 : 2; found[l].forEach((list, k) => { let best = 0, at = 0; for (let i = 0; i < side * side; i++) if (from[k * side * side + i] > best) { best = from[k * side * side + i]; at = i } if (best > 0) list.push({ sheet, power: best, x: ((at % side) + 0.5) * step, y: (Math.floor(at / side) + 0.5) * step }) }) })
  }
  return found.map(layer => layer.map(list => list.sort((a, b) => b.power - a.power).slice(0, most)))
}
