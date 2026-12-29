import { describe, expect, it } from 'vitest'
import { FAR, kgAt, LEVELS, levelAt, NEAR, SECONDS, sayKg, sayWidth, widthAt } from './journey'

describe('the way into a proton', () => {
  it('goes in without ever turning back, from a bathroom to inside a proton', () => {
    let last = widthAt(0)
    expect(last).toBeCloseTo(FAR, 6)
    for (let s = 0.05; s <= SECONDS + 0.001; s += 0.05) { const now = widthAt(s); expect(now, `at ${s} s`).toBeLessThanOrEqual(last + 1e-9); last = now }
    expect(last).toBeCloseTo(NEAR, 6)
    expect(10 ** last).toBeGreaterThan(1.7e-15) // a proton is 1.68 fm across
    expect(10 ** last).toBeLessThan(4e-15)
    expect(widthAt(-5)).toBe(FAR)
    expect(widthAt(99)).toBeCloseTo(NEAR, 6)
  })
  it('passes every level once, in order, and stays long enough to read it', () => {
    const seen: [string, number][] = []
    for (let s = 0; s <= SECONDS; s += 0.05) { const level = levelAt(widthAt(s)); if (seen.at(-1)?.[0] !== level) seen.push([level, s]) }
    expect(seen.map(x => x[0])).toEqual([...LEVELS])
    seen.forEach(([level, from], i) => { if (i > 0) expect((seen[i + 1]?.[1] ?? SECONDS) - from, level).toBeGreaterThan(1.1) })
  })
  it('names widths in units people can say', () => {
    expect(sayWidth(-1.47, false)).toBe('3 厘米')
    expect(sayWidth(-3.95, true)).toBe('100 µm')
    expect(sayWidth(-9.3, true)).toBe('500 pm')
    expect(sayWidth(-14.7, false)).toBe('2 飞米')
  })
})

describe('the scale', () => {
  it('falls from 60 kg to what quarks and electrons weigh, and no further', () => {
    expect(kgAt(1)).toBe(60)
    expect(sayKg(kgAt(0))).toBe('0.67')
    expect(kgAt(-1)).toBe(kgAt(0))
    expect(kgAt(2)).toBe(60)
    expect(sayKg(59.98)).toBe('60')
    expect(sayKg(7.31)).toBe('7.3')
  })
})
