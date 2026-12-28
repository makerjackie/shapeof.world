import { describe, expect, it } from 'vitest'

import { encodeShareState, decodeShareState } from '~/lib/share-state'
import { AWAY, ROWS, STEPS, WIDE, agreement, isRule, readPlace, rowsFor, rulesAt, viewFor } from './model'
import { FALCON, STARLING, STARLING_NEAR, reeds } from './shapes'

const SIZES = [[1440, 900], [1920, 1080], [390, 844], [360, 640], [844, 390], [667, 375], [820, 1180]] as const

describe('the way through the flock', () => {
  it('switches off one rule at a time, and only when asked', () => {
    for (const step of STEPS) {
      expect(rulesAt(step, false)).toEqual({ follow: true, space: true, stay: true })
      const off = Object.entries(rulesAt(step, true)).filter(([, on]) => !on).map(([id]) => id)
      expect(off).toEqual(isRule(step) ? [step] : [])
    }
  })

  it('brings a shared link back to the same step and the same switch', () => {
    for (const step of STEPS) for (const off of isRule(step) ? [true, false] : [false]) {
      const link = encodeShareState(off ? { step, off } : { step })
      expect(readPlace(decodeShareState(link))).toEqual({ step, done: off })
    }
  })

  it('opens older and broken links at the beginning', () => {
    for (const old of [undefined, '', 'sep:1.5,ali:0.2', 'step:vortex', 'preset:bird', '%%%', 'step:sky,off:1']) expect(readPlace(decodeShareState(old))).toEqual({ step: 'sky', done: false })
  })
})

describe('the picture', () => {
  it('has more than ten thousand birds on a computer and fewer on a phone', () => {
    expect(WIDE * ROWS[rowsFor(1440, 900, false)]).toBeGreaterThan(10_000)
    expect(WIDE * ROWS[rowsFor(390, 844, true)]).toBeLessThan(10_000)
    // Neighbours are kept as 16-bit names.
    expect(WIDE * ROWS[0]).toBeLessThan(65_535)
  })

  it('keeps the whole flock above the lake and inside the picture at every size', () => {
    for (const [w, h] of SIZES) for (const step of STEPS) {
      const view = viewFor(w, h, WIDE * ROWS[rowsFor(w, h, w < 900)], step), [rx, ry] = view.reach
      expect(view.x * w + rx * view.metre, `${w} right`).toBeLessThan(w * 1.02)
      expect(view.y * h + ry * view.metre, `${w} low`).toBeLessThan(view.horizon * h)
      expect(view.y * h - ry * view.metre, `${w} high`).toBeGreaterThan(h * 0.12)
      expect(view.near).toBeLessThan(AWAY / 4)
    }
  })

  it('moves the flock down when the words above it run long', () => {
    for (const [w, h, words] of [[390, 844, 230], [360, 640, 215], [360, 640, 285]] as const) {
      const view = viewFor(w, h, WIDE * ROWS[rowsFor(w, h, true)], 'sky', words), half = view.reach[1] * view.metre
      expect(view.y * h - half).toBeGreaterThan(words)
      expect(view.y * h + half).toBeLessThan(view.horizon * h * 1.02)
      // The one bird stands between the words and the buttons.
      const one = viewFor(w, h, 8192, 'seven', words, true).y * h
      expect(one).toBeGreaterThan(words + 60); expect(one).toBeLessThan(h - 150)
    }
  })

  it('gives every bird two wings that match, and a body between them', () => {
    for (const { points, count } of [STARLING, STARLING_NEAR, FALCON]) {
      expect(points.length).toBe(count * 5); expect(count % 3).toBe(0)
      const x = Array.from({ length: count }, (_, i) => points[i * 5])
      expect(Math.max(...x)).toBeCloseTo(0.5); expect(Math.min(...x)).toBeCloseTo(-0.5)
      // Every corner has its mirror image on the other side.
      const corner = (i: number, side: 1 | -1) => [side * points[i * 5], points[i * 5 + 1], points[i * 5 + 2]].map(v => v.toFixed(4)).join()
      const corners = new Set(x.map((_, i) => corner(i, 1)))
      expect(x.every((_, i) => corners.has(corner(i, -1)))).toBe(true)
    }
  })

  it('keeps the reeds low behind the buttons and tall at the sides', () => {
    const { points, count } = reeds(1.6, 0.33, 0.105)
    let middle = 0, side = 0
    for (let i = 0; i < count; i++) { const x = points[i * 6] / 1.6, y = points[i * 6 + 1]; if (x > 0.35 && x < 0.65) middle = Math.max(middle, y); else if (x < 0.06 || x > 0.94) side = Math.max(side, y) }
    expect(middle).toBeLessThan(0.2); expect(side).toBeGreaterThan(middle)
  })
})

it('measures how far the birds agree', () => {
  expect(agreement([3, 0, 0, 9, 8, 0, 0, 9])).toBeCloseTo(1)
  expect(agreement([1, 0, 0, 0, -1, 0, 0, 0])).toBeCloseTo(0)
})
