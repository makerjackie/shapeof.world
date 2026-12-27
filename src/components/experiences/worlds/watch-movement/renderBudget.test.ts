import { describe, expect, it } from 'vitest'
import { frameSeconds, RenderBudget } from './renderBudget'

describe('render cost of the watch', () => {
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
