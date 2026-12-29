import { describe, expect, it } from 'vitest'
import { clamp, endOf, isTall, kindOf, lookOf, mountain, opening, packDeed, pine, ridgeOf, seat, shore, unitOf, unpackDeed, walk, type Marks, type Pt } from './shanshui'

const desk = { width: 1440, height: 900 }, phone = { width: 390, height: 844 }
const line: Pt[] = [{ x: 200, y: 500 }, { x: 700, y: 480 }, { x: 1200, y: 500 }]
const sound = (marks: Marks) => [...marks.dabs, ...marks.falls].every(m => [m.a.x, m.a.y, m.b.x, m.b.y, m.ink, m.water, m.t, m.seed].every(Number.isFinite) && m.ink >= 0 && m.water >= 0 && m.t >= 0)

describe('ink landscape', () => {
  it('makes ink paler, wetter and less textured as water is added', () => {
    let last = lookOf(0)
    for (let w = .1; w <= 1; w += .1) {
      const look = lookOf(w)
      expect(look.ink).toBeLessThan(last.ink)
      expect(look.wet).toBeGreaterThan(last.wet)
      expect(look.dry).toBeLessThanOrEqual(last.dry)
      expect(look.texture).toBeLessThan(last.texture)
      last = look
    }
  })
  it('puts texture strokes on a dry mountain and none on a wet one', () => {
    const dry = mountain(line, .05, 1, 7, 0), wet = mountain(line, 1, 1, 7, 0)
    expect(dry.dabs.length).toBeGreaterThan(wet.dabs.length * 4)
    expect(Math.max(...wet.falls.map(f => f.ink))).toBeLessThan(1)
  })
  it('turns a flat swipe into peaks that never sink below the hand, and brings the end down', () => {
    const ridge = ridgeOf(line, .3, 1, 11), heights = ridge.map(p => 500 - p.y)
    expect(Math.max(...heights)).toBeGreaterThan(40)
    expect(Math.min(...heights)).toBeGreaterThan(-25)
    expect(Math.abs(heights[heights.length - 1])).toBeLessThan(12)
    // What is already on the paper does not move while the hand goes on.
    const early = ridgeOf(line.slice(0, 2), .3, 1, 11, false), whole = ridgeOf(line, .3, 1, 11, false)
    expect(whole.slice(0, early.length - 1)).toEqual(early.slice(0, -1))
  })
  it('paints the same picture again from the same seed', () => {
    expect(mountain(line, .1, 1, 5, 0)).toEqual(mountain(line, .1, 1, 5, 0))
    expect(pine(300, 700, 300, .05, 9, 0)).toEqual(pine(300, 700, 300, .05, 9, 0))
  })
  it('stands a pine on the ridge that is already there', () => {
    const foot = seat(line, .05, 1, 5, 760), ridge = ridgeOf(line, .05, 1, 5)
    expect(Math.abs(foot.x - 760)).toBeLessThan(6)
    expect(ridge.some(p => p.x === foot.x && Math.abs(foot.y - p.y) < 6)).toBe(true)
    expect(sound(shore(100, 900, 600, .1, 1, 3, 0))).toBe(true)
  })
  it('reads a stroke across as a mountain, upright as a pine, a tap as birds above or a boat below', () => {
    expect(kindOf(line, desk)).toBe('mountain')
    expect(kindOf([{ x: 300, y: 700 }, { x: 330, y: 380 }], desk)).toBe('pine')
    expect(kindOf([{ x: 300, y: 200 }], desk)).toBe('birds')
    expect(kindOf([{ x: 300, y: 700 }, { x: 303, y: 702 }], desk)).toBe('boat')
  })
  it('keeps the opening whole and short on every screen', () => {
    for (const paper of [desk, phone, { width: 844, height: 390 }, { width: 360, height: 640 }]) {
      const marks = opening(paper)
      expect(sound(marks)).toBe(true)
      expect(endOf(marks)).toBeLessThan(12)
      expect(marks.dabs.length).toBeGreaterThan(300)
    }
    expect(isTall(phone)).toBe(true)
    expect(unitOf(desk)).toBeGreaterThan(unitOf(phone))
  })
  it('spaces points evenly whatever the hand does', () => {
    const points = walk([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 33 }], 5)
    for (let i = 1; i < points.length; i++) expect(Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)).toBeLessThanOrEqual(5.001)
    expect(clamp(3)).toBe(1)
  })
  it('puts a stroke into a link and gets it back, and ignores anything else', () => {
    const path = Array.from({ length: 40 }, (_, i) => ({ x: i / 40, y: .5 + .1 * Math.sin(i / 6) })), text = packDeed({ path, water: .9, seed: 777 }), back = unpackDeed(text)!
    expect(text.length).toBeLessThanOrEqual(39)
    expect(back.seed).toBe(777)
    expect(back.water).toBeCloseTo(.9, 1)
    expect(back.path).toHaveLength(9)
    expect(back.path[0].x).toBeCloseTo(0, 2)
    expect(back.path[8].x).toBeCloseTo(39 / 40, 2)
    expect(unpackDeed(packDeed({ path: [{ x: .3, y: .7 }], water: .1, seed: 5 }))!.path).toHaveLength(1)
    for (const bad of [undefined, '', 'step', '<script>', 'zzzzzzzz', 'z'.repeat(80)]) expect(unpackDeed(bad)).toBeNull()
  })
})
