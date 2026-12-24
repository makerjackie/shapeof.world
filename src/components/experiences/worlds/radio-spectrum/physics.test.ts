import { describe, expect, it } from 'vitest'
import { bars, firstMetre, heard, leak, LIMIT, medium, meshLoss, OVEN_WATTS, REAL_HOLE, ROUTER_AT_1M, ROUTER_WATTS, speed, SUN, wallLossAround, wavelength, WIFI_HIGH, WIFI_LOW } from './physics'

describe('waves', () => {
  it('measures them', () => { expect(wavelength(WIFI_LOW)).toBeCloseTo(0.123, 3); expect(wavelength(WIFI_HIGH)).toBeCloseTo(0.0577, 3); expect(wavelength(100e6)).toBeCloseTo(3, 1) })
  it('loses more of the short one in concrete, hardly more in wood', () => {
    const slab = [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround('concrete', 0.15, f)), wall = [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround('concrete', 0.2, f)), door = [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround('wood', 0.04, f))
    console.log({ slab, wall, door, brick: [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround('brick', 0.12, f)), glass: [WIFI_LOW, WIFI_HIGH].map(f => wallLossAround('glass', 0.004, f)) })
    expect(slab[0]).toBeGreaterThan(9); expect(slab[0]).toBeLessThan(15); expect(slab[1] - slab[0]).toBeGreaterThan(6); expect(wall[1] - wall[0]).toBeGreaterThan(9); expect(door[1]).toBeLessThan(3)
  })
  it('knows tissue and water', () => { const m = medium('flesh', 2.45e9), w = medium('water', 2.45e9); console.log(m, w); expect(m.epsilon).toBeGreaterThan(48); expect(m.epsilon).toBeLessThan(56); expect(m.sigma).toBeGreaterThan(1.3); expect(m.sigma).toBeLessThan(2.1); expect(w.epsilon).toBeGreaterThan(74); expect(w.epsilon).toBeLessThan(80) })
})
describe('the phone', () => {
  it('hears a router across a metre', () => { expect(firstMetre(WIFI_LOW)).toBeCloseTo(40.2, 1); expect(heard(1, WIFI_LOW)).toBeCloseTo(-20.2, 1); expect(bars(-50)).toBe(4); expect(bars(-90)).toBe(0) })
  it('goes faster on the short wave when it is close, slower when it is far', () => { console.log(speed(-40, WIFI_LOW), speed(-40, WIFI_HIGH)); expect(speed(-40, WIFI_HIGH) / speed(-40, WIFI_LOW)).toBeCloseTo(4.19, 1); expect(speed(-60, WIFI_LOW)).toBeGreaterThan(speed(-76, WIFI_HIGH)); expect(speed(-95, WIFI_LOW)).toBe(0) })
})
describe('the oven', () => {
  it('keeps nearly everything in', () => { console.log('mesh', meshLoss(REAL_HOLE), leak(REAL_HOLE), leak(0.01), leak(0.03), leak(0.06)); expect(leak(REAL_HOLE)).toBeLessThan(0.05); expect(leak(0.06)).toBeGreaterThan(100); expect(leak(0.06)).toBeLessThan(400); for (let d = 0.001; d < 0.06; d += 0.001) expect(leak(d + 0.001)).toBeGreaterThanOrEqual(leak(d)) })
  it('compares', () => { expect(OVEN_WATTS / ROUTER_WATTS).toBe(10000); expect(SUN / ROUTER_AT_1M).toBeGreaterThan(1.2e5); expect(LIMIT / ROUTER_AT_1M).toBeGreaterThan(1200) })
})
