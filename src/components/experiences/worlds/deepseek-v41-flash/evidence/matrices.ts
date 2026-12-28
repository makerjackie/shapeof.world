import { text as t, vision as v } from './manifest'

/** A row describes one or more distinct logical tensors in the fixed checkpoint.
 * [0..n] expands to every integer from 0 through n. Matrix axes are [out, in].
 * A sibling .scale entry is quantization metadata and contributes zero to count. */
export interface MatrixRow {
  readonly key: string
  readonly shape: readonly number[]
  readonly copies: number
  readonly count: number
  readonly exampleKey: string
  readonly scaleKey: string | null
}

const span = (size: number) => '[0..' + (size - 1) + ']'
const d = t.hidden_size
const c = t.hc_mult
const k = t.head_dim
const rank = t.q_lora_rank
const grouped = t.o_groups * t.o_lora_rank
const heads = t.num_attention_heads
const inner = t.moe_intermediate_size
const first = 3 // ENTRY, VISION and MERGE precede the backbone in pathway.ts.
const head = first + t.num_hidden_layers
const lastDraft = 'mtp.' + (t.num_nextn_predict_layers - 1) + '.'

function row(key: string, shape: readonly number[], scaleKey: string | null = null): MatrixRow {
  let copies = 1
  const exampleKey = key.replace(/\[0\.\.(\d+)\]/g, (_, last: string) => {
    copies *= Number(last) + 1
    return '0'
  })
  const count = shape.reduce((n, axis) => n * axis, copies)
  return { key, shape, copies, count, exampleKey, scaleKey }
}

const scaled = (prefix: string, out: number, input: number) =>
  row(prefix + '.weight', [out, input], prefix + '.scale')

const affine = (prefix: string, out: number, input: number) =>
  [row(prefix + '.weight', [out, input]), row(prefix + '.bias', [out])]

function vision(part: number): MatrixRow[] {
  const w = v.hidden_size
  const prefix = 'vision.blocks.' + span(v.num_hidden_layers) + '.'
  switch (part) {
    case 0: return affine('vision.patch_embed.proj', w, 3 * v.patch_size ** 2)
    case 2: return [
      ...affine(prefix + 'attn.wqkv', 3 * w, w),
      ...affine(prefix + 'attn.wo', w, w),
    ]
    case 3: return [
      // pathway.ts groups both pre-norm gains and the final vision norm here.
      row(prefix + 'norm1.weight', [w]),
      row(prefix + 'norm2.weight', [w]),
      row(prefix + 'mlp.w1.weight', [2 * v.intermediate_size, w]),
      row(prefix + 'mlp.w2.weight', [w, v.intermediate_size]),
      row('vision.norm.weight', [w]),
    ]
    case 4: return affine('aligner.w1', d, w * v.downsample_ratio ** 2)
    case 5: return affine('aligner.w2', d, d)
    default: return []
  }
}

function memory(prefix: string, id: number): MatrixRow[] {
  const table = t.engram_layer_ids.findIndex(n => n === id)
  if (table < 0) return []
  const e = prefix + 'engram.'
  const width = (t.engram_max_ngram_size - 1) * t.engram_n_heads * t.engram_head_dim
  return [
    scaled(e + 'embed', t.engram_num_embeddings[table], t.engram_head_dim),
    scaled(e + 'wkv', (c + 1) * d, width),
    row(e + 'q_weight', [c, d]),
    row(e + 'k_weight', [c, d]),
  ]
}

function sparse(attn: string, id: number): MatrixRow[] {
  if (!t.index_source_layer_ids.some(n => n === id)) return []
  const index = attn + 'indexer.'
  const h = t.index_head_dim
  const rows: MatrixRow[] = []
  if (t.kv_source_layer_ids.some(n => n === id)) {
    const bank = attn + 'compressor.'
    rows.push(row(bank + 'wkv.weight', [k, d]))
    if (t.compress_ratios[id] > 1) rows.push(row(bank + 'wgate.weight', [k, d]))
    rows.push(row(bank + 'norm.weight', [k]), row(index + 'wk.weight', [h, k]), row(index + 'k_norm.weight', [h]))
  }
  rows.push(
    scaled(index + 'wq_b', t.index_n_heads * h, rank),
    row(index + 'weights_proj.weight', [t.index_n_heads, d]),
  )
  return rows
}

// id = null groups all three DSpark blocks. They have no Engram or global KV.
function block(id: number | null, part: number): MatrixRow[] {
  const prefix = id === null ? 'mtp.' + span(t.num_nextn_predict_layers) + '.' : 'layers.' + id + '.'
  const attn = prefix + 'attn.'
  const ffn = prefix + 'ffn.'
  const experts = id === null ? t.dspark_n_routed_experts : t.n_routed_experts
  switch (part) {
    case 0:
    case 5: {
      const branch = part === 0 ? 'attn' : 'ffn'
      const hc = prefix + 'hc_' + branch
      const mixes = c * (c + 2)
      return [
        ...(id !== null && part === 0 ? memory(prefix, id) : []),
        row(hc + '_fn', [mixes, c * d]),
        row(hc + '_base', [mixes]),
        row(hc + '_scale', [3]), // Learned coefficients, distinct from *.scale.
        row(prefix + branch + '_norm.weight', [d]),
      ]
    }
    case 1: return [
      scaled(attn + 'wq_a', rank, d),
      row(attn + 'q_norm.weight', [rank]),
      scaled(attn + 'wq_b', heads * k, rank),
    ]
    case 2: return [scaled(attn + 'wkv', k, d), row(attn + 'kv_norm.weight', [k])]
    case 3: return id === null ? [] : sparse(attn, id)
    case 4: return [
      row(attn + 'attn_sink', [heads]),
      scaled(attn + 'wo_a', grouped, heads * k / t.o_groups),
      scaled(attn + 'wo_b', d, grouped),
    ]
    case 6: return [
      row(ffn + 'gate.weight', [experts, d]),
      row(ffn + 'gate.bias', [experts]),
      row(ffn + 'gate.bias_vl', [experts]),
    ]
    case 7:
    case 8: {
      const expert = ffn + (part === 7 ? 'experts.' + span(experts) : 'shared_experts')
      return [scaled(expert + '.w1', inner, d), scaled(expert + '.w3', inner, d), scaled(expert + '.w2', d, inner)]
    }
    default: return []
  }
}

function draft(part: number): MatrixRow[] {
  switch (part) {
    case 0: return [
      scaled('mtp.0.main_proj', d, d * t.dspark_target_layer_ids.length),
      row('mtp.0.main_norm.weight', [d]),
    ]
    case 1: return [
      ...Array.from({ length: 9 }, (_, i) => block(null, i)).flat(),
      row(lastDraft + 'norm.weight', [d]),
    ]
    case 2: return ['embed', 'head'].map(name =>
      row(lastDraft + 'markov_head.' + name + '.weight', [t.vocab_size, t.dspark_markov_rank]))
    case 3: return [row(lastDraft + 'confidence_head.proj.weight', [1, d + t.dspark_markov_rank])]
    default: return []
  }
}

/** Accepts a zero-based machine unit and its zero-based station. No global
 * inventory is materialized. A repeated read of shared weights adds no row. */
export function matrixRows(unit: number, part: number): readonly MatrixRow[] {
  if (!Number.isInteger(unit) || !Number.isInteger(part)) return []
  if (unit === 0 && part === 2) return [row('embed.weight', [t.vocab_size, d])]
  if (unit === 1) return vision(part)
  if (unit === 2 && part === 1) return ['image_start', 'image_newline', 'image_end'].map(key => row(key, [d]))
  if (unit >= first && unit < head) return block(unit - first, part)
  if (unit === head && part === 1) return [row('norm.weight', [d])]
  if (unit === head && part === 2) return [row('head.weight', [t.vocab_size, d])]
  if (unit === head + 2) return draft(part)
  return []
}
