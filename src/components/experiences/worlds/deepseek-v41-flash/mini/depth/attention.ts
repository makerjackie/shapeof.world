import type { Layer } from '../../contract'
import { text } from '../../evidence/manifest'
import { rotation } from '../../evidence/operations'
import { dot, norm, softmax, type Vector } from '../numeric'
import { project, type Maps } from './parameters'
import { depthSpec as spec, type DepthAttention, type DepthPool, type DepthRow, type DepthSelection, type DepthSource } from './types'

interface First { value: Vector; logits: Vector }
interface Entry { position: number; kv: Vector; key: Vector; pool?: DepthPool }

/** Caches retain only the past K=V projections and the four source banks.
 * A pending half-pair never enters a score or a softmax. */
export interface DepthCache {
  token: number
  local: Vector[]
  first: Record<number, First>
  complete: Record<number, Entry>
}
export interface Cursor {
  position: number
  history: readonly DepthCache[]
  current: DepthCache
  entries: Entry[]
  selection: DepthSelection | null
}

export function cursor(history: readonly DepthCache[], position: number, token: number): Cursor {
  const current = { token, local: [], first: {}, complete: {} }
  return { position, history, current, entries: [], selection: null }
}

const angles: { cos: number; sin: number }[][][] = [[], []]

/** Use three frequencies from the public rotary schedule. Only six trailing
 * coordinates of a main head rotate. The small index head is all rotary. */
export function rotate(x: Vector, layer: number, position: number, inverse = false) {
  const bank = angles[layer < 2 ? 0 : 1]
  const pairs = bank[position] ??= spec.rotaryPairs.map(p => rotation(layer, position, p))
  const out = x.slice()
  for (let j = 0; j < pairs.length; j++) {
    const i = x.length - pairs.length * 2 + 2 * j
    const { cos, sin } = pairs[j]
    const s = inverse ? -sin : sin
    out[i] = x[i] * cos - x[i + 1] * s
    out[i + 1] = x[i + 1] * cos + x[i] * s
  }
  return out
}

/** Finish a pair, or write an uncompressed L20 entry. Main and index
 * projections share the unrotated normalized source, never the final KV. */
function produce(c: Cursor, id: number, x: Vector, full: NonNullable<Maps['full']>): DepthSource {
  const { position, current, history } = c
  const raw = project(full.kv, x)
  let z: Vector, pool: DepthPool | undefined
  if (full.pool) {
    const logits = project(full.pool, x)
    if (position % 2 === 0) {
      current.first[id] = { value: raw, logits }
      return { start: position, raw, poolLogits: logits, pool: null, normalized: null, indexKey: null, kv: null }
    }
    const left = history[position - 1].first[id]
    const a = logits.map((b, i) => 1 / (1 + Math.exp(b - left.logits[i])))
    z = norm(raw.map((v, i) => a[i] * left.value[i] + (1 - a[i]) * v))
    pool = { first: left.value, second: raw, firstLogits: left.logits,
      secondLogits: logits, firstWeight: a, normalized: z }
  } else {
    z = norm(raw)
  }
  const start = full.pool ? position - 1 : position
  const key = rotate(norm(project(full.key, z)), id, start)
  const kv = rotate(z, id, start)
  current.complete[id] = { position: start, kv, key, pool }
  return { start, raw, poolLogits: pool?.secondLogits ?? null, pool: pool ?? null, normalized: z, indexKey: key, kv }
}

function rank(scores: Vector, ids: number[], k: number) {
  return ids.sort((a, b) => scores[b] - scores[a] || a - b).slice(0, k).sort((a, b) => a - b)
}

/** Reduced L20 candidate pool. Pin the newest partial block, retaining no
 * padding positions. The direct L20 selection still sees all complete rows. */
function shortlist(scores: Vector) {
  const size = spec.blockSize
  const blocks = Math.ceil(scores.length / size)
  const maxima = Array.from({ length: blocks }, (_, i) => i === blocks - 1 ?
    Infinity : Math.max(...scores.slice(size * i, size * i + size)))
  const kept = rank(maxima, maxima.map((_, i) => i), spec.blocks)
  return scores.map((_, i) => i).filter(i => kept.includes(Math.floor(i / size)))
}

function select(
  c: Cursor, layer: Layer, w: NonNullable<Maps['index']>, x: Vector, qRank: Vector,
): DepthSelection {
  const k = spec.indexWidth
  const positions = c.entries.map(e => e.position)
  const keys = c.entries.map(e => e.key)
  const raw = project(w.q, qRank)
  const queries = Array.from({ length: spec.indexHeads }, (_, i) =>
    rotate(raw.slice(i * k, (i + 1) * k), layer.id, c.position))
  const weights = project(w.weight, x)
  const divisor = Math.sqrt(spec.indexHeads * k)
  const scores = keys.map(key => {
    let s = 0
    for (let h = 0; h < queries.length; h++) s += weights[h] * Math.max(0, dot(queries[h], key))
    return s / divisor
  })
  const reindex = layer.kind === 'Reindex'
  const candidates = reindex ? c.selection!.candidates :
    layer.id === text.candidate_source_layer_id ? shortlist(scores) : []
  const eligible = positions.map((_, i) => i).filter(i => !reindex || candidates.includes(positions[i]))
  const selected = rank(scores, eligible, spec.global).map(i => positions[i])
  return { layer: layer.id, positions, scores, candidates, selected, keys, queries, weights }
}

function completeEntries(c: Cursor, source: number, ratio: number, current: DepthCache) {
  const entries: Entry[] = []
  for (let end = ratio - 1; end <= c.position; end += ratio) {
    const cache = end === c.position ? current : c.history[end]
    entries.push(cache.complete[source])
  }
  return entries
}

/** At the intervention site all attention work in the target layer has
 * already happened. Restore the entire last Full bank, not only the three
 * chosen rows: a later Reindex may need an entry that was not chosen. */
export function restoreBanks(c: Cursor, current: DepthCache, source: number | null, selection: DepthSelection | null) {
  c.selection = selection
  if (source !== null) c.entries = completeEntries(c, source, text.compress_ratios[source], current)
}

function updateGlobal(c: Cursor, layer: Layer, w: Maps, x: Vector, qRank: Vector, ratio: number) {
  let source: DepthSource | undefined
  if (w.full) {
    source = produce(c, layer.id, x, w.full)
    c.entries = completeEntries(c, layer.id, ratio, c.current)
  }
  // Reindex preserves the last Full bank. Reuse preserves bank AND selection.
  if (w.index) c.selection = select(c, layer, w.index, x, qRank)
  return source
}

export function attend(c: Cursor, layer: Layer, w: Maps, x: Vector): DepthAttention {
  const { position, current, history } = c
  const { id } = layer
  const ratio = text.compress_ratios[id]
  const qRank = norm(project(w.qa, x))
  const qRaw = project(w.qb, qRank)
  const q = rotate(qRaw, id, position)
  const kvRaw = norm(project(w.kv, x))
  const kv = rotate(kvRaw, id, position)
  current.local[id] = kv
  const source = updateGlobal(c, layer, w, x, qRank, ratio)
  const rows: DepthRow[] = []
  const denominator = Math.sqrt(spec.width)
  const add = (vector: Vector, start: number, global: boolean, pool?: DepthPool) => {
    rows.push({ position: start, length: global ? ratio : 1, global, kv: vector,
      score: dot(q, vector) / denominator, weight: 0, pool })
  }
  for (let i = Math.max(0, position + 1 - spec.window); i <= position; i++) {
    add(i === position ? kv : history[i].local[id], i, false)
  }
  const localCount = rows.length
  const selection = c.selection
  if (selection) {
    for (const start of selection.selected) {
      const record = c.entries[start / ratio]
      add(record.kv, start, true, record.pool)
    }
  }

  const p = softmax([...rows.map(row => row.score), w.sink])
  const context = new Array<number>(spec.width).fill(0)
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]
    row.weight = p[j]
    for (let i = 0; i < context.length; i++) context[i] += p[j] * row.kv[i]
  }
  const unrotated = rotate(context, id, position, true)
  const projection = project(w.out, unrotated)
  return {
    qRank, qRaw, q, kvRaw, kv, rows, localCount, globalCount: rows.length - localCount,
    ratio, pending: ratio ? (position + 1) % ratio : 0, selection, source,
    sinkScore: w.sink, sink: p[rows.length], context, unrotated, projection,
  }
}
