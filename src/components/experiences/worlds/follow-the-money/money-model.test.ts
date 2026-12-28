import { describe, expect, it } from 'vitest'
import {
  MOON_DISTANCE_KM,
  PROFILES,
  formatLength,
  formatMoney,
  lifetimeSpend,
  stackHeight,
  type Flow,
} from './money-model'

const profiles = Object.values(PROFILES)
const flows = (id: 'cn' | 'us'): Array<Flow> => [PROFILES[id].basket, ...PROFILES[id].items]

describe('follow-the-money supply-chain splits', () => {
  for (const profile of profiles) {
    for (const flow of flows(profile.id)) {
      it(`${profile.id}/${flow.id} accounts for every unit of 100`, () => {
        expect(flow.total.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 1)
        expect(flow.total).toHaveLength(profile.dests.length)
        let arriving = 100
        for (const hop of flow.hops) {
          const kept = hop.keep.reduce((a, b) => a + b, 0)
          // What a hop keeps plus what it passes upstream is what reached it.
          expect(kept + hop.pass).toBeCloseTo(arriving, 1)
          expect(hop.pass).toBeLessThan(arriving)
          arriving = hop.pass
        }
        const summed = profile.dests.map((_, i) => flow.hops.reduce((s, h) => s + h.keep[i], 0) + flow.tail[i])
        summed.forEach((value, i) => expect(value).toBeCloseTo(flow.total[i], 1))
      })
    }
  }

  it('keeps the headline China basket split from the 2023 input-output table', () => {
    const [wages, profit, depreciation, tax, imports] = PROFILES.cn.basket.total
    expect(wages).toBeCloseTo(45.3, 1)
    expect(profit).toBeCloseTo(20.5, 1)
    expect(depreciation).toBeCloseTo(14.4, 1)
    expect(tax).toBeCloseTo(6.8, 1)
    expect(imports).toBeCloseTo(13.0, 1)
  })

  it('shows different roads for different purchases', () => {
    const item = (id: string) => PROFILES.cn.items.find((f) => f.id === id)!
    expect(item('cigarettes').total[3]).toBeGreaterThan(50)
    expect(item('fuel').total[4]).toBeGreaterThan(40)
    expect(item('school').total[0]).toBeGreaterThan(70)
    expect(PROFILES.us.items.find((f) => f.id === 'phone')!.total[3]).toBeGreaterThan(60)
  })
})

describe('follow-the-money lifetime and pile', () => {
  it('derives a lifetime from official spending and life expectancy', () => {
    expect(lifetimeSpend(PROFILES.cn)).toBeCloseTo(35869 * 79.25, 0)
    expect(lifetimeSpend(PROFILES.us)).toBeCloseTo(((78535 - 9797 - 2292) / 2.4) * 79, 0)
  })

  it('stacks 100-unit notes at 0.1 mm, one micrometre per unit', () => {
    expect(stackHeight(10000)).toBeCloseTo(0.01, 6)
    expect(stackHeight(lifetimeSpend(PROFILES.cn))).toBeCloseTo(2.84, 2)
    expect(stackHeight(PROFILES.cn.gdp) / 1000).toBeCloseTo(140188, 0)
    expect(stackHeight(PROFILES.cn.gdp) / 1000 / MOON_DISTANCE_KM).toBeCloseTo(0.365, 2)
    expect(stackHeight(PROFILES.us.gdp) / 1000).toBeCloseTo(30861, 0)
  })
})

describe('follow-the-money formatting', () => {
  it('formats money and lengths for both languages', () => {
    expect(formatMoney(2842618, PROFILES.cn, 'zh')).toBe('284 万元')
    expect(formatMoney(2842618, PROFILES.cn, 'en')).toBe('¥2.84 million')
    expect(formatMoney(916.6e9, PROFILES.us, 'en')).toBe('$917 billion')
    expect(formatMoney(159000, PROFILES.us, 'en')).toBe('$159,000')
    expect(formatLength(140188e3, 'zh')).toBe('14 万公里')
    expect(formatLength(2.84, 'en')).toBe('2.84 m')
    expect(formatLength(0.0122, 'zh')).toBe('1.2 厘米')
  })
})
