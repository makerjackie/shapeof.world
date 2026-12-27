import { describe, expect, it } from 'vitest'
import {
  BAYS,
  CAPACITY,
  CLOSE,
  COST,
  CREW_PER_HOUR,
  CUSTOMERS,
  DEFAULT,
  DELIVERY,
  EVERY,
  FRESH,
  MILK,
  OLD,
  RACK_OFFSET,
  SUGGESTED,
  TRIP_LIMIT,
  bareTime,
  busyTime,
  chooseLane,
  clock,
  ledgerEarnings,
  makeBaskets,
  meanWait,
  mix,
  rackMotion,
  pose,
  present,
  restocker,
  routeLength,
  sample,
  serviceWindow,
  simulate,
  tripAt,
  yuan,
  type Plan,
} from './model'

const original = simulate(DEFAULT)
const revised = simulate(SUGGESTED)

it('rounds display amounts symmetrically and suppresses signed zero', () => {
  for (let fen = -49; fen <= 49; fen++) expect(yuan(fen, true)).toBe('¥0')
  expect(yuan(-50)).toBe('−¥1')
  expect(yuan(50)).toBe('¥1')
  expect(yuan(103068, true)).toBe('+¥1,031')
})

it('clears the neighbouring racks throughout both a guided swap and a direct drag', () => {
  for (const start of BAYS)
    for (const end of BAYS) {
      const source = BAYS.filter((x) => x !== start)
      const target = BAYS.filter((x) => x !== end)
      for (const drag of [null, end, end - 0.54, end + 0.54]) {
        for (let step = 0; step <= 100; step++) {
          const { across, offset } = rackMotion(step / 100, drag === null ? 0 : 1)
          const dairy = mix(drag ?? start, end, across)
          const other = source.map((x, i) => mix(x, target[i], across))
          if (offset * RACK_OFFSET < 1.24 && other.some((x) => Math.abs(x - dairy) < 4.79)) {
            throw new Error('Overlapping fixtures at ' + step + '%')
          }
          if (step === 100) {
            expect(offset).toBe(0)
            expect(dairy).toBeCloseTo(end)
            expect(other[0]).toBeCloseTo(target[0])
            expect(other[1]).toBeCloseTo(target[1])
          }
        }
      }
    }
})

describe('counterfactual day', () => {
  it('reuses the same people, intentions and spending inputs across runs', () => {
    expect(CUSTOMERS).toHaveLength(840)
    expect(CUSTOMERS.filter((b) => b.milk)).toHaveLength(359)
    expect(makeBaskets()).toEqual(CUSTOMERS)
    expect(original.visits.map((v) => v.basket)).toEqual(revised.visits.map((v) => v.basket))
    expect(simulate(DEFAULT).result).toEqual(original.result)
    expect(original.end).toBe(CLOSE)
    expect(original.result.receipts + original.result.abandoned).toBe(CUSTOMERS.length)
    expect(clock(original.end)).toBe('20:00')
    expect(clock(0)).toBe('08:00')
  })

  it('conserves milk at every event for every combination of the three levers', () => {
    for (const bay of [0, 1, 2] as const)
      for (const every of EVERY)
        for (const lanes of [1, 2, 3, 4] as const) {
          const plan: Plan = { bay, every, lanes }
          const day = simulate(plan)
          const bad = day.log.find(
            (l) =>
              l.cold + l.onWay + l.shelf + l.carts + l.sold + l.waste !== l.received ||
              l.shelf < 0 ||
              l.shelf > CAPACITY ||
              l.carts < 0 ||
              l.onWay < 0 ||
              l.onWay > TRIP_LIMIT ||
              l.cold < 0 ||
              l.coldEarly > l.cold ||
              l.coldEarly < 0 ||
              l.shelfEarly < 0 ||
              l.shelfEarly > l.shelf ||
              l.waiting < 0 ||
              l.waiting > 4 * lanes,
          )
          expect(bad, JSON.stringify(plan)).toBeUndefined()
          const l = day.result
          expect(l.sold + l.missed + l.waste - l.expired).toBe(359)
          expect(l.receipts + l.abandoned).toBe(CUSTOMERS.length)
          expect(l.carts + l.onWay + l.waiting + l.coldEarly + l.shelfEarly).toBe(0)
          expect(l.received).toBe(OLD + CAPACITY + FRESH)
          expect(day.end).toBe(CLOSE)
          expect(day.visits.every((v) => v.stops.every((p, i) => !i || p.t >= v.stops[i - 1].t))).toBe(true)
        }
  })

  it('reconciles every day from individual baskets, till occupancy and expiry dates', () => {
    for (const bay of [0, 1, 2] as const)
      for (const every of EVERY)
        for (const lanes of [1, 2, 3, 4] as const) {
          const day = simulate({ bay, every, lanes })
          const paid = day.visits.filter((v) => v.lane >= 0)
          const cartons = paid.filter((v) => v.got).length
          const left = day.visits.filter((v) => v.lane < 0 && v.got).length
          const expired = OLD + CAPACITY - day.visits.filter((v) => v.early).length
          const revenue = paid.reduce((sum, v) => sum + v.basket.spend, cartons * MILK)
          const goodsCost = paid.reduce((sum, v) => sum + v.basket.cost, cartons * COST)
          const labor = (lanes * CLOSE * CREW_PER_HOUR) / 3600
          const rounds = day.trips.reduce(
            (cost, r) => cost + Math.round(((r.back - r.leave) * CREW_PER_HOUR) / 3600),
            0,
          )
          expect(day.result).toMatchObject({
            receipts: paid.length,
            started: paid.length,
            sold: cartons,
            revenue,
            goodsCost,
            expired,
            waste: expired + left,
            earnings: revenue - goodsCost - (expired + left) * COST - labor - rounds,
          })
          const wait = paid.reduce((sum, v) => sum + v.start - v.join, 0)
          expect(day.result.waitTotal).toBeCloseTo(wait, 6)
          const lines = Array.from({ length: lanes }, () => [] as number[])
          for (const v of paid.sort((a, b) => a.join - b.join)) {
            const line = lines[v.lane]
            while (line.length && line[0] <= v.join) line.shift()
            if (line.length >= 4 || v.start < (line.at(-1) ?? v.join) || v.start >= v.paid)
              throw new Error('Overlap or overflow at lane ' + v.lane + ', shopper ' + v.basket.id)
            line.push(v.paid)
          }
          const picks = day.visits.filter((v) => v.got).sort((a, b) => a.pick - b.pick)
          const later = picks.findIndex((v) => !v.early)
          if (later >= 0) expect(picks.slice(later).some((v) => v.early)).toBe(false)
        }
  })

  it('takes from the shelf before recording sales and receives the next batch only at 14:00', () => {
    const first = original.visits.filter((v) => v.got).sort((a, b) => a.pick - b.pick)[0]
    expect(first.paid).toBeGreaterThan(first.pick)
    expect(sample(original, first.pick)).toMatchObject({ carts: 1, sold: 0, shelf: CAPACITY - 1 })
    expect(sample(original, first.paid).sold).toBeGreaterThan(0)
    // A delivery and a replenishment round share the 14:00 timestamp.
    const { cold, onWay } = sample(original, DELIVERY)
    expect(cold + onWay - sample(original, DELIVERY - 0.001).cold).toBe(FRESH)
    const before = sample(original, CLOSE - 0.001)
    expect(original.result.expired).toBe(before.coldEarly + before.shelfEarly)
    expect(original.result.cold + original.result.shelf).toBeGreaterThan(0)
    expect(sample(original, -1).shelf).toBe(CAPACITY)
  })

  it('keeps a carton on the truck until it reaches the shelf, and shortens the actual route', () => {
    const trip = original.trips[0]
    const qty = trip.early + trip.fresh
    expect(qty).toBeGreaterThan(0)
    expect(sample(original, trip.leave).onWay).toBe(qty)
    expect(sample(original, trip.arrive - 0.001).onWay).toBe(qty)
    expect(sample(original, trip.arrive).onWay).toBe(0)
    expect(sample(original, trip.arrive).shelf - sample(original, trip.arrive - 0.001).shelf).toBe(qty)
    expect(tripAt(original, trip.back + 1)).toBeNull()
    expect(restocker(2, trip, trip.arrive - 1).x).toBeCloseTo(BAYS[2])
    expect(routeLength(2)).toBeGreaterThan(routeLength(0))
    expect(revised.result.missed).toBeLessThan(original.result.missed)
    expect(meanWait(revised.result)).toBeLessThan(meanWait(original.result))
  })

  it('does not move a customer between frames when the clock is paused or scrubbed', () => {
    const t = busyTime(original)
    const visible = (time: number) => {
      const list: number[] = []
      present(original, time, (v) => {
        expect(Number.isFinite(pose(v, time).yaw)).toBe(true)
        list.push(v.basket.id)
      })
      return list
    }
    const a = visible(t)
    expect(a.length).toBeGreaterThan(6)
    expect(visible(CLOSE)).toHaveLength(0)
    expect(visible(t)).toEqual(a)
    expect(sample(original, bareTime(original))).toMatchObject({ shelf: 0 })
    expect(sample(original, bareTime(original)).cold).toBeGreaterThan(0)
  })
})

it('includes all zero waits and accounts for a bounded queue', () => {
  const one = [0, 10, 30].reduce(
    (line, time) => {
      const { paid, wait } = serviceWindow(time, line.paid, 20)
      return { paid, wait: line.wait + wait }
    },
    { paid: 0, wait: 0 },
  )
  expect(meanWait({ waitTotal: one.wait, started: 3 })).toBeCloseTo(6.6667)
  expect(chooseLane([[30, 50, 70, 90], [25]], 20, 0)).toBe(1)
  expect(chooseLane([[30, 50, 70, 90]], 20, 0)).toBe(-1)
  expect(chooseLane([[30, 50, 70, 90]], 30, 0)).toBe(0)
  expect(meanWait({ waitTotal: 0, started: 0 })).toBe(0)
})

it('charges only actual costs, never a double penalty for missed sales', () => {
  expect(ledgerEarnings({ revenue: 12600, goodsCost: 7200, waste: 2, wage: 1600, restockCost: 400 })).toBe(
    12600 - 7200 - 2000 - 2 * COST,
  )
  expect(revised.result.earnings).toBe(ledgerEarnings(revised.result))
})

it('accrues till wages in a quiet interval and leaves the sampled event intact', () => {
  const time = 120
  const row = sample(original, time)
  expect(row.t).toBe(time)
  expect(row.receipts).toBe(0)
  expect(row.wage).toBe(Math.round((2 * CREW_PER_HOUR * time) / 3600))
  expect(row.earnings).toBe(-row.wage)
  expect(original.log[0]).toMatchObject({ t: 0, wage: 0, earnings: 0 })
  expect(sample(original, -4)).toBe(original.log[0])
  expect(sample(original, CLOSE + 1)).toEqual(original.result)
})
