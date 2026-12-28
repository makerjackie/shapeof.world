import { describe, expect, it } from 'vitest'
import type { Lang } from '../topic'
import { config } from '../config'
import { lexicon, sentences } from './corpus'
import { read, spec } from './index'

const of = (lang: Lang, ...words: string[]) => read(lang, words.map(w => lexicon[lang][w]))
const zh = (verb: string) => of('zh', '奶奶', verb, '苹果')
const en = (verb: string) => of('en', 'Grand', 'ma', verb, ' to', ' the', ' bank')

describe('the small reader', () => {
  it('has as many routed experts as one real layer, and calls as many', () => {
    expect([spec.experts, spec.active]).toEqual([config.n_routed_experts, config.num_experts_per_tok])
  })

  it('turns the shared word round when one earlier word changes', () => {
    expect(zh('种的').lean).toBeGreaterThan(.97)
    expect(zh('用的').lean).toBeLessThan(.03)
    expect(en(' swam').lean).toBeGreaterThan(.97)
    expect(en(' wrote').lean).toBeLessThan(.03)
  })

  it('stays undecided when the earlier word fits both, or is gone', () => {
    for (const lean of [zh('买的').lean, of('zh', '奶奶', '苹果').lean, en(' ran').lean, of('en', 'Grand', 'ma', ' to', ' the', ' bank').lean]) {
      expect(lean).toBeGreaterThan(.35)
      expect(lean).toBeLessThan(.65)
    }
  })

  it('gives most of its attention to other words to the one that decides', () => {
    for (const verb of ['种的', '用的']) { const [who, key] = zh(verb).look; expect(key).toBeGreaterThan(2 * who) }
    for (const verb of [' swam', ' wrote']) { const { look } = en(verb); expect(look.indexOf(Math.max(...look))).toBe(2) }
  })

  it('returns shares that add up, and six different experts', () => {
    for (const r of [zh('种的'), zh('买的'), en(' lied')]) {
      expect(r.look.reduce((a, b) => a + b)).toBeCloseTo(1, 9)
      expect(new Set(r.experts).size).toBe(6)
      expect(r.experts.every(i => i >= 0 && i < 384)).toBe(true)
      expect(r.next.every((n, i, list) => !i || list[i - 1].p >= n.p)).toBe(true)
    }
  })

  it('calls different experts for the two sentences of the page', () => {
    const [a, b] = [zh('种的').experts, zh('用的').experts]
    expect(a.filter(i => b.includes(i))).toEqual([])
  })

  it('never looks at words that are not there yet', () => {
    const words = ['奶奶', '种的', '苹果'].map(w => lexicon.zh[w])
    expect(read('zh', words)).toEqual(read('zh', [...words]))
    expect(read('zh', words).look).toHaveLength(3)
  })

  it('refuses a sentence it was not built for', () => {
    expect(() => read('zh', [])).toThrow(RangeError)
    expect(() => read('zh', [1])).toThrow(RangeError)
    expect(() => read('zh', Array(spec.places + 1).fill(lexicon.zh['苹果']))).toThrow(RangeError)
  })

  it('knows every word of its lessons by an official ID', () => {
    for (const lang of ['zh', 'en'] as const) {
      const ids = Object.values(lexicon[lang])
      expect(new Set(ids).size).toBe(ids.length)
      for (const s of sentences(lang)) for (const w of [...s.who, s.verb, ...s.link, s.word, ...s.tail]) expect(lexicon[lang][w], w).toBeTypeOf('number')
    }
    // The shared words are the ones the deeper view has always shown.
    expect([lexicon.zh['苹果'], lexicon.en[' bank']]).toEqual([19416, 6939])
  })
})
