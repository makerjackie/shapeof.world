import { describe, expect, it } from 'vitest'

import { footAt, FRONTS, hoursAway, journey, layout, LIFT, opening, rain, rainHours, skyAt, sunshine, surface, temperature, townAt, weather, wind, windowPath } from './model'

const sizes = { desktop: [1440, 900], phone: [390, 844], small: [360, 640], sideways: [844, 390], low: [667, 375], wide: [2560, 1080] } as const

describe('the two fronts', () => {
  it('keeps the slopes of the Met Office factsheet: a cold front three times as steep', () => {
    expect(surface('cold', 100)).toBeCloseTo(2)
    expect(surface('warm', 150)).toBeCloseTo(1)
    expect(FRONTS.cold.slope / FRONTS.warm.slope).toBeCloseTo(3)
  })

  it('rains hard and briefly at a cold front, gently and long ahead of a warm one', () => {
    expect(rainHours('cold', 400)).toBeGreaterThan(3)
    expect(rainHours('cold', 400)).toBeLessThan(4.5)
    expect(rainHours('warm', -100)).toBeGreaterThan(10)
    expect(rainHours('warm', -100)).toBeLessThan(11.5)
    const most = (kind: 'cold' | 'warm') => Math.max(...Array.from({ length: 900 }, (_, i) => rain(kind, i - 100)))
    expect(most('cold')).toBeGreaterThan(.95)
    expect(most('warm')).toBeLessThan(.7)
  })

  it('takes the town from sun through rain to sun again, and leaves it colder or warmer', () => {
    for (const [kind, before, after] of [['cold', -300, 290], ['warm', 760, -95]] as const) {
      expect(rain(kind, before)).toBe(0)
      expect(rain(kind, after)).toBe(0)
      expect(sunshine(kind, before)).toBeGreaterThan(.9)
      expect(sunshine(kind, after)).toBeGreaterThan(.9)
    }
    expect(temperature('cold', -300) - temperature('cold', 290)).toBeCloseTo(10, 0)
    expect(temperature('warm', -95)).toBeGreaterThan(temperature('warm', 400) + 6)
  })

  it('cools the town by nine degrees within the first hour of a cold front', () => {
    expect(temperature('cold', -10) - temperature('cold', 26)).toBeCloseTo(9, 1)
    expect((26 + 10) / FRONTS.cold.speed).toBeLessThan(1)
  })

  it('turns the wind as a cold front goes through', () => {
    expect(wind('cold', -100)).toBeLessThan(0)
    expect(wind('cold', 60)).toBeGreaterThan(0)
  })

  it('brings the clouds of a warm front in the order an observer sees them', () => {
    expect([740, 520, 380, 200, -80].map(s => weather('warm', s))).toEqual(['cirrus', 'veil', 'grey', 'steady', 'mild'])
    expect(skyAt('warm', 560).veil).toBeGreaterThan(.95)
    expect(skyAt('warm', 560).alto).toBe(0)
    expect(skyAt('cold', -90).wall).toBe(90)
    expect(hoursAway('cold', -90)).toBe(2)
  })
})

describe('the picture', () => {
  it.each(Object.entries(sizes))('keeps the promised stretch and fits on %s', (_, [width, height]) => {
    const l = layout(width, height)
    expect(l.up / l.along).toBeCloseTo(LIFT)
    expect(l.ground).toBeLessThan(height)
    for (const stand of ['open', 'cold', 'warm'] as const) { expect(townAt(stand, l)).toBeGreaterThan(width * .3); expect(townAt(stand, l)).toBeLessThan(width * .9) }
  })

  it.each(Object.entries(sizes))('starts dry and ends dry, whatever the screen: %s', (_, [width, height]) => {
    const l = layout(width, height)
    for (const kind of ['cold', 'warm'] as const) for (const s of journey(kind, l)) expect(rain(kind, s)).toBe(0)
    expect(footAt('open', l, opening(l))).toBeGreaterThan(0)
    expect(footAt('open', l, opening(l))).toBeLessThan(townAt('open', l))
  })

  it('runs the time at the window from before the front to after it', () => {
    for (const kind of ['cold', 'warm'] as const) {
      const path = Array.from({ length: 101 }, (_, i) => windowPath(kind, i / 100)), way = kind === 'cold' ? 1 : -1
      for (let i = 1; i < path.length; i++) expect((path[i] - path[i - 1]) * way).toBeGreaterThanOrEqual(0)
      expect(rain(kind, path[0])).toBe(0)
      expect(rain(kind, path[100])).toBe(0)
    }
  })
})
