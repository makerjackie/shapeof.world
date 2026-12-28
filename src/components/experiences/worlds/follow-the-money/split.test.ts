import { describe, expect, it } from 'vitest'
import { tell } from './copy'
import { PROFILES } from './money-model'
import { averageTax, flowOf, GOODS, HANDS, partsOf, pricesOf, split } from './split'
import { away, buy, cut, CUTS, done, enter, opening, publish, reach, restore, STEPS } from './state'

const lands = ['cn', 'us'] as const

describe('one note in five strips', () => {
  it('uses up the whole note, whatever it buys', () => {
    for (const land of lands) for (const goods of GOODS) {
      const parts = partsOf(land, goods), prices = pricesOf(land, goods).map(Number)
      expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9)
      expect(Math.min(...parts)).toBeGreaterThan(0)
      expect(prices.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6)
      prices.forEach((price, i) => expect(Math.abs(price - parts[i] * 100)).toBeLessThanOrEqual(0.1))
    }
  })

  it('keeps the published destinations when they are regrouped', () => {
    for (const land of lands) for (const goods of GOODS) {
      const flow = flowOf(land, goods), { dests } = PROFILES[land], [here, up, firm, tax, abroad] = split(flow, PROFILES[land]).map((part) => part * 100)
      expect(here + up).toBeCloseTo(flow.total[dests.indexOf('wages')], 1)
      expect(tax).toBeCloseTo(flow.total[dests.indexOf('tax')], 1)
      expect(abroad).toBeCloseTo(flow.total[dests.indexOf('imports')], 1)
      expect(firm).toBeCloseTo(100 - here - up - tax - abroad, 6)
    }
  })

  it('shows the restaurant meal of the 2023 table, and the average beside it', () => {
    expect(pricesOf('cn', 'meal')).toEqual(['27.9', '35.7', '22.7', '3.8', '9.9'])
    expect(averageTax('cn')).toBe('6.8')
    expect(tell(buy(buy(enter(opening('cn'), 'swap'), 'fuel'), 'meal'), 'zh').text).toBe('税是 3.8 元。买的所有东西平均下来，每 100 元里有 6.8 元。')
    expect(tell(buy(enter(opening('cn'), 'swap'), 'fuel'), 'zh').text).toContain('平均是 6.8 元')
  })

  it('changes with the purchase in the way the text says', () => {
    const cn = Object.fromEntries(GOODS.map((goods) => [goods, partsOf('cn', goods)]))
    expect(cn.fuel[HANDS.indexOf('tax')]).toBeGreaterThan(cn.meal[HANDS.indexOf('tax')] * 5)
    expect(cn.fuel.indexOf(Math.max(...cn.fuel))).toBe(HANDS.indexOf('abroad'))
    expect(cn.phone.indexOf(Math.max(...cn.phone))).toBe(HANDS.indexOf('abroad'))
    expect(cn.meal[0] + cn.meal[1]).toBeGreaterThan(0.6)
    const us = partsOf('us', 'fuel')
    expect(us.indexOf(Math.max(...us))).toBe(HANDS.indexOf('firm'))
  })
})

describe('steps', () => {
  it('cuts four times and frees the last two strips together', () => {
    let t = enter(opening('cn'), 'first')
    expect(done(t)).toBe(false)
    t = cut(cut(t))
    expect(t.cuts).toBe(1); expect(done(t)).toBe(true)
    t = enter(t, 'rest')
    expect([away(t, 0), away(t, 1)]).toEqual([true, false])
    for (let i = 0; i < 6; i++) t = cut(t)
    expect(t.cuts).toBe(CUTS); expect(HANDS.every((_, i) => away(t, i))).toBe(true)
    expect(HANDS.some((_, i) => away(enter(t, 'whole'), i))).toBe(false)
  })

  it('opens links from before this version at the start, and its own where they were', () => {
    for (const data of [{}, { step: '3' }, { at: 'tax', cuts: '99' }, { at: 'constructor' }]) expect(restore(data as Record<string, string>, 'cn')).toEqual(opening('cn'))
    for (const land of lands) for (const at of STEPS) for (let cuts = enter(opening(land), at).cuts; cuts <= Math.max(reach(at), enter(opening(land), at).cuts); cuts++) {
      const t = { ...enter(opening(land), at), cuts }
      expect(restore(Object.fromEntries(Object.entries(publish(t, 'cn')).map(([k, v]) => [k, String(v)])), 'cn')).toEqual(t)
    }
    const bought = buy(enter(opening('us'), 'swap'), 'phone')
    expect(restore({ at: 'swap', buy: 'phone', land: 'us' }, 'cn')).toEqual(bought)
    expect(restore({ at: 'stack' }, 'us')).toMatchObject({ at: 'swap', stack: true, land: 'us' })
  })

  it('has short complete words for every state in both languages', () => {
    for (const land of lands) for (const locale of ['zh', 'en'] as const) {
      const states = [...STEPS.flatMap((at) => { const t = enter(opening(land), at); return Array.from({ length: Math.max(1, reach(at) - t.cuts + 1) }, (_, k) => ({ ...t, cuts: t.cuts + k })) }), ...GOODS.map((goods) => ({ ...enter(opening(land), 'swap'), goods, tried: true }))]
      for (const t of states) {
        const { title, text, basis } = tell(t, locale), all = `${title} ${text} ${basis ?? ''}`
        expect(all).not.toMatch(/NaN|undefined|—|——/)
        if (locale === 'en') expect(all).not.toMatch(/[㐀-鿿]/u)
        else { expect(title.length).toBeLessThan(26); expect(text.length).toBeLessThan(44) }
        if (t.at !== 'note') expect(basis).toMatch(land === 'cn' ? /2023/ : /2025/)
      }
    }
  })
})
