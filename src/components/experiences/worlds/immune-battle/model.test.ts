import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { createClone, drawn, rest } from './clone'
import { antibodies, army, at, course, divisions, growth, hoursPerDivision, remembered, summary, trace } from './course'
import { spread } from './mesh'

vi.mock('./art/molecules.bin?url', () => ({ default: '' }))

const first = course('first'), second = course('second')
describe('fourteen days', () => {
  it('peaks and feels worst when volunteers do', () => {
    const { peak, worst, hottest } = summary(first)
    expect(peak).toBeGreaterThan(1.5); expect(peak).toBeLessThan(2.6)
    expect(worst).toBeGreaterThanOrEqual(2); expect(worst).toBeLessThanOrEqual(3.2)
    expect(hottest).toBeGreaterThan(38); expect(hottest).toBeLessThan(39.5)
  })
  it('is over sooner, and milder, the second time', () => {
    const a = summary(first), b = summary(second)
    expect(a.gone - b.gone).toBeGreaterThan(2); expect(b.most).toBeLessThan(a.most / 5); expect(b.hottest).toBeLessThan(37.5)
  })
  it('keeps every cell accounted for', () => {
    for (const run of [first, second]) for (const d of run) {
      for (const share of [d.healthy, d.guarded, d.caught, d.making, d.virus, d.alarm]) expect(share).toBeGreaterThanOrEqual(0)
      expect(d.healthy + d.guarded + d.caught + d.making).toBeLessThanOrEqual(1 + 1e-9)
    }
    // Cells that are lost stay lost.
    const left = first.map(d => d.healthy + d.guarded + d.caught + d.making); left.forEach((v, i) => { if (i) expect(v).toBeLessThanOrEqual(left[i - 1]! + 1e-9) })
  })
  it('does not depend on the step', () => {
    const rough = course('first', 1400)
    for (const day of [1, 2, 3, 5, 8]) expect(Math.abs(at(rough, day).virus - at(first, day).virus)).toBeLessThan(1e-3)
  })
  it('clears the virus with T cells and antibodies', () => { expect(at(first, 11).virus).toBeLessThan(trace * summary(first).most) })
})
describe('the army', () => {
  it('divides nineteen times in a week', () => {
    expect(divisions(growth.wakes)).toBe(0); expect(army(1, 'first')).toBe(1)
    expect(army(growth.wakes + growth.takes, 'first')).toBeCloseTo(2 ** 19, 0); expect(hoursPerDivision).toBeCloseTo(8.84, 2)
  })
  it('leaves about one in twenty to remember', () => { expect(remembered / 2 ** 19).toBeCloseTo(0.05, 3); expect(army(0, 'second')).toBe(remembered) })
  it('has antibodies late the first time and at once the second', () => { expect(antibodies(4, 'first')).toBe(0); expect(antibodies(13, 'first')).toBe(1); expect(antibodies(0, 'second')).toBeGreaterThan(0.3) })
})
describe('descendants of one cell', () => {
  const clone = createClone(); while (clone.more());
  it('doubles each time and never overlaps much', () => {
    for (const g of [0, 3, 7, drawn]) {
      const seen: number[][] = []; clone.each(g + rest, (_, x, y, z) => { seen.push([x, y, z]) }); expect(seen).toHaveLength(2 ** g)
      if (g < 9) for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(...seen[i]!.map((v, k) => v - seen[j]![k]!))).toBeGreaterThan(1.1)
    }
  })
  it('grows without a jump', () => { for (const x of [2, 5, 9]) expect(Math.abs(clone.reach(x + 1e-6) - clone.reach(x - 1e-6))).toBeLessThan(1e-3) })
})
describe('measured shapes', () => {
  it('unpacks to every protein, in nanometres', async () => {
    const { unpack } = await import('./molecules'), parts = unpack(gunzipSync(readFileSync(resolve(import.meta.dirname, 'art/molecules.bin'))))
    expect(parts.size).toBeGreaterThan(8)
    for (const { name, count, points } of parts.values()) { expect(points, name).toHaveLength(count * 3); for (const v of points) expect(Math.abs(v)).toBeLessThan(40) }
  })
  it('spreads spikes evenly', () => {
    const ways = spread(340); let least = 9
    for (let i = 0; i < ways.length; i++) for (let j = 0; j < i; j++) least = Math.min(least, ways[i]!.distanceTo(ways[j]!))
    expect(least).toBeGreaterThan(0.12)
  })
})
