import { describe, expect, it } from 'vitest'
import { frameSeconds, MotionResolution, RenderBudget } from './renderBudget'

describe('render cost of the watch', () => {
  it('leaves a smooth display alone through shader warmup, a single hitch and idle gaps', () => {
    const density = new MotionResolution()
    for (let i = 0; i < 8; i++) expect(density.sample(.07, 2)).toBeUndefined()
    for (let i = 0; i < 120; i++) expect(density.sample(i === 17 ? .14 : 1 / 60, 2)).toBeUndefined()
    for (let i = 0; i < 25; i++) expect(density.sample(1 / 40, 2)).toBeUndefined()
    expect(density.sample(3, 2)).toBeUndefined()
    for (let i = 0; i < 60; i++) expect(density.sample(1 / 60, 2)).toBeUndefined()
  })
  it('uses refresh intervals even when the render callbacks arrive unevenly', () => {
    const density = new MotionResolution()
    for (let i = 0; i < 98; i++) expect(density.sample(.025, 2, i * 1000 / 60)).toBeUndefined()
    const limits = Array.from({ length: 60 }, (_, i) => density.sample(.016, 2, 98 * 1000 / 60 + i * 20))
    expect(limits.filter(value => value !== undefined)).toEqual([1.75])
  })
  it('responds to a missed refresh every 30 frames, without reacting to a single miss', () => {
    const density = new MotionResolution()
    for (let i = 0; i < 8; i++) density.sample(1 / 60, 2)
    const block = () => {
      for (let i = 0; i < 29; i++) expect(density.sample(1 / 60, 2)).toBeUndefined()
      return density.sample(1 / 30, 2)
    }
    expect(block()).toBeUndefined()
    expect(block()).toBe(1.875)
  })
  it('ignores refresh jitter on faster displays but responds to repeated stalls', () => {
    const density = new MotionResolution()
    for (let i = 0; i < 8; i++) density.sample(.014, 1.75)
    const block = (peak: number) => {
      for (let i = 0; i < 29; i++) expect(density.sample(.014, 1.75)).toBeUndefined()
      return density.sample(peak, 1.75)
    }
    expect(block(.023)).toBeUndefined()
    expect(block(.024)).toBeUndefined()
    expect(block(.034)).toBeUndefined()
    expect(block(.033)).toBe(1.625)
  })
  it('budgets by area, waits for the new size and never scales below 1.5', () => {
    const density = new MotionResolution()
    const window = (fps: number, dpr: number) =>
      Array.from({ length: 38 }, () => density.sample(1 / fps, dpr)).filter(limit => limit !== undefined)
    expect(window(50, 2)).toEqual([1.75])
    expect(window(42, 1.75)).toEqual([1.5])
    expect(window(24, 1.5)).toEqual([])
    expect(window(24, 1)).toEqual([])
  })
  it('ignores shader warmup, a hidden tab, isolated jank and a 30 Hz display', () => {
    const b = new RenderBudget()
    for (const dt of [.25, .35, .5, 1, 1, 4, .51]) expect(b.over(dt)).toBe(false)
    for (let i = 0; i < 240; i++) expect(b.over(i % 7 === 0 ? .18 : 1 / 30)).toBe(false)
    for (let i = 0; i < 6; i++) expect(b.over(.1)).toBe(false)
    b.reset()
    for (let i = 0; i < 6; i++) expect(b.over(.1)).toBe(false)
  })
  it('can cut rendering work before a slow orbit separates the hand and mechanism', () => {
    const b = new RenderBudget()
    for (let i = 0; i < 9; i++) expect(b.over(.16)).toBe(false)
    expect(b.over(.16)).toBe(true)
    expect(frameSeconds(1 / 12)).toBe(1 / 12)
    expect(frameSeconds(9)).toBe(.2)
  })
})
