import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { depths, isUnder, moved } from '../deep/state'
import { lexicon } from '../reader/corpus'
import { side, tell, type Deed } from './copy'
import { enter, finish, finished, initial, MOST, page, publish, restore, scenes, units, view, type Page } from './state'

const langs = ['zh', 'en'] as const
const trip = (p: Page, lang: typeof langs[number]) => restore(decodeShareState(encodeShareState(publish(p, lang))), lang)

describe('links', () => {
  it('tells the page from what lies under it by the name of the step', () => {
    for (const at of [...depths, ...Object.keys(moved)]) expect(isUnder({ at })).toBe(true)
    for (const at of scenes) expect(isUnder({ at })).toBe(false)
    expect(isUnder({})).toBe(false)
  })

  it('brings back every sentence as it was left', () => {
    for (const lang of langs) for (let verb = -1; verb < page[lang].verbs.length; verb++) {
      const look: Page = { ...enter(initial, 'look'), verb, gone: [0], shown: true }
      expect(trip(look, lang)).toEqual(look)
      if (verb < 0) continue
      const tail = finish(lang, { verb, gone: [], tail: [] })
      const half: Page = { ...enter(initial, 'write'), verb, tail: tail.slice(0, 2) }
      expect(trip(half, lang)).toEqual(half)
      const whole: Page = { ...half, tail, shown: true }
      expect(trip(whole, lang)).toEqual(whole)
    }
  })

  it('survives nonsense', () => {
    expect(restore({ at: 'nowhere' }, 'zh')).toEqual(initial)
    expect(restore({ at: 'look', v: '77', x: '999' }, 'zh')).toEqual(enter(initial, 'look'))
    expect(restore({ at: 'write', v: '-1', w: '99.98' }, 'en')).toEqual(enter(initial, 'write'))
    // Chinese has no words between the verb and the shared word, so there is nothing to take out there.
    expect(restore({ at: 'look', x: '23' }, 'zh').gone).toEqual([])
  })
})

describe('the sentence', () => {
  it('keeps a place for a missing word but does not show it to the reader', () => {
    const p = { verb: -1, gone: [0], tail: [] }, now = view('en', p)
    expect(now.units).toHaveLength(units('en', { ...p, verb: 0, gone: [] }).length)
    expect(now.look).toHaveLength(3)
    expect(now.gaze.slice(0, 2)).toEqual([0, 0])
    expect(now.gaze.reduce((a, b) => a + b)).toBeCloseTo(1, 9)
  })

  it('always writes to a full stop, and the two openings end apart', () => {
    for (const lang of langs) {
      const ends = page[lang].verbs.map((_, verb) => finish(lang, { verb, gone: [], tail: [] }))
      for (const tail of ends) { expect(finished(lang, tail)).toBe(true); expect(tail.length).toBeLessThanOrEqual(MOST) }
      expect(ends[0][0]).not.toBe(ends[1][0])
    }
  })

  it('starts each step with a whole sentence', () => {
    const torn: Page = { at: 'look', verb: -1, gone: [0], tail: [], shown: true }
    expect(enter(torn, 'ask')).toEqual({ at: 'ask', verb: 0, gone: [], tail: [], shown: false })
    expect(enter({ ...torn, verb: 2 }, 'write').verb).toBe(2)
    expect(enter({ ...torn, verb: 2 }, 'same').verb).toBe(0)
  })
})

describe('the words beside it', () => {
  const say = (lang: 'zh' | 'en', p: Page, before: Page | null = null, deed: Deed = null) =>
    tell(lang, (zh, en) => lang === 'zh' ? zh : en, p, before, deed)
  const look = enter(initial, 'look')

  it('only claims a meaning the reader came down on', () => {
    for (const lang of langs) page[lang].verbs.forEach((_, verb) => {
      const p = { ...look, verb }, meant = side(view(lang, p).lean), { text } = say(lang, p)
      const names = lang === 'zh' ? { a: /这是水果/, b: /这是手机/ } : { a: /river/, b: /money/ }
      expect(names.a.test(text)).toBe(meant === 'a')
      expect(names.b.test(text)).toBe(meant === 'b')
    })
  })

  it('says a word was barely looked at only when that is so', () => {
    const out = say('zh', { ...look, gone: [0] }, look, { kind: 'out', what: '奶奶' })
    expect(out.text).toContain('没怎么看')
    expect(view('zh', look).gaze[0]).toBeLessThan(.2)
    const unsure = { ...look, verb: 2 }
    expect(say('zh', { ...unsure, verb: -1 }, unsure, { kind: 'out', what: '买的' }).text).toContain('一半一半')
    expect(say('zh', { ...look, verb: -1 }, look, { kind: 'out', what: '种的' }).text).toContain('拿不准')
  })

  it('counts the newcomers among the experts', () => {
    const a = enter(initial, 'ask'), b = { ...a, verb: 1 }
    const old = view('zh', a).experts, fresh = view('zh', b).experts.filter(i => !old.includes(i)).length
    expect(say('zh', b, a).text).toContain(fresh === 6 ? '全换了人' : '换了 ' + fresh + ' 位')
  })

  it('uses no dashes, and no sign that belongs in a paper', () => {
    for (const lang of langs) for (const at of scenes) {
      const { title, text } = say(lang, enter(initial, at))
      expect(title + text).not.toMatch(/[—–Σ#Δ]|token|logit|attention|注意力|向量/)
    }
  })

  it('shows the official numbers of the shared words', () => {
    expect(say('zh', enter(initial, 'same')).text).toContain(String(lexicon.zh['苹果']))
    expect(say('en', enter(initial, 'same')).text).toContain(String(lexicon.en[' bank']))
  })
})
