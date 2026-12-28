/** The small reader behind the page: one look back, one round of experts, one next word.
 * It has the same moves as the real model and nothing else in common with it: about 22,000 numbers,
 * learnt from the short sentences in corpus.ts. See SOURCE.md. */
import type { Lang } from '../topic'
import { lexicon, senses } from './corpus'
import { bytes, ids, scales, spec } from './weights'

const { width: d, places, experts, active, sharedWidth } = spec
const size = {
  embed: ids.length * d, place: places * d, q: d * d, k: d * d, v: d * d,
  route: experts * d, gate: experts * d, write: experts * d, sGate: sharedWidth * d, sWrite: sharedWidth * d,
  read: ids.length * d, bias: experts,
}
type Name = keyof typeof size

let tables: Record<Name, Float64Array> | undefined
/** One byte a number, one scale a table. */
function load() {
  if (tables) return tables
  const raw = atob(bytes), out = {} as Record<Name, Float64Array>
  let at = 0
  for (const name of Object.keys(size) as Name[]) {
    out[name] = Float64Array.from({ length: size[name] }, () => (raw.charCodeAt(at++) << 24 >> 24) * scales[name])
  }
  return tables = out
}

const row = new Map(ids.map((id, i) => [id, i]))
const times = (m: Float64Array, x: ArrayLike<number>, rows: number) => Float64Array.from({ length: rows }, (_, i) => {
  let sum = 0
  for (let j = 0; j < d; j++) sum += m[i * d + j] * x[j]
  return sum
})
const level = (x: Float64Array) => {
  let sum = 1e-9
  for (const v of x) sum += v * v / d
  return x.map(v => v / Math.sqrt(sum))
}
const silu = (x: number) => x / (1 + Math.exp(-x))
function softmax(x: ArrayLike<number>) {
  const list = Array.from(x), top = Math.max(...list), e = list.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0)
  return e.map(v => v / sum)
}

export interface Reading {
  /** How much of its attention the last word gives to each word so far, itself included. Adds up to 1. */
  look: number[]
  /** The 6 of 384 experts it calls, the best match first. */
  experts: number[]
  /** Every word it knows in this language, the likeliest first. */
  next: { id: number; text: string; p: number }[]
  /** Of the words that settle the meaning, the share on the side of sense a: fruit, or the river. */
  lean: number
  /** What it holds of the last word after looking back, before any expert is asked. */
  state: Float64Array
}

/** Reads a sentence from the first word to the last and says what the last word makes of it. */
export function read(lang: Lang, words: readonly number[]): Reading {
  const w = load(), at = words.map(id => row.get(id)), t = words.length - 1
  if (t < 0 || t >= places || at.some(i => i === undefined)) throw new RangeError('a sentence the reader cannot take')
  const x = at.map((i, p) => Float64Array.from({ length: d }, (_, j) => w.embed[i! * d + j] + w.place[p * d + j]))
  // Look back.
  const q = times(w.q, x[t], d)
  const look = softmax(x.map(v => times(w.k, v, d).reduce((sum, k, j) => sum + k * q[j], 0) / Math.sqrt(d)))
  const sum = x[t].slice()
  x.forEach((v, j) => times(w.v, v, d).forEach((value, c) => { sum[c] += look[j] * value }))
  const h = level(sum)
  // Call six experts, one gated channel each. The shared one is always there, a single expert 16 channels wide.
  const fit = times(w.route, h, experts).map(v => Math.sqrt(Math.max(v, 0) + Math.log1p(Math.exp(-Math.abs(v)))))
  const called = Array.from(fit, (_, i) => i).sort((a, b) => fit[b] + w.bias[b] - fit[a] - w.bias[a] || a - b).slice(0, active)
  const total = called.reduce((s, i) => s + fit[i], 0), y = h.slice()
  const add = (gate: Float64Array, write: Float64Array, i: number, weight: number) => {
    let g = 0
    for (let c = 0; c < d; c++) g += gate[i * d + c] * h[c]
    for (let c = 0; c < d; c++) y[c] += weight * silu(g) * write[i * d + c]
  }
  for (const i of called) add(w.gate, w.write, i, 1.5 * fit[i] / total)
  for (let i = 0; i < sharedWidth; i++) add(w.sGate, w.sWrite, i, 1)
  // Score every word it knows.
  const p = softmax(times(w.read, level(y), ids.length))
  const next = Object.entries(lexicon[lang]).map(([text, id]) => ({ id, text, p: p[row.get(id)!] })).sort((a, b) => b.p - a.p)
  const side = (list: string[]) => next.reduce((s, n) => s + (list.includes(n.text) ? n.p : 0), 0)
  const a = side(senses[lang].a), b = side(senses[lang].b)
  return { look, experts: called, next, lean: a / (a + b), state: h }
}

export { spec }
