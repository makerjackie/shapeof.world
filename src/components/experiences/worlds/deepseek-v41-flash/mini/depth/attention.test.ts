import { describe, expect, it } from 'vitest'
import { examples } from '../../evidence'
import { rotation } from '../../evidence/operations'
import type { Vector } from '../numeric'
import { createDepth, depthSpec } from './index'
import { parameters } from './parameters'

const total = (v: Vector) => v.reduce((s, x) => s + x, 0)
const dot = (x: Vector, y: Vector) => total(x.map((a, i) => a * y[i]))
const normalize = (x: Vector) => x.map(v => v / Math.sqrt(dot(x, x) / x.length + 1e-20))
const check = (x: Vector, y: Vector) => {
  if (x.length !== y.length || x.some((v, i) => !(Math.abs(v - y[i]) < 1e-10))) throw Error('attention mismatch')
}
const rotary = (v: Vector, id: number, position: number, inverse = false) => {
  const out = v.slice()
  for (const [i, pair] of [0, 16, 31].entries()) {
    const a = v.length - 6 + 2 * i
    const { radians } = rotation(id, position, pair)
    const t = inverse ? -radians : radians
    out[a] = v[a] * Math.cos(t) - v[a + 1] * Math.sin(t)
    out[a + 1] = v[a] * Math.sin(t) + v[a + 1] * Math.cos(t)
  }
  return out
}

describe('depth attention, compression and cache owners', () => {
  it('exposes actual causal local rows, the joint sink, inverse rotation and output projection', () => {
    const ids = examples.en[0].ids, engine = createDepth()
    const runs = ids.map((_, position) => engine.run({ lang: 'en', ids, position }))
    for (const r of runs) {
      for (const l of r.layers) {
        const { id, attnInput: x, attention: a, position } = l
        const w = parameters(l)
        check(a.qRank, normalize(w.qa.map(row => dot(row, x))))
        check(a.qRaw, w.qb.map(row => dot(row, a.qRank)))
        check(a.q, rotary(a.qRaw, id, position))
        check(a.kvRaw, normalize(w.kv.map(row => dot(row, x))))
        check(a.kv, rotary(a.kvRaw, id, position))
        const raw = a.rows.map(row => dot(a.q, row.kv) / Math.sqrt(12))
        const exp = raw.map(Math.exp)
        const denom = total(exp) + Math.exp(w.sink)
        const p = exp.map(x => x / denom)
        check(raw, a.rows.map(row => row.score))
        check(p, a.rows.map(row => row.weight))
        check([a.sink, a.sink + total(p)], [Math.exp(a.sinkScore) / denom, 1])
        check(a.context, x.map((_, i) => total(p.map((v, j) => v * a.rows[j].kv[i]))))
        check(a.unrotated, rotary(a.context, id, position, true))
        check(a.projection, w.out.map(row => dot(row, a.unrotated)))
        if (a.localCount !== position + 1 || a.rows.length !== a.localCount + a.globalCount) {
          throw Error('wrong bank size')
        }
        for (const [i, row] of a.rows.entries()) {
          if (row.position + row.length - 1 > position) throw Error('future token')
          if (i < a.localCount) {
            if (row.global || row.position !== i || row.length !== 1) throw Error('local coordinates')
            check(row.kv, runs[i].layers[id].attention.kv)
          } else if (!row.global || row.length !== a.ratio) throw Error('global coordinates')
        }
      }
    }
  })

  it('uses only complete pairs and pools each coordinate before rotating at the first position', () => {
    const ids = examples.zh[0].ids, engine = createDepth()
    const runs = ids.map((_, position) => engine.run({ lang: 'zh', ids, position }))
    for (const [position, r] of runs.entries()) {
      for (const id of [2, 8, 14, 20]) {
        const a = r.layers[id].attention
        const w = parameters(r.layers[id]).full!
        const n = id === 20 ? 1 : 2
        const groups = Math.floor((position + 1) / n)
        expect(a.pending).toBe((position + 1) % n)
        expect(a.globalCount).toBe(Math.min(groups, 3))
        expect(a.selection!.positions).toEqual(Array.from({ length: groups }, (_, i) => i * n))
        for (const row of a.rows.slice(a.localCount)) {
          const x = runs[row.position].layers[id].attnInput
          const u = w.kv.map(v => dot(v, x))
          let source = normalize(u)
          if (n === 2) {
            const y = runs[row.position + 1].layers[id].attnInput
            const v = w.kv.map(t => dot(t, y))
            const mix = w.pool!.map(g => Math.exp(dot(g, x)) / (Math.exp(dot(g, x)) + Math.exp(dot(g, y))))
            source = normalize(u.map((a, i) => a * mix[i] + (1 - mix[i]) * v[i]))
            check(row.pool!.first, u)
            check(row.pool!.second, v)
            check(row.pool!.firstWeight, mix)
            check(row.pool!.normalized, source)
          } else expect(row.pool).toBeUndefined()
          check(row.kv, rotary(source, id, row.position))
          const key = normalize(w.key.map(t => dot(t, source)))
          check(a.selection!.keys[row.position / n], rotary(key, id, row.position))
        }
      }
    }
  })

  it('reuses the last selection object, reranks in the L20 pool and shares L20 global contents', () => {
    const ids = [...examples.en[0].ids, 36234, 16, 1479]
    const r = createDepth().run({ lang: 'en', ids })
    let changed = false
    for (const l of r.layers) {
      const { selection, rows, localCount } = l.attention
      if (l.kind === 'Local') {
        expect(selection).toBeNull()
        expect(rows).toHaveLength(localCount)
        continue
      }
      const s = selection!
      expect(s.layer).toBe(l.index)
      expect(s).toBe(r.layers[l.index!].attention.selection)
      expect(rows.slice(localCount).map(row => row.position)).toEqual(s.selected)
      for (const row of rows.slice(localCount)) {
        const source = r.layers[l.kv!].attention.rows.find(item => item.global && item.position === row.position)
        if (source) expect(row.kv).toBe(source.kv)
      }
      if (l.kind === 'Reuse') continue
      const w = parameters(l).index!
      check(s.weights, w.weight.map(t => dot(t, l.attnInput)))
      const query = w.q.map(t => dot(t, l.attention.qRank))
      check(s.queries.flat(), [0, 6].flatMap(i => rotary(query.slice(i, i + 6), l.id, l.position)))
      check(s.scores, s.keys.map(key => total(s.queries.map((q, i) =>
        s.weights[i] * Math.max(0, dot(q, key)))) / Math.sqrt(12)))
      const ordered = s.positions.map((pos, i) => ({ pos, score: s.scores[i] }))
        .filter(v => l.kind !== 'Reindex' || s.candidates.includes(v.pos))
        .sort((a, b) => b.score - a.score || a.pos - b.pos)
      expect(s.selected).toEqual(ordered.slice(0, 3).map(x => x.pos).sort((a, b) => a - b))
      if (l.id === 20) {
        const complete = Array.from({ length: 5 }, (_, i) =>
          ({ i, score: Math.max(s.scores[2 * i], s.scores[2 * i + 1]) }))
        const eligible = complete.sort((a, b) => b.score - a.score || a.i - b.i)
          .slice(0, 2).flatMap(x => [2 * x.i, 2 * x.i + 1])
        expect(s.candidates).toEqual([...eligible, 10].sort((a, b) => a - b))
      } else if (l.kind === 'Reindex') {
        const original = r.layers[20].attention.selection!
        expect(s.candidates).toBe(original.candidates)
        expect(s.keys).toEqual(original.keys)
        if (s.selected.join() !== original.selected.join()) changed = true
      }
    }
    expect(changed).toBe(true)
  })

  it('retains the real 128-token local boundary even after 64 additions and beyond', () => {
    const model = createDepth()
    const ids = Array.from({ length: 129 }, (_, i) => examples.zh[0].ids[i % 6])
    for (const t of [69, 126, 127, 128]) {
      const r = model.run({ lang: 'zh', ids, position: t })
      const n = Math.min(128, t + 1)
      for (const l of r.layers) {
        const a = l.attention
        expect(a.localCount).toBe(n)
        expect(a.rows[0].position).toBe(t + 1 - n)
        expect(a.rows[n - 1].position).toBe(t)
        expect(a.globalCount).toBe(l.id < 2 ? 0 : depthSpec.global)
        expect(a.rows.every(row => row.position + row.length <= t + 1)).toBe(true)
      }
    }
  })
})
