import { describe, expect, it } from 'vitest'
import { curve, ribbon } from './threads'

const box = (left: number, top: number, w = 100, h = 60) => ({ left, top, right: left + w, bottom: top + h, x: left + w / 2, y: top + h / 2 })
const word = box(400, 300)

describe('lines of sight', () => {
  it('go over the top to a word on the same line', () => {
    const [a, b, c, d] = curve(word, box(100, 300), .5, 100, 'word')
    expect([a[1], d[1]]).toEqual([300, 300])
    expect(Math.max(b[1], c[1])).toBeLessThan(300)
    expect(d[0]).toBe(150)
  })
  it('run into a vessel beside or below the word', () => {
    expect(curve(word, box(700, 290), .5, 100, 'vessel')[1][1]).toBeLessThan(290)
    const below = curve(word, box(100, 500), .5, 100, 'vessel')
    expect([below[0][1], below[3][1]]).toEqual([360, 500])
  })
  it('go sideways to a seat far off, and down to one underneath', () => {
    expect(curve(word, box(900, 100, 20, 20), .5, 100, 'seat')[0][0]).toBe(506)
    expect(curve(word, box(480, 600, 20, 20), .5, 100, 'seat')[0][1]).toBe(360)
  })
  it('are as wide in the middle as the share they stand for', () => {
    const line = [[0, 0], [100, 0], [200, 0], [300, 0]] as const
    const ys = ribbon(line, 20, 1).match(/-?[\d.]+ -?[\d.]+/g)!.map(p => +p.split(' ')[1])
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(20, 1)
    const none = ribbon(line, 0, 1).match(/-?[\d.]+ -?[\d.]+/g)!.map(p => +p.split(' ')[1])
    expect(Math.max(...none.map(Math.abs))).toBe(0)
  })
})
