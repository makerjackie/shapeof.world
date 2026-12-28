import type { Candidate } from '../contract'
import { expertContribution, expertWeights } from './gate'
import { logitsFor } from './head'
import { networkFrame } from './network'
import type { NetworkFrame, NetworkRequest } from './network-types'
import { norm, rmsScale, type Vector } from './numeric'
import { candidates, draw } from './sampling'
import { miniSpec } from './spec'

export interface InterventionSide {
  expert: NetworkFrame
  mix: NetworkFrame
  head: NetworkFrame
  input: Vector
  up: Vector
  gate: Vector
  silu: Vector // after the temporary mask, if any
  product: Vector
  down: Vector // before route weighting
  contribution: Vector // including the original route weight
  sum: Vector
  scale: number
  hidden: Vector
  logits: Vector // original six-token vocabulary order
  choices: readonly Candidate[] // descending probability
  draw: Candidate // same random variate on both sides
}

export interface Intervention {
  expert: number
  coordinate: number // -1 mutes the whole branch, otherwise a zero-based coordinate
  active: boolean // the original expert participated, independent of the temporary mask
  weight: number
  mask: Vector
  seed: number
  temperature: number
  before: InterventionSide
  after: InterventionSide
}

interface Mute {
  id: number
  coordinate: number
  mask: Vector
  branch: number // 0 shared, 1 first routed, 2 second routed
  weight: number
}

function facts(original: NetworkFrame, m: Mute) {
  return { ...original.facts, muted: 1, mutedExpert: m.id, coordinate: m.coordinate, active: 1 }
}

/** Keep all three projection banks intact. The M·SiLU node is an activation:
 * M[i] * SiLU(gate[i]). Both edges into the product still describe one result. */
function maskExpert(f: NetworkFrame, m: Mute) {
  const active = m.mask.map(Boolean)
  const masked = (values: Vector) => values.map((x, i) => active[i] ? x : 0)
  const [, up, gate, silu, product, down] = f.columns
  const z = masked(silu.values)
  const p = masked(product.values)
  const y = masked(down.values)
  const w = expertWeights[m.id]
  // Preserve the forward model's multiply/divide order for every surviving term.
  const contribution = up.values.map((u, i) => active[i] ?
    expertContribution(m.weight, w.down[i], u, gate.values[i]) : 0)
  const columns = [
    f.columns[0], up, gate, { ...silu, tag: 'M·SiLU', values: z, active },
    { ...product, values: p, active }, { ...down, values: y, active },
  ]
  const edges = f.edges.map(e => {
    if (active[e.j]) return e
    if (e.to === 3) return { ...e, term: z[e.j] }
    if (e.to === 4) return { ...e, weight: e.from === 1 ? z[e.j] : up.values[e.j], term: p[e.j] }
    if (e.to === 5) return { ...e, term: y[e.j] }
    return e
  })
  const j = f.facts.channel
  const expert: NetworkFrame = { ...f, columns, edges, facts: {
    ...facts(f, m), mask: m.mask[j], contribution: contribution[j],
  } }
  return { expert, contribution }
}

/** Rebuild the residual sum, starting from the original decoder input.
 * Subtracting the muted term from an already rounded sum can lose precision. */
function remix(f: NetworkFrame, m: Mute, parts: readonly Vector[], down: Vector): NetworkFrame {
  const sum = f.columns[0].values.slice()
  for (const part of parts) part.forEach((value, i) => { sum[i] += value })
  const scale = rmsScale(sum)
  const hidden = norm(sum)
  const branch = m.branch + 1
  const columns = f.columns.map((c, j) => {
    if (j === branch) return { ...c, values: down, active: m.mask.map(Boolean) }
    if (j === 4) return { ...c, values: sum }
    if (j === 5) return { ...c, values: hidden }
    return c
  })
  const edges = f.edges.map(e => {
    if (e.from === branch && e.to === 4) return { ...e, term: parts[m.branch][e.j] }
    if (e.from === 4 && e.to === 5) return { ...e, weight: scale, term: hidden[e.j] }
    return e
  })
  return { ...f, columns, edges, facts: {
    ...facts(f, m), scale, sharedNorm: Math.hypot(...parts[0]),
    firstNorm: Math.hypot(...parts[1]), secondNorm: Math.hypot(...parts[2]),
  } }
}

function readout(f: NetworkFrame, m: Mute, r: NetworkRequest, hidden: Vector): NetworkFrame {
  const x = [...hidden, 1]
  const logits = logitsFor(r.lang, hidden)
  const columns = [{ ...f.columns[0], values: x }, { ...f.columns[1], values: logits }]
  const edges = f.edges.map(e => ({ ...e, term: x[e.i] * e.weight }))
  return { ...f, columns, edges, facts: facts(f, m) }
}

/** Isolated, one-position experiment. No rerouting, redistribution, fitting,
 * manual choice or write to the model, its prefix cache or the supplied frame.
 * The two comparisons always use the same seed and temperature. */
export function muteExpert(request: NetworkRequest, expert: number, coordinate: number): Intervention {
  const { run, lang, position, imageCount, temperature = 1, seed = 19 } = request
  const step = run.steps[position]
  if (!step || !Number.isInteger(position) || !Number.isInteger(imageCount) ||
    imageCount < 0 || imageCount > run.steps.length ||
    (imageCount > 0 && run.steps[imageCount - 1].ngram.length) ||
    (imageCount < run.steps.length && !run.steps[imageCount].ngram.length)) {
    throw new RangeError('invalid position or image boundary')
  }
  if (!Number.isInteger(coordinate) || coordinate < -1 || coordinate >= miniSpec.width) {
    throw new RangeError('expected -1 or an expert coordinate in 0..11')
  }
  if (!Number.isFinite(temperature) || temperature < 0 || !Number.isInteger(seed)) {
    throw new RangeError('invalid temperature or seed')
  }
  const branch = [miniSpec.experts, ...step.gate.selected].indexOf(expert)
  if (branch < 0) throw new RangeError('expert did not participate at this position')
  if ((lang !== 'zh' && lang !== 'en') ||
    logitsFor(lang, step.hidden).some((value, i) => value !== step.logits[i])) {
    throw new RangeError('readout language does not match the run')
  }
  const mask = Array.from({ length: miniSpec.width }, (_, j) => +(coordinate !== -1 && j !== coordinate))
  const weight = branch === 0 ? 1 : step.gate.weights[branch - 1]
  const m = { id: expert, coordinate, mask, weight, branch }
  const r = { ...request, expert, channel: coordinate < 0 ? request.channel : coordinate }
  const base = networkFrame({ ...r, op: 'expert' })
  const mix = networkFrame({ ...r, op: 'mix' })
  // networkFrame's ordinary microscope intentionally shares the cached logits.
  // Detach those and the selected contribution for this standalone experiment.
  const source = networkFrame({ ...r, op: 'head' })
  const head = { ...source, columns: [source.columns[0], { ...source.columns[1], values: step.logits.slice() }] }

  function side(expert: NetworkFrame, mix: NetworkFrame, head: NetworkFrame, contribution: Vector): InterventionSide {
    const [input, up, gate, silu, product, down] = expert.columns
    const logits = head.columns[1].values
    const choices = candidates(lang, logits, temperature)
    return {
      expert, mix, head, contribution,
      input: input.values, up: up.values, gate: gate.values, silu: silu.values,
      product: product.values, down: down.values,
      sum: mix.columns[4].values, scale: mix.facts.scale, hidden: mix.columns[5].values,
      logits, choices, draw: draw(choices, seed >>> 0),
    }
  }

  const parts = step.flow.parts.slice()
  const before = side(base, mix, head, parts[branch].slice())
  const changed = maskExpert(base, m)
  parts[branch] = changed.contribution
  const mixed = remix(mix, m, parts, changed.expert.columns[5].values)
  const projected = readout(head, m, r, mixed.columns[5].values)
  const after = side(changed.expert, mixed, projected, changed.contribution)
  return { expert, coordinate, active: true, weight, mask, temperature, seed: seed >>> 0, before, after }
}
