import { describe, expect, it } from 'vitest'
import { worlds } from '~/data/worlds'
import { getPublicWorldSummary } from '~/data/world-summaries'
import { DECADES, HIGH, keep, KNOWN, known, LOW, pace, raised, say, START } from './axis'
import { BOHR, CARBON, chargeRadius, column, density, nucleus, within } from './carbon'
import list from './art/plates.json'
import { AU, FAR, moon, path, planet, VOYAGER } from './sky'
import { MARKS } from './theatre'
import { stopAt, STOPS } from './words'

describe('the line', () => {
  it('takes 41 steps of ten from a carbon nucleus to all we can see', () => {
    expect(DECADES).toBe(41); expect(5.5e-15).toBeLessThan(10 ** LOW); expect(5.5e-15 * 10).toBeGreaterThan(10 ** LOW); expect(8.8e26).toBeLessThan(10 ** HIGH); expect(8.8e26 * 10).toBeGreaterThan(10 ** HIGH)
  })
  it('puts us closer to the nucleus, and makes the last step nine times all the others', () => {
    const us = Math.log10(1.7); expect(Math.floor(us) - LOW).toBe(14); expect(Math.round(HIGH - us)).toBe(27); expect((10 ** 27 - 10 ** 26) / (10 ** 26 - 10 ** -14)).toBeCloseTo(9, 6)
  })
  it('never leaves its ends', () => { expect(keep(99)).toBe(HIGH); expect(keep(-99)).toBe(LOW); expect(keep(START)).toBe(START); for (let x = LOW; x <= HIGH; x += 0.1) { expect(pace(x)).toBeGreaterThan(0.4); expect(pace(x)).toBeLessThan(0.95) } })
  it('says sizes the way people do', () => {
    expect(say(1.7, false)).toEqual(['1.7', '米']); expect(say(6.2e-15, false)).toEqual(['6.2', '飞米']); expect(say(9.4607e15, false)).toEqual(['1', '光年']); expect(say(2.5e6 * 9.4607e15, true)).toEqual(['2.5', 'million light-years']); expect(say(1.496e11, false)).toEqual(['1.5', '亿公里']); expect(raised(-14)).toBe('10⁻¹⁴'); expect(raised(27)).toBe('10²⁷')
  })
  it('always has something familiar of a fitting size', () => {
    for (let i = 1; i < KNOWN.length; i++) expect(KNOWN[i][0]).toBeGreaterThan(KNOWN[i - 1][0])
    let was = -1; for (let x = LOW; x <= HIGH; x += 0.02) { was = known(x, was); const share = KNOWN[was][0] / 10 ** x; expect(share, `${x}`).toBeGreaterThan(0.03); expect(share, `${x}`).toBeLessThan(0.6) }
  })
  it('has words for every place, and doors to worlds that exist', () => {
    expect(STOPS[0].from).toBeLessThan(LOW); for (let i = 1; i < STOPS.length; i++) expect(STOPS[i].from).toBeGreaterThan(STOPS[i - 1].from); expect(stopAt(START)).toBe(STOPS.findIndex(s => s.title === '人，在这里')); expect(stopAt(HIGH)).toBe(STOPS.length - 1)
    const ids = new Set(worlds.map(w => w.id)); for (const s of STOPS) if (s.door) { expect(ids.has(s.door), s.door).toBe(true); expect(getPublicWorldSummary(s.door), s.door).toBeDefined() }
    expect(new Set(MARKS.map(m => m.id)).size).toBe(MARKS.length); for (const m of MARKS) expect(m.to).toBeGreaterThan(m.from)
  })
})
describe('the pictures', () => {
  it('sit one inside the next with no gap', () => {
    // The empty stretch between the stars and the Earth is drawn live, and so are the galaxies between the web and our own; the cells lie under the skin that is cut away.
    for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], r = a.size / b.size; if ((a.kind === 'galaxy' && b.kind === 'ground') || (a.kind === 'web' && b.kind === 'galaxy')) continue; if (a.kind === 'skin' && b.kind === 'cells') { expect(r).toBeGreaterThan(0.4); continue } expect(r, b.name).toBeGreaterThan(1.4); expect(r, b.name).toBeLessThan(3.6) }
    expect(list.length).toBeLessThanOrEqual(64); expect(new Set(list.map(p => p.tile)).size).toBe(list.length)
  })
  it('lean about a point close to their own surface, so the eye can move without dragging in their edges', () => {
    for (const p of list as { size: number; name: string; z?: number[] }[]) if (p.z) { expect(p.z[1], p.name).toBeGreaterThan(p.z[0]); expect(Math.max(...p.z.map(Math.abs)) / p.size, p.name).toBeLessThan(0.65) }
  })
})
describe('the sky at 16:40 on 25 July 2026', () => {
  it('has the Sun, the Moon and the planets where they belong', () => {
    const e = planet('earth'), sun = e.map(v => -v / Math.hypot(...e)); expect(Math.hypot(...e)).toBeCloseTo(1.0156, 2); expect(sun[0]).toBeCloseTo(-0.8764, 2); expect(sun[1]).toBeCloseTo(0.1161, 2); expect(sun[2]).toBeCloseTo(0.4673, 2)
    expect(Math.hypot(...planet('neptune'))).toBeCloseTo(29.9, 0); const m = Math.hypot(...moon()); expect(m).toBeGreaterThan(3.56e8); expect(m).toBeLessThan(4.07e8); expect(Math.hypot(...VOYAGER)).toBeCloseTo(171, 0); expect(AU).toBeCloseTo(1.496e11, -8)
    const [now] = path(FAR.sedna, 4); expect(Math.hypot(...now)).toBeGreaterThan(75); expect(Math.hypot(...now)).toBeLessThan(90)
  })
})
describe('a carbon atom', () => {
  it('has six electrons, in two layers', () => {
    expect(within(40)).toBeCloseTo(6, 2); const peaks: number[] = []; let was = 0, rising = true
    for (let i = 1; i < 4000; i++) { const r = i * 0.001, v = r * r * density(r); if (rising && v < was) peaks.push(r); rising = v >= was; was = v } expect(peaks.length).toBe(2)
    for (let b = 0.01; b < 6; b *= 1.4) expect(column(b)).toBeGreaterThan(column(b * 1.4)); expect((3.4e-10 / 5.5e-15) * 1).toBeGreaterThan(5e4); expect(BOHR).toBeCloseTo(5.29e-11, 13)
  })
  it('has a nucleus of the measured size', () => { const all = nucleus(); expect(all.filter(n => n.proton)).toHaveLength(6); expect(all).toHaveLength(12); expect(chargeRadius(all)).toBeCloseTo(CARBON, 3) })
})
