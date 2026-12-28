import { text } from '../../evidence/manifest'
import { activate } from '../../evidence/operations'
import type { Vector } from '../numeric'
import { expertProjection, parameters, project, type Maps } from './parameters'
import { depthSpec as spec, type DepthExpert, type DepthGate, type DepthLayer } from './types'

function route(x: Vector, w: Maps): DepthGate {
  const linear = project(w.route, x)
  const scores = new Array<number>(linear.length)
  const selected: number[] = []
  const bias = w.bias
  // Keep the six best corrected scores. Stable ties prefer the lower ID.
  for (let id = 0; id < linear.length; id++) {
    const score = scores[id] = activate('route', linear[id])
    const rank = score + bias[id]
    const last = selected[selected.length - 1]
    if (selected.length === spec.active && rank <= scores[last] + bias[last]) continue
    let i = selected.length
    while (i > 0 && rank > scores[selected[i - 1]] + bias[selected[i - 1]]) i--
    selected.splice(i, 0, id)
    if (selected.length > spec.active) selected.pop()
  }
  const total = selected.reduce((sum, id) => sum + scores[id], 0)
  const weights = selected.map(id => text.routed_scaling_factor * (scores[id] / (total + 1e-20)))
  return { linear, scores, bias, selected, weights }
}

function compute(
  layer: number, input: Vector, id: number, weight: number, muted: boolean, inspect = false, blocked?:number,
): DepthExpert {
  const w1: number[][] = [], w3: number[][] = [], w2: number[][] = []
  const gate = expertProjection(layer, id, 0, input, inspect ? w1 : undefined)
  const up = expertProjection(layer, id, 1, input, inspect ? w3 : undefined)
  const clampedGate = gate.map(x => Math.min(x, spec.clamp))
  const clampedUp = up.map(x => Math.min(spec.clamp, Math.max(-spec.clamp, x)))
  const silu = clampedGate.map(x => activate('silu', x))
  const effective = blocked===undefined ? silu : silu.map((v,i)=>i===blocked?0:v)
  const product = clampedUp.map((v, i) => v * effective[i])
  const weighted = product.map(x => weight * x)
  const projected = expertProjection(layer, id, 2, weighted, inspect ? w2 : undefined)
  // This is the intervention site. No coefficients, selected IDs or routing
  // weights change here. Later blocks see the changed residual streams.
  const output = muted ? new Array<number>(spec.width).fill(0) : projected
  return { id, weight, shared: id === spec.sharedId, muted, input, w1, w3, w2,
    gate, up, clampedGate, clampedUp, silu, effective, blocked:blocked??null, product, weighted, projected, output }
}

function combine(contributions: readonly Vector[], shared: Vector) {
  const ffn = new Array<number>(spec.width).fill(0)
  for (const v of contributions) {
    for (let i = 0; i < ffn.length; i++) ffn[i] += v[i]
  }
  for (let i = 0; i < ffn.length; i++) ffn[i] += shared[i]
  return ffn
}

/** Replay by removing exactly one already computed contribution. Re-sum the
 * survivors in forward order instead of subtracting from a rounded sum. */
export function silence(l: DepthLayer, id: number, channel?:number) {
  const contributions = l.contributions.slice()
  let shared = l.shared
  const replacement = channel===undefined ? new Array<number>(spec.width).fill(0) :
    compute(l.id,l.expertInput,id,id===spec.sharedId?1:l.gate.weights[l.gate.selected.indexOf(id)],false,false,channel).output
  if (id === spec.sharedId) shared = replacement
  else {
    const j = l.gate.selected.indexOf(id)
    if (j < 0) throw new RangeError('expert not selected at this layer and position')
    contributions[j] = replacement
  }
  return { contributions, shared, ffn: combine(contributions, shared) }
}

export function dispatch(
  layer: number, input: Vector, w: Maps, muted: number | null, channel?:number,
) {
  const gate = route(input, w)
  if (muted !== null && muted !== spec.sharedId && !gate.selected.includes(muted)) {
    throw new RangeError('expert not selected at this layer and position')
  }
  const contributions = gate.selected.map((id, i) =>
    compute(layer, input, id, gate.weights[i], id===muted&&channel===undefined,false,id===muted?channel:undefined).output)
  const shared = compute(layer, input, spec.sharedId, 1, muted===spec.sharedId&&channel===undefined,false,
    muted===spec.sharedId?channel:undefined).output
  return { gate, contributions, shared, ffn: combine(contributions, shared) }
}

/** Regenerate only the requested active expert's three real matrices. */
export function depthExpert(layer: DepthLayer, id: number): DepthExpert {
  const rank = layer.gate.selected.indexOf(id)
  if (rank < 0 && id !== spec.sharedId) throw new RangeError('expert not selected')
  const weight = id === spec.sharedId ? 1 : layer.gate.weights[rank]
  return compute(layer.id, layer.expertInput, id, weight, id === layer.muted, true,
    layer.blocked?.expert===id?layer.blocked.channel:undefined)
}

/** One of all 384 scored candidates. Shared expert 384 bypasses this router. */
export function depthRoute(layer: DepthLayer, id: number) {
  if (!Number.isInteger(id) || id < 0 || id >= spec.experts) throw new RangeError('invalid router row')
  const { linear, scores, bias, selected, weights } = layer.gate
  const place = selected.indexOf(id)
  const row = parameters(layer).route[id]
  const terms = row.map((w, i) => w * layer.expertInput[i])
  return { id, row, terms, linear: linear[id], score: scores[id], bias: bias[id],
    corrected: scores[id] + bias[id], place, weight: place < 0 ? 0 : weights[place] }
}
