import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { DAY, DEEP, ENOUGH, HOURLY, LANES, LONGEST, SHELF, SHORTEST, dayOf } from './model'
import { STEPS, Shop, openShop, snap } from './story'

const count = (lanes: readonly number[]) => lanes.reduce((sum, n) => sum + n, 0)

describe('the way through the shop', () => {
  it('starts every step clean, from wherever the visitor was', () => {
    for (const before of STEPS) for (const step of STEPS) {
      const shop = new Shop(before)
      shop.setEvery(95)
      shop.setWatch(true)
      shop.enter(step)
      const straight = new Shop(step)
      expect([shop.plan, shop.t, shop.shown, shop.lanes, shop.tally]).toEqual([straight.plan, straight.t, straight.shown, straight.lanes, straight.tally])
    }
  })

  it('empties and refills the opening shelf by itself, and lets the visitor help', () => {
    const shop = new Shop()
    expect(count(shop.lanes)).toBe(SHELF)
    for (let i = 0; i < DEEP; i++) expect(shop.take(3)).toBe(true)
    expect(shop.take(3)).toBe(false)
    let bare = false, refilled = false
    for (let i = 0; i < 60 * 40; i++) {
      shop.tick(1 / 60)
      if (count(shop.lanes) === 0) bare = true
      if (bare && count(shop.lanes) === SHELF) refilled = true
    }
    expect(bare && refilled).toBe(true)
  })

  it('plays the day once and stops at closing time', () => {
    const shop = new Shop('day')
    for (let i = 0; i < 70; i++) shop.tick(1)
    expect(shop.t).toBe(DAY)
    expect(shop.playing).toBe(false)
    expect(shop.tally).toMatchObject({ trips: 11, missed: 95 })
    shop.toggle()
    expect(shop.t).toBe(0)
  })

  it('shows the whole day at once while the timetable is being chosen', () => {
    const shop = new Shop('often')
    expect(shop.tally).toEqual(dayOf(HOURLY).end)
    shop.setEvery(15)
    expect(shop.shown).toBe(true)
    expect(shop.tally).toEqual(dayOf({ every: 15, watch: false }).end)
  })

  it('does it for anyone who has not tried', () => {
    const often = new Shop('often')
    often.perform()
    for (let i = 0; i < 40; i++) often.tick(0.05)
    expect(often.plan.every).toBe(ENOUGH)
    expect(often.tally!.missed).toBe(0)
    const watch = new Shop('watch')
    const timetable = watch.tally!.trips
    watch.perform()
    expect(watch.tally!.trips).toBeLessThan(timetable)
  })
})

describe('links', () => {
  const pass = (shop: Shop) => openShop(decodeShareState(encodeShareState(shop.shared)))
  it('come back to the same place', () => {
    const often = new Shop('often')
    often.setEvery(35)
    expect(pass(often)).toMatchObject({ step: 'often', plan: { every: 35 }, shown: true })
    const watch = new Shop('watch')
    watch.setWatch(true)
    expect(pass(watch)).toMatchObject({ step: 'watch', plan: { watch: true }, shown: true })
    const day = new Shop('day')
    day.seek(500)
    expect(pass(day)).toMatchObject({ step: 'day', t: 500 })
  })

  it('from the old shop still open', () => {
    const old = (link: string) => openShop(decodeShareState(link))
    expect(old('shot:take,bay:2,every:60,lanes:2').step).toBe('open')
    expect(old('shot:cold,cut:1').step).toBe('behind')
    expect(old('shot:supply,bay:0,every:15,lanes:3,t:36000')).toMatchObject({ step: 'often', plan: { every: 15 }, shown: true })
    // The old clock counted seconds, so its times are left alone.
    expect(old('shot:day,t:36000')).toMatchObject({ step: 'day', t: 0 })
    expect(old('shot:result').step).toBe('watch')
    expect(old('shot:store').step).toBe('store')
  })

  it('never carry nonsense into the model', () => {
    expect(openShop({ step: 'nowhere', shot: 'constructor' }).step).toBe('open')
    expect(openShop({ step: 'often', every: '1e9' }).plan.every).toBe(LONGEST)
    expect(openShop({ step: 'often', every: '-4' }).plan.every).toBe(SHORTEST)
    expect(openShop({ step: 'day', t: 'soon' }).t).toBe(0)
    expect(snap(23)).toBe(25)
    expect(new Shop().hand).toHaveLength(LANES)
  })
})
