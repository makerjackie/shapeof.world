import { expect, it } from 'vitest'
import { CELL, CELLS, charge, COLD, conductivity, CUT_OFF, ELECTRON_MG, FAST_KW, FULL_KW, MOVED_KG, NO_HELP, PACK_KWH, push, THIEVES, trip, TURNS, volts, WARM } from './model'

it('matches the measured conductivity of the liquid', () => {
  expect(conductivity(25)).toBeCloseTo(9.1, 0)
  expect(conductivity(-10)).toBeCloseTo(4.2, 0)
  for (let t = COLD; t < WARM; t++) expect(conductivity(t + 1)).toBeGreaterThan(conductivity(t))
})
it('loses about as much range as the AAA cars at -7 °C', () => {
  const less = (['fast', 'city'] as const).map(way => { const t = trip(-6.75, way); return 1 - t.left / t.full })
  expect((less[0] + less[1]) / 2).toBeGreaterThan(0.36); expect((less[0] + less[1]) / 2).toBeLessThan(0.46)
})
it('shares out the whole loss, and none of it on a mild day', () => {
  for (const way of ['fast', 'city'] as const) for (const t of [-20, -7, 0, 12, 25]) { const r = trip(t, way); expect(THIEVES.reduce((sum, k) => sum + r.lost[k], 0)).toBeCloseTo(r.full - r.left, 6); for (const k of THIEVES) expect(r.lost[k]).toBeGreaterThan(-0.5) }
  expect(Math.abs(trip(25).left - trip(25).full)).toBeLessThan(0.5)
})
it('gets shorter with every degree of cold and longer with every help', () => {
  for (const way of ['fast', 'city'] as const) for (let t = COLD; t < WARM; t++) { expect(trip(t + 1, way).left).toBeGreaterThanOrEqual(trip(t, way).left - 1e-6); if (t < 5) for (const k of ['plug', 'seats', 'pump'] as const) expect(trip(t, way, { ...NO_HELP, [k]: true }).left).toBeGreaterThan(trip(t, way).left) }
})
it('keeps the cell above its lowest voltage, and holds back only in the cold', () => {
  for (let t = COLD; t <= WARM; t += 5) { const p = push(FULL_KW, t); expect(p.volts).toBeGreaterThanOrEqual(CUT_OFF - 1e-3); expect(p.kilowatts).toBeLessThanOrEqual(FULL_KW + 0.5); expect(volts(p.amps, t)).toBeCloseTo(p.volts, 6) }
  expect(push(FULL_KW, 25).held).toBe(false); expect(push(FULL_KW, -20).held).toBe(true)
})
it('grows metal when a cold battery is charged fast, not when it is warm', () => {
  expect(charge(FAST_KW, -10).stuck).toBeGreaterThan(0.5); expect(charge(FAST_KW, 35).stuck).toBe(0); expect(charge(7, -10).stuck).toBe(0)
})
it('agrees with what the page says about the pack', () => {
  expect(CELLS).toBe(4224); expect(PACK_KWH).toBeCloseTo(76, 0); expect(MOVED_KG).toBeCloseTo(5.5, 1); expect(ELECTRON_MG).toBeCloseTo(4.5, 1); expect(Math.round(TURNS)).toBe(19)
  expect(CELL.copper + CELL.graphite + CELL.separator + CELL.cathode + CELL.aluminium).toBeCloseTo(200, -1)
})
