import { describe, expect, it } from 'vitest'
import { examples, layers, lookupRows } from '../../evidence'
import { unit, type Vector } from '../numeric'
import { createDepth, type DepthHC, type DepthMatrix } from './index'
import { parameters } from './parameters'

const sum = (xs: Vector) => xs.reduce((a, b) => a + b, 0)
const inner = (x: Vector, y: Vector) => sum(x.map((v, i) => v * y[i]))
const rms = (x: Vector) => Math.sqrt(inner(x, x) / x.length + 1e-20)
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
const collapse = (x: DepthMatrix, a: Vector) => x[0].map((_, i) => sum(x.map((r, j) => r[i] * a[j])))
function close(x: Vector, y: Vector) {
  if (x.length !== y.length || x.some((v, j) => !(Math.abs(v - y[j]) < 1e-11))) throw Error('vector mismatch')
}

function verify(h: DepthHC, branch: Vector, map: ReturnType<typeof parameters>['attnHC']) {
  const x = h.streams.flat()
  close(h.read, collapse(h.streams, h.pre))
  close(h.normalized, h.read.map(v => v / rms(h.read)))
  close([h.scale], [1 / rms(h.read)])
  close(h.scores, map.w.map((row, i) =>
    inner(row, x) / rms(x) * map.gains[i < 4 ? 0 : i < 8 ? 1 : 2] + map.bias[i]))
  close(h.next, h.scores.slice(0, 4).map(v => sigmoid(v) + 1e-6))
  close(h.post, h.scores.slice(4, 8).map(v => 2 * sigmoid(v)))
  // A separate nested-array implementation verifies row/column orientation.
  const matrix = Array.from({ length: 4 }, (_, j) => {
    const exp = h.scores.slice(8 + 4 * j, 12 + 4 * j).map(Math.exp)
    return exp.map(v => v / sum(exp) + 1e-6)
  })
  for (let k = 0; k < 20; k++) {
    if (k) for (const row of matrix) {
      const total = sum(row) + 1e-6
      for (let j = 0; j < 4; j++) row[j] /= total
    }
    for (let j = 0; j < 4; j++) {
      const total = sum(matrix.map(row => row[j])) + 1e-6
      for (const row of matrix) row[j] /= total
    }
  }
  close(h.matrix, matrix.flat())
  for (let j = 0; j < 4; j++) {
    const mixed = collapse(h.streams, matrix.map(row => row[j]))
    close(h.residual[j], mixed)
    close(h.written[j], mixed.map((v, i) => v + branch[i] * h.post[j]))
  }
  close(h.nextRead, collapse(h.written, h.next))
}

describe('four-stream, single-pass residual updates', () => {
  it('reconstructs all 80 sublayers and the delayed read coefficients', () => {
    const r = createDepth().run({ lang: 'en', ids: examples.en[0].ids })
    let read = r.embedding
    let pre: Vector = [1, 0, 0, 0]
    let streams: DepthMatrix = [read, read, read, read]
    for (const [i, l] of r.layers.entries()) {
      const maps = parameters(l)
      expect([l.id, l.kind, l.kv, l.index, l.engram]).toEqual(
        [i, layers[i].kind, layers[i].kv, layers[i].index, layers[i].engram])
      expect(l.input).toBe(read)
      expect(l.attnHC.pre).toEqual(pre)
      const writes = l.memory?.writes
      const afterMemory = writes ? streams.map((row, j) => row.map((x, i) => x + writes[j][i])) : streams
      expect(l.attnHC.streams).toEqual(afterMemory)
      verify(l.attnHC, l.attention.projection, maps.attnHC)
      expect(l.attnInput).toBe(l.attnHC.normalized)
      expect(l.afterAttention).toBe(l.attnHC.nextRead)
      expect(l.expertHC.pre).toBe(l.attnHC.next)
      expect(l.expertHC.streams).toBe(l.attnHC.written)
      expect(l.expertInput).toBe(l.expertHC.normalized)
      verify(l.expertHC, l.ffn, maps.expertHC)
      expect(l.output).toBe(l.expertHC.nextRead)
      pre = l.expertHC.next
      read = l.output
      streams = l.expertHC.written
    }
    close(r.hidden, read.map(v => v / rms(read)))
    expect(r.scale).toBe(1 / rms(read))
  })

  it('uses exact published addresses but generated content in L1 and L14 only', () => {
    const ids = examples.zh[0].ids
    const model = createDepth()
    for (const position of [0, 1, 3, ids.length - 1]) {
      const r = model.run({ lang: 'zh', ids, position })
      expect(r.layers.filter(l => l.memory).map(l => l.id)).toEqual([1, 14])
      for (const id of [1, 14] as const) {
        const l = r.layers[id]
        const memory = l.memory!
        const rows = lookupRows(ids.slice(0, position + 1), id)
        expect(memory.rows).toEqual(rows)
        expect(rows).toHaveLength(24)
        const base = id === 1 ? 100_000_000 : 500_000_000
        const values = rows.map(row => 2 * unit(base + row) - 1)
        expect(memory.values).toEqual(values)
        const all = parameters(l).memory!.map(w => inner(w, values))
        close(memory.keys.flat(), all.slice(0, 48))
        close(memory.value, all.slice(48).map(v => 0.2 * v))
        for (const [j, stream] of r.layers[id - 1].expertHC.written.entries()) {
          const key = memory.keys[j]
          const score = inner(stream, key) / (rms(stream) * rms(key) * Math.sqrt(12))
          const gate = sigmoid((score < 0 ? -1 : 1) * Math.sqrt(Math.max(1e-6, Math.abs(score))))
          close([memory.scores[j], memory.gates[j]], [score, gate])
          close(memory.writes[j], memory.value.map(v => gate * v))
        }
      }
    }
  })
})
