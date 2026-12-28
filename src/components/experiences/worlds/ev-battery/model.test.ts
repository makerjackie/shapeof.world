import { expect, it } from 'vitest'
import { ageing, CELL, CELLS, COLD, conductivity, flow, heating, LONGEST, minutesFor, MOVED_KG, NIGHT, NO_HELP, OLDEST, PACK_KWH, parked, plugged, stranded, THIEVES, trip, TURNS, USABLE, volts, WARM } from './model'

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
it('agrees with what the page says about the pack', () => {
  expect(CELLS).toBe(4224); expect(PACK_KWH).toBeCloseTo(76, 0); expect(MOVED_KG).toBeCloseTo(5.5, 1); expect(Math.round(TURNS)).toBe(19)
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
    const last = run.route[run.route.length - 1]
    expect(last.spent).toBeLessThanOrEqual(USABLE + 1e-6)
    expect(last.km).toBeCloseTo(run.left, 6)
    expect(last.spent * 100 / run.left).toBeCloseTo(run.per100, 6)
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

it('leaves more lithium behind with every degree of cold', () => {
  expect(stranded(WARM)).toBe(0); expect(stranded(COLD)).toBeGreaterThan(.15); expect(stranded(COLD)).toBeLessThan(.23); expect(flow(COLD)).toBeLessThan(.4)
  for (let t = COLD; t < WARM; t++) expect(stranded(t)).toBeGreaterThanOrEqual(stranded(t + 1))
})
it('takes as long over the last fifth as over the seven tenths before it', () => {
  expect(minutesFor(10, 80)).toBeCloseTo(32.3, 0); expect(minutesFor(80, 100) / minutesFor(10, 80)).toBeGreaterThan(.9); expect(minutesFor(80, 100) / minutesFor(10, 80)).toBeLessThan(1.1)
  let last = plugged(0); expect(last.soc).toBeCloseTo(.1); expect(plugged(LONGEST).soc).toBeGreaterThan(.99)
  for (let m = 1; m <= LONGEST; m++) { const now = plugged(m); expect(now.soc).toBeGreaterThan(last.soc); expect(now.kw).toBeLessThanOrEqual(last.kw); last = now }
})
it('gives less voltage in the cold for the same current', () => { for (let t = COLD; t < WARM; t += 5) expect(volts(4, t)).toBeLessThan(volts(4, t + 5)); expect(volts(0, 25, .5)).toBeCloseTo(3.72) })
it('fades by the average of the fleet', () => { expect(ageing(0)).toBe(1); expect(ageing(OLDEST)).toBeCloseTo(.77, 2) })
