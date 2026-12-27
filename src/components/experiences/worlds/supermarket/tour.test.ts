import { describe, expect, it } from 'vitest'
import { encodeShareState, decodeShareState } from '~/lib/share-state'
import { BAYS, CLOSE, DEFAULT, DELIVERY, FRESH, SUGGESTED, clock, exampleShopper, sample, tripAt } from './model'
import { readMarketSession, SHOTS, demonstration, film } from './tour'

describe('the store guide and the day share a snapshot', () => {
  it('can visit all scenes in sequence and execute every unassisted demonstration', () => {
    const v = readMarketSession()
    for (const shot of SHOTS) {
      v.enter(shot)
      expect(v.shot).toBe(shot)
      expect(v.shown).toBe(false)
      expect(v.detail).toBeNull()
      expect(v.orbit).toBeNull()
      if (demonstration(shot)) {
        v.perform()
        expect(v.shown).toBe(true)
      }
      if (film(shot)) {
        v.tick(16)
        expect(v.u).toBe(1)
        expect(v.playing).toBe(false)
      }
      if (shot === 'cold') expect(v.cut).toBe(1)
      if (shot === 'day') {
        expect(v.plan).toEqual(SUGGESTED)
        expect(v.t).toBe(0)
        v.tick(72)
        expect(v.ledger).toEqual(v.work.day.result)
      }
    }
    expect(v.plan).toEqual(SUGGESTED)
    expect(v.work.day.result.missed).toBeLessThan(v.base.day.result.missed)
    expect(v.work.day.result.abandoned).toBeLessThan(v.base.day.result.abandoned)
  })

  it('changes the shelf, schedule and staffing at the same time without changing demand', () => {
    const v = readMarketSession({ shot: 'day' })
    v.seek(0.5123)
    const t = v.t
    v.change({ bay: 1, every: 15, lanes: 4 })
    expect(v.day.plan).toEqual({ bay: 1, every: 15, lanes: 4 })
    expect(v.shelfX).toBe(BAYS[1])
    expect(v.work.day.visits.every((c, i) => c.basket === v.base.day.visits[i].basket)).toBe(true)
    const edited = v.day
    v.toggleOriginal()
    expect(v.t).toBe(t)
    expect(v.day).toBe(v.base.day)
    expect(v.ledger).toEqual(sample(v.base.day, t))
    v.toggleOriginal()
    expect(v.t).toBe(t)
    expect(v.day).toBe(edited)
    v.enter('result')
    expect(v.plan).toEqual(edited.plan)
    v.reset()
    expect(v.plan).toEqual(DEFAULT)
    expect(v.day).toBe(v.base.day)
  })

  it('keeps a deliberately chosen baseline and uses a consistent example for direct chapter entry', () => {
    const guided = readMarketSession({ shot: 'day' })
    const shown = guided.work
    guided.enter('result')
    expect(guided.work).toBe(shown)
    expect(guided.plan).toEqual(SUGGESTED)
    const manual = readMarketSession({ shot: 'layout' })
    manual.change({ bay: 2 })
    expect(manual.shown).toBe(true)
    manual.enter('day')
    manual.enter('result')
    expect(manual.plan).toEqual(DEFAULT)
    const saved = readMarketSession(decodeShareState(encodeShareState(manual.shared)))
    expect(saved.plan).toEqual(DEFAULT)
    expect(saved.ledger).toEqual(manual.ledger)
  })

  it('shows a real empty shelf, then a delivery by the very same trolley', () => {
    const v = readMarketSession({ shot: 'gap' })
    const r = tripAt(v.day, v.t)!
    expect(r).toBe(v.gapArrival)
    expect(v.ledger.shelf).toBe(0)
    expect(v.ledger.cold).toBeGreaterThan(0)
    expect(v.ledger.onWay).toBe(r.early + r.fresh)
    v.perform()
    v.tick(2.4)
    const t = v.t
    v.play()
    v.tick(10)
    expect(v.t).toBe(t)
    v.play()
    v.tick(3.1)
    expect(v.ledger.shelf).toBe(r.early + r.fresh)
    expect(v.ledger.onWay).toBe(0)
    expect(v.draggingTime).toBe(false)
    v.enter('store')
    expect(tripAt(v.day, v.t)).not.toBeNull()
  })

  it('can pause, inspect, rewind, scrub, restart and drop an old jump before entering any step', () => {
    const v = readMarketSession({ shot: 'gap' })
    v.perform()
    v.enter('rewind')
    expect(v.draggingTime).toBe(false)
    v.tick(0.6)
    const first = v.u
    expect(first).toBeGreaterThan(0)
    v.reading = true
    v.tick(9)
    expect(v.u).toBe(first)
    v.reading = false
    v.seek(0.73)
    v.tick(30)
    expect(v.u).toBe(0.73)
    v.play()
    v.tick(20)
    v.play()
    expect(v.u).toBe(0)
    v.enter('day')
    v.seek(0.2)
    v.inspect('guest', 124)
    expect(v.rate).toBe(2)
    v.home()
    expect(v.rate).toBe(600)
    expect(v.guest).toBe(-1)
    v.seek(2)
    expect(v.t).toBe(CLOSE)
    v.play()
    expect(v.t).toBe(0)
    v.enter('cold')
    v.setCut(0.82)
    expect(v.shown).toBe(true)
    v.inspect('cooler')
    v.setCut(0.25)
    expect(v.shown).toBe(false)
    expect(v.detail).toBeNull()
  })

  it('round-trips a manually framed shot and ignores unsupported configuration values', () => {
    const v = readMarketSession({
      shot: 'queue',
      lanes: '4',
      every: '15',
      bay: '1',
      shown: '1',
      play: '0',
      t: '36115.7',
    })
    v.orbit = { x: 3.5, y: 2.2, z: 1.25, pitch: 0.51, yaw: -1.125, radius: 8.1 }
    v.pins = false
    const packed = encodeShareState(v.shared)
    expect(packed.length).toBeGreaterThan(10)
    const copy = readMarketSession(decodeShareState(packed))
    expect(copy.shared).toEqual(v.shared)
    expect(copy.ledger).toEqual(v.ledger)
    const bad = readMarketSession({
      shot: 'store',
      bay: '9',
      lanes: '-8',
      every: '23',
      t: '999999',
      guest: '72000',
      cut: '100',
    })
    expect(bad.ledger.t).toBeLessThanOrEqual(CLOSE)
    expect(bad.plan).toEqual(DEFAULT)
    expect(bad.cut).toBe(1)
    expect(bad.guest).toBe(-1)
    expect(readMarketSession({ shot: 'mystery' }).shot).toBe('take')
  })
})

it('follows a single list to the exact milk decision or queue in both days', () => {
  const v = readMarketSession({ shot: 'result' })
  const id = exampleShopper(v.base.day, v.work.day)
  const a = v.base.day.visits[id],
    b = v.work.day.visits[id]
  expect(a.basket).toBe(b.basket)
  expect(a.got).toBe(false)
  expect(b.got).toBe(true)
  const snapshot = () => readMarketSession(decodeShareState(encodeShareState(v.shared)))
  for (const original of [true, false]) {
    const visit = original ? a : b
    for (const at of ['shelf', 'line'] as const) {
      v.replayVisit(id, at, original)
      expect(v.detail).toBe('guest')
      expect(v.shot).toBe('day')
      expect(v.original).toBe(original)
      expect(v.guest).toBe(id)
      expect(v.t).toBe(at === 'shelf' ? visit.pick : visit.join)
      expect(v.playing).toBe(false)
      expect(v.ledger).toEqual(sample(v.day, v.t))
      const copy = snapshot()
      expect(copy.shared).toEqual(v.shared)
      expect(copy.ledger).toEqual(v.ledger)
    }
  }
  v.home()
  expect(v.guest).toBe(-1)
  expect(v.detail).toBeNull()
  v.replayVisit(-1, 'shelf', false)
  expect(v.guest).toBe(-1)
  const other = v.day.visits.find((g) => !g.basket.milk)!
  v.replayVisit(other.basket.id, 'shelf', false)
  expect(v.t).toBe(other.join)
})

it('uses the same inventory for the cold cutaway, both lot close-ups and the live clock', () => {
  const v = readMarketSession({ shot: 'cold' })
  v.perform()
  v.inspect('cooler')
  const row = v.coldLedger
  expect(row).toEqual(sample(v.base.day, DELIVERY))
  expect(row.cold - row.coldEarly).toBe(FRESH)
  expect(row.coldEarly).toBeGreaterThan(0)
  v.moveDetail(2)
  expect(v.section).toBe(2)
  const copy = readMarketSession(decodeShareState(encodeShareState(v.shared)))
  expect(copy.coldLedger).toEqual(row)
  expect(copy.section).toBe(2)
  v.enter('day')
  v.inspect('cooler')
  v.seekSeconds(DELIVERY - 1)
  expect(v.coldLedger.cold).toBe(v.coldLedger.coldEarly)
  v.seekSeconds(DELIVERY)
  expect(v.coldLedger).toEqual(v.ledger)
  expect(v.coldLedger.cold - v.coldLedger.coldEarly).toBe(FRESH)
  v.seekSeconds(CLOSE)
  expect(v.coldLedger.coldEarly).toBe(0)
})

it('lands on every chart minute without drifting across a clock boundary', () => {
  const v = readMarketSession({ shot: 'day' })
  for (let t = 0; t <= CLOSE; t += 60) {
    v.seekSeconds(t)
    expect(v.ledger.t).toBe(t)
    v.seek(t / CLOSE)
    expect(v.t).toBe(t)
    expect(clock(v.t)).toBe(clock(t))
  }
  v.seekSeconds(780)
  expect(clock(v.t)).toBe('08:13')
})

it('inspects the selected shelf, produce island and checkout and restores it from the URL', () => {
  const v = readMarketSession({ shot: 'store' })
  for (const [type, n] of [
    ['goods', 8],
    ['produce', 4],
    ['checkout', 4],
    ['cooler', 3],
  ] as const) {
    v.inspect(type, -1, n - 1)
    v.moveDetail(1)
    expect(v.section).toBe(0)
    v.moveDetail(-1)
    const copy = readMarketSession(decodeShareState(encodeShareState(v.shared)))
    expect(copy.detail).toBe(type)
    expect(copy.section).toBe(n - 1)
    expect(copy.shared).toEqual(v.shared)
    v.home()
    expect(v.section).toBe(0)
  }
  expect(readMarketSession({ shot: 'day', item: 'goods', section: '99' }).section).toBe(7)
})

describe('shared store links', () => {
  it('falls back to the introduction when the shot name is absent or unknown', () => {
    for (const query of ['lanes:4,play:0', 'shot:bad,bay:0,play:false', 'shot:%ZZ,edited:1']) {
      expect(readMarketSession(decodeShareState(query)).shared).toEqual(readMarketSession().shared)
    }
  })

  it('accepts the site boolean formats and rejects unsupported plan, speed and camera values', () => {
    const v = readMarketSession(
      decodeShareState(
        'shot:day,bay:%20,lanes:1.5,every:22,edited:true,play:false,pins:false,shown:true,a:true,rate:3,t:Infinity,item:other,radius:bad,yaw:0,pitch:1',
      ),
    )
    expect(v.plan).toEqual(DEFAULT)
    expect(v.rate).toBe(600)
    expect(v.playing).toBe(false)
    expect(v.pins).toBe(false)
    expect(v.shown).toBe(true)
    expect(v.original).toBe(true)
    expect(v.t).toBe(0)
    expect(v.orbit).toBeNull()
    expect(v.detail).toBeNull()
    const cold = readMarketSession({ shot: 'cold', play: 'invalid', a: '1', pins: 'maybe' })
    expect(cold.playing).toBe(false)
    expect(cold.original).toBe(false)
    expect(cold.pins).toBe(true)
  })

  it('never redirects an invalid shopper ID to a different shopper', () => {
    for (const guest of ['-1', '42.5', '840', '1e999', '']) {
      const v = readMarketSession({ shot: 'day', item: 'guest', guest })
      expect(v.guest).toBe(-1)
      expect(v.detail).toBeNull()
    }
    const first = readMarketSession({ shot: 'day', item: 'guest', guest: '0', pitch: '0', yaw: '0', radius: '2' })
    expect(first.guest).toBe(0)
    expect(first.detail).toBe('guest')
    expect(first.orbit?.yaw).toBe(0)
  })
})
