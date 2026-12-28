import { describe, expect, it } from 'vitest'
import { FOLDED, HEAD_ENDS, message, outcome, read, swap, WEAK, WEAK_WORD, wordAt, words } from './code'
import { plan } from './copier'
import { FULL_RATE, MOST_PULL, rateAgainst, STALL, stand, STEP, Walk } from './gait'
import { bare, iron, skin } from './molecules'

describe('walking', () => {
  it('takes one step of 8 nm for each ATP and stops without any', () => {
    const walk = new Walk()
    for (let i = 0; i < 300; i++) walk.step(1 / 60)
    expect(walk.walked).toBe(0)
    walk.feed(); walk.feed()
    for (let i = 0; i < 300; i++) walk.step(1 / 60)
    expect(walk.walked).toBe(2)
    expect(walk.eaten).toBe(2)
  })

  it('keeps one foot on the road and moves the other by two steps', () => {
    const before = stand(4), after = stand(5)
    const moved = before.feet.map((foot, i) => after.feet[i].x - foot.x).sort((a, b) => a - b)
    expect(moved[0]).toBeCloseTo(0)
    expect(moved[1]).toBeCloseTo(STEP * 2)
    expect(stand(4.5).feet.filter(foot => foot.lift === 0)).toHaveLength(1)
  })

  it('reaches the measured speed when it walks by itself', () => {
    const walk = new Walk(); walk.rate = FULL_RATE
    for (let i = 0; i < 600; i++) walk.step(1 / 60)
    expect(walk.walked * STEP / 10).toBeGreaterThan(780)
    expect(walk.walked * STEP / 10).toBeLessThan(850)
  })

  it('slows under a pull, stalls and then backs off', () => {
    expect(rateAgainst(0)).toBe(FULL_RATE)
    expect(rateAgainst(STALL / 2)).toBeCloseTo(FULL_RATE / 2)
    expect(rateAgainst(STALL)).toBeCloseTo(0)
    expect(rateAgainst(MOST_PULL)).toBeLessThan(0)
  })
})

describe('the message', () => {
  it('is a whole number of words, starts with methionine and holds no early stop', () => {
    expect(message.length % 3).toBe(0)
    expect(words).toBeGreaterThan(FOLDED)
    expect(read(wordAt(1))).toBe('M')
    expect(Array.from({ length: words }, (_, i) => read(wordAt(i + 1)))).not.toContain('*')
    expect(HEAD_ENDS).toBeLessThan(FOLDED)
  })

  it('follows the genetic code', () => {
    expect(read('AUG')).toBe('M'); expect(read('UGG')).toBe('W'); expect(read('AAA')).toBe('K'); expect(read('GGC')).toBe('G')
    expect(['UAA', 'UAG', 'UGA'].map(read)).toEqual(['*', '*', '*'])
  })

  it('knows what a change of word 280 does', () => {
    expect(WEAK_WORD).toBe('CGU'); expect(read(wordAt(WEAK))).toBe('R')
    for (const letter of ['A', 'U', 'G', 'C'] as const) expect(outcome(swap(WEAK_WORD, 2, letter))).toBe('same')
    expect(outcome('UGU')).toBe('ill'); expect(outcome('CAU')).toBe('ill'); expect(outcome('CUU')).toBe('ill')
    expect(outcome('UGA')).toBe('stub'); expect(outcome('GGU')).toBe('unknown')
  })

  it('is copied from DNA with T in the place of U', () => {
    expect(Array.from({ length: 30 }, (_, i) => plan(i)).join('')).toBe(message.slice(0, 30).replaceAll('U', 'T'))
    expect(plan(-1)).toBe(message.at(-1)!.replace('U', 'T'))
  })
})

describe('the skin of the person', () => {
  it('loses its creases and keeps its size', () => {
    const s = bare(), far = (i: number) => Math.hypot(s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2]); skin([-4, -4, -4, 4, 4, 4], { step: 0.2, blur: 0.2, level: 0, form: (x, y, z) => 3 - Math.hypot(x, y, z) }, s)
    const n = s.at.length / 3, spread = () => { const all = Array.from({ length: n }, (_, i) => far(i)), mean = all.reduce((a, b) => a + b) / n; return { mean, off: Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / n) } }
    // Every corner is pushed in or out by up to a third of the grid, the way a cloud of points leaves it.
    for (let i = 0; i < n; i++) { const by = 1 + 0.02 * Math.sin(i * 12.9898 + Math.sin(i * 78.233) * 9); for (let k = 0; k < 3; k++) s.at[i * 3 + k] *= by }
    const before = spread(); iron(s, 24); const after = spread()
    expect(before.off).toBeGreaterThan(0.03); expect(after.off).toBeLessThan(before.off * 0.4); expect(after.mean).toBeCloseTo(before.mean, 1)
    for (let i = 0; i < n; i += 37) expect((s.at[i * 3] * s.out[i * 3] + s.at[i * 3 + 1] * s.out[i * 3 + 1] + s.at[i * 3 + 2] * s.out[i * 3 + 2]) / far(i)).toBeGreaterThan(0.97)
  })
})
