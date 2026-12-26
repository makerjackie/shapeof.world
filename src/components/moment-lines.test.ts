import { expect, it } from 'vitest'
import { cardLines } from './moment-lines'

const length = (s: string) => Array.from(s).length

it('keeps distances together and balances a two-line itinerary', () => {
  const lines = cardLines(length, 'JFK → PEK → WUH → ENH · 12,489 km', 31, 2)
  expect(lines).toHaveLength(2)
  expect(lines[1]).toContain('12,489 km')
  expect(lines[1].startsWith('→')).toBe(false)
  expect(Math.abs(lines[0].length-lines[1].length)).toBeLessThan(8)
})
it('keeps closing punctuation with Chinese copy and English names intact', () => {
  const chinese = cardLines(length, '如果北京首都机场关闭，武汉还能飞到纽约吗？', 12, 2)
  expect(chinese.join('')).toBe('如果北京首都机场关闭，武汉还能飞到纽约吗？')
  expect(chinese[1]).not.toMatch(/^[，？]/)
  const english = cardLines(length, 'How many changes from JFK to ENH?', 28, 2)
  expect(english.join(' ')).toBe('How many changes from JFK to ENH?')
  expect(english[1].length).toBeGreaterThan(10)
})
it('clamps a long airport name and does not cut a Unicode code point in half', () => {
  const clipped = cardLines(length, '☀️🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀', 5, 2)
  expect(clipped.at(-1)).toMatch(/…$/)
  for (const part of clipped) {
    expect(length(part)).toBeLessThanOrEqual(5)
    expect(() => encodeURIComponent(part)).not.toThrow()
  }
  expect(cardLines(length, 'Wind', 6, 2)).toEqual(['Wind'])
  expect(cardLines(length, 'ABCDEFGHIJKLMNOP', 7, 2)).toEqual(['ABCDEFG','HIJKLM…'])
})
