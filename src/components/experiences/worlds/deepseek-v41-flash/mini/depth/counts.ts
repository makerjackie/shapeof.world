import { layers, text } from '../../evidence'
import { depthSpec as spec } from './types'

export interface DepthLayerCounts {
  id: number
  mhc: number // both maps and biases
  attention: number // Q, local KV, output, scalar sink
  global: number // source KV, optional pooling and any newly written index key
  index: number // index queries and head weights
  memory: number // row scalars plus key/value projection
  router: number // all routing rows and their text biases
  expert: number // one active expert, already included in experts below
  experts: number // six routed and one shared
  total: number
}

export interface DepthCounts {
  position: number
  layers: readonly DepthLayerCounts[]
  embedding: number
  encoder: number
  decoder: number
  readout: number
  fixed: number
  fitted: number
  total: number
}

/** Coefficient slots used by one position's forward equations. Excludes cached
 * activations, formula constants, inactive experts and work on earlier tokens.
 * A muted branch is still evaluated before its contribution is zeroed. */
export function depthCounts(position: number): DepthCounts {
  if (!Number.isInteger(position) || position < 0 || position >= spec.maxTokens) {
    throw new RangeError('invalid depth position')
  }
  const d = spec.width, h = spec.streams, n = spec.indexHeads, k = spec.indexWidth
  const embedding = d
  const readout = d * spec.outputs
  const rows = layers.map(layer => {
    const mhc = 2 * (h * h + 2 * h) * (h * d + 1)
    const attention = 2 * d * spec.queryRank + 2 * d * d + 1
    const ratio = text.compress_ratios[layer.id]
    const global = layer.kind === 'Full' ?
      d * d * (ratio === 2 ? 2 : 1) + ((position + 1) % ratio === 0 ? d * k : 0) : 0
    const index = layer.index === layer.id ? n * (k * spec.queryRank + d) : 0
    const tables = (text.engram_max_ngram_size - 1) * text.engram_n_heads
    const memory = layer.engram ? tables * (1 + (h + 1) * d) : 0
    const router = spec.experts * (d + 1)
    const expert = 3 * d * spec.expertWidth
    const experts = (spec.active + 1) * expert
    const total = mhc + attention + global + index + memory + router + experts
    return { id: layer.id, mhc, attention, global, index, memory, router, expert, experts, total }
  })
  const encoder = rows.slice(0, spec.encoder).reduce((s, r) => s + r.total, 0)
  const decoder = rows.slice(spec.encoder).reduce((s, r) => s + r.total, 0)
  const fixed = embedding + encoder + decoder
  return { position, layers: rows, embedding, encoder, decoder, readout, fixed, fitted: readout, total: fixed + readout }
}
