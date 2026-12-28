import { describe, expect, it } from 'vitest'
import { examples } from '../../evidence'
import type { Vector } from '../numeric'
import { createDepth, depthExpert, depthRoute, type DepthLayer } from './index'

const total = (v: Vector) => v.reduce((s, x) => s + x, 0)
const matvec = (w: readonly Vector[], x: Vector) => w.map(row => total(row.map((a, i) => a * x[i])))
const close = (x: Vector, y: Vector) => {
  if (x.length !== y.length || x.some((v, i) => !(Math.abs(v - y[i]) < 1e-11))) throw Error('expert mismatch')
}
const inspect = (l: DepthLayer) => [l.input, l.afterAttention, l.output, l.gate.selected, l.gate.weights]

describe('40 independent 384-way routers and dense gated experts', () => {
  it('scores every candidate, selects by corrected rank, then normalizes the original scores', () => {
    const r = createDepth().run({ lang: 'zh', ids: examples.zh[0].ids })
    let corrections = 0
    let previous: Vector | undefined
    for (const l of r.layers) {
      const { linear, scores, bias, selected, weights } = l.gate
      expect(linear).toHaveLength(384)
      expect(bias).toHaveLength(384)
      const rows = linear.map((_, i) => depthRoute(l, i))
      const z = rows.map(item => total(item.terms))
      close(z, linear)
      close(scores, z.map(v => Math.sqrt(Math.log1p(Math.exp(v)))))
      const byRank = rows.slice().sort((a, b) => b.corrected - a.corrected || a.id - b.id)
      expect(selected).toEqual(byRank.slice(0, 6).map(row => row.id))
      expect(selected).not.toContain(384)
      expect(byRank.slice(6).every(v => v.place === -1 && v.weight === 0)).toBe(true)
      expect(selected.map(id => rows[id].place)).toEqual([0, 1, 2, 3, 4, 5])
      if (selected.some(id => scores[id] < Math.max(...byRank.slice(6).map(t => t.score)))) corrections++
      const raw = selected.map(id => scores[id])
      close(weights, raw.map(v => 1.5 * v / (total(raw) + 1e-20)))
      expect(total(weights)).toBeCloseTo(1.5, 13)
      expect(rows[0].row).not.toEqual(previous)
      previous = rows[0].row
    }
    expect(corrections).toBeGreaterThan(0)
    expect(() => depthRoute(r.layers[0], 384)).toThrow(RangeError)
  })

  it('rebuilds all 280 active experts from dense rows with actual clipping and pre-down weighting', () => {
    const r = createDepth().run({ lang: 'en', ids: examples.en[1].ids })
    let clips = 0
    for (const l of r.layers) {
      const ids = [...l.gate.selected, 384]
      const expected = [...l.contributions, l.shared]
      for (const [rank, id] of ids.entries()) {
        const d = depthExpert(l, id)
        expect(d.weight).toBe(id === 384 ? 1 : l.gate.weights[rank])
        expect(d.shared).toBe(id === 384)
        expect(d.muted).toBe(false)
        for (const w of [d.w1, d.w3, d.w2]) {
          if (w.length !== 12 || !w.every(row => row.length === 12)) throw Error('expert shape')
        }
        close(matvec(d.w1, l.expertInput), d.gate)
        close(matvec(d.w3, l.expertInput), d.up)
        const a = d.gate.map(x => Math.min(10, x))
        const u = d.up.map(x => Math.max(-10, Math.min(10, x)))
        close(a, d.clampedGate)
        close(u, d.clampedUp)
        clips += a.filter((x, i) => x !== d.gate[i]).length + u.filter((x, i) => x !== d.up[i]).length
        const silu = a.map(x => x / (1 + Math.exp(-x)))
        close(silu, d.silu)
        close(u.map((v, i) => v * silu[i]), d.product)
        close(d.product.map(v => v * d.weight), d.weighted)
        close(matvec(d.w2, d.weighted), d.projected)
        close(d.projected, d.output)
        expect(d.output).toEqual(expected[rank])
      }
      expect(l.ffn).toEqual(l.ffn.map((_, i) => total(expected.map(row => row[i]))))
    }
    expect(clips).toBeGreaterThan(0)
  })

  it('leaves all earlier layers unchanged, suppresses only the selected output and recomputes all later layers', () => {
    const model = createDepth()
    const input = { lang: 'en' as const, ids: examples.en[0].ids }
    const baseline = model.run(input)
    for (const index of [0, 14, 19, 20, 24, 39]) {
      const old = baseline.layers[index]
      for (const id of [old.gate.selected[0], old.gate.selected[5], 384]) {
        const mute = { layer: index, expert: id }
        const altered = model.run({ ...input, mute })
        expect(altered.muted).toEqual(mute)
        expect(altered.layers.filter(l => l.muted !== null).map(l => l.id)).toEqual([index])
        expect(altered.layers.slice(0, index).map(inspect)).toEqual(baseline.layers.slice(0, index).map(inspect))
        const l = altered.layers[index]
        expect(l.input).toEqual(old.input)
        expect(l.afterAttention).toEqual(old.afterAttention)
        expect(l.expertInput).toEqual(old.expertInput)
        expect(l.gate).toEqual(old.gate)
        const d = depthExpert(l, id)
        expect(d.muted).toBe(true)
        expect(d.projected).toEqual(depthExpert(old, id).output)
        expect(d.output).toEqual(Array(12).fill(0))
        for (const [j, selected] of l.gate.selected.entries()) {
          expect(l.contributions[j]).toEqual(selected === id ? d.output : old.contributions[j])
        }
        expect(l.shared).toEqual(id === 384 ? d.output : old.shared)
        close(l.ffn, old.ffn.map((x, i) => x - d.projected[i]))
        expect(l.output).not.toEqual(old.output)
        for (let i = index + 1; i < 40; i++) {
          expect(altered.layers[i].input).toBe(altered.layers[i - 1].output)
          expect(altered.layers[i].output).not.toEqual(baseline.layers[i].output)
        }
        expect(altered.logits).not.toEqual(baseline.logits)
        expect(model.run(input).layers).toBe(baseline.layers)
        expect(model.run({ ...input, mute }).layers).toBe(altered.layers)
      }
    }
  })

  it('changes the leading candidate in two reproducible L14 experiments', () => {
    const m = createDepth()
    for (const [scene, expert, beforeId, p, newP] of [
      [0, 156, 43661, 0.36603171485209, 0.38000425176876],
      [1, 384, 14531, 0.34392474776806, 0.53677592194314],
    ] as const) {
      const input = { lang: 'en' as const, ids: examples.en[scene].ids }
      const before = m.run(input)
      const after = m.run({ ...input, mute: { layer: 14, expert } })
      expect(before.choices[0].id).toBe(beforeId)
      expect(before.choices[0].p).toBeCloseTo(p, 10)
      expect(after.choices[0].id).toBe(36234)
      expect(after.choices[0].p).toBeCloseTo(newP, 10)
      expect(after.layers.slice(15).some(l =>
        l.gate.selected.some(id => !before.layers[l.id].gate.selected.includes(id)))).toBe(true)
    }
  })

  it('rejects nonparticipating or out-of-range targets and preserves the original run', () => {
    const engine = createDepth()
    const input = { lang: 'zh' as const, ids: examples.zh[0].ids }
    const r = engine.run(input)
    const missing = r.layers[14].gate.scores.findIndex((_, id) => !r.layers[14].gate.selected.includes(id))
    expect(() => depthExpert(r.layers[14], missing)).toThrow(RangeError)
    for (const [layer, expert] of [[14, missing], [-1, 384], [2.1, 384], [40, 384], [1, 385], [0, -1]]) {
      expect(() => engine.run({ ...input, mute: { layer, expert } })).toThrow(RangeError)
    }
    expect(engine.run(input).layers).toBe(r.layers)
  })
})
