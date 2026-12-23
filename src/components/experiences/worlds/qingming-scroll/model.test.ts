import { describe, expect, it } from 'vitest'
import { NOTES, SPOTS, STOPS } from './content'
import { BANK, deckHeight, earth, footing, fromBridge, halfWidth, onBridge, RIVER, STREET, walkable } from './land'
import { ALL, FOUR, give, holds, THREE, type P } from './model'
import { HELD, PROPS, propShapes } from './props'
import { buildTown } from './town'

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
describe('the people', () => {
  it('can hold everything they are given', () => { for (const id of PROPS) for (const s of propShapes(id)) expect(s!.tris).toBeGreaterThan(0); for (const id of Object.values(HELD).flat()) expect(PROPS).toContain(id) })
  it('stand on the ground, the deck, the towing path or a boat, never in the river', () => {
    const town = buildTown(1), inRiver = (x: number, z: number) => { const q = RIVER.near(x, z); return q.d < halfWidth(q.s) }, built = (x: number, z: number) => { const o = onBridge(x, z); return (o.s > 6.6 && o.s < 8.3 && Math.abs(o.t) < 15) || (Math.abs(o.s) < 15 && Math.abs(o.t) < 5.1) }, afloat = new Set(town.vessels.flatMap(v => [...v.crew.map(c => c.actor), ...(v.tow ?? [])])), wet = town.crowd.list.filter(a => !afloat.has(a) && !a.ride && !built(a.x, a.z) && inRiver(a.x, a.z))
    expect(wet.map(a => [a.kind, a.act, Math.round(a.x), Math.round(a.z)])).toEqual([])
  })
})
