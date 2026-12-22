import { describe, expect, it } from 'vitest'
import { NOTES, SPOTS, STOPS } from './content'
import { BANK, deckHeight, earth, footing, fromBridge, halfWidth, RIVER, STREET, walkable } from './land'
import { ALL, FOUR, give, holds, THREE, type P } from './model'

const long = (p: readonly P[]) => p.slice(1).map((q, i) => Math.hypot(q.x - p[i]!.x, q.y - p[i]!.y))
describe('the woven arch', () => {
  it('spans about 18.5 m with timbers of about 7 m', () => {
    for (const row of [THREE, FOUR]) { expect(row[row.length - 1]!.x - row[0]!.x).toBeGreaterThan(17); for (const l of long(row)) expect(l).toBeLessThan(7.1) }
    expect(THREE).toHaveLength(4); expect(FOUR).toHaveLength(5)
  })
  it('falls when either row stands alone, and holds when both are woven', () => {
    expect(holds({ ...ALL, four: false })).toBe(false); expect(holds({ ...ALL, three: false })).toBe(false); expect(holds(ALL)).toBe(true)
  })
  it('needs every crossbeam', () => { for (let i = 0; i < 5; i++) expect(holds({ ...ALL, beams: ALL.beams.map((_, k) => k !== i) })).toBe(false) })
  it('bends more under more people, but only by a fraction of a millimetre', () => {
    expect(give(400).crown).toBeGreaterThan(give(100).crown); expect(give(400).crown).toBeLessThan(0.001)
  })
})
describe('the lie of the land', () => {
  it('keeps the street dry and lifts it over the river', () => {
    for (let s = 2; s < STREET.length; s += 3) { const p = STREET.point(s); expect(footing(p.x, p.z)).toBeGreaterThan(BANK - 0.7) }
    expect(footing(0, 0)).toBeCloseTo(deckHeight(0)); expect(earth(0, 0)).toBeLessThan(0)
  })
  it('leaves room for boats under the crown', () => { const mid = RIVER.near(0, 0).s; expect(halfWidth(mid) * 2).toBeGreaterThan(17); expect(deckHeight(0)).toBeGreaterThan(7) })
  it('lets people cross by the deck and not through the water', () => { const [x, z] = fromBridge(0, 0), q = RIVER.point(RIVER.near(0, 0).s + 50); expect(walkable([], x, z)).toBe(true); expect(walkable([], q.x, q.z)).toBe(false) })
})
describe('the scroll', () => {
  it('runs from right to left, as the painting is read', () => { const order = STOPS.map(s => s.px); expect([...order].sort((a, b) => b - a)).toEqual(order) })
  it('explains every dot', () => { for (const s of [...SPOTS, ...STOPS.flatMap(q => q.pins)]) expect(NOTES[s.note].text.length).toBeGreaterThan(10) })
})
