import { expect, it } from 'vitest'
import { examples } from '../../evidence'
import { createDepth, depthCounts, depthExpert, depthSpec, type DepthMatrix } from './index'
import { parameters } from './parameters'

const size = (m: DepthMatrix) => m.reduce((s, row) => s + row.length, 0)

it('audits every active coefficient count against the generated banks and the actual selected rows', () => {
  const model = createDepth()
  for (const position of [4, 5]) {
    const run = model.run({ lang: 'zh', ids: examples.zh[0].ids, position })
    const audit = depthCounts(position)
    const values = run.layers.map(l => {
      const w = parameters(l)
      const mhc = size(w.attnHC.w) + w.attnHC.bias.length + size(w.expertHC.w) + w.expertHC.bias.length
      const attention = size(w.qa) + size(w.qb) + size(w.kv) + size(w.out) + Number(Number.isFinite(w.sink))
      const global = w.full ? size(w.full.kv) + size(w.full.pool ?? []) +
        (l.attention.pending ? 0 : size(w.full.key)) : 0
      const index = w.index ? size(w.index.q) + size(w.index.weight) : 0
      const router = size(w.route) + w.bias.length
      const memory = size(w.memory ?? []) + (l.memory?.values.length ?? 0)
      const picked = [...l.gate.selected, depthSpec.sharedId].map(id => {
        const d = depthExpert(l, id)
        return size(d.w1) + size(d.w2) + size(d.w3)
      })
      const experts = picked.reduce((s, v) => s + v, 0)
      const total = mhc + attention + global + index + router + memory + experts
      expect(audit.layers[l.id]).toEqual({
        id: l.id, mhc, attention, global, index, router, memory, expert: picked[0], experts, total,
      })
      return total
    })
    expect(audit.embedding).toBe(run.embedding.length)
    expect(audit.encoder).toBe(values.slice(0, 20).reduce((s, v) => s + v, 0))
    expect(audit.decoder).toBe(values.slice(20).reduce((s, v) => s + v, 0))
    expect(audit.readout).toBe(size(run.readout))
    expect(audit.fitted).toBe(72)
    expect(audit.fixed + audit.fitted).toBe(audit.total)
    expect(audit.total).toBe(position === 4 ? 436900 : 437116)
  }
  for (const i of [-1, NaN, 0.3, depthSpec.maxTokens]) expect(() => depthCounts(i)).toThrow(RangeError)
})
