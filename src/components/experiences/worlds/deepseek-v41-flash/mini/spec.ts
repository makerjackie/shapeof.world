import { text } from '../evidence/manifest'

/** The size of the independent classroom model. Positions in both tracks start at 0. */
export const miniSpec = {
  width: 12, encoder: 1, decoder: 1, heads: 1, experts: 8, active: 2, shared: 1,
  window: 128, global: 8, outputs: 6, orders: [2, 3, 4], hashHeads: 1,
} as const

// Miniature feature protocol. These three values cannot collide with [-1, 1] luminance.
// They are *not* DeepSeek token IDs or the enum in image_processor.py.
export const IMAGE_START = 2
export const IMAGE_ROW = 3
export const IMAGE_END = 4

/** Fixed snapshot facts used for arithmetic. See SOURCE.md. */
export const backbone = {
  encoder: text.num_hidden_layers / 2, decoder: text.num_hidden_layers / 2,
  window: text.sliding_window, maxLength: text.max_position_embeddings,
  experts: text.n_routed_experts, active: text.num_experts_per_tok,
  scale: text.routed_scaling_factor, topK: text.index_topk,
  block: text.candidate_block_size, blocks: text.candidate_topk_blocks,
  poolSource: text.candidate_source_layer_id, vocabulary: text.vocab_size,
} as const
