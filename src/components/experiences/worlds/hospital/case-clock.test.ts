import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { buildClock, caseFrame, chosenWait, longestWait, minuteSecond, wallClock } from './case-clock'
import { LAB } from './lab/path'
import { advance, caseClock, enter, inspectWait, publish, reportReceipt, restore, simulate } from './model'

describe('one fictional A17 case on the existing hospital queue', () => {
  it('holds the departure, transfer, processing and reporting times fixed while the two waits change', () => {
    const low = caseClock(48), high = caseClock(96)
    expect(wallClock(0)).toBe('08:30:00')
    expect(wallClock(low.transit.end)).toBe('08:33:00')
    expect([low.line.seconds, low.review.seconds, wallClock(low.total)]).toEqual([0, 60, '08:41:30'])
    expect([high.line.seconds, high.review.seconds, wallClock(high.total)]).toEqual([480, 180, '08:51:30'])
    expect(longestWait(low)).toEqual(['review'])
    expect(longestWait(high)).toEqual(['line'])
    expect(minuteSecond(high.total - low.total)).toBe('10:00')
    expect(caseClock(54)).toEqual(low)
    // A smaller flow can also reach the same review round via a different split.
    const sparse = caseClock(24)
    expect([sparse.line.seconds, sparse.review.seconds, sparse.total]).toEqual([14, 46, low.total])
    for (const key of ['transit', 'process', 'check', 'send'] as const) {
      expect(high[key].seconds).toBe(low[key].seconds)
    }
  })

  it('takes only the people ahead, preserves the cohort, carries over an hour and never counts a queue twice', () => {
    for (let rate = 24; rate <= 132; rate += 6) {
      const { rows } = simulate(rate, 65)
      const clock = caseClock(rate)
      expect(buildClock(rows.analysis)).toEqual(clock)
      const before = rows.analysis.visits.filter(v => v.ready <= 33)
      expect(buildClock({ ...rows.analysis, visits: before })).toEqual(clock)
      expect(rows.analysis.visits.length).toBe(rate / 2)
      expect(clock.line.seconds).toBe(Math.round(Math.max(0, ...before.map(v => v.end - 33)) * 60))
      expect(clock.review.seconds).toBeLessThan(300)
      expect(clock.check.start % 300).toBe(0)
      expect(clock.total).toBe(180 + clock.line.seconds + 360 + clock.review.seconds + 60 + 30)
      const start = caseFrame(clock, clock.line.start / clock.total, reportReceipt)
      expect(start.ahead).toBe(before.filter(v => Math.round(v.start * 60) > 33 * 60).length)
      expect(start.ahead).toBeLessThanOrEqual(14)
      expect(caseFrame(clock, clock.line.end / clock.total, reportReceipt).ahead).toBe(0)
    }
    expect(wallClock(caseClock(132).total)).toBe('09:06:30')
  })

  it('accepts a tie and allows immediate review at a window boundary', () => {
    const lane = simulate(48, 0).rows.analysis
    const clock = (end: number) => buildClock({
      ...lane, visits: [{ id: 0, ready: 30, start: end - 5 / 3, end, server: 0 }],
    })
    expect(longestWait(clock(33.5))).toEqual(['line', 'review'])
    expect(clock(34).review.seconds).toBe(0)
    expect(longestWait(clock(34))).toEqual(['line'])
  })

  it('projects both sides of every handoff into the original scene in either direction', () => {
    const clock = caseClock(96)
    const at = (seconds: number) => caseFrame(clock, seconds / clock.total, reportReceipt)
    expect(at(0)).toMatchObject({ step: 'fork', phase: 'transit', p: 0 })
    expect(at(150)).toMatchObject({ step: 'lab', phase: 'transit', p: 0 })
    expect(at(180)).toMatchObject({ step: 'lab', phase: 'line', p: LAB.depart, ahead: 4 })
    expect(at(clock.line.end)).toMatchObject({ phase: 'process', p: LAB.depart, ahead: 0 })
    expect(at(clock.review.start)).toMatchObject({ phase: 'review', p: LAB.parked })
    expect(at(clock.review.end)).toMatchObject({ phase: 'check', p: LAB.parked })
    expect(at(clock.send.start)).toMatchObject({ step: 'report', phase: 'send', p: 0 })
    expect(at(clock.total - 1).p).toBeLessThan(reportReceipt)
    expect(at(clock.total)).toMatchObject({ step: 'report', phase: 'visible', p: reportReceipt })
    expect(at(180)).toMatchObject({ phase: 'line', ahead: 4 })
    expect(at(480).ahead).toBe(1)
  })
})

describe('A17 guide, retry and share', () => {
  it('keeps the player’s decision when traffic changes and never labels a demonstration as a manual choice', () => {
    const start = enter('timeline')
    expect([start.p, start.running, start.demonstrated, start.pick]).toEqual([1, false, false, ''])
    const picked = inspectWait(start, 'line')
    expect(picked.demonstrated).toBe(true)
    const camera = { ...picked.camera, zoom: 1.5, yaw: .3 }
    const crowded = inspectWait({ ...picked, camera }, picked.pick, 96)
    expect(crowded.camera).toEqual(camera)
    expect(crowded.pick).toBe('line')
    expect(caseFrame(caseClock(96), crowded.p, reportReceipt).ahead).toBe(4)
    const guided = inspectWait(start, 'demo', 96)
    expect(guided.pick).toBe('demo')
    expect(chosenWait(caseClock(guided.arrivals), guided.pick)).toBe('line')
    expect(advance(crowded, 'timeline')).toMatchObject({ arrivals: 96, pick: '', demonstrated: false, p: 1, running: false })
    expect(advance(crowded, 'ct')).toMatchObject({ pick: '', demonstrated: false, p: 0 })
    expect(advance({ ...enter('load'), arrivals: 132 }, 'timeline').arrivals).toBe(132)
  })

  it('keeps a custom pair through baseline, retry, share, and a switch back', () => {
    for (let rate = 24; rate <= 132; rate += 6) {
      const entry = advance({ ...enter('load'), arrivals: rate }, 'timeline')
      const baseline = inspectWait(entry, 'line', 48)
      const other = rate === 48 ? 96 : rate
      expect(baseline.comparison).toBe(other)
      expect(publish(baseline).pair).toBe(other === 96 ? undefined : rate)
      expect(advance(baseline, 'timeline').comparison).toBe(other)
      const linked = restore(decodeShareState(encodeShareState(publish(baseline))))
      expect(inspectWait(linked, linked.pick, linked.comparison)).toMatchObject({
        arrivals: other, comparison: other, pick: 'line', running: false,
      })
      expect(advance(baseline, 'ct').comparison).toBe(96)
    }
    expect(restore({ step: 'timeline', rate: '48', pair: '48' }).comparison).toBe(96)
    expect(restore({ step: 'timeline', rate: '48', pair: 'NaN' }).comparison).toBe(96)
    expect(restore({ step: 'timeline', rate: '48', pair: '0' }).comparison).toBe(24)
    expect(restore({ step: 'timeline', rate: '48', pair: '9999' }).comparison).toBe(132)
    expect(restore({ step: 'timeline', rate: '-1', pair: '132' })).toMatchObject({ arrivals: 24, comparison: 24 })
    expect(restore({ step: 'timeline', rate: '132', pair: '24' }).comparison).toBe(132)
    expect(restore({ step: 'lab', pair: '24' }).comparison).toBe(96)
  })

  it('round trips only bounded parameters and restores a pause at the same second', () => {
    for (const pick of ['', 'demo', 'review', 'line'] as const) for (let rate = 24; rate <= 132; rate += 6) {
      const s = inspectWait(enter('timeline'), pick, rate)
      const packed = encodeShareState(publish(s))
      const loaded = restore(decodeShareState(packed))
      expect(packed.length).toBeLessThan(100)
      expect(loaded).toMatchObject({ step: 'timeline', pick, arrivals: rate, running: false, demonstrated: !!pick })
      const clock = caseClock(rate)
      expect(caseFrame(clock, loaded.p, reportReceipt)).toEqual(caseFrame(clock, s.p, reportReceipt))
    }
    expect(restore({ step: 'timeline', pick: 'lab', done: '1', item: 'test', rate: 'NaN', p: '9', play: '1' }))
      .toMatchObject({ pick: '', demonstrated: false, arrivals: 48, exhibit: '', p: 1, running: false })
    expect(restore({ step: 'report', pick: 'line', p: '.784', play: '0' }))
      .toMatchObject({ step: 'report', pick: '', p: .784, running: false })
  })
})
