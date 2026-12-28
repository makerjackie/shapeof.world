import type { Gate, MiniStep } from '../contract'
import { mix } from './gate'
import { addMemory } from './memory'
import { dot, fixed, norm, softmax, type Vector } from './numeric'
import { miniSpec } from './spec'

const d = miniSpec.width
const scale = 1 / Math.sqrt(d)

interface Pair { k: Vector; v: Vector }
export interface State {
  raw: number
  image: boolean
  local: Pair
  window: Pair
  global: Pair
  step: FeatureStep
  frame?: ImageFrame
}

interface AttentionFlow {
  q: Vector
  k: Vector
  v: Vector
  p: Vector
  context: Vector
}

/** Existing intermediate vectors of one forward step. No UI or graph objects. */
interface FeatureFlow {
  input: Vector
  enc: AttentionFlow
  dec: AttentionFlow
  decoder: Vector
  parts: readonly Vector[] // weighted contributions: shared, rank 1, rank 2
}

export interface FeatureStep extends MiniStep {
  readonly flow: FeatureFlow
  encoder: Vector
  buckets: Vector
  globalPositions: Vector
  attentionStart: number
}

function matrix(seed: number) {
  const w = Array.from({ length: d }, (_, i) => fixed(seed + i, d, scale))
  const apply = (x: Vector) => {
    const out = new Array<number>(d)
    for (let i = 0; i < d; i++) out[i] = dot(w[i], x)
    return out
  }
  // Retain the actual rows for the optional, read-only network microscope.
  return Object.assign(apply, { rows: w as readonly Vector[] })
}

const q0 = matrix(3000), k0 = matrix(3020), v0 = matrix(3040)
const q1 = matrix(3060), k1 = matrix(3080), v1 = matrix(3100)
const kg = matrix(3120), vg = matrix(3140)
const shade = fixed(3160, d)
const light = fixed(3161, d)

export function lexicalRow(id: number) { return fixed(4000 + id, d) }

function embed(id: number, image: boolean) {
  if (!image) return norm(lexicalRow(id))
  if (id > 1) return norm(fixed(3170 + id, d)) // independent delimiters
  return norm(shade.map((x, i) => x + id * light[i]))
}

/** Rotate one pair to make attention sensitive to order. This is not long-context YaRN. */
function rotate(x: number[], position: number) {
  const a = x[0], b = x[1], s = Math.sin(position), c = Math.cos(position)
  x[0] = a * c - b * s
  x[1] = b * c + a * s
  return x
}

function attend(
  states: readonly State[], query: Vector, imageCount: number, current: Pair, global?: Pair,
) {
  const position = states.length
  const branch = global ? 'window' : 'local'
  const start = Math.max(0, position + 1 - miniSpec.window)
  const image = position < imageCount
  const globalPositions: number[] = []
  const scores: number[] = []
  const rows: Pair[] = []
  // Give a whole image the prior mass of half a text token on each branch.
  const localImagePrior = image ? 0 : Math.log(2 * Math.max(1, imageCount - start))
  for (let j = start; j <= position; j++) {
    const row = j === position ? current : states[j][branch]
    rows.push(row)
    scores.push(dot(query, row.k) * scale - (j < imageCount ? localImagePrior : 0))
  }

  // Text decoder only. Pick eight projected encoder keys. The image prior stops
  // hundreds of almost identical swatches from numerically drowning the text.
  if (global && !image) {
    const best: number[] = []
    const prior = Math.log(2 * Math.max(1, imageCount))
    for (let j = 0; j <= position; j++) {
      const row = j === position ? global : states[j].global
      const score = dot(query, row.k) * scale - (j < imageCount ? prior : 0)
      if (best.length === miniSpec.global && score <= best[best.length - 1]) continue
      let i = best.length
      while (i && score > best[i - 1]) i--
      best.splice(i, 0, score)
      globalPositions.splice(i, 0, j)
      if (best.length > miniSpec.global) {
        best.pop()
        globalPositions.pop()
      }
    }
    const nImage = globalPositions.filter(j => j < imageCount).length
    const adjust = prior - Math.log(2 * Math.max(1, nImage))
    best.forEach((s, i) => {
      const j = globalPositions[i]
      rows.push(j === position ? global : states[j].global)
      scores.push(s + (j < imageCount ? adjust : 0))
    })
  }

  // Both branches enter ONE softmax. Sum duplicate position masses only for display.
  const probs = softmax(scores)
  const out = new Array<number>(d).fill(0)
  const localCount = position + 1 - start
  const weights = !image && branch === 'window' ? new Array<number>(position + 1).fill(0) : probs
  for (let i = 0; i < probs.length; i++) {
    const local = i < localCount
    const j = local ? start + i : globalPositions[i - localCount]
    const value = rows[i].v
    if (weights !== probs) weights[j] += probs[i]
    for (let c = 0; c < d; c++) out[c] += probs[i] * value[c]
  }
  return { out, weights, globalPositions, probs }
}

interface ImageFrame { local: Pair; window: Pair; previous?: ImageFrame }
type Readout = (hidden: Vector) => Vector

/** The one-layer decoder projects all K/V directly from encoder states. Hence
 * an image slot's output cannot affect any later slot. Compute an inspected
 * image output exactly on demand, retaining its own immutable window history.
 * This is an exact shortcut specific to our one-layer decoder, unrelated to
 * the serving paper's approximate multi-layer SWA replay. */
class ImageStep implements FeatureStep {
  readonly ngram: Vector = []
  readonly buckets: Vector = []
  readonly memoryGate = 0
  readonly globalPositions: Vector = []
  readonly embedding: Vector
  readonly encoder: Vector
  readonly attentionStart: number
  #position: number
  #frame: ImageFrame
  #head: Readout
  #input: Vector
  #query: Vector
  #context: Vector
  #result?: { attention: Vector; hidden: Vector; gate: Gate; logits: Vector; flow: FeatureFlow }

  constructor(embedding: Vector, encoder: Vector, position: number, frame: ImageFrame, head: Readout,
    input: Vector, query: Vector, context: Vector) {
    this.#input = input
    this.#query = query
    this.#context = context
    this.embedding = embedding
    this.encoder = encoder
    this.attentionStart = Math.max(0, position + 1 - miniSpec.window)
    this.#position = position
    this.#frame = frame
    this.#head = head
  }

  #read() {
    if (this.#result) return this.#result
    const rows: ImageFrame[] = []
    let frame: ImageFrame | undefined = this.#frame
    while (frame && rows.length < miniSpec.window) {
      rows.push(frame)
      frame = frame.previous
    }
    rows.reverse()
    const query = rotate(q1(this.encoder), this.#position)
    const attention = softmax(rows.map(row => dot(query, row.window.k) * scale))
    const context = this.encoder.map((_, j) =>
      rows.reduce((sum, row, i) => sum + attention[i] * row.window.v[j], 0))
    const decoder = norm(this.encoder.map((x, j) => x + context[j]))
    const { out, gate, parts } = mix(decoder, true)
    const hidden = norm(out)
    // The image encoder reuses one scratch buffer. Only an inspected image
    // row needs its up-to-128 probabilities recovered from the cached Q/K.
    const p = softmax(rows.map(row => dot(this.#query, row.local.k) * scale))
    const flow = {
      input: this.#input, decoder, parts,
      enc: { q: this.#query, ...this.#frame.local, p, context: this.#context },
      dec: { q: query, ...this.#frame.window, p: attention, context },
    }
    this.#result = { attention, hidden, gate, logits: this.#head(hidden), flow }
    return this.#result
  }

  get flow() { return this.#read().flow }
  get hidden() { return this.#read().hidden }
  get attention() { return this.#read().attention }
  get gate() { return this.#read().gate }
  get logits() { return this.#read().logits }
}

/** A single scratch buffer holds at most 128 logits. Preserving the order of
 * all reductions makes this fast path numerically identical to dense prefill. */
function encodeImage(states: readonly State[], query: Vector, current: Pair, scratch: Float64Array) {
  const pos = states.length
  const start = Math.max(0, pos + 1 - miniSpec.window)
  let peak = -Infinity
  for (let j = start; j <= pos; j++) {
    const row = j === pos ? current : states[j].local
    const score = dot(query, row.k) * scale
    scratch[j - start] = score
    if (score > peak) peak = score
  }
  let total = 0
  for (let i = 0; i <= pos - start; i++) {
    const weight = Math.exp(scratch[i] - peak)
    scratch[i] = weight
    total += weight
  }
  const out = new Array<number>(d).fill(0)
  for (let j = start; j <= pos; j++) {
    const value = j === pos ? current.v : states[j].local.v
    const weight = scratch[j - start] / total
    for (let c = 0; c < d; c++) out[c] += weight * value[c]
  }
  return out
}

function noHead(): Vector { return [] }

/** One causal append, for the live model and for fitting the readout. */
export function append(
  states: State[], raw: number, imageCount: number, head: Readout = noHead, scratch?: Float64Array,
) {
  const pos = states.length
  const image = pos < imageCount
  const embedding = embed(raw, image)
  const ngram = image ? [] : [...(states[pos - 1]?.step.ngram.slice(-3) ?? []), raw]
  const memory = addMemory(embedding, ngram)
  const x = norm(memory.h)
  const local = { k: rotate(k0(x), pos), v: v0(x) }
  const query = rotate(q0(x), pos)
  const eager = image && scratch ? undefined : attend(states, query, imageCount, local)
  const context = eager ? eager.out : encodeImage(states, query, local, scratch!)
  const encoder = norm(x.map((a, i) => a + context[i]))
  const window = { k: rotate(k1(encoder), pos), v: v1(encoder) }
  const global = { k: rotate(kg(encoder), pos), v: vg(encoder) }
  let step: FeatureStep
  let frame: ImageFrame | undefined
  if (!eager) {
    frame = { local, window, previous: states[pos - 1]?.frame }
    step = new ImageStep(embedding, encoder, pos, frame, head, x, query, context)
  } else {
    const decQuery = rotate(q1(encoder), pos)
    const read = attend(states, decQuery, imageCount, window, global)
    const decoder = norm(encoder.map((a, i) => a + read.out[i]))
    const { out, gate, parts } = mix(decoder, image)
    const hidden = norm(out)
    const flow = {
      input: x, decoder, parts,
      enc: { q: query, ...local, p: eager.probs, context },
      dec: { q: decQuery, ...window, p: read.probs, context: read.out },
    }
    step = {
      embedding, hidden, gate, encoder, ngram, flow, buckets: memory.buckets,
      memoryGate: memory.gate, attention: read.weights, globalPositions: read.globalPositions,
      attentionStart: image ? pos + 1 - read.weights.length : 0, logits: head(hidden),
    }
  }
  const state = { raw, image, local, window, global, step, frame }
  states.push(state)
  return state
}

export { q0, k0, v0, q1, k1, v1, kg, vg, rotate }
