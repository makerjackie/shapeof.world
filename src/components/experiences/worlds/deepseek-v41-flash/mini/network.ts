import { k0, k1, kg, lexicalRow, q0, q1, rotate, v0, v1, vg, type FeatureStep } from './features'
import { expertContribution, expertWeights, miniRouter } from './gate'
import { fittedHead } from './head'
import { addMemory, memoryTable } from './memory'
import { dot, norm, rmsScale, softmax, type Vector } from './numeric'
import type { NetworkColumn, NetworkEdge, NetworkFrame, NetworkRequest } from './network-types'
import { candidates, draw, sampleRoll, vocabulary } from './sampling'
import { backbone, miniSpec } from './spec'

const d = miniSpec.width
const scale = 1 / Math.sqrt(d)
const projection = { encQ: q0, encK: k0, encV: v0, decQ: q1, decK: k1, decV: v1, globalK: kg, globalV: vg }
const operators = Object.values(projection)
const stored = {
  memory: memoryTable.length * 2 * d,
  projections: operators.length * d * d,
  router: miniRouter.length * (d + 2), // matrix plus a bias bank per modality
  experts: expertWeights.length * 3 * d,
  imageBasis: 2 * d,
}

/** No full token embedding table is allocated. The independent 384-way
 * demonstration is outside this model. Each language fits its own head on use. */
export const networkParams = {
  ...stored,
  fixed: Object.values(stored).reduce((a, b) => a + b, 0),
  fittedPerLanguage: miniSpec.outputs * (d + 1),
} as const

type Kind = NetworkEdge['kind']
type Extra = Pick<NetworkColumn, 'ids' | 'labels' | 'active'>

/** One local graph. Node values and connection terms are signed and unrounded.
 * We intentionally attach no scene or UI state to the cached forward pass. */
class Graph {
  columns: NetworkColumn[] = []
  edges: NetworkEdge[] = []
  facts: Record<string, number> = {}
  params = { fixed: 0, fitted: 0, available: 0 }

  col(id: string, tag: string, values: Vector, unit: NetworkColumn['unit'] = 'value', extra?: Extra) {
    return this.columns.push({ id, tag, values, unit, ...extra }) - 1
  }

  edge(from: number, to: number, i: number, j: number, kind: Kind, weight = 1, term?: number) {
    this.edges.push({ from, to, i, j, kind, weight, term: term ?? this.columns[from].values[i] * weight })
  }

  diagonal(from: number, to: number, kind: Kind = 'residual', weight = 1) {
    this.columns[from].values.forEach((_, i) => this.edge(from, to, i, i, kind, weight,
      kind === 'activation' ? this.columns[to].values[i] : undefined))
  }

  dense(from: number, to: number, w: readonly Vector[], kind: 'fixed' | 'fitted' = 'fixed') {
    w.forEach((row, j) => row.forEach((weight, i) => this.edge(from, to, i, j, kind, weight)))
  }

  bank(fixed: number, available = fixed, fitted = 0) {
    this.params = { fixed, available, fitted }
  }

  finish(request: NetworkRequest): NetworkFrame {
    const { position, op } = request
    const layer = op === 'embedding' || op === 'head' || op === 'sample' ? null :
      op === 'memory' || op.startsWith('enc') ? 0 : 1
    return {
      op, position, layer, source: 'mini',
      experts: [...request.run.steps[position].gate.selected, miniSpec.experts],
      columns: this.columns, edges: this.edges, facts: this.facts, params: this.params,
    }
  }
}

function channelOf(r: NetworkRequest) {
  const c = r.channel ?? 0
  return Number.isInteger(c) && c >= 0 && c < d ? c : 0
}

function memoryInput(step: FeatureStep) {
  return norm(addMemory(step.embedding, step.ngram).h)
}

function entry(g: Graph, r: NetworkRequest, step: FeatureStep) {
  if (r.position < r.imageCount) {
    // A retained image position exposes the computed embedding only. No private
    // image feature needs to be exported to this independent view.
    const a = g.col('slot', 'slot', [r.position], 'id')
    const b = g.col('embedding', 'E', step.embedding)
    step.embedding.forEach((v, j) => g.edge(a, b, 0, j, 'selector', 1, v))
    g.facts = { image: 1 }
    return
  }
  const token = step.ngram[step.ngram.length - 1]
  const row = lexicalRow(token)
  const a = g.col('token', 'ID', [token], 'id')
  const b = g.col('row', 'row', row, 'parameter')
  const c = g.col('embedding', 'E', step.embedding)
  row.forEach((x, j) => g.edge(a, b, 0, j, 'selector', 1, x))
  g.diagonal(b, c, 'scale', rmsScale(row))
  g.facts = { token, scale: rmsScale(row), image: 0 }
  g.bank(d)
}

function project(g: Graph, r: NetworkRequest, op: keyof typeof projection) {
  const m = projection[op]
  const key = r.keyPosition ?? r.position
  const pos = op.endsWith('Q') || !Number.isInteger(key) || key < 0 || key > r.position ? r.position : key
  const s = r.run.steps[pos]
  const encoder = op.startsWith('enc')
  const x = encoder ? memoryInput(s) : s.encoder
  const raw = m(x)
  const letter = op.slice(-1)
  const a = g.col('input', encoder ? 'X' : 'Enc', x)
  const b = g.col('projection', letter === 'V' ? letter : 'W' + letter, raw)
  g.dense(a, b, m.rows)
  g.bank(d * d)
  g.facts = { keyPosition: pos, rotated: 0 }
  if (letter === 'V') return
  const c = g.col('rotated', letter, rotate(raw.slice(), pos))
  const cos = Math.cos(pos), sin = Math.sin(pos)
  g.edge(b, c, 0, 0, 'scale', cos)
  g.edge(b, c, 1, 0, 'scale', -sin)
  g.edge(b, c, 0, 1, 'scale', sin)
  g.edge(b, c, 1, 1, 'scale', cos)
  for (let i = 2; i < d; i++) g.edge(b, c, i, i, 'residual')
  Object.assign(g.facts, { angle: pos, cos, sin, rotated: 1 })
}

function words(r: NetworkRequest) {
  const items = vocabulary[r.lang]
  return { ids: items.map(t => t.id), labels: items.map(t => t.text.replace(/^ /, '▁')) }
}

function output(g: Graph, r: NetworkRequest, step: FeatureStep) {
  const w = fittedHead(r.lang)
  const labels = [...step.hidden.map((_, i) => 'H' + (i + 1)), 'b']
  const x = g.col('hidden', 'H + 1', [...step.hidden, 1], 'value', { labels })
  const logits = g.col('logits', 'logit', step.logits, 'logit', words(r))
  g.dense(x, logits, w, 'fitted')
  g.bank(0, networkParams.fittedPerLanguage, networkParams.fittedPerLanguage)
  g.facts = { biasIndex: d, candidates: step.logits.length }
}


function memory(g: Graph, r: NetworkRequest, s: FeatureStep) {
  const e = g.col('embedding', 'E', s.embedding)
  if (!s.buckets.length) {
    const x = g.col('input', 'X', norm(s.embedding))
    g.diagonal(e, x, 'scale', rmsScale(s.embedding))
    g.bank(0, networkParams.memory)
    g.facts = { image: 1, gate: 0, scale: rmsScale(s.embedding) }
    return
  }
  const rows = s.buckets.map(i => memoryTable[i])
  const key = rows[0].key.map((v, i) => v + rows[1].key[i] + rows[2].key[i])
  const val = rows[0].value.map((v, i) => v + rows[1].value[i] + rows[2].value[i])
  const k = norm(key)
  const score = dot(norm(s.embedding), k) / Math.sqrt(d)
  const signed = (score < 0 ? -1 : 1) * Math.sqrt(Math.max(1e-6, Math.abs(score)))
  const write = val.map(v => s.memoryGate * v)
  const h = s.embedding.map((v, i) => v + write[i])
  const a = g.col('match', 'match', [score], 'score')
  const b = g.col('gate', 'σ', [s.memoryGate], 'weight')
  const c = g.col('write', 'g·V', write)
  const sum = g.col('sum', 'Σ', h)
  const x = g.col('input', 'X', norm(h))
  const eScale = rmsScale(s.embedding)
  k.forEach((v, i) => g.edge(e, a, i, 0, 'scale', v * eScale * scale))
  g.edge(a, b, 0, 0, 'activation', 1, s.memoryGate)
  val.forEach((v, i) => g.edge(b, c, 0, i, 'product', v))
  g.diagonal(e, sum)
  g.diagonal(c, sum)
  g.diagonal(sum, x, 'scale', rmsScale(h))
  const j = channelOf(r)
  g.bank(rows.length * 2 * d, networkParams.memory)
  g.facts = {
    image: 0, score, signed, gate: s.memoryGate, scale: rmsScale(h), channel: j,
    row2: s.buckets[0], row3: s.buckets[1], row4: s.buckets[2],
    k2: rows[0].key[j], k3: rows[1].key[j], k4: rows[2].key[j],
    v2: rows[0].value[j], v3: rows[1].value[j], v4: rows[2].value[j],
    keyScale: rmsScale(key), embeddingScale: eScale, value: val[j],
  }
}

function sample(g: Graph, r: NetworkRequest, s: FeatureStep) {
  const temperature = r.temperature ?? 1
  const seed = (r.seed ?? 19) >>> 0
  const sorted = candidates(r.lang, s.logits, temperature)
  const manual = sorted.find(t => t.id === r.manual)
  const choice = manual ?? draw(sorted, seed)
  const rank = sorted.indexOf(choice)
  const lexicon = words(r)
  const ids = sorted.map(t => t.id)
  const labels = sorted.map(t => t.text.replace(/^ /, '▁'))
  const order = ids.map(id => lexicon.ids.indexOf(id))
  const probabilities = lexicon.ids.map(id => sorted[ids.indexOf(id)].p)
  const max = Math.max(...s.logits)
  const logits = g.col('logits', 'logit', s.logits, 'logit', lexicon)
  let p: number
  if (temperature === 0) {
    p = g.col('probability', 'argmax', probabilities, 'probability', lexicon)
    g.diagonal(logits, p, 'activation')
  } else {
    const t = Math.max(temperature, 1e-5)
    const shifted = s.logits.map(z => (z - max) / t)
    const exp = shifted.map(Math.exp)
    const total = exp.reduce((a, b) => a + b, 0)
    const a = g.col('shifted', 'Δ/T', shifted, 'logit', lexicon)
    const b = g.col('exp', 'exp', exp, 'score', lexicon)
    p = g.col('probability', 'P', probabilities, 'probability', lexicon)
    g.diagonal(logits, a, 'activation')
    g.diagonal(a, b, 'activation')
    g.diagonal(b, p, 'scale', 1 / total)
    Object.assign(g.facts, { effectiveT: t, sumExp: total })
  }
  let cumulative = 0
  const intervals = sorted.map(t => (cumulative += t.p))
  const cdf = g.col('cdf', 'CDF', intervals, 'probability', { ids, labels, active: ids.map(id => id === choice.id) })
  order.forEach((_, j) => {
    for (let i = 0; i <= j; i++) g.edge(p, cdf, order[i], j, 'residual')
  })
  const chosen = g.col('choice', 'ID', [choice.id], 'id', { ids: [choice.id], labels: [labels[rank]] })
  if (manual) g.edge(p, chosen, order[rank], 0, 'selector', 1, manual.id)
  else g.edge(cdf, chosen, rank, 0, 'selector', 1, choice.id)
  Object.assign(g.facts, {
    temperature, max, manual: +!!manual, greedy: +(temperature === 0), id: choice.id,
    rank, probability: choice.p, left: intervals[rank - 1] ?? 0, right: intervals[rank],
  })
  if (!manual) Object.assign(g.facts, { seed, roll: sampleRoll(seed) })
}

interface ReadRow {
  position: number
  global: boolean
  key: Vector
  value: Vector
  dot: number
  prior: number
  adjust: number
  score: number
  p: number
}

interface Read {
  input: Vector
  query: Vector
  rows: ReadRow[]
  out: Vector
  focus: ReadRow
  maxScore: number
  sumExp: number
}

/** Recover just the queried row, using the actual projection matrices, the
 * cached encoder states and the already selected global positions. No image
 * decode, no extra model forward, no N-by-N attention matrix. */
function read(r: NetworkRequest, decoder: boolean): Read {
  const { run, position, imageCount } = r
  const step = run.steps[position]
  const input = decoder ? step.encoder : memoryInput(step)
  const query = rotate((decoder ? q1 : q0)(input), position)
  const start = Math.max(0, position + 1 - miniSpec.window)
  const globals = decoder ? step.globalPositions : []
  const localPrior = position < imageCount ? 0 : Math.log(2 * Math.max(1, imageCount - start))
  const globalPrior = Math.log(2 * Math.max(1, imageCount))
  const adjust = globalPrior - Math.log(2 * Math.max(1, globals.filter(j => j < imageCount).length))
  const rows: ReadRow[] = []
  function add(j: number, global: boolean) {
    const s = run.steps[j]
    const x = decoder ? s.encoder : memoryInput(s)
    const key = rotate((global ? kg : decoder ? k1 : k0)(x), j)
    const value = (global ? vg : decoder ? v1 : v0)(x)
    const prior = j < imageCount ? global ? globalPrior : localPrior : 0
    const correction = global && j < imageCount ? adjust : 0
    const product = dot(query, key)
    rows.push({ position: j, global, key, value, dot: product, prior, adjust: correction,
      score: product * scale - prior + correction, p: 0 })
  }
  for (let j = start; j <= position; j++) add(j, false)
  for (const j of globals) add(j, true)
  const scores = rows.map(row => row.score)
  const p = softmax(scores)
  const out = new Array<number>(d).fill(0)
  rows.forEach((row, i) => {
    row.p = p[i]
    for (let c = 0; c < d; c++) out[c] += row.p * row.value[c]
  })
  const global = r.branch === 'global' && globals.length > 0
  const bank = rows.filter(row => row.global === global)
  const focus = bank.find(row => row.position === r.keyPosition) ??
    bank.reduce((best, row) => row.p > best.p ? row : best)
  const maxScore = Math.max(...scores)
  const sumExp = scores.reduce((sum, value) => sum + Math.exp(value - maxScore), 0)
  return { input, query, rows, out, focus, maxScore, sumExp }
}

function score(g: Graph, r: NetworkRequest, data: Read) {
  const { query, focus: f, rows, maxScore, sumExp } = data
  const q = g.col('query', 'Q', query)
  const terms = g.col('products', 'q×k', query.map((v, i) => v * f.key[i]))
  const total = g.col('dot', 'q·k', [f.dot], 'score')
  const prior = g.col('prior', 'Δ', [f.adjust - f.prior], 'score')
  const s = g.col('score', 'score', [f.score], 'score')
  const weight = g.col('attention', 'α', [f.p], 'probability')
  f.key.forEach((k, i) => {
    g.edge(q, terms, i, i, 'product', k)
    g.edge(terms, total, i, 0, 'residual')
  })
  g.edge(total, s, 0, 0, 'scale', scale)
  g.edge(prior, s, 0, 0, 'residual')
  g.edge(s, weight, 0, 0, 'activation', 1, f.p)
  g.facts = {
    keyPosition: f.position, global: +f.global, count: rows.length, dot: f.dot, scale,
    prior: f.prior, adjust: f.adjust, indexScore: f.dot * scale - f.prior, score: f.score,
    maxScore, sumExp, alpha: f.p,
    fallback: +((r.keyPosition != null && r.keyPosition !== f.position) ||
      (r.op === 'decScore' && r.branch === 'global' && !f.global)),
  }
}

/** Preserve the queried key and prefer visible text. Group excess local and
 * global rows separately. A folded score is logsumexp, the corresponding
 * value is a probability-weighted mean, and each group's term is the exact
 * signed sum of its member contributions. No attention mass is discarded. */
function groupedRows(data: Read, imageCount: number) {
  const { rows, focus } = data
  if (rows.length <= 13) return rows.map(row => [row])
  const preferred = rows.slice().sort((a, b) =>
    +(b === focus) - +(a === focus) || +(b.position >= imageCount) - +(a.position >= imageCount) || b.p - a.p)
  const keep = new Set(preferred.slice(0, 11))
  const groups = rows.filter(row => keep.has(row)).map(row => [row])
  for (const global of [false, true]) {
    const tail = rows.filter(row => row.global === global && !keep.has(row))
    if (tail.length) groups.push(tail)
  }
  return groups
}

function aggregate(g: Graph, r: NetworkRequest, data: Read) {
  const channel = channelOf(r)
  const { rows, focus, out, maxScore, sumExp } = data
  const groups = groupedRows(data, r.imageCount)
  const labels = groups.map(items => (items[0].global ? 'G' : 'L') +
    (items.length === 1 ? String(items[0].position + 1) : 'Σ' + items.length))
  const ids = groups.map(items => items.length === 1 ? items[0].position : items[0].global ? -2 : -1)
  const scores = groups.map(items => {
    const peak = Math.max(...items.map(row => row.score))
    return peak + Math.log(items.reduce((s, row) => s + Math.exp(row.score - peak), 0))
  })
  const p = groups.map(items => items.reduce((s, row) => s + row.p, 0))
  const terms = groups.map(items => items.reduce((s, row) => s + row.p * row.value[channel], 0))
  const a = g.col('scores', 'score', scores, 'score', { labels, ids })
  const b = g.col('attention', 'α', p, 'probability', { labels, ids })
  const c = g.col('terms', 'α·V', terms, 'value', { labels, ids })
  const y = g.col('context', 'Σ', [out[channel]], 'value', { labels: ['Σ' + (channel + 1)] })
  g.diagonal(a, b, 'activation')
  groups.forEach((items, i) => {
    const v = items.length === 1 ? items[0].value[channel] : p[i] ? terms[i] / p[i] : 0
    g.edge(b, c, i, i, 'product', v, terms[i])
    g.edge(c, y, i, 0, 'residual')
  })
  const globalCount = rows.filter(row => row.global).length
  const mass = (include: (row: ReadRow) => boolean) =>
    rows.reduce((s, row) => s + (include(row) ? row.p : 0), 0)
  g.facts = {
    channel, localCount: rows.length - globalCount, globalCount, count: rows.length,
    localMass: mass(row => !row.global), globalMass: mass(row => row.global),
    imageMass: mass(row => row.position < r.imageCount), maxScore, sumExp,
    folded: groups.reduce((n, items) => n + (items.length > 1 ? items.length : 0), 0),
    focus: groups.findIndex(items => items.includes(focus)), keyPosition: focus.position,
    global: +focus.global, alpha: focus.p, context: out[channel],
  }
}

function residual(g: Graph, data: Read, decoder: boolean) {
  const { input, out } = data
  const raw = input.map((v, i) => v + out[i])
  const x = g.col('input', decoder ? 'Enc' : 'X', input)
  const z = g.col('context', 'Attn', out)
  const a = g.col('sum', 'Σ', raw)
  const y = g.col('normalized', decoder ? 'Dec' : 'Enc', norm(raw))
  g.diagonal(x, a)
  g.diagonal(z, a)
  g.diagonal(a, y, 'scale', rmsScale(raw))
  g.facts = { scale: rmsScale(raw), meanSquare: dot(raw, raw) / d }
}

function router(g: Graph, x: Vector, step: FeatureStep) {
  const { scores, bias, selected, weights } = step.gate
  const linear = miniRouter.map(row => dot(row, x))
  const ranks = scores.map((s, i) => s + bias[i])
  const total = selected.reduce((sum, id) => sum + scores[id], 0)
  const factor = backbone.scale / (total + 1e-20)
  const ids = scores.map((_, i) => i)
  const labels = ids.map(i => '#' + i)
  const active = ids.map(i => selected.includes(i))
  const a = g.col('input', 'Dec', x)
  const b = g.col('linear', 'W·x', linear, 'score', { ids, labels })
  const c = g.col('raw', 's', scores, 'score', { ids, labels })
  const e = g.col('bias', 'b', bias, 'parameter', { ids, labels })
  const f = g.col('rank', 's+b', ranks, 'score', { ids, labels, active })
  const w = g.col('weights', 'λ', weights, 'weight', { ids: selected, labels: selected.map(i => labels[i]) })
  g.dense(a, b, miniRouter)
  g.diagonal(b, c, 'activation')
  g.diagonal(c, f)
  g.diagonal(e, f)
  // Deliberately no edge from rank to weight. Bias controls membership only.
  selected.forEach((i, j) => g.edge(c, w, i, j, 'scale', factor, weights[j]))
  g.bank(miniRouter.length * (d + 1), networkParams.router)
  g.facts = { total, scale: backbone.scale, factor, first: selected[0], second: selected[1] }
}

function expertRows(x: Vector, id: number, weight: number) {
  const w = expertWeights[id]
  const up = x.map((_, i) => x[(i + 1) % d] * w.up[i])
  const gate = x.map((v, i) => v * w.gate[i])
  const silu = gate.map(v => v / (1 + Math.exp(-v)))
  const product = up.map((v, i) => v * silu[i])
  const down = up.map((v, i) => expertContribution(1, w.down[i], v, gate[i]))
  const contribution = up.map((v, i) => expertContribution(weight, w.down[i], v, gate[i]))
  return { w, up, gate, silu, product, down, contribution }
}

function expert(g: Graph, r: NetworkRequest, x: Vector, step: FeatureStep) {
  const { selected, weights } = step.gate
  const shared = r.expert === miniSpec.experts
  const id = shared ? miniSpec.experts :
    r.expert != null && selected.includes(r.expert) ? r.expert : selected[0]
  const weight = shared ? 1 : weights[selected.indexOf(id)]
  const { w, up, gate, silu, product, down, contribution } = expertRows(x, id, weight)
  const a = g.col('input', 'Dec', x)
  const b = g.col('up', 'Up', up)
  const c = g.col('gate', 'Gate', gate)
  const s = g.col('silu', 'SiLU', silu)
  const z = g.col('product', '×', product)
  const y = g.col('down', 'Down', down)
  x.forEach((_, i) => {
    g.edge(a, b, (i + 1) % d, i, 'fixed', w.up[i])
    g.edge(a, c, i, i, 'fixed', w.gate[i])
    g.edge(c, s, i, i, 'activation', 1, silu[i])
    // These are the two operands of ONE product. Do not add the two edges.
    g.edge(b, z, i, i, 'product', silu[i])
    g.edge(s, z, i, i, 'product', up[i])
    g.edge(z, y, i, i, 'fixed', w.down[i], down[i])
  })
  const j = channelOf(r)
  g.bank(3 * d, networkParams.experts)
  g.facts = { expert: id, shared: +shared, weight, channel: j, contribution: contribution[j] }
}

function mix(g: Graph, x: Vector, step: FeatureStep) {
  const { selected, weights } = step.gate
  const a = g.col('input', 'Dec', x)
  const sum = x.slice()
  const rows = [miniSpec.experts, ...selected].map((id, index) => {
    const weight = index ? weights[index - 1] : 1
    const { down, contribution } = expertRows(x, id, weight)
    const col = g.col(index ? 'expert' + index : 'shared', index ? '#' + id : 'S', down)
    contribution.forEach((v, i) => { sum[i] += v })
    return { col, contribution, weight }
  })
  const y = g.col('sum', 'Σ', sum)
  const h = g.col('hidden', 'H', norm(sum))
  g.diagonal(a, y)
  for (const row of rows) {
    row.contribution.forEach((v, i) => g.edge(row.col, y, i, i, 'scale', row.weight, v))
  }
  g.diagonal(y, h, 'scale', rmsScale(sum))
  g.bank(rows.length * 3 * d, networkParams.experts)
  g.facts = { scale: rmsScale(sum), first: selected[0], second: selected[1],
    firstWeight: weights[0], secondWeight: weights[1], sharedWeight: 1,
    sharedNorm: Math.hypot(...rows[0].contribution),
    firstNorm: Math.hypot(...rows[1].contribution),
    secondNorm: Math.hypot(...rows[2].contribution),
  }
}

/** Build only the requested operation. No global cache or tracing in the render loop. */
export function networkFrame(r: NetworkRequest): NetworkFrame {
  const step = r.run.steps[r.position]
  if (!step || !Number.isInteger(r.imageCount) || r.imageCount < 0 || r.imageCount > r.run.steps.length) {
    throw new RangeError('invalid network position or image boundary')
  }
  const g = new Graph()
  if (r.op === 'embedding') entry(g, r, step)
  else if (r.op === 'memory') memory(g, r, step)
  else if (r.op === 'sample') sample(g, r, step)
  else if (r.op === 'head') output(g, r, step)
  else if (Object.hasOwn(projection, r.op)) project(g, r, r.op as keyof typeof projection)
  else if (r.op === 'encScore' || r.op === 'decScore') score(g, r, read(r, r.op === 'decScore'))
  else if (r.op === 'encAttention' || r.op === 'decAttention') aggregate(g, r, read(r, r.op === 'decAttention'))
  else if (r.op === 'encoder' || r.op === 'decoder') {
    const decoder = r.op === 'decoder'
    residual(g, read(r, decoder), decoder)
  } else {
    const { input, out } = read(r, true)
    const x = norm(input.map((v, i) => v + out[i]))
    if (r.op === 'router') router(g, x, step)
    else if (r.op === 'expert') expert(g, r, x, step)
    else if (r.op === 'mix') mix(g, x, step)
    else throw new RangeError('unsupported network operation')
  }
  return g.finish(r)
}

/** A reversible, readout-only experiment. Always pass the original head frame
 * and the locked wire index. Recompute just the selected vocabulary row in
 * the same order as logitsFor(). Never write to the fitted head or the run. */
export function scaleReadout(net: NetworkFrame, edgeIndex: number, gain: number): NetworkFrame {
  if (net.op !== 'head' || !Number.isInteger(edgeIndex) || !Number.isFinite(gain) || gain < 0 || gain > 2) {
    throw new RangeError('expected a head frame, a valid edge index and a gain in [0, 2]')
  }
  const selected = net.edges[edgeIndex]
  const input = net.columns[0]
  const output = net.columns[1]
  const stride = d + 1
  if (!selected || input?.id !== 'hidden' || output?.id !== 'logits' ||
      input.values.length !== stride || output.values.length !== miniSpec.outputs ||
      net.edges.length !== stride * miniSpec.outputs || selected.j !== Math.floor(edgeIndex / stride)) {
    throw new RangeError('invalid readout edge')
  }
  const edges = net.edges.slice()
  const logits = output.values.slice()
  const j = selected.j
  let sum = 0
  for (let i = 0; i < stride; i++) {
    const k = j * stride + i
    const e = edges[k]
    if (e?.kind !== 'fitted' || e.from !== 0 || e.to !== 1 || e.i !== i || e.j !== j) {
      throw new RangeError('invalid readout row')
    }
    if (k === edgeIndex) {
      const weight = gain === 0 ? 0 : e.weight * gain
      const term = gain === 0 ? 0 : input.values[i] * weight
      edges[k] = { ...e, weight, term }
    }
    sum += edges[k].term
  }
  logits[j] = sum
  return { ...net, edges, columns: [input, { ...output, values: logits }] }
}
