import { recordings } from './recordings'
import { describe, expect, it } from 'vitest'

import { alongTheCurve, Chart, CIRCLE, corners, curveAt, ends, HEAPS, heapArea, onTheSpot, pull, pullInSteps, strips, STRIP_TENTHS, THREE_POINTS, unionArea, type Pose } from './needle'

const sweep = (way: (u: number) => Pose, steps = 400) => {
  const chart = new Chart()
  for (let i = 0; i < steps; i++) chart.sweep(way(i / steps), way((i + 1) / steps))
  return chart.tenths
}

describe('ways of turning', () => {
  it('end with the pole end for end', () => {
    for (const way of [onTheSpot, alongTheCurve]) {
      const [tail, head] = ends(way(0)), [tailAfter, headAfter] = ends(way(1))
      expect(headAfter.x).toBeCloseTo(tail.x)
      expect(headAfter.y).toBeCloseTo(tail.y)
      expect(tailAfter.x).toBeCloseTo(head.x)
      expect(tailAfter.y).toBeCloseTo(head.y)
    }
  })

  it('on the spot clears the whole circle, ten tenths', () => {
    expect(sweep(onTheSpot)).toBeGreaterThan(9.9)
    expect(sweep(onTheSpot)).toBeLessThan(10.1)
  })

  it('along the curve clears half of it', () => {
    expect(THREE_POINTS / CIRCLE).toBeCloseTo(0.5)
    expect(sweep(alongTheCurve)).toBeGreaterThan(4.9)
    expect(sweep(alongTheCurve)).toBeLessThan(5.15)
  })

  it('keeps both tips of the pole on the three-pointed curve', () => {
    const curve = Array.from({ length: 6000 }, (_, i) => curveAt((i / 6000) * Math.PI * 2))
    for (let u = 0; u <= 1; u += 0.05) for (const tip of ends(alongTheCurve(u))) {
      expect(Math.min(...curve.map(p => Math.hypot(p.x - tip.x, p.y - tip.y)))).toBeLessThan(0.002)
    }
    // The curve encloses π/8 for a pole of length one.
    const area = Math.abs(curve.reduce((sum, p, i) => { const q = curve[(i + 1) % curve.length]; return sum + (p.x * q.y - q.x * p.y) / 2 }, 0))
    expect(area).toBeCloseTo(Math.PI / 8, 4)
  })
})

describe('strips', () => {
  it('still hold every direction of the triangle, and a whole pole', () => {
    const list = strips(6), slope = (foot: number, tip: number) => foot - tip
    expect(slope(list[0].low, list[0].tip)).toBeCloseTo(-1 / Math.sqrt(3))
    expect(slope(list.at(-1)!.high, list.at(-1)!.tip)).toBeCloseTo(1 / Math.sqrt(3))
    for (let i = 1; i < list.length; i++) expect(slope(list[i].low, list[i].tip)).toBeCloseTo(slope(list[i - 1].high, list[i - 1].tip))
    // Every side is at least one pole long, because the triangle is one pole high.
    for (const { low, high, tip } of list) expect(Math.min(Math.hypot(low - tip, 1), Math.hypot(high - tip, 1))).toBeGreaterThanOrEqual(1)
  })

  it('take 2 / (cuts + 2) of the triangle', () => {
    for (const cuts of [0, 1, 3, 5, 7]) {
      const flat = strips(cuts).map(({ low, high, tip }) => [{ x: low, y: 0 }, { x: high, y: 0 }, { x: tip, y: 1 }] as const)
      expect(unionArea(flat, 500) / heapArea(cuts)).toBeCloseTo(1, 2)
    }
  })

  it('all three heaps together clear what the page says', () => {
    for (const cuts of [0, 2, 4, 5, 6, 7]) {
      const all = Array.from({ length: HEAPS }, (_, heap) => strips(cuts).map(strip => corners(strip, heap))).flat()
      expect(Math.abs((unionArea(all, 260) / CIRCLE) * 10 - STRIP_TENTHS[cuts])).toBeLessThan(0.08)
    }
  }, 20_000)

  it('is measured to the end of the table at the finest cut', () => {
    const all = Array.from({ length: HEAPS }, (_, heap) => strips(10).map(strip => corners(strip, heap))).flat()
    expect(Math.abs((unionArea(all, 120) / CIRCLE) * 10 - STRIP_TENTHS[10])).toBeLessThan(0.1)
  }, 20_000)

  it('say what the words say: worse than the curve at first, better from 64 strips on, never nothing', () => {
    expect(STRIP_TENTHS[5]).toBeGreaterThan(5)
    expect(STRIP_TENTHS[6]).toBeLessThan(5)
    expect(2 ** 6).toBe(64)
    expect(STRIP_TENTHS[10]).toBeCloseTo(3.3, 1)
    for (let i = 1; i < STRIP_TENTHS.length; i++) expect(STRIP_TENTHS[i]).toBeLessThan(STRIP_TENTHS[i - 1])
    expect(heapArea(1e6)).toBeLessThan(1e-5)
    expect(heapArea(1e6)).toBeGreaterThan(0)
  })
})

describe('pulling the pole', () => {
  const start: Pose = { x: 0, y: 0, a: 0 }
  it('slides without turning when held in the middle', () => {
    expect(pull(start, 0, 0.1, 0.2)).toEqual({ x: 0.1, y: 0.2, a: 0 })
  })
  it('keeps the held point under the hand and swings round when held at the tip', () => {
    const next = pull(start, 0.5, 0.02, 0.05)
    expect(next.x + Math.cos(next.a) * 0.5).toBeCloseTo(0.52)
    expect(next.y + Math.sin(next.a) * 0.5).toBeCloseTo(0.05)
    expect(next.a).toBeGreaterThan(0.05)
  })
  it('sliding along itself clears no snow', () => {
    const chart = new Chart()
    let pose = start
    for (const next of pullInSteps(pose, 0.5, 0.6, 0)) { chart.sweep(pose, next); pose = next }
    expect(chart.tenths).toBeLessThan(0.05)
  })
})

it('keeps the snow silent between a grab and the end of a hand turn', () => {
  expect(Object.keys(recordings)).toEqual(['snow', 'tip'])
  for (const set of Object.values(recordings)) {
    expect(set).toHaveLength(3)
    for (const { cut: [a, b] } of set) expect(b - a).toBeLessThan(.51)
  }
})
