import { describe, expect, it } from 'vitest'
import {
  breakthroughAngle,
  cutterRate,
  beltEnd,
  beltStart,
  bounds,
  circle,
  clodAt,
  crossing,
  feedEnd,
  land,
  outlet,
  peeled,
  sequence,
  slope,
  stroke,
  travelTime,
} from './drive'
import { shield, screwFrom, screwTo } from './model'

describe('tunnel-shield drive and assembly', () => {
  it('uses every segment once and closes the tapered joints at both ends of the ring', () => {
    expect([...sequence].sort()).toEqual([0, 1, 2, 3, 4, 5])
    expect(sequence.at(-1)).toBe(0)
    const span = (index: number, x: number) => bounds(index, x).end - bounds(index, x).start
    for (const x of [-0.6, -0.373, 0, 0.264, 0.6]) {
      let angle = 0
      for (let k = 0; k < 6; k++) {
        const block = bounds(k, x)
        expect(block.end).toBeGreaterThan(block.start)
        const next = bounds((k + 1) % 6, x).start + (k === 5 ? circle : 0)
        expect(next).toBeCloseTo(block.end, 12)
        angle += span(k, x)
      }
      expect(angle).toBeCloseTo(circle, 12)
    }
    expect(span(0, -0.6)).toBeLessThan(span(0, 0.6))
    expect(span(1, -0.6)).toBeGreaterThan(span(1, 0.6))
    expect(span(5, -0.6)).toBeGreaterThan(span(5, 0.6))
    expect((shield.diameter - shield.liningOD) / 2).toBeCloseTo(0.14, 8)
  })

  it('moves a ring width from the stationary shoe and turns toward the shorter stroke', () => {
    const r = 2.89
    for (const u of [0, 0.16, 0.484, 0.817, 1])
      for (const direction of [-1, 0, 1]) {
        const left = stroke(u, direction, r),
          right = stroke(u, direction, -r)
        expect((left.length + right.length) * 0.5).toBeCloseTo(u * shield.width, 10)
        expect(Math.min(left.length, right.length)).toBeGreaterThanOrEqual(0)
        expect(Math.sign(right.length - left.length)).toBe(Math.sign(left.yaw) || 0)
        expect(left.length).toBeCloseTo(stroke(u, -direction, -r).length, 10)
      }
    expect(stroke(2, 0).length).toBe(shield.width)
  })

  it('follows a single continuous path through the chamber, screw, belt and wagon', () => {
    for (const t of [feedEnd, outlet, beltStart, beltEnd, land]) {
      const a = clodAt(t - 1e-8),
        b = clodAt(t + 1e-8)
      for (const axis of ['x', 'y', 'z', 'phase', 'distance'] as const) expect(b[axis]).toBeCloseTo(a[axis], 5)
    }
    const speed = clodAt(2).phase - clodAt(1).phase
    expect(clodAt(1).phase - clodAt(0).phase).toBeCloseTo(speed)
    expect(clodAt(8).phase - clodAt(7).phase).toBeCloseTo(speed)
    expect(clodAt(feedEnd).x).toBeCloseTo(screwTo[0])
    expect(clodAt(outlet).x).toBeCloseTo(screwFrom[0])
    for (let turn = 0; turn <= shield.flights; turn++) {
      const u = turn / shield.flights
      const p = clodAt(feedEnd + u * (outlet - feedEnd))
      expect(p.distance).toBeCloseTo(u * slope, 8)
      expect(p.phase).toBeCloseTo(turn * circle, 8)
    }
    expect(clodAt(land).y).toBeLessThan(clodAt(beltEnd).y)
    expect(clodAt(travelTime).x).toBeLessThan(-21)
    expect(clodAt(travelTime).x).toBeGreaterThan(-23.82)
  })

  it('registers roller contact before scraping, and stops without reversing in the pit', () => {
    const r = 1.817,
      phi = 0.881
    const center = -phi - Math.atan2(0.024, r)
    for (const dir of [-1, 1]) {
      expect(crossing(center - dir * 0.001, r, phi, dir, true)).toBeCloseTo(0.001)
      expect(crossing(center - dir * 0.001, r, phi, dir)).toBeGreaterThan(0.77)
    }
    const velocity = (t: number) => (breakthroughAngle(t) - breakthroughAngle(t + 0.001)) / 0.001
    expect(velocity(0)).toBeCloseTo(cutterRate, 8)
    expect(velocity(2.9)).toBeGreaterThan(velocity(3.5))
    expect(velocity(4.19)).toBeGreaterThan(0)
    expect(velocity(4.39)).toBe(0)
    expect(breakthroughAngle(15)).toBe(breakthroughAngle(4.39))
  })
  it('releases material only as a scraper comes round, then lets gravity take over', () => {
    const radius = 2.26,
      cut = 0.79
    for (const direction of [-1, 1]) {
      const contact = -(cut + Math.atan2(0.337, radius) * direction)
      expect(crossing(contact + direction * 0.01, radius, cut, direction)).toBeGreaterThan(1)
      expect(crossing(contact - direction * 0.01, radius, cut, direction)).toBeCloseTo(0.01, 10)
      const at = (age: number) => peeled(age, radius, cut, direction)
      expect(at(-1)).toEqual(at(0))
      expect(at(0.276).x).toBeLessThan(0)
      expect(at(0.54).y).toBeLessThan(at(0.276).y)
      expect(at(0.54).x).toBeLessThan(-0.46)
      expect(at(0.668).size).toBe(0)
    }
  })
})
