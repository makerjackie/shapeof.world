import { expect, it } from 'vitest'
import { examples } from '../../evidence'
import { sinkhorn } from '../../evidence/operations'
import { createDepth, depthCounts, depthLinear, depthLinearOps, type DepthLayer, type DepthLinearOp } from './index'

function assertClose(a: number, b: number) {
  if (!(Math.abs(a - b) < 1e-11)) throw Error('linear inspector mismatch: ' + a + ' vs ' + b)
}

function verify(l: DepthLayer) {
  let connectionCount = 0
  for (const { op, rows, width } of depthLinearOps(l)) {
    connectionCount += rows * width
    for (let row = 0; row < rows; row++) {
      const a = depthLinear(l, op, row)
      if (a.row !== row || a.op !== op ||
        [a.input, a.weights, a.terms].some(v => v.length !== width)) throw Error('invalid linear shape')
      let total = 0
      for (let i = 0; i < width; i++) {
        if (a.terms[i] !== a.input[i] * a.weights[i]) throw Error('invalid product')
        total += a.terms[i]
      }
      if (total !== a.sum || total * a.scale * a.gain + a.bias !== a.linear) throw Error('invalid sum')
      if (op === 'attnHC' || op === 'expertHC') {
        const state = l[op]
        assertClose(a.linear, state.scores[row])
        const expected = row < 4 ? state.next[row] : row < 8 ? state.post[row - 4] : state.matrix[row - 8]
        if (a.output !== expected) throw Error('wrong mHC column')
        if (a.activation === 'next') assertClose(a.output, 1 / (1 + Math.exp(-a.linear)) + 1e-6)
        else if (a.activation === 'post') assertClose(a.output, 2 / (1 + Math.exp(-a.linear)))
        else if (a.activation === 'sinkhorn') assertClose(a.output, sinkhorn(state.scores.slice(8)).matrix[row - 8])
        else throw Error('missing mHC activation')
      } else if (a.rotation) {
        if (a.activation !== 'rope') throw Error('missing rotation')
        const t = a.rotation
        const other = depthLinear(l, op, t.otherRow)
        assertClose(t.other, other.linear)
        assertClose(t.ownTerm, a.linear * t.cos)
        assertClose(t.otherTerm, (row % 2 ? 1 : -1) * t.sin * t.other)
        assertClose(a.output, t.ownTerm + t.otherTerm)
        if (op === 'indexK' && t.position !== l.attention.source!.start) throw Error('wrong rotation position')
      } else {
        if (a.activation !== 'identity') throw Error('unexpected activation')
        assertClose(a.linear, a.output)
      }
    }
  }
  return connectionCount
}

it('replays each exposed matrix row of all 40 layers including both mHC maps, before and after intervention', () => {
  const engine = createDepth()
  const request = { lang: 'zh' as const, ids: examples.zh[0].ids }
  for (const r of [engine.run(request), engine.run({ ...request, position: 4, mute: { layer: 2, expert: 384 } })]) {
    const counts = depthCounts(r.position)
    for (const l of r.layers) {
      const n = counts.layers[l.id]
      const connections = verify(l)
      // Two sets of 24 mHC biases, one attention sink, optional 24 Engram
      // table values, router and active experts are counted outside these maps.
      expect(connections + 48 + 1 + (l.memory ? 24 : 0) + n.router + n.experts).toBe(n.total)
    }
  }
})

it('offers only applicable matrices, with no premature index key for an incomplete group', () => {
  const m = createDepth()
  const ids = examples.en[0].ids
  const short = m.run({ lang: 'en', ids, position: 6 })
  const full = m.run({ lang: 'en', ids })
  const names = (l: DepthLayer) => depthLinearOps(l).map(it => it.op)
  const common = ['attnHC', 'qA', 'qB', 'kv', 'out', 'expertHC']
  expect(names(full.layers[0])).toEqual(common)
  expect(names(full.layers[1])).toEqual(['engram', ...common])
  expect(names(full.layers[3])).toEqual(common)
  expect(names(full.layers[14])).toEqual(['engram', 'attnHC', 'qA', 'qB', 'kv', 'globalKV',
    'pool', 'indexK', 'indexQ', 'indexWeight', 'out', 'expertHC'])
  expect(names(full.layers[20])).not.toContain('pool')
  expect(names(full.layers[24])).toEqual(['attnHC', 'qA', 'qB', 'kv', 'indexQ', 'indexWeight', 'out', 'expertHC'])
  expect(short.layers[14].attention.source!.normalized).toBeNull()
  expect(short.layers[14].attention.source!.indexKey).toBeNull()
  expect(names(short.layers[14])).not.toContain('indexK')
  expect(depthLinear(full.layers[14], 'indexK', 0).rotation!.position).toBe(6)
  expect(depthLinear(full.layers[14], 'qB', 7).rotation!.position).toBe(7)
  expect(depthLinear(full.layers[14], 'qB', 5).rotation).toBeNull()
  expect(depthLinear(full.layers[14], 'indexQ', 6).rotation!.pair).toBe(0)
})

it('rejects unavailable maps and invalid rows', () => {
  const r = createDepth().run({ lang: 'zh', ids: examples.zh[1].ids })
  for (const [layer, op] of [[1, 'pool'], [3, 'indexQ'], [2, 'indexK'], [20, 'engram'], [24, 'globalKV']] as const) {
    expect(() => depthLinear(r.layers[layer], op, 0)).toThrow(RangeError)
  }
  for (const row of [6, -1, 2.25, NaN]) expect(() => depthLinear(r.layers[0], 'qA', row)).toThrow(RangeError)
  expect(() => depthLinear(r.layers[0], 'unknown' as DepthLinearOp, 0)).toThrow(RangeError)
})
