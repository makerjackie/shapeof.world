import { describe, expect, it } from 'vitest'
import type { Lang } from '../contract'
import { examples } from '../evidence/manifest'
import { fittedHead } from './head'
import { createMini, draw, IMAGE_END, IMAGE_ROW, IMAGE_START } from './index'
import { muteExpert, type InterventionSide } from './intervention'
import { networkFrame } from './network'
import type { NetworkFrame, NetworkRequest } from './network-types'
import { fixed, type Vector } from './numeric'

const grid = [IMAGE_START, ...Array.from({ length: 130 }, (_, i) => Math.cos(i * 0.11)), IMAGE_ROW, IMAGE_END]
function fixture(lang: Lang = 'zh', scene: 0 | 1 = 0, image: Vector = []): NetworkRequest {
  const run = createMini().run({ key: 'mute', lang, ids: examples[lang][scene].ids, image })
  return { run, lang, imageCount: image.length, position: run.steps.length - 1, op: 'expert' }
}
const total = (items: Vector) => items.reduce((sum, v) => sum + v, 0)

/** Independent reference. Regenerate the seeded diagonals and multiply in
 * the model's order. Do not read saved contributions or any rendered edges. */
function reference(r: NetworkRequest, muted: number, coordinate: number) {
  const s = r.run.steps[r.position]
  const x = s.flow.decoder
  const sum = x.slice()
  const ids = [8, ...s.gate.selected]
  const weights = [1, ...s.gate.weights]
  for (const [rank, id] of ids.entries()) {
    const up = fixed(2400 + id, 12)
    const gate = fixed(2410 + id, 12)
    const down = fixed(2420 + id, 12, 0.42)
    for (let j = 0; j < 12; j++) {
      if (muted === id && (coordinate === -1 || coordinate === j)) continue
      const u = x[(j + 1) % 12] * up[j]
      const a = x[j] * gate[j]
      sum[j] += weights[rank] * down[j] * u * a / (1 + Math.exp(-a))
    }
  }
  const scale = 1 / Math.sqrt(total(sum.map(x => x * x)) / 12 + 1e-20)
  const hidden = sum.map(v => scale * v)
  const logits = fittedHead(r.lang).map(row => total([...hidden, 1].map((v, i) => v * row[i])))
  const exp = logits.map(z => Math.exp((z - Math.max(...logits)) / (r.temperature ?? 1)))
  return { sum, scale, hidden, logits, p: exp.map(x => x / total(exp)) }
}

function checkEdges(f: NetworkFrame) {
  const terms = f.columns.map(c => c.values.map(() => [] as number[]))
  for (const edge of f.edges) {
    const x = f.columns[edge.from].values[edge.i]
    const y = f.columns[edge.to].values[edge.j]
    const value = edge.kind === 'activation' ? y : edge.weight * x
    if (!(Math.abs(edge.term - value) < 1e-12)) throw Error(f.op + ' invalid contribution')
    terms[edge.to][edge.j].push(edge.term)
  }
  f.columns.forEach((column, j) => {
    if (column.tag.length > 7) throw Error(f.op + ' long tag')
    column.values.forEach((value, i) => {
      const inputs = terms[j][i]
      if (!inputs.length) return
      const product = f.op === 'expert' && column.id === 'product'
      if (product && (inputs.length !== 2 || inputs[0] !== inputs[1])) throw Error('duplicate product')
      const sum = product ? inputs[0] : total(inputs)
      if (sum !== value) throw Error(f.op + ' wrong node ' + column.id + '[' + i + ']')
    })
  })
}

function checkSide(s: InterventionSide, seed: number) {
  for (const frame of [s.expert, s.mix, s.head]) checkEdges(frame)
  expect(s.choices).toHaveLength(6)
  expect(s.draw).toEqual(draw(s.choices, seed))
  expect(total(s.choices.map(t => t.p))).toBeCloseTo(1, 13)
  expect(s.mix.columns[5].values).toEqual(s.hidden)
  expect(s.head.columns[0].values).toEqual([...s.hidden, 1])
  expect(s.head.columns[1].values).toEqual(s.logits)
  expect(s.expert.facts.contribution).toBe(s.contribution[s.expert.facts.channel])
}

describe('post-SiLU expert intervention', () => {
  it.each(['zh', 'en'] as const)('matches independent arithmetic in every channel of all three paths in %s', lang => {
    for (const scene of [0, 1] as const) {
      const r = { ...fixture(lang, scene), temperature: 0.8, seed: 42 }
      const s = r.run.steps[r.position]
      for (const id of [8, ...s.gate.selected]) {
        for (let coordinate = -1; coordinate < 12; coordinate++) {
          const { before, after, mask, weight } = muteExpert(r, id, coordinate)
          const ref = reference(r, id, coordinate)
          expect(weight).toBe(id === 8 ? 1 : s.gate.weights[s.gate.selected.indexOf(id)])
          expect(mask).toEqual(Array.from({ length: 12 }, (_, j) => +(coordinate >= 0 && j !== coordinate)))
          expect(before.hidden).toEqual(s.hidden)
          expect(before.logits).toEqual(s.logits)
          expect(after.sum).toEqual(ref.sum)
          expect(after.scale).toBe(ref.scale)
          expect(after.hidden).toEqual(ref.hidden)
          expect(after.logits).toEqual(ref.logits)
          const order = after.head.columns[1].ids!
          expect(order.map(id => after.choices.find(c => c.id === id)!.p)).toEqual(ref.p)
          checkSide(after, r.seed)
        }
      }
    }
  })

  it('preserves residual, routing and every parameter, for both text and image queries', () => {
    const mixed = fixture('zh', 1, grid)
    for (const position of [0, 128, mixed.position]) {
      const s = mixed.run.steps[position]
      const ids = [8, ...s.gate.selected]
      for (const [branch, id] of ids.entries()) {
        for (const coordinate of [-1, 2]) {
          const r = { ...mixed, position, expert: id, channel: 2 }
          const { before, after, mask, active } = muteExpert(r, id, coordinate)
          expect(active).toBe(true)
          expect(before.expert).toEqual(networkFrame(r))
          expect(before.mix).toEqual(networkFrame({ ...r, op: 'mix' }))
          expect(before.head).toEqual(networkFrame({ ...r, op: 'head' }))
          checkSide(before, 19)
          checkSide(after, 19)
          expect(after.hidden).toEqual(reference(r, id, coordinate).hidden)
          expect(after.input).toEqual(s.flow.decoder)
          expect(after.gate).toEqual(before.gate)
          expect(after.up).toEqual(before.up)
          for (const key of ['silu', 'product', 'down', 'contribution'] as const) {
            expect(after[key]).toEqual(before[key].map((v, i) => mask[i] ? v : 0))
          }
          for (const col of after.expert.columns.slice(3)) expect(col.active).toEqual(mask.map(Boolean))
          expect(after.expert.columns[3].tag).toBe('M·SiLU')
          expect(after.expert.facts.mask).toBe(0)
          for (const key of ['expert', 'mix', 'head'] as const) {
            const f = after[key]
            expect(f.params).toEqual(before[key].params)
            expect(f.experts).toEqual([...s.gate.selected, 8])
            expect([f.facts.active, f.facts.muted, f.facts.mutedExpert, f.facts.coordinate])
              .toEqual([1, 1, id, coordinate])
            expect(f.edges.every((e, k) => e.kind === before[key].edges[k].kind &&
              (e.kind === 'product' || (key === 'mix' && e.to === 5) ||
                e.weight === before[key].edges[k].weight))).toBe(true)
          }
          for (let j = 0; j < 3; j++) {
            const part = after.mix.edges.filter(e => e.from === j + 1).map(e => e.term)
            expect(part).toEqual(j === branch ? after.contribution : s.flow.parts[j])
            expect(after.mix.facts[['sharedNorm', 'firstNorm', 'secondNorm'][j]]).toBe(Math.hypot(...part))
          }
        }
      }
    }
  })

  it('shows how one local zero changes other coordinates only after RMS normalization', () => {
    const r = fixture()
    const { before, after } = muteExpert(r, 8, 1)
    expect(before.contribution[1]).toBeCloseTo(-0.31040042171937, 12)
    expect(after.contribution[1]).toBe(0)
    expect(after.sum.filter((v, i) => v !== before.sum[i])).toHaveLength(1)
    expect(after.scale).not.toBe(before.scale)
    expect(after.hidden.every((v, i) => v !== before.hidden[i])).toBe(true)
    expect(after.choices[0].id).toBe(5275)
    expect(after.choices[0].p).toBeCloseTo(0.43266124870598, 12)
    // Route rank does not order effects on the leading probability.
    const phone = fixture('zh', 1)
    const first = muteExpert(phone, 7, -1)
    const second = muteExpert(phone, 4, -1)
    expect(first.weight).toBeGreaterThan(second.weight)
    expect(first.after.choices[0].p).toBeCloseTo(0.39117941243134, 12)
    expect(second.after.choices[0].p).toBeCloseTo(0.35825104875786, 12)
  })

  it('can change the same-seed draw in all four examples without changing the most likely token', () => {
    const cases = [
      ['zh', 0, 2, 5275, 0.36746867646959, 0.44549320776112, 2086, 4037],
      ['zh', 1, 1, 2086, 0.39411048442253, 0.35460634598903, 8238, 5275],
      ['en', 0, 4, 36234, 0.47534804195904, 0.49679093229770, 1936, 1479],
      ['en', 1, 1, 14531, 0.41924458322953, 0.40510915070057, 1936, 36234],
    ] as const
    for (const [lang, scene, seed, top, a, b, from, to] of cases) {
      const r = { ...fixture(lang, scene), seed, manual: top }
      const { before, after, mask } = muteExpert(r, 8, -1)
      expect(mask).toEqual(Array(12).fill(0))
      expect([before.choices[0].id, after.choices[0].id]).toEqual([top, top])
      expect(before.choices[0].p).toBeCloseTo(a, 12)
      expect(after.choices[0].p).toBeCloseTo(b, 12)
      expect([before.draw.id, after.draw.id]).toEqual([from, to])
      const greedy = muteExpert({ ...r, temperature: 0 }, 8, -1)
      expect([greedy.before.draw.id, greedy.after.draw.id]).toEqual([top, top])
    }
  })

  it('does not alter a frozen run, a hot prefix, the fitted bank or another intervention', () => {
    const model = createMini()
    const input = { key: 'hot', lang: 'en' as const, ids: examples.en[0].ids }
    const run = model.run(input)
    const r: NetworkRequest = { lang: 'en', position: run.steps.length - 1, imageCount: 0, run, op: 'head' }
    const original = JSON.stringify(run)
    const weights = JSON.stringify(fittedHead('en'))
    const freeze = (obj: unknown) => {
      if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return
      Object.freeze(obj)
      Object.values(obj).forEach(freeze)
    }
    // Freeze a detached copy so the fixture cannot freeze shared model tables.
    const copy = structuredClone(r)
    freeze(copy)
    const a = muteExpert(r, 3, -1)
    expect(muteExpert(copy, 3, -1)).toEqual(a)
    const saved = JSON.stringify(a)
    const b = muteExpert(r, 8, 9)
    expect(b.before.hidden).toEqual(a.before.hidden)
    expect(b.before.logits).toEqual(a.before.logits)
    expect(b.after.logits).not.toEqual(a.after.logits)
    expect(a.before.logits).not.toBe(run.steps[r.position].logits)
    expect(a.before.contribution).not.toBe(run.steps[r.position].flow.parts[1])
    expect(JSON.stringify(a)).toBe(saved)
    expect(JSON.stringify(run)).toBe(original)
    expect(JSON.stringify(fittedHead('en'))).toBe(weights)
    const hot = model.run(input)
    expect(hot.reused).toBe(run.steps.length)
    expect(hot.steps[r.position]).toBe(run.steps[r.position])
    const cold = createMini().run(input)
    expect(cold.steps).toEqual(hot.steps)
    expect(muteExpert({ ...r, run: cold }, 3, -1)).toEqual(a)
  })

  it('rejects absent experts and invalid coordinates, positions, language or sampling options', () => {
    const r = fixture()
    for (const id of [-1, 0, 1, 2, 3, 5, 6, 9, 4.1, NaN, Infinity]) {
      expect(() => muteExpert(r, id, 1)).toThrow(RangeError)
    }
    for (const j of [-2, 0.5, 12, Infinity, NaN]) expect(() => muteExpert(r, 8, j)).toThrow(RangeError)
    const invalid: Partial<NetworkRequest>[] = [
      { lang: 'en' }, { imageCount: 1 }, { imageCount: -1 }, { imageCount: 0.5 },
      { position: -1 }, { position: 0.5 }, { position: r.position + 1 },
      { temperature: -1 }, { temperature: Infinity }, { seed: NaN },
    ]
    for (const patch of invalid) expect(() => muteExpert({ ...r, ...patch }, 8, -1)).toThrow(RangeError)
  })
})
