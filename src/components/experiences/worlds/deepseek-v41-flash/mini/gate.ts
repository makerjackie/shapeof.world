import type { Gate } from '../contract'
import { dot, fixed, type Vector } from './numeric'
import { backbone, miniSpec } from './spec'

/** Gate.forward, sqrtsoftplus, normalized top-k branch, temperature 1.
 * Ties have a stable classroom rule (lower ID first), not a GPU ordering guarantee. */
export function routeGate(linear: Vector, bias: Vector, k: number): Gate {
  if (linear.length !== bias.length || k <= 0 || k > linear.length) throw new RangeError('gate shape')
  const scores = linear.map(x => Math.sqrt(Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)))))
  const ranks = scores.map((x, i) => x + bias[i])
  const selected = ranks.map((_, i) => i).sort((a, b) => ranks[b] - ranks[a] || a - b).slice(0, k)
  const total = selected.reduce((sum, i) => sum + scores[i], 0)
  const weights = selected.map(i =>
    backbone.scale * (k > 1 ? scores[i] / (total + 1e-20) : scores[i]))
  return { scores, bias, selected, weights }
}

function router(size: number, offset: number) {
  return Array.from({ length: size }, (_, i) => fixed(offset + i, miniSpec.width, 0.5))
}

const classroom = router(backbone.experts, 1900)
const correction = fixed(2300, backbone.experts, 0.32)

/** A second gate, independent of the mini model's forward pass. It has the released
 * cardinality, using a reproducible 12-wide projection and example correction biases. */
export function workedGate(hidden: Vector, biasScale = 1): Gate {
  const x = hidden.length === miniSpec.width ? hidden : Array.from({ length: miniSpec.width }, (_, i) => hidden[i] ?? 0)
  return routeGate(classroom.map(w => dot(w, x)), correction.map(b => b * biasScale), backbone.active)
}

const small = router(miniSpec.experts, 2310)
const textBias = fixed(2320, miniSpec.experts, 0.12)
const imageBias = fixed(2321, miniSpec.experts, 0.12)

// Each miniature expert is a diagonal gated MLP with one adjacent-channel connection.
// The independent shared expert always contributes and never enters the competition.
const experts = Array.from({ length: miniSpec.experts + 1 }, (_, i) => ({
  up: fixed(2400 + i, miniSpec.width),
  gate: fixed(2410 + i, miniSpec.width),
  down: fixed(2420 + i, miniSpec.width, 0.42),
}))

/** Same operation order in both live execution and inspection. */
export function expertContribution(weight: number, down: number, value: number, g: number) {
  return weight * down * value * g / (1 + Math.exp(-g))
}

function addExpert(out: number[], x: Vector, id: number, weight: number) {
  const e = experts[id]
  const part = new Array<number>(x.length)
  for (let i = 0; i < x.length; i++) {
    const g = x[i] * e.gate[i]
    const value = x[(i + 1) % x.length] * e.up[i]
    part[i] = expertContribution(weight, e.down[i], value, g)
    out[i] += part[i]
  }
  return part
}

export function mix(x: Vector, image: boolean) {
  const gate = routeGate(small.map(w => dot(w, x)), image ? imageBias : textBias, miniSpec.active)
  const out = x.slice()
  const parts = [addExpert(out, x, miniSpec.experts, 1)]
  gate.selected.forEach((id, i) => parts.push(addExpert(out, x, id, gate.weights[i])))
  return { out, gate, parts }
}

// The inspector reads the exact projection and expert rows used by mix().
export { small as miniRouter, experts as expertWeights }
