import { describe, expect, it } from 'vitest'
import {
  CAPACITY, DECISION, MARKED, SEEDS, dispatch, frameAt, morning, recommend, simulate,
  type Run,
} from './index'

describe('one lift, one call', () => {
  it('counts travel and door time separately from the ride', () => {
    const run = dispatch([{ floor: 3 }], [{ at: 0, from: 1, to: 2 }], 'nearest',
      { time: 0, car: 0, floor: 1 })
    expect(frameAt(run, 1).cars[0].floor).toBe(2.5)
    expect(frameAt(run, 4.5).cars[0].door).toBe(0.5)
    expect(frameAt(run, 5).riding).toEqual(run.people)
    expect(run.people[0]).toMatchObject({ board: 5, wait: 5, exit: 11 })
    expect(run.stats.mean).toBe(5)
    expect(run.duration).toBe(14)
  })
})

describe('service rules', () => {
  it('parks an idle lift, including an empty day', () => {
    const run = dispatch([{ floor: 2 }], [])
    expect(run.duration).toBe(0)
    expect(run.stats).toMatchObject({ mean: 0, p90: 0, max: 0, unboarded: 0 })
    expect(frameAt(run, 90).cars[0]).toMatchObject({ floor: 2, dir: 0, riders: [] })
    const later = dispatch([{ floor: 7 }], [{ at: 1_000_000, from: 7, to: 2 }])
    expect(frameAt(later, 999_999).cars[0]).toMatchObject({ floor: 7, door: 0, target: null })
    expect(later.people[0].wait).toBe(1)
  })

  it('clears a capacity overflow by reassigning the remaining queue', () => {
    const run = dispatch([{ floor: 1 }, { floor: 2 }],
      Array.from({ length: CAPACITY + 2 }, () => ({ at: 0, from: 1, to: 5 })))
    expect(run.people.slice(0, CAPACITY).every(p => p.car === 0 && p.board === 1)).toBe(true)
    expect(run.people.slice(CAPACITY).every(p => p.car === 1 && p.board === 4)).toBe(true)
  })

  it('does not pick up the opposite direction during an occupied ride', () => {
    const run = dispatch([{ floor: 1 }], [
      { at: 0, from: 1, to: 5 },
      { at: 0, from: 2, to: 1 },
      { at: 0, from: 2, to: 4 },
    ])
    const [first, down, up] = run.people
    expect(up.board).toBeLessThan(first.exit)
    expect(down.board).toBeGreaterThan(first.exit)
  })

  it('gives an overdue outlying call priority over a nearby peak', () => {
    const run = dispatch([{ floor: 1 }], [
      { at: -100, from: 8, to: 1 },
      ...Array.from({ length: 18 }, () => ({ at: 0, from: 1, to: 8 })),
    ], 'zone')
    expect(run.people[0].wait).toBe(115)
    expect(run.people[0].exit).toBe(run.people[1].board)
    expect(run.stats.unboarded).toBe(0)
    expect(frameAt(run, run.duration).done.length).toBe(19)
  })

  it('prefers the home zone but still crosses it when necessary', () => {
    const demand = [{ at: 0, from: 5, to: 8 }, { at: 0, from: 1, to: 2 }]
    const start = [{ floor: 5 }]
    expect(dispatch(start, demand).people[0].board).toBe(1)
    const zoned = dispatch(start, demand, 'zone')
    expect(zoned.people[1].board).toBeLessThan(zoned.people[0].board)
    expect(zoned.people[0].exit).toBeLessThan(zoned.duration)
  })

  it('rejects invalid calls, overloading and attempts to divert an occupied lift', () => {
    const rider = { at: -2, from: 1, to: 8, aboard: { car: 0, board: -1 } }
    const start = [{ floor: 1 }]
    expect(() => dispatch(start, [rider, { at: 0, from: 1, to: 2 }], 'nearest',
      { time: 0, car: 0, floor: 1 })).toThrow(RangeError)
    expect(() => dispatch(start, Array(CAPACITY + 1).fill(rider))).toThrow(RangeError)
    for (const invalid of [0, 2, 3.5, 4, 8, 9, NaN]) {
      expect(() => simulate(SEEDS[0], 'nearest', invalid)).toThrow(RangeError)
    }
  })
})

function checkTrace(run: Run) {
  const { people, duration, stats } = run
  const waits = people.map(p => p.board - p.at).sort((a, b) => a - b)
  expect(stats.mean).toBe(waits.reduce((s, w) => s + w, 0) / waits.length)
  expect(stats.max).toBe(waits.at(-1))
  expect(stats.p90).toBe(waits[Math.ceil(0.9 * waits.length) - 1])
  expect(stats.marked).toBe(people[MARKED].board - people[MARKED].at)
  expect(stats.histogram).toEqual([0, 10, 20, 30].map(lo =>
    waits.filter(w => w >= lo && (lo === 30 || w < lo + 10)).length))
  expect(stats.unboarded).toBe(0)
  expect(frameAt(run, duration).done).toEqual(people)
  for (const p of people) {
    expect(p.at <= p.board && p.board < p.exit && p.exit <= duration).toBe(true)
    if (p.board >= 0) expect(frameAt(run, p.board).cars[p.car]).toMatchObject({ floor: p.from, door: 1 })
    expect(frameAt(run, p.exit).cars[p.car]).toMatchObject({ floor: p.to, door: 1 })
  }
  for (let t = 0; t <= duration; t++) {
    const { waiting, riding, done, cars } = frameAt(run, t)
    const arrived = people.filter(p => p.at <= t).length
    const seen = new Set([...waiting, ...riding, ...done].map(p => p.id))
    if (seen.size !== arrived || waiting.length + riding.length + done.length !== arrived) {
      throw new Error('Passenger conservation failed at ' + t)
    }
    if (cars.flatMap(c => c.riders).length !== riding.length) throw new Error('Lost rider at ' + t)
    for (const c of cars) {
      if (c.riders.length > CAPACITY || (c.dir && c.door)) throw new Error('Unsafe car at ' + t)
      if (c.dir && c.riders.some(p => c.dir !== Math.sign(p.to - c.floor))) {
        throw new Error('Missed mandatory stop at ' + t)
      }
    }
  }
}

describe('fixed morning replay', () => {
  it('keeps the opening, changes only subsequent traffic across seeds', () => {
    expect(morning(SEEDS[0])).not.toEqual(morning(SEEDS[1]))
    const opening = (seed: number) => morning(seed).filter(p => p.at <= DECISION)
    expect(opening(SEEDS[0])).toEqual(opening(SEEDS[1]))
  })
  it('can lower the mean while the same caller loses time', () => {
    const base = simulate(27)
    const changed = simulate(27, 'nearest', 1)
    expect(changed.stats.mean).toBeLessThan(base.stats.mean)
    expect(changed.stats.max).toBeGreaterThan(base.stats.max)
    const thirdFloor = base.people.find(p => p.from === 3 && p.at === 2)!
    expect(thirdFloor.wait).toBe(7)
    expect(changed.people[thirdFloor.id].wait).toBe(25)
  })

  it('shows when zoning reduces the longest wait at a cost to the mean', () => {
    const nearest = simulate(24)
    const zone = simulate(24, 'zone')
    expect(zone.stats.mean).toBeGreaterThan(nearest.stats.mean)
    expect([nearest.stats.max, zone.stats.max]).toEqual([59, 46])
    expect(zone.stats.unboarded).toBe(0)
  })

  for (const seed of SEEDS) {
    for (const strategy of ['nearest', 'zone'] as const) {
      it('replays only legal decisions with complete waits: ' + seed + ' ' + strategy, () => {
        const base = simulate(seed, strategy)
        expect(frameAt(base, 0).cars[0].riders).toHaveLength(CAPACITY)
        const paused = frameAt(base, DECISION)
        expect(paused.cars[1]).toMatchObject({ floor: 4, riders: [], target: null, door: 0 })
        expect(base.options).toEqual([1, 3, 7])
        expect(recommend(base, 'oldest')).toBe(7)
        const all = base.options.map(floor => simulate(seed, strategy, floor))
        for (const run of [base, ...all]) {
          checkTrace(run)
          expect(run.people.map(({ from, to, at }) => [from, to, at])).toEqual(
            base.people.map(({ from, to, at }) => [from, to, at]))
          expect(run.events.filter(e => e.time < DECISION)).toEqual(base.events.filter(e => e.time < DECISION))
          expect(frameAt(run, DECISION + 0.5).cars[1].target).toBe(run.floor ?? base.auto)
        }
        expect(all.find(r => r.floor === base.auto)?.people).toEqual(base.people)
        expect(simulate(seed, strategy, recommend(base, 'mean')).stats.mean)
          .toBe(Math.min(...all.map(r => r.stats.mean)))
        expect(simulate(seed, strategy, 1)).toEqual(all[0])
      })
    }
  }
})
