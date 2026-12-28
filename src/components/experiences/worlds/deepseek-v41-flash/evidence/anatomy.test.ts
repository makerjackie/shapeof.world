import { describe, expect, it } from 'vitest'
import {
  draftParams, expertParams, layerParams, modelParams, reportedParams, visionParams, wordParams,
} from './anatomy'
import { text, vision } from './manifest'

describe('Pinned dimension assumptions used by the logical parameter counts', () => {
  it('keeps untied tables, bias-free attention, a shared KV vector and per-layer RMS scales', () => {
    expect(text).toMatchObject({
      tie_word_embeddings: false, attention_bias: false, num_key_value_heads: 1, head_dim: 512,
      q_lora_rank: 1280, qk_rope_head_dim: 64, o_groups: 8, o_lora_rank: 1024,
      rms_norm_eps: 1e-20, rope_theta: 10000, compress_rope_theta: 160000,
      rope_scaling: { rope_type: 'yarn', factor: 16, beta_fast: 32, beta_slow: 1,
        original_max_position_embeddings: 65536 },
      hidden_act: 'silu', swiglu_limit: 10, moe_intermediate_size: 2304, hc_mult: 4,
      hc_sinkhorn_iters: 20, hc_eps: 1e-6, engram_num_embeddings: [384006168, 384016682],
      engram_compressed_vocab_size: 99092, engram_head_dim: 256, dspark_markov_rank: 256,
      dspark_target_layer_ids: [37, 38, 39], dspark_noise_token_id: 128799,
    })
    expect(vision).toMatchObject({ intermediate_size: 2816, rope_theta: 10000 })
  })

  it('rejects draft layers and invalid layer indices', () => {
    for (const id of [-1, 0.1, NaN, Infinity, 40, 42]) expect(() => layerParams(id)).toThrow(RangeError)
  })
})

describe('Inferred scalar counts before quantization, with component totals reconciled', () => {
  it('counts grouped output projections, six routed and one shared expert', () => {
    expect(expertParams).toBe(35_389_440)
    expect(layerParams(0)).toEqual({
      q: 48_497_920, localKV: 2_621_952, output: 75_497_472, sink: 64, index: 0, global: 0,
      mhc: 983_094, norm: 10_240, router: 1_966_848, routed: 13_589_544_960, shared: 35_389_440,
      engramTable: 0, engramProjection: 0, attention: 126_617_408, experts: 13_624_934_400,
      activeExperts: 247_726_080, total: 13_754_511_990,
    })
  })

  it('counts global KV, index projections and memory only at their owners, across all 40 layers', () => {
    const rows = Array.from({ length: 40 }, (_, id) => layerParams(id))
    for (const [id, row] of rows.entries()) {
      const full = [2, 8, 14, 20].includes(id)
      const reindex = [24, 28, 32, 36].includes(id)
      const table = id === 1 ? 98_305_579_008 : id === 14 ? 98_308_270_592 : 0
      expect(row.engramTable).toBe(table)
      expect(row.engramProjection).toBe(table ? 157_327_360 : 0)
      expect(row.index).toBe(full ? 5_472_384 : reindex ? 5_406_720 : 0)
      expect(row.global).toBe(!full ? 0 : id === 20 ? 2_621_952 : 5_243_392)
      expect(row.attention).toBe(row.q + row.localKV + row.output + row.sink + row.index + row.global)
      expect(row.experts).toBe(row.routed + row.shared)
      expect(row.activeExperts).toBe(7 * expertParams)
      expect(row.total).toBe(row.attention + row.mhc + row.norm + row.router + row.experts +
        row.engramTable + row.engramProjection)
      expect(Object.values(row).every(n => Number.isSafeInteger(n) && n >= 0)).toBe(true)
    }
    expect(rows.reduce((n, row) => n + row.total, 0)).toBe(modelParams.blocks + modelParams.engram)
  })

  it('counts all 32 vision blocks, two biased projector layers and three delimiter vectors', () => {
    expect(visionParams).toEqual({
      patch: 603_136, blockAttention: 4_198_400, blockMlp: 8_650_752, blockNorm: 2_048,
      block: 12_851_200, blocks: 411_238_400, finalNorm: 1_024, tower: 411_842_560,
      projectorIn: 47_191_040, projectorOut: 26_219_520, aligner: 73_410_560,
      delimiters: 15_360, total: 485_268_480,
    })
  })

  it('counts three draft stages, one input and two Markov tables with no duplicates of main I/O', () => {
    expect(draftParams).toEqual({
      blockAttention: 126_617_408, blockMhc: 983_094, blockNorm: 10_240, blockRouter: 655_616,
      blockRouted: 4_529_848_320, blockShared: 35_389_440, blockActiveExperts: 141_557_760,
      block: 4_693_504_118, blocks: 14_080_512_354, input: 78_643_200, inputNorm: 5_120,
      finalNorm: 5_120, markovEmbedding: 33_095_680, markovHead: 33_095_680, confidence: 5_376,
      total: 14_225_362_530,
    })
    expect(wordParams).toEqual({
      embedding: 661_913_600, head: 661_913_600, finalNorm: 5_120, total: 1_323_832_320,
    })
  })

  it('keeps reported figures separate from this additive inventory', () => {
    expect(reportedParams).toEqual({ backbone: 552e9, engram: 196e9, prefill: 8e9, decode: 16e9 })
    expect(modelParams).toMatchObject({
      encoder: 275_122_387_128, decoder: 275_119_961_016, blocks: 550_242_348_144,
      attention: 5_126_564_864, mhc: 39_323_760, norm: 409_600, router: 78_673_920,
      routed: 543_581_798_400, shared: 1_415_577_600, experts: 544_997_376_000,
      activeExperts: 9_909_043_200, language: 551_566_180_464, engramTable: 196_613_849_600,
      engramProjection: 314_654_720, engram: 196_928_504_320, total: 763_205_315_794,
    })
    const m = modelParams
    expect(m.blocks).toBe(m.attention + m.mhc + m.norm + m.router + m.routed + m.shared)
    expect(m.language).toBe(m.blocks + m.embedding + m.finalNorm + m.head)
    expect(m.total).toBe(m.language + m.engram + m.vision + m.draft)
    expect(Object.values(m).every(Number.isSafeInteger)).toBe(true)
  })
})
