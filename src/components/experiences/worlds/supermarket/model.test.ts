import { describe, expect, it } from 'vitest'
import { BARE, BUYERS, CALL_AT, DAY, ENOUGH, EVERY_STEP, HOURLY, LONGEST, MORNING, SHELF, SHORTEST, clock, dayOf, momentAt } from './model'

const full = (lanes: readonly number[]) => lanes.reduce((sum, n) => sum + n, 0)
const timetables = Array.from({ length: (LONGEST - SHORTEST) / EVERY_STEP + 1 }, (_, i) => ({ every: SHORTEST + i * EVERY_STEP, watch: false }))
const plans = [...timetables, { every: ENOUGH, watch: true }]

describe('one shelf over one day', () => {
  it('loses no carton and no shopper, whatever the timetable', () => {
    for (const plan of plans) {
      const { log, end } = dayOf(plan)
      for (const m of log) {
        expect(full(m.lanes) + m.cold + m.sold).toBe(MORNING)
        expect(m.lanes.every(n => n >= 0 && n <= SHELF / m.lanes.length)).toBe(true)
        expect(m.cold).toBeGreaterThan(0)
      }
      expect(end.sold + end.missed).toBe(BUYERS.length)
      expect(log.every((m, i) => !i || m.t >= log[i - 1].t)).toBe(true)
      expect(end.t).toBeLessThanOrEqual(DAY)
    }
  })

  it('turns people away only while the shelf is bare', () => {
    const { log } = dayOf(HOURLY)
    log.forEach((m, i) => {
      if (i && m.missed > log[i - 1].missed) expect(full(log[i - 1].lanes)).toBe(0)
    })
  })

  it('shows what the steps say', () => {
    expect(BUYERS).toHaveLength(360)
    const hourly = dayOf(HOURLY), often = dayOf({ every: ENOUGH, watch: false }), watched = dayOf({ every: ENOUGH, watch: true })
    expect(hourly.end).toMatchObject({ trips: 11, missed: 95 })
    // "twenty minutes in, it is empty": the refill at 18:00 is gone by 18:20.
    expect(full(momentAt(hourly, 10 * 60).lanes)).toBe(SHELF)
    const bare = hourly.log.find(m => m.t > 10 * 60 && full(m.lanes) === 0)!
    expect(clock(bare.t)).toBe('18:20')
    // The slowest timetable at which nobody leaves without milk.
    expect(often.end).toMatchObject({ trips: 35, missed: 0 })
    expect(timetables.filter(p => p.every > ENOUGH).every(p => dayOf(p).end.missed > 0)).toBe(true)
    // "half the trips"
    expect(watched.end.missed).toBe(0)
    expect(watched.end.trips).toBeLessThanOrEqual(often.end.trips / 2)
  })

  it('sends a cart only when the shelf runs low', () => {
    const { log } = dayOf({ every: ENOUGH, watch: true })
    log.forEach((m, i) => {
      if (i && m.trips > log[i - 1].trips) expect(full(log[i - 1].lanes)).toBeLessThanOrEqual(CALL_AT)
    })
  })

  it('has a bare shelf and a full cold room to show behind it', () => {
    expect(full(BARE.lanes)).toBe(0)
    expect(BARE.cold).toBeGreaterThan(200)
  })

  it('reads the same going backwards', () => {
    const day = dayOf(HOURLY), forwards = [0, 90, 300.5, 620, DAY].map(t => momentAt(day, t))
    expect([DAY, 620, 300.5, 90, 0].map(t => momentAt(day, t)).reverse()).toEqual(forwards)
    expect(clock(0)).toBe('08:00')
    expect(clock(DAY)).toBe('20:00')
  })
})
