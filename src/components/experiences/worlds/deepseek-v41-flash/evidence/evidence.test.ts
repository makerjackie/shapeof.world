import { describe, expect, it } from 'vitest'
import {
  byteSpan, candidateTokens, examples, imagePosition, imageTokenId, imageTypes, layers,
  planGrid, revision, slot, text, vision,
} from './index'
import referenceGrids from './grid-cases.json'

describe('Verified text samples · exact integer positions, half-open spans', () => {
  const prompts = [
    [examples.zh[0], [1236, 15804, 1073, 110789, 1057, 19416], [7, 9], [21, 27]],
    [examples.zh[1], [27600, 111059, 66432, 389, 19416], [9, 11], [27, 33]],
    [examples.en[0], [2581, 73631, 1610, 1060, 304, 270, 12334, 6939], [28, 33], [28, 33]],
    [examples.en[1], [2581, 36213, 10524, 509, 270, 6939], [24, 29], [24, 29]],
  ] as const
  for (const [example, ids, suffix, byteRange] of prompts) {
    it(example.text, () => {
      expect(example.ids).toEqual(ids)
      expect(example.offsets.at(-1)).toEqual(suffix)
      expect(example.ids).toHaveLength(example.offsets.length)
      expect(example.pieces.join('')).toBe(example.text)
      let offset = 0
      for (const [i, piece] of example.pieces.entries()) {
        const [start, end] = example.offsets[i]
        expect(start).toBe(offset)
        expect(Array.from(example.text).slice(start, end).join('')).toBe(piece)
        offset = end
        const span = byteSpan(example, i)
        expect(new TextDecoder('utf-8', { fatal: true }).decode(span.bytes)).toBe(piece)
        expect(span.end - span.start).toBe(span.bytes.length)
      }
      const tail = byteSpan(example, example.ids.length - 1)
      expect([tail.start, tail.end]).toEqual(byteRange)
      expect(Array.from(tail.bytes)).toEqual(ids.at(-1) === 19416
        ? [232, 139, 185, 230, 158, 156] : [32, 98, 97, 110, 107])
    })
  }

  it('retains the space in each bank token and the exact candidate spellings', () => {
    for (const prompt of examples.en) expect(prompt.pieces.at(-1)).toBe(' bank')
    expect(candidateTokens.en.map(t => t.text)).toEqual(
      [' downstream', ' upstream', ' branch', ' before', ' where', '.'])
    expect(candidateTokens.en.map(t => t.id)).toEqual([36234, 43661, 14531, 1936, 1479, 16])
    expect(candidateTokens.zh.map(t => t.text)).toEqual(['派', '皮', '公司', '品牌', '，', '。'])
    expect(candidateTokens.zh.map(t => t.id)).toEqual([5275, 4037, 2086, 8238, 303, 320])
    expect(() => byteSpan({ text: '', offsets: [], pieces: [], ids: [] }, 0)).toThrow(RangeError)
    expect(() => byteSpan(examples.zh[0], -1)).toThrow(RangeError)
  })
})

describe('Pinned text structure · each layer owns its own local window', () => {
  it('separates the 40-layer backbone, 3 draft layers and 32 vision layers', () => {
    expect(revision).toBe('314113f8a7dadb388215396ba5fbee2c610a04d6')
    expect(layers).toHaveLength(40)
    expect(text.compress_ratios).toHaveLength(43)
    expect(text.num_nextn_predict_layers).toBe(3)
    expect(vision.num_hidden_layers).toBe(32)
    expect([text.hidden_size, text.num_attention_heads, text.sliding_window,
      text.index_topk, text.max_position_embeddings]).toEqual([5120, 64, 128, 512, 1048576])
    expect([text.n_routed_experts, text.num_experts_per_tok, text.n_shared_experts]).toEqual([384, 6, 1])
    expect([text.dspark_n_routed_experts, text.dspark_num_experts_per_tok, text.dspark_block_size])
      .toEqual([128, 3, 5])
  })

  it('separates main KV and selected index producers for every backbone layer', () => {
    expect(layers.filter(l => l.engram).map(l => l.id)).toEqual([1, 14])
    expect(layers.filter(l => l.kv === l.id).map(l => l.id)).toEqual([2, 8, 14, 20])
    expect(layers.filter(l => l.index === l.id).map(l => l.id)).toEqual([2, 8, 14, 20, 24, 28, 32, 36])
    for (const [id, layer] of layers.entries()) {
      const kv = id < 2 ? null : id < 20 ? 2 + 6 * Math.floor((id - 2) / 6) : 20
      const index = id < 20 ? kv : 4 * Math.floor(id / 4)
      const kind = id < 2 ? 'Local' : id === kv ? 'Full' : id === index ? 'Reindex' : 'Reuse'
      expect(layer).toMatchObject({ id, kv, index, kind })
      expect(text.compress_ratios[id]).toBe(id < 2 ? 0 : id < 20 ? 2 : 1)
    }
    expect(text.candidate_topk_blocks * text.candidate_block_size).toBe(16384)
    expect(layers[text.candidate_source_layer_id].kind).toBe('Full')
  })
})

describe('Official image plan · pixels, positions and types are exact', () => {
  it.each(referenceGrids)('%d × %d against image_processor.py', (sourceW, sourceH, width, height, h, w, count) => {
    const grid = planGrid(sourceW, sourceH)
    expect(grid).toEqual({ width, height, h, w, count })
    expect(width % 14).toBe(0)
    expect(height % 14).toBe(0)
    expect(count).toBeLessThanOrEqual(1024)
    const types = imageTypes(grid)
    const row = [...new Array(w).fill(1), 2]
    expect(types).toEqual([0, ...Array.from({ length: h }, () => row).flat(), 3])
    expect(types.filter(t => t === slot.feature)).toHaveLength(h * w)
    expect(types.filter(t => t === slot.newline)).toHaveLength(h)
    expect(imagePosition(grid, 0, 0)).toBe(1)
    expect(imagePosition(grid, h - 1, w - 1)).toBe(count - 3)
  })

  it('addresses a cropped feature in row order and places the first text token after IMAGE_END', () => {
    const grid = planGrid(640, 420)
    expect(grid.count).not.toBe(planGrid(420, 420).count)
    expect(imagePosition(grid, 1, 2)).toBe(20)
    const input = examples.zh[0]
    const span = imageTypes(grid)
    expect(imageTokenId).toBe(129264)
    const ids = [...span.map(() => imageTokenId), ...input.ids]
    const types = [...span, ...input.ids.map(() => slot.text)]
    expect(types.slice(grid.count - 2, grid.count + 1)).toEqual([2, 3, -1])
    expect(ids.slice(grid.count - 2, grid.count + 1)).toEqual([129264, 129264, 1236])
    expect(ids.slice(grid.count)).toEqual(input.ids)
    expect(ids).toHaveLength(grid.count + input.ids.length)
  })

  it('rejects invalid dimensions and out-of-bounds indices before allocation', () => {
    for (const size of [0, -1, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER]) {
      expect(() => planGrid(360, size)).toThrow(RangeError)
      expect(() => planGrid(size, 360)).toThrow(RangeError)
    }
    const grid = planGrid(320, 240)
    expect(() => imageTypes({ ...grid, count: 0 })).toThrow(RangeError)
    expect(() => imagePosition(grid, grid.h, 0)).toThrow(RangeError)
    expect(() => imagePosition(grid, 0, -1)).toThrow(RangeError)
    expect(() => imagePosition(grid, 0, grid.w)).toThrow(RangeError)
  })
})
