import { text as t, vision as v } from './manifest'

/**
 * Logical scalar counts inferred from the pinned model's module constructors.
 * All ranks together, before packing. Includes learned scales, norms and biases.
 * Excludes quantizer metadata, padding, caches and duplicate references to shared weights.
 * The shard index gives names, not shapes. See SOURCE.md for the counting convention.
 */

/** Rounded figures reported in the technical report (§2.1 and §4.2.1), in parameters. */
export const reportedParams = {
  backbone: 552e9, engram: 196e9, prefill: 8e9, decode: 16e9,
} as const

const d = t.hidden_size
const kv = t.head_dim
const heads = t.num_attention_heads
const streams = t.hc_mult
const qRank = t.q_lora_rank
const grouped = t.o_groups * t.o_lora_rank
const mix = streams * (streams + 2)
const memoryWidth = (t.engram_max_ngram_size - 1) * t.engram_n_heads * t.engram_head_dim

// model.py 623–652, 921–948. Q and KV each include their internal RMSNorm.
// wo_a operates on disjoint head groups. The 2 × 3 mHC scales are learned.
const q = d * qRank + qRank + qRank * heads * kv
const localKV = d * kv + kv
const output = (heads * kv / t.o_groups) * grouped + grouped * d
const sink = heads
const localAttention = q + localKV + output + sink
const mhc = 2 * (mix * streams * d + mix + 3)
const norm = 2 * d

// model.py 794–906. Each router stores text and image corrections, even for mtp.*.
const routerSize = (count: number) => count * (d + 2)
export const expertParams = 3 * d * t.moe_intermediate_size

/**
 * Zero-based backbone layer. 'total' includes memory only where attached.
 * The first thirteen fields are disjoint. The last four are derived.
 * 'activeExperts' counts the matrices in 6 routed and 1 shared expert per token.
 */
export function layerParams(id: number) {
  if (!Number.isInteger(id) || id < 0 || id >= t.num_hidden_layers) {
    throw new RangeError('Expected a backbone layer in [0, 39]')
  }
  const ownsKV = t.kv_source_layer_ids.some(layer => layer === id)
  const ownsIndex = t.index_source_layer_ids.some(layer => layer === id)
  const table = t.engram_layer_ids.findIndex(layer => layer === id)

  // model.py 429–448, 488–520, 654–662. Only KV producers own the index key
  // projection and key RMSNorm. A ratio of 1 has no pooling gate.
  const indexQuery = ownsIndex ? (qRank * t.index_head_dim + d) * t.index_n_heads : 0
  const indexKey = ownsKV ? (kv + 1) * t.index_head_dim : 0
  const index = indexQuery + indexKey
  const global = ownsKV ? d * kv * (t.compress_ratios[id] > 1 ? 2 : 1) + kv : 0
  const attention = localAttention + index + global
  const router = routerSize(t.n_routed_experts)
  const routed = t.n_routed_experts * expertParams
  const shared = t.n_shared_experts * expertParams
  const experts = routed + shared
  const activeExperts = t.num_experts_per_tok * expertParams + shared

  // model.py 328–348. Per-module row sums already include all 24 hash heads.
  const engramTable = table < 0 ? 0 : t.engram_num_embeddings[table] * t.engram_head_dim
  const engramProjection = table < 0 ? 0 : memoryWidth * (streams + 1) * d + 2 * streams * d
  const total = attention + mhc + norm + router + experts + engramTable + engramProjection
  return {
    q, localKV, output, sink, index, global, mhc, norm, router, routed, shared,
    engramTable, engramProjection, attention, experts, activeExperts, total,
  } as const
}

export type LayerParams = ReturnType<typeof layerParams>

// vision.py 37–119 and model.py 1219–1242. QKV and output have biases.
// The patch grid and number of images change work, never the number of weights.
function countVision() {
  const width = v.hidden_size
  const patch = (3 * v.patch_size ** 2 + 1) * width
  const blockAttention = 4 * (width + 1) * width
  const blockMlp = 3 * width * v.intermediate_size
  const blockNorm = 2 * width
  const block = blockAttention + blockMlp + blockNorm
  const blocks = v.num_hidden_layers * block
  const finalNorm = width
  const tower = patch + blocks + finalNorm
  const projectorIn = (width * v.downsample_ratio ** 2 + 1) * d
  const projectorOut = (d + 1) * d
  const aligner = projectorIn + projectorOut
  const delimiters = 3 * d
  const total = tower + aligner + delimiters
  return {
    patch, blockAttention, blockMlp, blockNorm, block, blocks, finalNorm, tower,
    projectorIn, projectorOut, aligner, delimiters, total,
  } as const
}

export const visionParams = countVision()

// model.py 1080–1123, 1204–1216. Each DSpark stage references the main input
// and output tables. Only the two independent Markov tables belong here.
function countDraft() {
  const blockAttention = localAttention
  const blockMhc = mhc
  const blockNorm = norm
  const blockRouter = routerSize(t.dspark_n_routed_experts)
  const blockRouted = t.dspark_n_routed_experts * expertParams
  const blockShared = t.n_shared_experts * expertParams
  const blockActiveExperts = t.dspark_num_experts_per_tok * expertParams + blockShared
  const block = blockAttention + blockMhc + blockNorm + blockRouter + blockRouted + blockShared
  const blocks = t.num_nextn_predict_layers * block
  const input = t.dspark_target_layer_ids.length * d * d
  const inputNorm = d
  const finalNorm = d
  const markovEmbedding = t.vocab_size * t.dspark_markov_rank
  const markovHead = t.vocab_size * t.dspark_markov_rank
  const confidence = d + t.dspark_markov_rank
  const total = blocks + input + inputNorm + finalNorm + markovEmbedding + markovHead + confidence
  return {
    blockAttention, blockMhc, blockNorm, blockRouter, blockRouted, blockShared, blockActiveExperts,
    block, blocks, input, inputNorm, finalNorm, markovEmbedding, markovHead, confidence, total,
  } as const
}

export const draftParams = countDraft()

const embedding = t.vocab_size * d
const head = t.vocab_size * d
const finalNorm = d
export const wordParams = { embedding, head, finalNorm, total: embedding + head + finalNorm } as const

/**
 * Encoder (0–19), decoder (20–39) and their sum 'blocks' exclude both Engram modules.
 * 'language' adds the independent input and output tables plus the last norm.
 * 'activeExperts' sums selected expert matrices on one pass over all 40 blocks.
 * No field estimates throughput, active parameters of a service or checkpoint bytes.
 */
function countModel() {
  const rows = Array.from({ length: t.num_hidden_layers }, (_, id) => layerParams(id))
  const sum = (key: keyof LayerParams) => rows.reduce((n, row) => n + row[key], 0)
  // Figure 3 divides the 40 language layers into equal halves.
  const split = t.num_hidden_layers / 2
  const core = (n: number, row: LayerParams) => n + row.total - row.engramTable - row.engramProjection
  const encoder = rows.slice(0, split).reduce(core, 0)
  const decoder = rows.slice(split).reduce(core, 0)
  const blocks = encoder + decoder
  const language = blocks + wordParams.total
  const engramTable = sum('engramTable')
  const engramProjection = sum('engramProjection')
  const engram = engramTable + engramProjection
  const vision = visionParams.total
  const draft = draftParams.total
  const total = language + engram + vision + draft
  return {
    embedding, head, finalNorm, encoder, decoder, blocks, attention: sum('attention'),
    mhc: sum('mhc'), norm: sum('norm'), router: sum('router'), routed: sum('routed'),
    shared: sum('shared'), experts: sum('experts'), activeExperts: sum('activeExperts'),
    language, engramTable, engramProjection, engram, vision, draft, total,
  } as const
}

export const modelParams = countModel()
