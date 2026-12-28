/** The part of DeepSeek-V4.1-Flash's own config.json that this world shows, copied from revision
 * 314113f8a7dadb388215396ba5fbee2c610a04d6. Nothing draws from it; the tests hold the drawings to it. */
export const config = {
  num_hidden_layers: 40, num_attention_heads: 64, vocab_size: 129280, max_position_embeddings: 1048576,
  n_routed_experts: 384, num_experts_per_tok: 6, n_shared_experts: 1,
  sliding_window: 128, index_topk: 512,
  // 0 is a layer that only looks at the last 128. The three numbers after the 40th belong to a helper beside the layers.
  compress_ratios: [0, 0, ...Array<number>(18).fill(2), ...Array<number>(20).fill(1), 0, 0, 0],
}
