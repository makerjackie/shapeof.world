import { describe, expect, it } from 'vitest'
import { examples } from '../../evidence'
import { lexicalRow } from '../features'
import { training } from '../head'
import { norm, type Vector } from '../numeric'
import { draw, vocabulary } from '../sampling'
import { createDepth, depthReadout, depthSpec } from './index'

const dot = (a: Vector, b: Vector) => a.reduce((s, v, i) => s + v * b[i], 0)

describe('40-layer prefix execution and separate output fit', () => {
  it.each(['zh', 'en'] as const)('satisfies the 12 × 6 ridge normal equations in %s', lang => {
    const engine = createDepth()
    const w = depthReadout(lang)
    expect(w).toHaveLength(6)
    expect(w.every(row => row.length === 12)).toBe(true)
    const residual = w.map(row => row.map(x => 0.9 * x))
    expect(training[lang]).toHaveLength(17)
    for (const row of training[lang]) {
      const ids = row.slice(0, -1)
      const x = engine.run({ lang, ids }).hidden
      for (let j = 0; j < 6; j++) {
        const y = vocabulary[lang][j].id === row.at(-1) ? 4.5 : 0
        const delta = dot(w[j], x) - y
        for (let i = 0; i < 12; i++) residual[j][i] += x[i] * delta
      }
    }
    expect(Math.max(...residual.flat().map(Math.abs))).toBeLessThan(1e-10)
  })

  it.each(['zh', 'en'] as const)('shares lexical values but reads different contexts in %s', lang => {
    const [a, b] = examples[lang]
    const model = createDepth()
    const x = model.run({ lang, ids: a.ids })
    const y = model.run({ lang, ids: b.ids })
    expect(x.token).toBe(y.token)
    expect(x.embedding).toEqual(norm(lexicalRow(x.token)))
    expect(x.embedding).toEqual(y.embedding)
    expect(x.hidden).not.toEqual(y.hidden)
    expect(x.logits).not.toEqual(y.logits)
    expect([x.choices[0].id, y.choices[0].id]).toEqual(lang === 'zh' ? [4037, 8238] : [43661, 14531])
    for (const r of [x, y]) {
      expect(r.terms).toEqual(r.readout.map(row => row.map((v, i) => v * r.hidden[i])))
      expect(r.logits).toEqual(r.readout.map(row => dot(row, r.hidden)))
      expect(r.choices.map(c => c.logit)).toEqual(r.logits.slice().sort((a, b) => b - a))
      expect(r.choices.reduce((s, c) => s + c.p, 0)).toBeCloseTo(1, 13)
      expect(r.draw).toEqual(draw(r.choices, 19))
    }
  })

  it('preserves a numerical witness at every main stage', () => {
    const r = createDepth().run({ lang: 'zh', ids: examples.zh[0].ids })
    const witness = [
      [0, -0.959884886, 173], [1, -0.949473697, 265], [2, -1.104854839, 68],
      [14, -1.103166136, 185], [19, -1.192174734, 168], [20, -1.241947957, 272],
      [24, -1.162959726, 356], [39, -2.275206738, 60],
    ]
    for (const [id, y, expert] of witness) {
      expect(r.layers[id].output[0]).toBeCloseTo(y, 8)
      expect(r.layers[id].gate.selected[0]).toBe(expert)
    }
    const reference = [-0.77500662001064, 2.593417739074, 1.78719799330348,
      0.98942177070645, 0.52288368533865, -3.49223499535781]
    expect(Math.max(...r.logits.map((z, i) => Math.abs(z - reference[i])))).toBeLessThan(1e-10)
  })

  it('isolates sampling from the model and supports explicit zero temperature', () => {
    const model = createDepth()
    const input = { lang: 'en' as const, ids: examples.en[1].ids }
    const initial = model.run(input)
    for (const temperature of [0, 0.4, 1, 3]) {
      const next = model.run({ ...input, temperature, seed: 31 })
      expect(next.layers).toBe(initial.layers)
      expect(next.hidden).toBe(initial.hidden)
      expect(next.logits).toEqual(initial.logits)
      expect(next.draw).toEqual(draw(next.choices, 31))
      if (temperature === 0) expect(next.choices.map(c => c.p)).toEqual([1, 0, 0, 0, 0, 0])
    }
  })

  it('is exactly causal through edits, stale suffixes, pending pairs and repeated IDs', () => {
    const model = createDepth()
    const ids = [...examples.zh[0].ids, 5275, 320, 19416, 19416]
    const data = { lang: 'zh' as const, ids }
    const full = model.run(data)
    const prefix = model.run({ ...data, position: 4 })
    const previous = JSON.stringify(prefix)
    const projected = model.run({ ...data, position: 4, mute: { layer: 0, expert: 384 } })
    expect(projected.logits).not.toEqual(prefix.logits)
    expect(model.run(data).logits).toEqual(full.logits)
    ids[5] = 320
    const edited = model.run(data)
    expect(edited.token).toBe(full.token)
    expect(edited.logits).not.toEqual(full.logits)
    const hot = model.run({ ...data, position: 4 })
    expect(JSON.stringify(hot)).toBe(previous)
    // Neither a future ID nor a previously viewed intervention enters this run.
    expect(model.run({ lang: 'zh', ids: [...hot.ids, -99], position: 4 }).logits).toEqual(hot.logits)
    expect(createDepth().run({ lang: 'zh', ids: hot.ids }).layers).toEqual(hot.layers)
    const fresh = createDepth().run(data)
    expect(fresh.hidden).toEqual(edited.hidden)
    expect(fresh.layers.map(l => l.gate.selected)).toEqual(edited.layers.map(l => l.gate.selected))
    expect(fresh.logits).toEqual(edited.logits)
    expect(JSON.stringify(prefix)).toBe(previous)
    expect(full.ids[5]).toBe(19416)
    model.clear()
    expect(model.run(data).logits).toEqual(fresh.logits)
  })

  it('never commits a muted layer to a later prefix or to the same ID at a later position', () => {
    const model = createDepth()
    const ids = [...examples.en[0].ids, 6939]
    const old = model.run({ lang: 'en', ids, position: 7, mute: { layer: 20, expert: 384 } })
    const appended = model.run({ lang: 'en', ids })
    const baseline = createDepth().run({ lang: 'en', ids })
    expect(old.token).toBe(appended.token)
    expect(appended.muted).toBeNull()
    expect(appended.logits).toEqual(baseline.logits)
    expect(appended.layers.every(l => l.muted === null)).toBe(true)
    expect(appended.layers[20].shared).toEqual(baseline.layers[20].shared)
    expect(appended.layers[20].shared).not.toEqual(old.layers[20].shared)
    const otherLanguage = model.run({ lang: 'zh', ids })
    expect(otherLanguage.hidden).toEqual(baseline.hidden)
    expect(otherLanguage.logits).not.toEqual(baseline.logits)
  })

  it('checks only valid positions, known text IDs and supported settings', () => {
    const model = createDepth()
    const input = { lang: 'en' as const, ids: examples.en[1].ids }
    for (const ids of [[], [0], [129264], [1.5], Array(depthSpec.maxTokens + 1).fill(16)]) {
      expect(() => model.run({ ...input, ids })).toThrow(RangeError)
    }
    for (const position of [NaN, 0.5, -1, input.ids.length]) {
      expect(() => model.run({ ...input, position })).toThrow(RangeError)
    }
    expect(() => model.run({ ...input, temperature: -0.1 })).toThrow(RangeError)
    expect(() => model.run({ ...input, seed: Infinity })).toThrow(RangeError)
  })
})
