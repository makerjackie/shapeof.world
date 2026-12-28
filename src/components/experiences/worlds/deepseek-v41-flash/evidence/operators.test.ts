import { describe, expect, it } from 'vitest'
import { text as t, vision as v } from './manifest'
import { operators as ops } from './operators'

describe('Bilingual checkpoint reference', () => {
  it('gives each operator a name, purpose, shape, formula and traceable explanation', () => {
    expect(Object.keys(ops)).toHaveLength(45)
    for (const spec of Object.values(ops)) {
      for (const fields of [spec.name, spec.purpose, spec.detail]) {
        expect(fields).toHaveLength(2)
        expect(fields[0]).toMatch(/[\u3400-\u9fff]/)
        expect(fields[1]).toMatch(/[a-z]/i)
      }
      for (const field of [spec.input, spec.output, spec.formula, spec.source]) {
        expect(field.trim()).not.toBe('')
        expect(field).not.toMatch(/undefined|NaN|\uFFFD/)
      }
    }
  })

  it('bounds every source span to the fixed snapshot or a cited report section', () => {
    const lines: Record<string, number> = {
      'config.json': 170, 'tokenizer.json': 267359, 'inference/model.py': 1312,
      'inference/kernel.py': 591, 'inference/engram.py': 184, 'inference/image_processor.py': 173,
      'inference/vision.py': 119, 'inference/generate.py': 218, 'inference/README.md': 71,
    }
    for (const { source } of Object.values(ops)) {
      for (const ref of source.split(' · ')) {
        if (ref.startsWith('DeepSeek_V41_Tech_Report.pdf ')) {
          for (const section of ref.split(' ').slice(1)) {
            expect(['§2.2,', '§3.2.2', '§2.4.3', '§2.4.4']).toContain(section)
          }
          continue
        }
        const [file, ranges] = ref.split(':')
        expect(Object.keys(lines)).toContain(file)
        for (const span of ranges.split(', ')) {
          const [start, end = start] = span.split('–').map(Number)
          expect(start).toBeGreaterThan(0)
          expect(end).toBeGreaterThanOrEqual(start)
          expect(end).toBeLessThanOrEqual(lines[file])
        }
      }
    }
  })

  it('agrees with the language, vision and draft interfaces at real width', () => {
    const d = String(t.hidden_size)
    const heads = [t.num_attention_heads, t.head_dim].join(' × ')
    expect(ops.embed.output).toBe(d)
    expect(ops.patch.output).toBe(String(v.hidden_size))
    expect(ops.visionMlp.output).toBe(ops.patch.output)
    expect(ops.align.output).toBe(d)
    expect(ops.query.output).toBe(heads)
    expect(ops.attend.output).toBe(heads)
    expect(ops.out.input).toBe(heads)
    expect(ops.out.output).toBe(d)
    expect(ops.expert.output).toBe(d)
    expect(ops.swiglu.output).toBe(String(t.moe_intermediate_size))
    expect(ops.sum.input).toBe([t.num_experts_per_tok + t.n_shared_experts, d].join(' × '))
    expect(ops.head.input).toBe(d)
    expect(ops.head.output).toBe(t.vocab_size + ' logits')
    expect(ops.draft.output).toBe([t.dspark_block_size, ops.head.output].join(' × '))
    expect(ops.verify.output).toBe(String(t.dspark_block_size))
  })

  it('derives the YaRN transition indices and the global KV storage average', () => {
    const cfg = t.rope_scaling
    const pair = (beta: number) => t.qk_rope_head_dim *
      Math.log(cfg.original_max_position_embeddings / (2 * Math.PI * beta)) /
      (2 * Math.log(t.compress_rope_theta))
    const lo = Math.floor(pair(cfg.beta_fast))
    const hi = Math.ceil(pair(cfg.beta_slow))
    expect([lo, hi]).toEqual([15, 25])
    expect(ops.yarn.formula).toContain('(j−' + lo + ')/' + (hi - lo))
    expect(cfg.factor * cfg.original_max_position_embeddings).toBe(t.max_position_embeddings)
    const mainBytes = t.head_dim / 2 + t.head_dim / 16
    const indexBytes = t.index_head_dim / 2 + t.index_head_dim / 32
    const perToken = t.kv_source_layer_ids.reduce((n, id) => n + 1 / t.compress_ratios[id], 0)
    const average = (mainBytes + indexBytes) * perToken
    expect([mainBytes, indexBytes, perToken, average]).toEqual([288, 68, 2.5, 890])
    expect(ops.precision.formula).toContain(average + ' B')
    const matrix = t.hidden_size * t.moe_intermediate_size
    expect(ops.weightPrecision.formula).toContain((matrix / 2 + matrix / 32) + ' B')
  })
})
