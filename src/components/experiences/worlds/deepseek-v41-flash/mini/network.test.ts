import { describe, expect, it } from 'vitest'
import type { Lang } from '../contract'
import { examples } from '../evidence/manifest'
import { candidates, createMini, draw, IMAGE_END, IMAGE_ROW, IMAGE_START, vocabulary } from './index'
import { networkFrame, networkParams, scaleReadout } from './network'
import { networkOps, type NetworkFrame, type NetworkOp, type NetworkRequest } from './network-types'
import { fixed, type Vector } from './numeric'

const epsilon = 1e-10
const total = (a: Vector) => a.reduce((p, q) => p + q, 0)
const gap = (a: Vector, b: Vector) => Math.max(...a.map((x, i) => Math.abs(x - b[i])))
const column = (f: NetworkFrame, id: string) => f.columns.find(c => c.id === id)!
const values = (f: NetworkFrame, id: string) => column(f, id).values
const last = (f: NetworkFrame) => f.columns[f.columns.length - 1].values
const fixture = (lang: Lang = 'zh', scene: 0 | 1 = 0, image: Vector = []): NetworkRequest => {
  const ids = examples[lang][scene].ids
  const run = createMini().run({ lang, ids, image, key: lang + scene })
  return { run, lang, position: run.steps.length - 1, imageCount: image.length, op: 'embedding' }
}
const inspect = (r: NetworkRequest, op: NetworkOp, extra?: Partial<NetworkRequest>) =>
  networkFrame({ ...r, op, ...extra })

function swatches() {
  const image: number[] = [IMAGE_START]
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 20; x++) image.push(Math.sin(x / 7 + y / 11))
    image.push(IMAGE_ROW)
  }
  image.push(IMAGE_END)
  return image
}

/** Audit every signed edge, every nonlinear result and every additive node.
 * In the single two-operand product, drawing both operands does not double it. */
function verify(f: NetworkFrame) {
  const fail = (what: string) => { throw new Error(f.op + ' • ' + what) }
  if (f.source !== 'mini' || f.columns.length < 2 || f.columns.length > 6) fail('shape')
  if (new Set(f.columns.map(c => c.id)).size !== f.columns.length) fail('duplicate column')
  if (!Object.values(f.facts).every(Number.isFinite)) fail('facts')
  if (f.params.available < f.params.fitted + f.params.fixed) fail('parameter count')
  for (const [col, c] of f.columns.entries()) {
    if (c.tag.length > 7 || !c.tag || c.values.length > 13 || !c.values.length) fail('labels or width')
    if (!c.values.every(Number.isFinite)) fail('nonfinite node')
    if ([c.ids, c.labels, c.active].some(a => a && a.length !== c.values.length)) fail('metadata')
    for (const [j, y] of c.values.entries()) {
      const incoming = f.edges.filter(e => e.to === col && e.j === j)
      if (!incoming.length) {
        if (!f.edges.some(e => e.from === col && e.i === j)) fail('isolated node ' + c.id)
        continue
      }
      const terms = incoming.map(e => e.term)
      const additive = c.id !== 'product' || f.op !== 'expert'
      if (!additive && (terms.length !== 2 || terms[0] !== terms[1])) fail('expert operands')
      const computed = additive ? total(terms) : terms[0]
      if (!(Math.abs(y - computed) < epsilon)) fail('sum ' + c.id + '[' + j + ']')
    }
  }
  for (const edge of f.edges) {
    const { from, to, i, j, weight, term, kind } = edge
    if (!(from >= 0 && from < to && to < f.columns.length)) fail('backwards edge')
    const x = f.columns[from].values[i]
    const y = f.columns[to].values[j]
    if (![x, y, term, weight].every(Number.isFinite)) fail('invalid endpoint')
    const expected = kind === 'activation' || kind === 'selector' ? y : x * weight
    if (!(Math.abs(expected - term) < epsilon)) fail('contribution ' + f.columns[to].id)
  }
}

describe('operator graph · live 12-wide model only', () => {
  it('counts fixed tables and projections separately from each fitted language head', () => {
    expect(networkParams).toEqual({
      memory: 2616, projections: 1152, router: 112, experts: 324, imageBasis: 24,
      fixed: 4228, fittedPerLanguage: 78,
    })
    const r = fixture()
    expect(inspect(r, 'embedding').params).toEqual({ fixed: 12, available: 12, fitted: 0 })
    expect(inspect(r, 'memory').params).toEqual({ fixed: 72, available: 2616, fitted: 0 })
    expect(inspect(r, 'router').params).toEqual({ fixed: 104, available: 112, fitted: 0 })
    expect(inspect(r, 'expert').params).toEqual({ fixed: 36, available: 324, fitted: 0 })
    expect(inspect(r, 'mix').params).toEqual({ fixed: 108, available: 324, fitted: 0 })
    expect(inspect(r, 'head').params).toEqual({ fixed: 0, available: 78, fitted: 78 })
    expect(inspect(r, 'sample').params).toEqual({ fixed: 0, available: 0, fitted: 0 })
  })

  it.each(networkOps)('reconstructs every node and signed edge of %s within 1e-10', op => {
    const image = swatches()
    const mixed = fixture('zh', 1, image)
    for (const r of [
      fixture(), fixture('zh', 1), fixture('en'), fixture('en', 1), mixed,
      { ...mixed, position: 0 }, { ...mixed, position: 128 }, { ...mixed, position: image.length },
    ]) verify(inspect(r, op))
  })

  it('preserves the full forward result, including the residual and MoE path', () => {
    for (const lang of ['zh', 'en'] as const) {
      for (const image of [[], swatches()]) {
        const r = fixture(lang, 0, image)
        for (const position of [image.length, r.position]) {
          const at = { ...r, position }
          const s = r.run.steps[position]
          expect(last(inspect(at, 'embedding'))).toEqual(s.embedding)
          const memory = inspect(at, 'memory', { channel: 4 })
          expect(memory.facts.gate).toBe(s.memoryGate)
          expect([memory.facts.row2, memory.facts.row3, memory.facts.row4]).toEqual(s.buckets)
          expect(last(memory)).toEqual(values(inspect(at, 'encQ'), 'input'))
          const encoder = inspect(at, 'encoder')
          expect(last(encoder)).toEqual(s.encoder)
          expect(values(inspect(at, 'decQ'), 'input')).toEqual(s.encoder)
          const decoder = inspect(at, 'decoder')
          const gate = inspect(at, 'router')
          expect(last(decoder)).toEqual(values(gate, 'input'))
          expect(values(gate, 'raw')).toEqual(s.gate.scores)
          expect(values(gate, 'bias')).toEqual(s.gate.bias)
          expect(last(gate)).toEqual(s.gate.weights)
          const mix = inspect(at, 'mix')
          expect(last(mix)).toEqual(s.hidden)
          expect(last(inspect(at, 'head'))).toEqual(s.logits)
          const row = r.run.trace.find(t => t.operation === 'globalKey' && t.position === position)!
          expect(last(inspect(at, 'globalK'))).toEqual(row.values)
        }
      }
    }
  })

  it('keeps all 144 fixed coefficients per projection and rotates only a single pair', () => {
    const r = fixture()
    const projections = ['encQ', 'encK', 'encV', 'decQ', 'decK', 'decV', 'globalK', 'globalV'] as const
    for (const [index, op] of projections.entries()) {
      const f = inspect(r, op)
      expect(f.params).toEqual({ fixed: 144, available: 144, fitted: 0 })
      const edges = f.edges.filter(e => e.kind === 'fixed')
      expect(edges).toHaveLength(144)
      const raw = values(f, 'projection')
      for (let j = 0; j < 12; j++) {
        const weights = edges.filter(e => e.j === j).map(e => e.weight)
        expect(weights).toEqual(fixed(3000 + 20 * index + j, 12, 1 / Math.sqrt(12)))
      }
      if (op.endsWith('V')) expect(last(f)).toEqual(raw)
      else {
        const [a, b] = last(f)
        expect(Math.hypot(a, b)).toBeCloseTo(Math.hypot(raw[0], raw[1]), 12)
        expect(last(f).slice(2)).toEqual(raw.slice(2))
      }
    }
    const zero = inspect(r, 'encK', { keyPosition: 0 })
    expect(zero.edges.filter(e => e.kind === 'scale' && e.weight === 0)).toHaveLength(2)
    expect(last(zero)).toEqual(values(zero, 'projection'))
  })

  it('distinguishes the two selected routes, shared branch and nonlinear product operands', () => {
    const r = fixture()
    const mix = inspect(r, 'mix')
    expect(mix.experts).toEqual([4, 7, 8])
    const names = ['expert1', 'expert2', 'shared']
    for (const [j, id] of mix.experts.entries()) {
      const f = inspect(r, 'expert', { expert: id })
      expect(f.facts.expert).toBe(id)
      expect(f.facts.shared).toBe(+(id === 8))
      expect(last(f)).toEqual(values(mix, names[j]))
      expect(f.edges.filter(e => e.kind === 'fixed')).toHaveLength(36)
      const z = values(f, 'gate')
      const up = values(f, 'up')
      const products = z.map((v, i) => up[i] * v / (1 + Math.exp(-v)))
      expect(gap(values(f, 'product'), products)).toBeLessThan(epsilon)
      expect(f.edges.filter(e => e.to === 1).every(e => e.i === (e.j + 1) % 12)).toBe(true)
    }
    expect(inspect(r, 'expert', { expert: 3 }).facts.expert).toBe(4)
    const gate = inspect(r, 'router')
    expect(gate.edges.filter(e => e.to === 5).map(e => e.from)).toEqual([2, 2])
  })

  it('recovers both KV score banks without reading any future token', () => {
    const input = fixture('en')
    const r = { ...input, position: input.position - 2 }
    const s = r.run.steps[r.position]
    const merged = new Array<number>(r.position + 1).fill(0)
    const attn = inspect(r, 'decAttention')
    for (const [i, keyPosition] of column(attn, 'scores').ids!.entries()) {
      const global = column(attn, 'scores').labels![i].startsWith('G')
      const f = inspect(r, 'decScore', { keyPosition, branch: global ? 'global' : 'local' })
      const k = inspect(r, global ? 'globalK' : 'decK', { keyPosition })
      const q = inspect(r, 'decQ')
      expect(f.facts.keyPosition).toBeLessThanOrEqual(r.position)
      expect(f.facts.fallback).toBe(0)
      expect(f.facts.global).toBe(+global)
      expect(values(f, 'query')).toEqual(last(q))
      expect(f.edges.filter(e => e.to === 1).map(e => e.weight)).toEqual(last(k))
      expect(f.facts.alpha).toBe(values(attn, 'attention')[i])
      merged[keyPosition] += f.facts.alpha
    }
    expect(merged).toEqual(s.attention)
    const fallback = inspect(r, 'encScore', { keyPosition: input.position })
    expect(fallback.facts.fallback).toBe(1)
    expect(fallback.facts.keyPosition).toBeLessThanOrEqual(r.position)
  })

  it('folds long windows by mass and signed V contributions with no hidden truncation', () => {
    const r = fixture('zh', 0, swatches())
    const s = r.run.steps[r.position]
    for (const [op, block] of [['encAttention', 'encoder'], ['decAttention', 'decoder']] as const) {
      const reference = values(inspect(r, block), 'context')
      for (let channel = 0; channel < 12; channel++) {
        const f = inspect(r, op, { channel, keyPosition: r.position - 127 })
        expect(f.facts.localCount).toBe(128)
        expect(f.facts.globalCount).toBe(op === 'decAttention' ? 8 : 0)
        expect(f.facts.folded).toBeGreaterThan(100)
        expect(column(f, 'scores').ids![f.facts.focus]).toBe(r.position - 127)
        expect(total(values(f, 'attention'))).toBeCloseTo(1, 12)
        expect(total(values(f, 'terms'))).toBeCloseTo(reference[channel], 12)
        expect(last(f)[0]).toBe(reference[channel])
        if (op === 'decAttention') {
          expect(f.facts.imageMass).toBeCloseTo(total(s.attention.slice(0, r.imageCount)), 12)
        }
      }
    }
  })

  it('uses actual fitted bias terms and keeps probabilities in vocabulary order until the CDF', () => {
    const r = fixture('en', 1)
    const before = JSON.stringify(r.run)
    const f = inspect(r, 'head')
    expect(f.edges.filter(e => e.kind === 'fitted')).toHaveLength(78)
    expect(f.edges.filter(e => e.i === 12)).toHaveLength(6)
    expect(f.edges.filter(e => e.i === 12).every(e => e.weight === e.term)).toBe(true)
    expect(column(f, 'logits').ids).toEqual(vocabulary.en.map(x => x.id))
    const logits = r.run.steps[r.position].logits
    for (const temperature of [0, 1e-8, 0.4, 1, 2]) {
      const frame = inspect(r, 'sample', { temperature, seed: 42 })
      const list = candidates('en', logits, temperature)
      verify(frame)
      expect(last(frame)[0]).toBe(draw(list, 42).id)
      expect(column(frame, 'cdf').ids).toEqual(list.map(x => x.id))
      expect(column(frame, 'probability').ids).toEqual(vocabulary.en.map(x => x.id))
      expect(values(frame, 'probability')).toEqual(vocabulary.en.map(x => list.find(t => t.id === x.id)!.p))
      expect(frame.facts.left).toBeLessThanOrEqual(frame.facts.roll)
      expect(frame.facts.right).toBeGreaterThan(frame.facts.roll)
    }
    const manual = inspect(r, 'sample', { temperature: 0, manual: 16 })
    expect(manual.facts.manual).toBe(1)
    expect(manual.facts.probability).toBe(0)
    expect(last(manual)).toEqual([16])
    expect(JSON.stringify(r.run)).toBe(before)
  })
})

describe('readout-only intervention', () => {
  it('reverses the leading pair in each original prompt by removing a single supporting term', () => {
    const cases = [
      ['zh', 0, 8, 5275, 4037, 0.14706954175716],
      ['zh', 1, 36, 2086, 8238, 0.06518742338301],
      ['en', 0, 7, 36234, 43661, 0.07443289121689],
      ['en', 1, 36, 14531, 1936, 0.18004004928938],
    ] as const
    for (const [lang, scene, index, winner, alternate, mutedP] of cases) {
      const r = fixture(lang, scene)
      const frame = inspect(r, 'head')
      const original = candidates(lang, last(frame))
      expect(original[0].id).toBe(winner)
      const j = column(frame, 'logits').ids!.indexOf(winner)
      const strongest = frame.edges.filter(e => e.j === j)
        .reduce((best, e) => Math.abs(e.term) > Math.abs(best.term) ? e : best)
      expect(frame.edges[index]).toBe(strongest)
      expect(strongest.term).toBeGreaterThan(0)
      const muted = scaleReadout(frame, index, 0)
      const changed = candidates(lang, last(muted))
      expect(muted.edges[index].weight).toBe(0)
      expect(muted.edges[index].term).toBe(0)
      expect(changed[0].id).toBe(alternate)
      expect(changed.find(t => t.id === winner)!.p).toBeCloseTo(mutedP, 12)
      expect(total(changed.map(t => t.p))).toBeCloseTo(1, 12)
      expect(scaleReadout(frame, index, 1)).toEqual(frame)
    }
  })

  it('can strengthen a candidate by removing a negative term', () => {
    const frame = inspect(fixture('zh', 1), 'head')
    expect(frame.edges[30].term).toBeCloseTo(-1.000543925916, 11)
    const p = candidates('zh', last(scaleReadout(frame, 30, 0)))[0]
    expect(p.id).toBe(2086)
    expect(p.p).toBeCloseTo(0.638873362623, 11)
  })

  it('recalculates only the specified output in original order for all 78 edges, including all biases', () => {
    const r = fixture('en', 0, swatches())
    const original = inspect(r, 'head')
    const saved = JSON.stringify(original)
    const baseline = last(original)
    const x = values(original, 'hidden')
    for (const [index, e] of original.edges.entries()) {
      const gain = index % 3 === 0 ? 2 : index % 3 === 1 ? 0.35 : 0
      const f = scaleReadout(original, index, gain)
      const fresh = last(f)
      expect(f).not.toBe(original)
      expect(f.edges.every((row, k) => k === index || row === original.edges[k])).toBe(true)
      expect(fresh.every((z, j) => j === e.j || z === baseline[j])).toBe(true)
      const sum = original.edges.filter(row => row.j === e.j)
        .reduce((s, row) => s + x[row.i] * (row === e ? gain * row.weight : row.weight), 0)
      expect(fresh[e.j]).toBe(sum)
      expect(fresh[e.j]).toBeCloseTo(baseline[e.j] + (gain - 1) * e.term, 12)
      if (e.i === 12) expect(f.edges[index].weight).toBe(f.edges[index].term)
      expect(last(scaleReadout(original, index, 1))).toEqual(baseline)
    }
    expect(JSON.stringify(original)).toBe(saved)
    expect(inspect(r, 'head')).toEqual(original)
    expect(r.run.steps[r.position].logits).toEqual(baseline)
    expect(inspect(fixture('en', 0, swatches()), 'head')).toEqual(original)
  })

  it('rejects out-of-bounds gains, invalid wire IDs and other operations', () => {
    const r = fixture()
    const f = inspect(r, 'head')
    for (const x of [-0.01, 2.01, NaN, Infinity, -Infinity]) {
      expect(() => scaleReadout(f, 0, x)).toThrow(RangeError)
    }
    for (const i of [-1, 78, 1.5, Infinity, NaN]) {
      expect(() => scaleReadout(f, i, 1)).toThrow(RangeError)
    }
    expect(() => scaleReadout(inspect(r, 'router'), 0, 1)).toThrow(RangeError)
    expect(() => scaleReadout({ ...f, edges: f.edges.slice(1) }, 0, 1)).toThrow(RangeError)
    expect(() => scaleReadout({ ...f, edges: [...f.edges].reverse() }, 0, 1)).toThrow(RangeError)
  })

  it('measures route coefficients separately from weighted branch lengths and selection bias', () => {
    const f = inspect(fixture('zh', 1), 'mix')
    const lengths = [1, 2, 3].map(col =>
      Math.hypot(...f.edges.filter(e => e.from === col && e.to === 4).map(e => e.term)))
    expect([f.facts.sharedNorm, f.facts.firstNorm, f.facts.secondNorm]).toEqual(lengths)
    expect(f.facts.sharedWeight).toBe(1)
    expect(f.facts.firstWeight).toBeGreaterThan(f.facts.secondWeight)
    expect(f.facts.firstNorm).toBeLessThan(f.facts.secondNorm)
    const gate = inspect(fixture('en', 0), 'router')
    expect(gate.experts).toEqual([3, 7, 8])
    expect(values(gate, 'rank')[3]).toBeGreaterThan(values(gate, 'rank')[7])
    expect(last(gate)[0]).toBeLessThan(last(gate)[1])
  })
})
