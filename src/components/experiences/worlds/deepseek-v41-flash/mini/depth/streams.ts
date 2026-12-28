import { lookupRows } from '../../evidence/lookup'
import { text } from '../../evidence/manifest'
import { activate, sinkhorn } from '../../evidence/operations'
import { dot, norm, rmsScale, unit, type Vector } from '../numeric'
import { project, type Maps } from './parameters'
import { depthSpec as spec, type DepthHC, type DepthMatrix, type DepthMemory } from './types'

export type Streams = Pick<DepthHC, 'streams' | 'pre' | 'read'>
const d = spec.width, n = spec.streams

function collapse(streams: DepthMatrix, pre: Vector): Vector {
  const read = new Array<number>(d).fill(0)
  for (let j = 0; j < n; j++) {
    const row = streams[j]
    for (let i = 0; i < d; i++) read[i] += pre[j] * row[i]
  }
  return read
}

export function fork(input: Vector): Streams {
  return { streams: [input, input, input, input], pre: [1, 0, 0, 0], read: input }
}

export function carry(hc: DepthHC): Streams {
  return { streams: hc.written, pre: hc.next, read: hc.nextRead }
}

/** Preserve official n-gram addresses on the verified token subset. The value
 * read at each address is one generated teaching scalar, not a model row. */
export function writeMemory(state: Streams, ids: Vector, layer: 1 | 14, w: DepthMatrix) {
  const rows = lookupRows(ids, layer)
  if (rows.length !== 24) throw new RangeError('missing Engram address for this token')
  const offset = layer === 1 ? 100_000_000 : 500_000_000
  const values = rows.map(row => 2 * unit(offset + row) - 1)
  const all = project(w, values)
  const keys = Array.from({ length: n }, (_, j) => all.slice(d * j, d * (j + 1)))
  const value = all.slice(n * d).map(x => x * 0.2)
  const scores = state.streams.map((s, j) => dot(norm(s), norm(keys[j])) / Math.sqrt(d))
  const gates = scores.map(x => activate('sigmoid', (x < 0 ? -1 : 1) * Math.sqrt(Math.max(1e-6, Math.abs(x)))))
  const writes = gates.map(g => value.map(v => g * v))
  const streams = state.streams.map((s, j) => s.map((x, i) => x + writes[j][i]))
  const memory: DepthMemory = { rows, values, keys, value, scores, gates, writes }
  return { memory, state: { streams, pre: state.pre, read: collapse(streams, state.pre) } }
}

/** Generate the mix once per sublayer. pre was inherited. next is computed
 * now, then applied only to streams that include the new branch output. */
export function prepare(state: Streams, map: Maps['attnHC']) {
  const flat = new Array<number>(n * d)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < d; i++) flat[j * d + i] = state.streams[j][i]
  }
  const common = rmsScale(flat)
  const scores = project(map.w, flat).map((v, i) =>
    v * common * map.gains[i < 4 ? 0 : i < 8 ? 1 : 2] + map.bias[i])
  const next = scores.slice(0, 4).map(x => activate('sigmoid', x) + text.hc_eps)
  const post = scores.slice(4, 8).map(x => 2 * activate('sigmoid', x))
  const { matrix } = sinkhorn(scores.slice(8), spec.sinkhorn)
  const scale = rmsScale(state.read)
  const normalized = state.read.map(x => x * scale)
  return { ...state, scale, normalized, scores, next, post, matrix }
}

type Prepared = Omit<DepthHC, 'residual' | 'written' | 'nextRead'>

export function finish(prepared: Prepared, branch: Vector): DepthHC {
  const { streams, matrix, post, next } = prepared
  const residual = Array.from({ length: n }, () => new Array<number>(d).fill(0))
  for (let i = 0; i < n; i++) {
    const input = streams[i]
    for (let j = 0; j < n; j++) {
      const row = residual[j]
      const gain = matrix[i * n + j]
      for (let k = 0; k < d; k++) row[k] += gain * input[k]
    }
  }
  const written = residual.map((row, j) => row.map((x, i) => x + post[j] * branch[i]))
  return { ...prepared, residual, written, nextRead: collapse(written, next) }
}
