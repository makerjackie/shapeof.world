import { describe, expect, it } from 'vitest'
import { AREA, areaOf, clip, CUFF, shareAt, sleeveCut } from './cloth'
import { LEDGER, tell, TOTALS } from './copy'
import { cameraOf, FACTORY, frameOf, hangOf, heightOf, MORE, OTHERS, piecesOf, poseOf, priceAt, ROAD, shapeOf, TAPE, toScreen } from './layout'
import { BASE, cents, CLIMB, FAIR, GROUPS, PARTS, PAY, PRICE, raise, sum, TOP } from './model'
import { chalked, done, enter, MOST, publish, restore, STEPS, type State } from './state'
import { decodeShareState, encodeShareState } from '~/lib/share-state'

const SIZES = [[1440, 900], [390, 844], [360, 640], [844, 390], [667, 375], [1920, 1080], [820, 1180]] as const
const pack = (s: State) => restore(decodeShareState(encodeShareState(publish(s))))

describe('the bill, as printed in the report', () => {
  it('adds up at every stage named on pages 17 and 21', () => {
    expect(FACTORY).toBe(5)
    expect(ROAD).toBe(7)
    expect(sum(BASE)).toBe(29)
    expect(sum(FAIR)).toBe(29.27)
    // The report prints 30.57 for the third column; its rounded lines add up to the same.
    expect(sum(CLIMB)).toBe(30.57)
    expect([MORE, OTHERS, cents(MORE + OTHERS)]).toEqual([0.27, 1.3, 1.57])
    expect(TOTALS).toEqual([29, 29.27, 30.57])
  })
  it('puts every part of the price in exactly one piece of cloth', () => {
    expect(['worker', ...Object.values(GROUPS).flat()].sort()).toEqual([...PARTS].sort())
    expect(LEDGER.map((row) => row.part).sort()).toEqual([...PARTS].sort())
  })
  it('states the shares and the raise the way the report does', () => {
    expect(((BASE.worker / PRICE) * 100).toFixed(1)).toBe('0.6')
    expect(((BASE.worker / FACTORY) * 100).toFixed(1)).toBe('3.6')
    expect(Math.round((PAY.enough / PAY.now - 1) * 100)).toBe(141)
  })
  it('gives every extra euro on the tag to the shop, and says that this is assumed', () => {
    const bill = raise(TOP)
    expect(sum(bill)).toBe(TOP)
    for (const part of PARTS) if (part !== 'shop') expect(bill[part]).toBe(BASE[part])
    expect(tell({ ...enter('raise'), price: TOP }, 'zh').text).toContain('假设')
    expect(tell({ ...enter('raise'), price: TOP }, 'en').text).toContain('assumption')
  })
})

describe('cutting the cloth by area', () => {
  it('leaves the asked share of the shirt on the sleeve side', () => {
    for (const share of [BASE.worker / PRICE, 0.02, 0.1, 0.17, 0.41, 0.7, 0.9]) expect(areaOf(sleeveCut(share)) / AREA).toBeCloseTo(share, 3)
  })
  it('never lets the line go back over cloth it has already passed', () => {
    let last = 0
    for (let x = -36; x <= 24; x += 2) { const share = shareAt(x, 6); expect(share).toBeGreaterThanOrEqual(last - 0.004); last = share }
    expect(last).toBeGreaterThan(0.85)
  })
  it('makes the workers’ strip a sliver along the hem of one sleeve', () => {
    for (const [x, y] of clip(sleeveCut(BASE.worker / PRICE))) expect((x - CUFF.x) * CUFF.nx + (y - CUFF.y) * CUFF.ny).toBeLessThan(2.6)
  })
  it('keeps the strip the same size however far the price is pulled', () => {
    for (const price of [PRICE, 44, TOP]) {
      const pieces = piecesOf(poseOf({ ...enter('raise'), price })), strip = pieces.find((piece) => piece.id === 'worker')!, shop = pieces.find((piece) => piece.id === 'shop')!
      expect(areaOf(strip.high!) * strip.place.scale ** 2).toBeCloseTo((AREA * BASE.worker) / PRICE, 0)
      expect(shop.place.scale ** 2).toBeCloseTo(price / PRICE, 6)
      expect((AREA - areaOf(shop.low!)) * shop.place.scale ** 2 / AREA * PRICE).toBeCloseTo(price - FACTORY - ROAD, 1)
    }
  })
  it('sews the living wage onto the sleeve and the markups onto the hem', () => {
    const pieces = piecesOf(poseOf({ ...enter('wage'), climb: true }))
    expect(pieces.map((piece) => piece.id)).toEqual(['band', 'shop', 'road', 'factory', 'worker'])
    expect(areaOf(pieces[4].high!) / AREA * PRICE).toBeCloseTo(FAIR.worker, 2)
  })
})

describe('the table on every screen', () => {
  it('keeps the cloth inside the page at each step', () => {
    for (const [w, h] of SIZES) for (const at of STEPS) for (const s of [enter(at), { ...enter(at), told: true, guess: 3 }, { ...enter(at), told: true, guess: 20 }, { ...enter(at), climb: true }]) {
      const shape = shapeOf(w, h), camera = cameraOf(s, w, h, shape === 'tall' ? 220 : 0), box = frameOf(s, shape), [x0, y0] = toScreen(camera, [box.x0, box.y1]), [x1, y1] = toScreen(camera, [box.x1, box.y0])
      expect(x0).toBeGreaterThanOrEqual(0); expect(x1).toBeLessThanOrEqual(w); expect(y0).toBeGreaterThanOrEqual(40); expect(y1).toBeLessThanOrEqual(h - 50)
    }
  })
  it('pulls the tag up its tape, and reads the price back from its height', () => {
    for (const shape of ['wide', 'tall', 'low'] as const) for (const price of [29, 41.5, 60]) {
      expect(priceAt(heightOf(price, shape), shape)).toBeCloseTo(price, 6)
      expect(hangOf({ ...enter('raise'), price }, shape).x).toBe(TAPE[shape].x)
    }
    expect(TAPE.wide.high).toBeGreaterThan(TAPE.wide.low)
  })
})

describe('steps and links', () => {
  it('restores what was on the table', () => {
    for (const s of [enter('shirt'), { ...enter('guess'), guess: 4.2 }, { ...enter('guess'), guess: 3, told: true }, enter('split'), { ...enter('raise'), price: 47 }, { ...enter('wage'), climb: true }]) expect(pack(s)).toEqual(s)
  })
  it('opens old and broken links at the start, and keeps wild numbers in range', () => {
    for (const data of [{}, { view: 'cash', day: '30' }, { at: 'nowhere' }]) expect(restore(data as Record<string, string>)).toEqual(enter('shirt'))
    expect(restore({ at: 'raise', price: '9999' }).price).toBe(TOP)
    expect(restore({ at: 'guess', guess: '-4' }).guess).toBeNull()
    expect(restore({ at: 'guess', guess: 'x' }).guess).toBeNull()
    expect(chalked(900)).toBe(MOST)
  })
  it('asks for a try before moving on where there is something to try', () => {
    expect(STEPS.filter((at) => !done(enter(at)))).toEqual(['guess', 'raise', 'wage'])
    expect(done({ ...enter('raise'), price: 34 })).toBe(true)
  })
  it('tells how far off the guess was', () => {
    expect(tell({ ...enter('guess'), guess: 3, told: true }, 'zh').text).toContain('17 倍')
    expect(tell({ ...enter('guess'), guess: 0.3, told: true }, 'en').text).toContain('1.7 times')
    expect(tell({ ...enter('guess'), guess: 0.2, told: true }, 'zh').text).toContain('很准')
    expect(tell({ ...enter('guess'), told: true }, 'zh').text).not.toContain('你猜')
  })
})
