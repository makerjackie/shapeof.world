import type { NetworkOp, NetworkRequest } from './network-types'
import type { Vector } from './numeric'
import { candidates, draw } from './sampling'
import { miniSpec } from './spec'

export type FlowKind = 'state' | 'control' | 'context' | 'score' | 'id'

export interface FlowAttention {
  q: Vector
  k: Vector // Current position, local bank
  v: Vector
  p: Vector // Local window then selected global positions. Keep duplicates.
  positions: Vector
  localCount: number
}

export interface FlowPoint {
  tag: string
  op: NetworkOp
  value: Vector
  expert?: number
  kind: FlowKind
  attention?: FlowAttention
  ranks?: Vector
  active?: readonly boolean[]
}

export interface FlowLink {
  from: number
  to: number
  value: Vector
  kind: FlowKind
}

export interface Panorama {
  points: readonly FlowPoint[]
  links: readonly FlowLink[]
}

/** One slice of a causal execution. Connections carry quantities shared
 * by adjacent operations, never pseudo-weights for compound modules. */
export function panorama(r: NetworkRequest): Panorama {
  const { position, imageCount } = r
  const s = r.run.steps[position]
  if (!s || !Number.isInteger(position) || !Number.isInteger(imageCount) || imageCount < 0 ||
    imageCount > r.run.steps.length || (position < imageCount) !== !s.ngram.length) {
    throw new RangeError('invalid panorama position or image boundary')
  }
  const { input, enc, dec, decoder, parts } = s.flow
  const { scores, bias, selected, weights } = s.gate
  const localCount = Math.min(position + 1, miniSpec.window)
  const local = Array.from({ length: localCount }, (_, i) => position + 1 - localCount + i)
  const attention = ({ q, k, v, p }: typeof enc, global: Vector): FlowAttention =>
    ({ q, k, v, p, localCount, positions: global.length ? [...local, ...global] : local })
  const sorted = candidates(r.lang, s.logits, r.temperature ?? 1)
  const choice = sorted.find(t => t.id === r.manual) ?? draw(sorted, r.seed ?? 19)

  const points: FlowPoint[] = [
    { tag: 'E', op: 'embedding', value: s.embedding, kind: 'state' },
    { tag: 'X', op: 'memory', value: input, kind: 'state' },
    { tag: 'C0', op: 'encAttention', value: enc.context, kind: 'context', attention: attention(enc, []) },
    { tag: 'Enc', op: 'encoder', value: s.encoder, kind: 'state' },
    { tag: 'C1', op: 'decAttention', value: dec.context, kind: 'context', attention: attention(dec, s.globalPositions) },
    { tag: 'Dec', op: 'decoder', value: decoder, kind: 'state' },
    { tag: 'λ', op: 'router', value: weights, kind: 'control',
      ranks: scores.map((score, i) => score + bias[i]), active: scores.map((_, i) => selected.includes(i)) },
    { tag: '#' + selected[0], op: 'expert', value: parts[1], expert: selected[0], kind: 'state' },
    { tag: '#' + selected[1], op: 'expert', value: parts[2], expert: selected[1], kind: 'state' },
    { tag: 'S', op: 'expert', value: parts[0], expert: miniSpec.experts, kind: 'state' },
    { tag: 'Σ→H', op: 'mix', value: s.hidden, kind: 'state' },
    { tag: 'z', op: 'head', value: s.logits, kind: 'score' },
    { tag: 'ID', op: 'sample', value: [choice.id], kind: 'id' },
  ]
  const links: FlowLink[] = []
  const link = (from: number, to: number, value = points[from].value) =>
    links.push({ from, to, value, kind: points[from].kind })
  link(0, 1)
  link(1, 2)
  link(1, 3)
  link(2, 3)
  link(3, 4)
  link(3, 5)
  link(4, 5)
  for (let j = 6; j <= 10; j++) link(5, j)
  link(6, 7, [weights[0]])
  link(6, 8, [weights[1]])
  // Same summation order as the numerical model: residual, shared, rank 1, rank 2.
  link(9, 10)
  link(7, 10)
  link(8, 10)
  link(10, 11)
  link(11, 12)
  return { points, links }
}
