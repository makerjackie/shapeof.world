import type { Candidate, Lang, TraceRecord } from '../contract'
import { candidateTokens as vocabulary } from '../evidence/candidates'
import { softmax, unit, type Vector } from './numeric'

export { vocabulary }

/** The six logits stay in vocabulary order. The presentation is sorted after computing p. */
export function candidates(lang: Lang, logits: Vector, temperature = 1): Candidate[] {
  const words = vocabulary[lang]
  if (!logits.length) return []
  if (words.length !== logits.length || !logits.every(Number.isFinite)) throw new RangeError('logits')
  if (!Number.isFinite(temperature) || temperature < 0) throw new RangeError('temperature')
  const p = softmax(logits, temperature)
  return words.map((w, i) => ({ ...w, logit: logits[i], p: p[i] }))
    .sort((a, b) => b.p - a.p || b.logit - a.logit)
}

/** A reproducible categorical draw by inverse CDF. This shares a distribution with the
 * reference sampler, not its GPU variates. Replaying needs the same ordered vocabulary. */
export function draw(choices: readonly Candidate[], seed: number): Candidate {
  if (!choices.length) throw new RangeError('empty candidates')
  let roll = unit(seed)
  let last = choices[0]
  for (const item of choices) {
    if (item.p > 0) last = item
    roll -= item.p
    if (roll < 0) return item
  }
  return last // only a roundoff-sized gap for normalized probabilities
}

export const sampleRoll = unit

/** Append after the forward trace. A manual intervention is explicitly tagged. */
export function sampleTrace(
  input: string, position: number, order: number, choices: readonly Candidate[],
  temperature: number, seed: number, override?: number,
): TraceRecord[] {
  const chosen = choices.find(item => item.id === override)
  const next = chosen ?? draw(choices, seed)
  const data = { input, position, stage: 'sample' as const, source: 'mini' as const,
    layer: null, scope: '6-way miniature output head only' }
  return [
    { ...data, order, operation: 'temperature', values: [temperature], unit: 'T' },
    { ...data, order: order + 1, operation: 'distribution',
      values: choices.flatMap(x => [x.id, x.p]), unit: '(id, p)' },
    { ...data, order: order + 2, operation: chosen ? 'manual' : 'draw',
      values: chosen ? [next.id] : [seed >>> 0, unit(seed), next.id], unit: chosen ? 'id' : '(seed, u, id)' },
  ]
}
