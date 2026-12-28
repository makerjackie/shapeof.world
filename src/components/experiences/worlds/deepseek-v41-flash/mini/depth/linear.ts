import { rotation } from '../../evidence/operations'
import { rmsScale, type Vector } from '../numeric'
import { parameters, project, type Maps } from './parameters'
import { depthSpec as spec, type DepthLayer, type DepthLinear, type DepthLinearOp, type DepthMatrix } from './types'

const order: readonly DepthLinearOp[] = [
  'engram', 'attnHC', 'qA', 'qB', 'kv', 'globalKV', 'pool', 'indexK', 'indexQ', 'indexWeight', 'out', 'expertHC',
]

function bank(l: DepthLayer, m: Maps, op: DepthLinearOp): DepthMatrix | undefined {
  switch (op) {
    case 'engram': return m.memory ?? undefined
    case 'attnHC': return m.attnHC.w
    case 'qA': return m.qa
    case 'qB': return m.qb
    case 'kv': return m.kv
    case 'globalKV': return m.full?.kv
    case 'pool': return m.full?.pool ?? undefined
    case 'indexK': return l.attention.source?.normalized ? m.full?.key : undefined
    case 'indexQ': return m.index?.q
    case 'indexWeight': return m.index?.weight
    case 'out': return m.out
    case 'expertHC': return m.expertHC.w
  }
}

/** Includes only matrices actually used at this layer and token. The full
 * routing, expert and word rows have dedicated inspectors. */
export function depthLinearOps(l: DepthLayer): { op: DepthLinearOp; rows: number; width: number }[] {
  const m = parameters(l)
  return order.flatMap(op => {
    const w = bank(l, m, op)
    return w ? [{ op, rows: w.length, width: w[0].length }] : []
  })
}

/** Resolve an individual row from its actual inputs. The returned output
 * always comes from the forward record, including the coupled activations. */
export function depthLinear(l: DepthLayer, op: DepthLinearOp, row: number): DepthLinear {
  const m = parameters(l)
  const w = bank(l, m, op)
  if (!w || !Number.isInteger(row) || row < 0 || row >= w.length) {
    throw new RangeError('inactive projection or invalid row')
  }
  const a = l.attention
  const source = a.source
  let input: Vector
  let output: number
  let scale = 1, gain = 1, bias = 0
  let activation: DepthLinear['activation'] = 'identity'
  let beforeRotation: Vector | undefined
  let first = 0, position = l.position
  switch (op) {
    case 'attnHC':
    case 'expertHC': {
      const h = l[op]
      input = h.streams.flat()
      scale = rmsScale(input)
      gain = m[op].gains[row < 4 ? 0 : row < 8 ? 1 : 2]
      bias = m[op].bias[row]
      activation = row < 4 ? 'next' : row < 8 ? 'post' : 'sinkhorn'
      output = row < 4 ? h.next[row] : row < 8 ? h.post[row - 4] : h.matrix[row - 8]
      break
    }
    case 'qA':
      input = l.attnInput
      scale = rmsScale(project(w, input))
      output = a.qRank[row]
      break
    case 'qB':
      input = a.qRank
      beforeRotation = a.qRaw
      first = spec.width - 2 * spec.rotaryPairs.length
      output = a.q[row]
      break
    case 'kv':
      input = l.attnInput
      scale = rmsScale(project(w, input))
      beforeRotation = a.kvRaw
      first = spec.width - 2 * spec.rotaryPairs.length
      output = a.kv[row]
      break
    case 'out':
      input = a.unrotated
      output = a.projection[row]
      break
    case 'engram':
      input = l.memory!.values
      if (row < spec.streams * spec.width) {
        output = l.memory!.keys[Math.floor(row / spec.width)][row % spec.width]
      } else {
        gain = 0.2
        output = l.memory!.value[row % spec.width]
      }
      break
    case 'globalKV':
      input = l.attnInput
      output = source!.raw[row]
      break
    case 'pool':
      input = l.attnInput
      output = source!.poolLogits![row]
      break
    case 'indexK': {
      input = source!.normalized!
      position = source!.start
      const projected = project(w, input)
      scale = rmsScale(projected)
      beforeRotation = projected.map(v => v * scale)
      output = source!.indexKey![row]
      break
    }
    case 'indexQ':
      input = a.qRank
      beforeRotation = project(w, input)
      output = a.selection!.queries[Math.floor(row / spec.indexWidth)][row % spec.indexWidth]
      break
    case 'indexWeight':
      input = l.attnInput
      output = a.selection!.weights[row]
      break
  }
  const weights = w[row].slice()
  const terms = weights.map((value, i) => value * input[i])
  const sum = terms.reduce((s, v) => s + v, 0)
  const linear = sum * scale * gain + bias
  let turn: DepthLinear['rotation'] = null
  if (beforeRotation && row >= first) {
    const pair = spec.rotaryPairs[Math.floor((row - first) / 2) % spec.rotaryPairs.length]
    const { cos, sin } = rotation(l.id, position, pair)
    const otherRow = row % 2 ? row - 1 : row + 1
    const other = beforeRotation[otherRow]
    const ownTerm = linear * cos
    const otherTerm = (row % 2 ? sin : -sin) * other
    turn = { position, pair, otherRow, other, cos, sin, ownTerm, otherTerm }
    activation = 'rope'
  }
  return { op, row, input, weights, terms, sum, scale, gain, bias, linear, activation, rotation: turn, output }
}
