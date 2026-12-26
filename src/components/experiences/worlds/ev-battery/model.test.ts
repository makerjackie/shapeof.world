import { expect, it } from 'vitest'
import { atDistance, charging, heating, NIGHT, parked, USABLE, CELL, CELLS, charge, COLD, conductivity, CUT_OFF, ELECTRON_MG, FAST_KW, FULL_KW, MOVED_KG, NO_HELP, PACK_KWH, push, THIEVES, trip, TURNS, volts, WARM } from './model'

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

it('cools the parked pack more slowly than the cabin and uses it on departure', () => {
  const initial = parked(COLD, 0), dawn = parked(COLD, NIGHT)
  expect(initial).toEqual({ pack: 20, cabin: 21 })
  expect(dawn.pack).toBeGreaterThan(COLD)
  expect(dawn.pack).toBeLessThan(-12)
  expect(dawn.cabin).toBeCloseTo(COLD, 3)
  let last = trip(COLD, 'fast', NO_HELP, 0).left
  for (let hours = 1; hours <= NIGHT; hours++) {
    const cold = parked(COLD, hours), answer = trip(COLD, 'fast', NO_HELP, hours)
    expect(cold.pack).toBeGreaterThan(cold.cabin)
    expect(answer.route[0].pack).toBeCloseTo(cold.pack, 6)
    expect(answer.route[0].spent).toBe(0)
    expect(answer.left).toBeLessThanOrEqual(last + 1e-6)
    last = answer.left
  }
  expect(parked(25, 12)).toEqual({ pack: 25, cabin: 25 })
})

it('keeps grid preheat separate from energy removed from a full battery', () => {
  const cold = trip(-20), pre = trip(-20, 'fast', { ...NO_HELP, plug: true })
  expect(pre.grid).toBeGreaterThan(3)
  expect(pre.grid).toBeLessThan(6)
  expect(pre.route[0].pack).toBe(20)
  expect(pre.left).toBeGreaterThan(cold.left)
  expect(cold.grid).toBe(0)
  for (const run of [cold, pre]) {
    expect(run.route[0].spent).toBe(0)
    expect(atDistance(run, 1).spent).toBeLessThanOrEqual(USABLE + 1e-6)
    expect(atDistance(run, 1).spent * 100 / run.left).toBeCloseTo(run.per100, 6)
  }
})

it('returns the same km, energy and time at the beginning and end of a scrub', () => {
  for (const way of ['fast', 'city'] as const) {
    for (const t of [-20, -7, 5, 25]) {
      const answer = trip(t, way)
      let prev = atDistance(answer, -1)
      for (let k = 1; k <= 100; k++) {
        const next = atDistance(answer, k / 100)
        expect(next.km).toBeCloseTo(next.hours * (way === 'fast' ? 100 : 30), 6)
        expect(next.spent).toBeGreaterThan(prev.spent)
        expect(next.cabinHeat + next.packHeat).toBeLessThan(next.spent)
        prev = next
      }
      expect(prev.km).toBeCloseTo(answer.left, 7)
      expect(atDistance(answer, 2).km).toBe(answer.left)
    }
  }
})

it('moves less heat from outdoors in deep cold at the same comfort setting', () => {
  const pump = { ...NO_HELP, pump: true }
  const cold = heating(-20, pump), mild = heating(0, pump)
  expect(cold.cop).toBeLessThan(mild.cop)
  expect(cold.air).toBeLessThan(mild.air)
  for (const t of [-20, -10, 0, 15, 25]) {
    const on = heating(t, pump), off = heating(t, NO_HELP)
    expect(on.heat).toBeCloseTo(off.heat)
    expect(on.air + on.input).toBeCloseTo(on.heat)
    expect(on.input).toBeLessThanOrEqual(off.input)
    expect(off.air).toBe(0)
  }
})

it('shows a protected cold pack accepting a fraction of the request, and an illustrative uncontrolled cell separately', () => {
  for (let t = -10; t <= 35; t += 5) {
    const safe = charging(160, t), lab = charging(160, t, false)
    expect(safe.stuck).toBe(0)
    expect(safe.actual).toBeLessThanOrEqual(safe.limitKW)
    expect(safe.hours * safe.actual).toBeCloseTo(PACK_KWH * 0.7)
    expect(lab.actual).toBe(160)
    expect(lab.stuck > 1e-6).toBe(safe.capped)
  }
  expect(charging(160, -10).capped).toBe(true)
  expect(charging(160, 35).capped).toBe(false)
})
