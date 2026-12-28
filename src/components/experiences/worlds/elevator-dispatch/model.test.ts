import { describe, expect, it } from 'vitest'
import { ACCEL, CAPACITY, carAt, FLOORS, flight, LEVELS, morning, OPEN, rules, simulate, SPEED, START, travel, waits, ZONES, type Run } from './model'

const lobby = (run: Run) => run.people.filter(p => p.from === 1)

describe('one flight', () => {
  it('starts and stops gently, never passes the rated speed and arrives exactly', () => {
    for (const d of [3.6, 5, 10.8, 26.6]) {
      const f = flight(d); let last = 0, speed = 0
      for (let t = 0; t <= f.time + .001; t += .02) { const x = f.at(t), v = (x - last) / .02; expect(v).toBeLessThanOrEqual(SPEED + 1e-6); expect(v).toBeGreaterThanOrEqual(-1e-6); if (t > .02) expect(Math.abs(v - speed) / .02).toBeLessThan(ACCEL + .02); last = x; speed = v }
      expect(f.at(f.time)).toBeCloseTo(d); expect(f.at(0)).toBe(0)
    }
    expect(flight(26.6).time).toBeCloseTo(20.79, 1); expect(travel(1, 8)).toBeCloseTo(20.79 + START, 1)
  })
})

describe('the same morning under every rule', () => {
  const demand = morning(157, 75, 600)
  it.each(rules)('%s: everybody gets there, once, in a car with room', rule => {
    const run = simulate(demand, rule)
    expect(run.people).toHaveLength(demand.length)
    for (const p of run.people) { expect(p.board).toBeGreaterThan(p.at); expect(p.exit).toBeGreaterThan(p.board); expect(p.wait).toBeCloseTo(p.board - p.at) }
    for (let t = 0; t < run.end; t += 3) for (let c = 0; c < 3; c++) expect(run.people.filter(p => p.car === c && p.board <= t && p.exit > t).length).toBeLessThanOrEqual(CAPACITY)
  })
  it('people get in and out only through open doors on their own floor', () => {
    for (const rule of rules) { const run = simulate(demand, rule); for (const p of run.people) for (const [t, floor] of [[p.board, p.from], [p.exit, p.to]]) { const c = carAt(run.legs[p.car], run.from[p.car], t); expect(c.door).toBe(1); expect(c.y).toBeCloseTo(LEVELS[floor - 1]) } }
  })
  it('cars move without jumps and never with the doors open', () => {
    const run = simulate(demand, 'total')
    run.legs.forEach((legs, c) => { let y = LEVELS[run.from[c] - 1]; for (let t = 0; t < run.end; t += .25) { const now = carAt(legs, run.from[c], t); expect(Math.abs(now.y - y)).toBeLessThanOrEqual(SPEED * .25 + 1e-6); if (now.door > 0) expect(LEVELS.some(v => Math.abs(v - now.y) < 1e-6)).toBe(true); y = now.y } })
  })
  it('is repeatable, and the crowd never depends on the rule', () => {
    expect(simulate(demand, 'total')).toEqual(simulate(demand, 'total'))
    const arrivals = rules.map(r => simulate(demand, r).people.map(p => [p.at, p.from, p.to])); for (const a of arrivals) expect(a).toEqual(arrivals[0])
  })
})

describe('what the rules are for', () => {
  const mean = (rule: typeof rules[number], rush: number) => { let s = 0, m = 0; for (let k = 1; k <= 14; k++) { const w = waits(simulate(morning(k, rush, 420), rule)); s += w.mean; m = Math.max(m, w.max) } return { mean: s / 14, max: m } }
  it('adding up shortens the average, and patience shortens the longest wait for a few seconds more', () => {
    const near = mean('nearest', 75), total = mean('total', 75), fair = mean('fair', 75)
    expect(total.mean).toBeLessThan(near.mean * .85); expect(fair.max).toBeLessThan(total.max * .8); expect(fair.mean).toBeLessThan(total.mean * 1.25)
  })
  it('asking first carries more people out of a crowded lobby, with fewer stops per trip', () => {
    const up = [0, 0], stops = [0, 0]
    for (let k = 1; k <= 14; k++) (['total', 'ask'] as const).forEach((rule, i) => { const run = simulate(morning(k, 110, 480), rule); up[i] += lobby(run).filter(p => p.exit > 180 && p.exit < 480).length; const full = run.trips.filter(t => t.people > 5); stops[i] += full.reduce((a, t) => a + t.stops, 0) / full.length })
    expect(up[1]).toBeGreaterThan(up[0] * 1.12); expect(stops[1]).toBeLessThan(stops[0] * .7)
  })
  it('keeps its promise: people go in the lift they were told, to a floor it serves', () => {
    const run = simulate(morning(53, 110, 480), 'ask'); for (const p of run.people) { expect(p.car).toBe(p.told); if (p.from === 1) expect(p.car).toBe(ZONES[p.to - 2]) }
    expect(ZONES).toHaveLength(FLOORS - 1)
  })
})

it('stops for someone on the way even with people inside', () => {
  const starts = [{ floor: 2, riders: [{ to: 6 }, { to: 8 }] }, { floor: 8 }, { floor: 8 }]
  const run = simulate([{ at: 0, from: 4, to: 8 }], 'total', { starts, send: { id: 0, car: 0 } })
  expect(run.people[0].car).toBe(0); expect(run.stops.filter(s => s.car === 0).map(s => s.floor)).toEqual([4, 6, 8])
  expect(run.people[0].board).toBeCloseTo(travel(2, 4) + OPEN + .5, 1)
})
