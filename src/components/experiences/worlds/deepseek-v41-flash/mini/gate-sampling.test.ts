import { describe, expect, it } from 'vitest'
import { examples } from '../evidence/manifest'
import { candidates, createMini, draw, routeGate, sampleRoll, sampleTrace, vocabulary, workedGate } from './index'

const input = { key: 'zh0', lang: 'zh' as const, ids: examples.zh[0].ids }
const total = (values: readonly number[]) => values.reduce((s, v) => s + v, 0)

describe('routing arithmetic', () => {
  it('uses correction only for selection, normalizes original scores, then scales by 1.5', () => {
    const logits = [-1, 0.2, 0.9, 1.1]
    const unbiased = routeGate(logits, [0, 0, 0, 0], 2)
    const biased = routeGate(logits, [2.2, 0.3, 0, 0], 2)
    const raw = logits.map(x => Math.sqrt(Math.log(1 + Math.exp(x))))
    expect(unbiased.selected).toEqual([3, 2])
    expect(biased.selected).toEqual([0, 1])
    expect(biased.scores).toEqual(unbiased.scores)
    expect(biased.weights[0]).toBeLessThan(biased.weights[1])
    expect(biased.weights[0]).toBeCloseTo(1.5 * raw[0] / (raw[0] + raw[1]), 12)
    expect(biased.weights[1]).toBeCloseTo(0.92223108901343, 12)
    expect(routeGate(logits, [4, 3, 0, 0], 2).weights).toEqual(biased.weights)
  })

  it('keeps extreme scores finite and breaks ties deterministically', () => {
    const gate = routeGate([-10000, 10000, 10000], [0, 0, 0], 2)
    expect(gate.selected).toEqual([1, 2])
    expect(gate.weights).toEqual([0.75, 0.75])
    expect(gate.scores.every(Number.isFinite)).toBe(true)
    expect(() => routeGate([1], [], 2)).toThrow()
  })

  it('runs a separate 384-to-6 worked gate without rewriting the 8-to-2 forward pass', () => {
    const s = createMini().run(input).steps.at(-1)!
    const before = JSON.stringify(s)
    expect(s.gate.scores).toHaveLength(8)
    expect(s.gate.selected).toHaveLength(2)
    const gate = workedGate(s.hidden), off = workedGate(s.hidden, 0)
    expect(gate.scores).toEqual(off.scores)
    expect(gate.selected).not.toEqual(off.selected)
    expect(gate.scores).toHaveLength(384)
    expect(new Set(gate.selected).size).toBe(6)
    const rank = gate.scores.map((score, id) => score + gate.bias[id])
    const min = Math.min(...gate.selected.map(i => rank[i]))
    expect(rank.filter((_, i) => !gate.selected.includes(i)).every(n => n <= min)).toBe(true)
    const sum = total(gate.selected.map(id => gate.scores[id]))
    gate.selected.forEach((id, i) => expect(gate.weights[i]).toBeCloseTo(1.5 * gate.scores[id] / sum, 12))
    expect(total(gate.weights)).toBeCloseTo(1.5, 12)
    expect(total(s.gate.weights)).toBeCloseTo(1.5, 12)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('temperature and categorical replay', () => {
  it('preserves logits, vocabulary IDs and leading spaces, with or without temperature', () => {
    const logits = [2, 1, 0, -1, -2, -3]
    const cold = candidates('en', logits, 0), warm = candidates('en', logits, 1), hot = candidates('en', logits, 2)
    expect(cold.map(v => v.p)).toEqual([1, 0, 0, 0, 0, 0])
    expect(warm[0].text).toBe(' downstream')
    expect(warm[0].p).toBeGreaterThan(hot[0].p)
    expect(hot.map(t => t.id)).toEqual(vocabulary.en.map(t => t.id))
    expect(hot.map(t => t.logit)).toEqual(logits)
    for (const list of [cold, warm, hot, candidates('zh', [1e4, -1e4, 0, 0, 0, 0], 1e-10)]) {
      expect(total(list.map(t => t.p))).toBeCloseTo(1, 12)
      expect(list.every(t => t.p >= 0 && t.p <= 1)).toBe(true)
    }
    expect(candidates('zh', [], 1)).toEqual([])
    expect(() => candidates('zh', [1], 1)).toThrow()
    expect(() => candidates('zh', logits, NaN)).toThrow()
    expect(() => draw([], 0)).toThrow()
  })

  it('draws by a reproducible CDF and feeds manual choices back as real IDs', () => {
    const mini = createMini()
    const run = mini.run(input)
    const last = run.steps.at(-1)!
    const choices = candidates('zh', last.logits)
    expect(sampleRoll(19)).toBeCloseTo(0.05854421923868, 12)
    expect(draw(choices, 19).id).toBe(5275)
    expect(draw(choices, 42).id).toBe(4037)
    expect(draw(choices, 19)).toEqual(draw(choices, 19))
    for (const seed of [0, 7, 42, 4294967295]) {
      const u = sampleRoll(seed)
      const index = choices.findIndex((_, i) => total(choices.slice(0, i + 1).map(c => c.p)) > u)
      expect(draw(choices, seed)).toBe(choices[index])
    }
    const original = mini.run(input)
    expect(original.reused).toBe(input.ids.length)
    expect(original.steps.at(-1)).toBe(last)
    const trace = sampleTrace(input.key, 5, run.trace.length, choices, 1, 19, 2086)
    expect(trace.at(-1)).toMatchObject({ source: 'mini', operation: 'manual', values: [2086] })
    const random = sampleTrace(input.key, 5, run.trace.length, choices, 1, 19)
    expect(random.at(-1)).toMatchObject({ operation: 'draw', values: [19, sampleRoll(19), 5275] })
    const ids = [...input.ids, 2086]
    const next = mini.run({ ...input, ids })
    expect(next.reused).toBe(input.ids.length)
    expect(next.steps.at(-1)!.ngram.at(-1)).toBe(2086)
    expect(next.steps.at(-1)).toEqual(createMini().run({ ...input, ids }).steps.at(-1))
  })
})
