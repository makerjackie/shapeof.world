import { describe, expect, it } from 'vitest'
import type { Lang, MiniInput } from '../contract'
import { examples } from '../evidence/manifest'
import { training } from './head'
import { candidates, createMini, IMAGE_END, IMAGE_ROW, IMAGE_START, memoryBuckets, miniSpec, vocabulary } from './index'

const tolerance = 1e-10
const total = (values: readonly number[]) => values.reduce((p, q) => p + q, 0)
const input = (lang: Lang, scene: 0 | 1): MiniInput => ({
  lang, key: lang + scene, ids: examples[lang][scene].ids,
})
const fruit = input('zh', 0)
const last = (data: MiniInput) => createMini().run(data).steps.at(-1)!

describe('12-D miniature model · no checkpoint activations', () => {
  it('handles zero inputs, IDs at both ends of the vocabulary and invalid values', () => {
    const mini = createMini()
    expect(mini.run({ ...fruit, ids: [] })).toEqual({ steps: [], reused: 0, trace: [] })
    expect(mini.run({ ...fruit, ids: [0, 129279] }).steps).toHaveLength(2)
    for (const id of [-1, 0.25, 129280, NaN]) expect(() => mini.run({ ...fruit, ids: [id] })).toThrow()
    for (const v of [NaN, -1.3, 1.2]) expect(() => mini.run({ ...fruit, image: [v] })).toThrow()
  })

  it.each(['zh', 'en'] as const)('keeps the same lexical row but changes context and logits in %s', lang => {
    const a = last(input(lang, 0)), b = last(input(lang, 1))
    expect(a.embedding).toEqual(b.embedding)
    expect(a.embedding).toHaveLength(miniSpec.width)
    expect(a.hidden).not.toEqual(b.hidden)
    expect(a.gate.weights).not.toEqual(b.gate.weights)
    expect(a.logits).not.toEqual(b.logits)
    expect([a, b].map(step => candidates(lang, step.logits)[0].id))
      .toEqual(lang === 'zh' ? [5275, 2086] : [36234, 14531])
    const prompts = examples[lang].map(row => row.ids.join('/'))
    for (const row of training[lang]) expect(prompts).not.toContain(row.slice(0, -1).join('/'))
    expect(last({ ...input(lang, 0), key: 'different-public-label' })).toEqual(a)
  })

  it('uses explicit overlapping fragments and covers all six labels in each language', () => {
    for (const lang of ['zh', 'en'] as const) {
      const labels = vocabulary[lang].map(t => t.id)
      const known = new Set([...examples[lang].flatMap(t => t.ids), ...labels])
      const prompts = examples[lang].map(t => t.ids.join('/'))
      const rows = training[lang]
      expect(rows).toHaveLength(17)
      expect(rows.every(row => row.length >= 2 && row.every(id => known.has(id)))).toBe(true)
      expect(new Set(rows.map(row => row.at(-1)))).toEqual(new Set(labels))
      const prefixes = rows.map(row => row.slice(0, -1).join('/'))
      // Overlap is intentional. These demonstrations measure no held-out accuracy.
      expect(prompts.every(s => prefixes.some(t => s.endsWith('/' + t)))).toBe(true)
      expect(new Set(prefixes).size).toBeLessThan(rows.length)
    }
  })

  it('anchors a frozen forward example to 1e-10 absolute error', () => {
    const s = last(fruit)
    const expected = [1.933836453371, 1.727630233407, 1.066394734098, 0.334093890972, -0.836014866944, 0.433300389514]
    const actual = [s.embedding[0], s.encoder[0], s.hidden[0], s.attention[0], s.memoryGate, ...s.logits]
    const reference = [-1.052957543125, -1.131650241515, -0.950728385414, 0.140908870284, 0.626896831082, ...expected]
    expect(Math.max(...actual.map((v, i) => Math.abs(v - reference[i])))).toBeLessThan(tolerance)
    expect(s.gate.selected).toEqual([4, 7])
    expect(s.buckets).toEqual([2, 49, 102])
  })

  it('retains every causal state when future text changes, both hot and cold', () => {
    const a = { ...fruit, ids: [...fruit.ids, 5275, 320] }
    const b = { ...fruit, ids: [...fruit.ids, 4037, 303] }
    const mini = createMini()
    const first = mini.run(a)
    const next = mini.run(b)
    expect(next.reused).toBe(fruit.ids.length)
    const cold = createMini().run(b)
    expect(first.steps.slice(0, next.reused)).toEqual(cold.steps.slice(0, next.reused))
    expect(next.steps).toEqual(cold.steps)
    expect(first.steps.at(-1)).not.toEqual(cold.steps.at(-1))
    for (const [position, s] of next.steps.entries()) {
      expect(s.attention).toHaveLength(position + 1)
      expect(s.globalPositions.every(i => i <= position)).toBe(true)
      expect(Math.abs(total(s.attention) - 1)).toBeLessThan(1e-12)
      expect(s.attention.every(x => x >= 0)).toBe(true)
    }
  })

  it('invalidates at the first edit, even when the caller mutated the same input array', () => {
    const mini = createMini()
    const ids = [...fruit.ids]
    const before = mini.run({ ...fruit, ids })
    ids[2] = 777
    const after = mini.run({ ...fruit, ids })
    expect(after.reused).toBe(2)
    expect(after.steps[1]).toBe(before.steps[1])
    expect(after.steps[2]).not.toBe(before.steps[2])
    expect(after.steps.at(-1)!.logits).not.toEqual(before.steps.at(-1)!.logits)
    expect(after.steps).toEqual(createMini().run({ ...fruit, ids }).steps)
    expect(mini.run({ ...fruit, ids: ids.slice(0, 3) }).reused).toBe(3)
    expect(mini.run({ ...fruit, ids }).reused).toBe(3)
    expect(mini.run({ ...fruit, ids, lang: 'en' }).reused).toBe(0)
    mini.clear()
    expect(mini.run({ ...fruit, ids, lang: 'en' }).reused).toBe(0)
  })

  it('respects the image boundary, disables all image n-grams and changes live logits', () => {
    const image = [IMAGE_START, -0.5, 0.5, IMAGE_ROW, IMAGE_END]
    const mini = createMini()
    const a = mini.run({ ...fruit, image })
    expect(a.steps).toHaveLength(image.length + fruit.ids.length)
    for (const s of a.steps.slice(0, image.length)) {
      expect([s.ngram, s.buckets, s.memoryGate]).toEqual([[], [], 0])
    }
    expect(a.steps[image.length].ngram).toEqual([fruit.ids[0]])
    expect(a.steps[image.length].buckets).toEqual(memoryBuckets([fruit.ids[0]]))
    expect(a.steps[image.length - 1].gate.bias).not.toEqual(a.steps[image.length].gate.bias)
    const z = a.steps.at(-1)!
    expect(z.embedding).toEqual(last(fruit).embedding)
    expect(z.logits).not.toEqual(last(fruit).logits)
    expect(Math.abs(z.logits[0] - 1.772238147568)).toBeLessThan(tolerance)
    expect(Math.abs(total(z.attention.slice(0, image.length)) - 0.084651655292)).toBeLessThan(tolerance)
    image[2] = 0.125
    const b = mini.run({ ...fruit, image })
    expect(b.reused).toBe(2)
    expect(b.steps.at(-1)!.logits).not.toEqual(z.logits)
    expect(b.steps).toEqual(createMini().run({ ...fruit, image }).steps)
    expect(mini.run({ ...fruit, ids: [2] }).reused).toBe(0) // same scalar as IMAGE_START
  })

  it('keeps all cached values identical across 127, 128 and 129 positions', () => {
    const mini = createMini()
    const ids = Array.from({ length: 129 }, (_, i) => fruit.ids[i % fruit.ids.length])
    for (const n of [127, 128, 129]) {
      const data = { ...fruit, ids: ids.slice(0, n) }
      const run = mini.run(data), cold = createMini().run(data)
      expect(run.reused).toBe(n === 127 ? 0 : n - 1)
      expect(run.steps.at(-1)).toEqual(cold.steps.at(-1))
      const s = run.steps[n - 1]
      expect(s.globalPositions).toHaveLength(miniSpec.global)
      expect(Math.abs(total(s.attention) - 1)).toBeLessThan(1e-12)
      expect(s.attention.slice(Math.max(0, n - 128)).every(x => x > 0)).toBe(true)
      if (n === 129) expect(s.attention[0] > 0).toBe(s.globalPositions.includes(0))
    }
  })

  it('bounds the visual trace and reuses an unchanged 1,024-slot prefix exactly', () => {
    const image = Array.from({ length: 1024 }, (_, i) => ((i % 7) - 3) / 3)
    const mini = createMini()
    const a = mini.run({ ...fruit, image })
    expect(a.steps[1023].attentionStart).toBe(896)
    expect(a.steps[1023].attention).toHaveLength(128)
    expect(a.trace.filter(r => r.stage === 'vision').map(r => r.values)).toEqual([[1024]])
    expect(a.trace.every((r, i) => r.order === i && r.input === fruit.key &&
      r.source === 'mini' && r.values.every(Number.isFinite) && r.scope && r.unit)).toBe(true)
    const b = mini.run({ ...input('zh', 1), image })
    expect(b.reused).toBe(1024)
    expect(b.steps[1023]).toBe(a.steps[1023])
    expect(b.steps.at(-1)!.logits).toEqual(last({ ...input('zh', 1), image }).logits)
  })
})
