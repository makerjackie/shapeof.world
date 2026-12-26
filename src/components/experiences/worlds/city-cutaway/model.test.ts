import { describe, expect, it } from 'vitest'
import { advance, catchment as c, coolingDemand, depth, initialDrainage, poolVolume, pumpPower, rainRate, responses } from './model'

describe('two stores below the crossing', () => {
  it('converts millimetres per hour and a widening pool in SI units', () => {
    expect(rainRate(100)).toBeCloseTo(.1008)
    for (const d of [0, .0005, .02, .19]) expect(depth({ street: poolVolume(d) })).toBeCloseTo(d, 10)
  })
  it('accounts even for water spilling past the kerb at a full wet well', () => {
    let s = initialDrainage(78, 5)
    const held = s.street + s.well
    for (let i = 0; i < 300; i++) {
      s = advance(s, { rain: i < 200 ? 180 : 0, tide: (i % 47) / 46, clear: i % 7 !== 0 }, 9.875)
      expect(s.well).toBeGreaterThanOrEqual(0)
      expect(s.well).toBeLessThanOrEqual(c.wetWell)
      expect(s.street).toBeGreaterThanOrEqual(0)
      expect(s.street + s.well + s.outTotal + s.spillTotal).toBeCloseTo(held + s.rainTotal, 8)
    }
    expect(s.spillTotal).toBeGreaterThan(0)
    expect(s.street).toBeCloseTo(0, 8)
    expect(s.pumping).toBe(false)
  })
  it('clearing the inlet can start the pump while reducing standing water', () => {
    const storm = { rain: 84, tide: 1, clear: false }
    const start = initialDrainage(52, 2)
    const blocked = advance(start, storm, 75)
    const cleared = advance(start, { ...storm, clear: true }, 75)
    expect(blocked.pumping).toBe(false)
    expect(cleared.pumping).toBe(true)
    expect(cleared.street).toBeLessThan(start.street)
    expect(blocked.street).toBeGreaterThan(start.street)
    expect(responses(blocked).slowdown).toBeGreaterThan(responses(cleared).slowdown)
    expect(pumpPower(cleared.pumpRate)).toBeGreaterThan(0)
    expect(pumpPower(0)).toBe(0)
  })
  it('high water at the outlet limits drainage, including with a clear inlet', () => {
    const rain = { rain: 138, tide: 1, clear: true }
    const full = advance(initialDrainage(34, 13), rain, 400)
    const low = advance(initialDrainage(34, 13), { ...rain, tide: 0 }, 400)
    expect(full.street).toBeGreaterThan(low.street)
    expect(full.well).toBeCloseTo(c.wetWell)
    expect(low.well).toBeLessThan(c.pumpOn)
  })
  it('holds the pump state between levels, and never drains an empty basin', () => {
    const dry = { rain: 0, tide: 1, clear: true }
    const half = initialDrainage(0, 6)
    expect(advance(half, dry, 1).pumping).toBe(false)
    expect(advance({ ...half, pumping: true }, dry, 1).pumping).toBe(true)
    expect(advance(initialDrainage(0, 0), dry, 100).outTotal).toBe(0)
  })
  it('does not change the cooling load when stored ice is used', () => {
    const a = coolingDemand(false), b = coolingDemand(true)
    expect(a.heat).toBe(b.heat)
    expect(b.electric).toBeLessThan(a.electric)
    expect(b.electric).toBeGreaterThan(8)
    expect((b.electric - 8) * 5 + b.fromStore).toBeCloseTo(b.heat)
  })
})
