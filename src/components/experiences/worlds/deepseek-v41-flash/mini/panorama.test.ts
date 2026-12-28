import { describe, expect, it } from 'vitest'
import type { Lang } from '../contract'
import { examples } from '../evidence/manifest'
import { append, type State } from './features'
import { logitsFor } from './head'
import { createMini, IMAGE_END, IMAGE_ROW, IMAGE_START, vocabulary } from './index'
import { networkFrame } from './network'
import type { NetworkOp, NetworkRequest } from './network-types'
import { norm, type Vector } from './numeric'
import { panorama, type FlowAttention } from './panorama'

const picture = [IMAGE_START, ...Array.from({ length: 141 }, (_, i) => Math.cos(i * 0.23)), IMAGE_ROW, 1, IMAGE_END]
function fixture(lang: Lang = 'zh', scene: 0 | 1 = 0, image: Vector = []): NetworkRequest {
  const ids = examples[lang][scene].ids
  const run = createMini().run({ lang, ids, image, key: lang + scene })
  return { run, lang, position: run.steps.length - 1, imageCount: image.length, op: 'sample' }
}

const result = (r: NetworkRequest, op: NetworkOp) => networkFrame({ ...r, op }).columns.at(-1)!.values

function verifyBank(r: NetworkRequest, a: FlowAttention, decoder: boolean) {
  expect(a.q).toEqual(result(r, decoder ? 'decQ' : 'encQ'))
  expect(a.k).toEqual(result(r, decoder ? 'decK' : 'encK'))
  expect(a.v).toEqual(result(r, decoder ? 'decV' : 'encV'))
  const n = Math.min(128, r.position + 1)
  expect(a.localCount).toEqual(n)
  expect(a.positions.slice(0, n)).toEqual(Array.from({ length: n }, (_, i) => r.position - n + 1 + i))
  const s = r.run.steps[r.position]
  expect(a.positions.slice(n)).toEqual(decoder ? s.globalPositions : [])
  expect(a.positions.every(x => x <= r.position)).toBe(true)
  expect(a.positions).toHaveLength(a.p.length)
  expect(a.p.reduce((u, v) => u + v, 0)).toBeCloseTo(1, 12)
  const merged = new Array<number>(s.attention.length).fill(0)
  for (const [i, keyPosition] of a.positions.entries()) {
    if (decoder) merged[keyPosition - s.attentionStart] += a.p[i]
    if (i === 0 || i === n - 1 || i === n || i === a.p.length - 1) {
      const f = networkFrame({ ...r, op: decoder ? 'decScore' : 'encScore', keyPosition,
        branch: i < n ? 'local' : 'global' })
      expect(f.facts.fallback).toBe(0)
      expect(f.facts.alpha).toBe(a.p[i])
    }
  }
  if (decoder) expect(merged).toEqual(s.attention)
}

describe('single-position causal panorama', () => {
  it('uses 13 operator outputs, 19 directed data links and only the current prefix', () => {
    const r = fixture()
    const { points, links } = panorama(r)
    expect(points.map(p => p.op)).toEqual(['embedding', 'memory', 'encAttention', 'encoder',
      'decAttention', 'decoder', 'router', 'expert', 'expert', 'expert', 'mix', 'head', 'sample'])
    expect(links).toHaveLength(19)
    expect(points.map(p => p.value.length)).toEqual([12, 12, 12, 12, 12, 12, 2, 12, 12, 12, 12, 6, 1])
    expect(points.every(p => p.tag && p.tag.length <= 6 && p.value.every(Number.isFinite))).toBe(true)
    expect(points.map((_, j) => links.filter(e => e.to === j).map(e => e.from)))
      .toEqual([[], [0], [1], [1, 2], [3], [3, 4], [5], [5, 6], [5, 6], [5], [5, 9, 7, 8], [10], [11]])
    for (const e of links) {
      expect(e.from).toBeLessThan(e.to)
      expect(e.kind).toBe(points[e.from].kind)
      if (e.kind === 'control') expect(e.value).toEqual([points[6].value[e.to - 7]])
      else expect(e.value).toBe(points[e.from].value)
    }
    const earlier = { ...r, position: 2 }
    const short = createMini().run({ lang: 'zh', ids: examples.zh[0].ids.slice(0, 3), key: 'short' })
    expect(panorama(earlier)).toEqual(panorama({ ...earlier, run: short }))
  })

  it.each(['zh', 'en'] as const)('agrees with every displayed frame and weighted expert in %s', lang => {
    for (const scene of [0, 1] as const) {
      for (const image of [[], picture]) {
        const r = fixture(lang, scene, image)
        const s = r.run.steps[r.position]
        const { points: p, links } = panorama(r)
        expect(p[0].value).toBe(s.embedding)
        expect(p[1].value).toBe(s.flow.input)
        expect(p[3].value).toBe(s.encoder)
        expect(p[5].value).toBe(s.flow.decoder)
        expect(p[10].value).toBe(s.hidden)
        expect(p[11].value).toBe(s.logits)
        for (const i of [0, 1, 3, 5, 6, 10, 11, 12]) expect(p[i].value).toEqual(result(r, p[i].op))
        for (const i of [2, 4]) {
          verifyBank(r, p[i].attention!, i === 4)
          const frame = networkFrame({ ...r, op: i === 4 ? 'decoder' : 'encoder' })
          expect(p[i].value).toEqual(frame.columns.find(c => c.id === 'context')!.values)
        }
        const gate = networkFrame({ ...r, op: 'router' })
        const rank = gate.columns.find(c => c.id === 'rank')!
        expect(p[6].ranks).toEqual(rank.values)
        expect(p[6].active).toEqual(rank.active)
        expect(p[6].active!.filter(Boolean)).toHaveLength(2)
        const mix = networkFrame({ ...r, op: 'mix' })
        expect(p.slice(7, 10).map(x => x.expert)).toEqual(mix.experts)
        for (const [i, col] of [[7, 2], [8, 3], [9, 1]]) {
          const terms = mix.edges.filter(e => e.from === col && e.to === 4).map(e => e.term)
          expect(p[i].value).toEqual(terms)
          expect(result({ ...r, expert: p[i].expert }, 'expert')).toEqual(mix.columns[col].values)
        }
        for (const j of [3, 5, 10]) {
          const sum = new Array<number>(12).fill(0)
          for (const e of links.filter(e => e.to === j)) e.value.forEach((x, i) => { sum[i] += x })
          expect(norm(sum)).toEqual(p[j].value)
        }
      }
    }
  })

  it('agrees with fully eager image and text snapshots even after the live prefix was replaced', () => {
    const model = createMini()
    const ids = examples.zh[0].ids
    const input = { ids, image: picture, lang: 'zh' as const, key: 'image' }
    const run = model.run(input)
    model.run({ ...input, image: [IMAGE_START, 0, IMAGE_END] })
    model.clear()
    const full: State[] = []
    for (const id of [...picture, ...ids]) append(full, id, picture.length, h => logitsFor('zh', h))
    for (const position of [0, 1, 127, 128, picture.length - 1, picture.length, full.length - 1]) {
      const r: NetworkRequest = { lang: 'zh', run, position, imageCount: picture.length, op: 'head' }
      const { points: p } = panorama(r)
      const s = run.steps[position]
      expect(s.flow).toEqual(full[position].step.flow)
      expect(s.flow).toBe(s.flow)
      verifyBank(r, p[2].attention!, false)
      verifyBank(r, p[4].attention!, true)
      expect(p[10].value).toEqual(full[position].step.hidden)
      expect(p[11].value).toEqual(full[position].step.logits)
    }
  })

  it('isolates a manual choice, temperature or seed change to the final decision', () => {
    const r = fixture('zh')
    const base = panorama(r)
    const forced = vocabulary.zh[5].id
    expect(base.points[12].value).toEqual([5275])
    for (const extra of [{ seed: 42 }, { temperature: 0 }, { temperature: 0, manual: forced },
      { seed: 123, temperature: 1.5 }, { manual: -1 }]) {
      const req = { ...r, ...extra }
      const next = panorama(req)
      expect(next.points.slice(0, 12)).toEqual(base.points.slice(0, 12))
      expect(next.links).toEqual(base.links)
      expect(next.points[12].value).toEqual(result(req, 'sample'))
      if (extra.manual === forced) expect(next.points[12].value).toEqual([forced])
    }
  })

  it('rejects invalid query positions and contradictory image metadata', () => {
    const r = fixture('en', 1, picture)
    for (const position of [-1, 0.1, NaN, r.position + 1]) {
      expect(() => panorama({ ...r, position })).toThrow(RangeError)
    }
    for (const imageCount of [-1, 1.5, r.position + 1, r.position + 2]) {
      expect(() => panorama({ ...r, imageCount })).toThrow(RangeError)
    }
  })
})
