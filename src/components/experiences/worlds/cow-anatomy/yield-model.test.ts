import { describe, expect, it } from 'vitest'
import { translateExperienceText } from '~/i18n/experience'
import { cuts, NECK_KG, primals } from './cow-data'
import { layout, shapeOf, STEPS, type Box } from './layout'
import { cutAt, isCut, KNIFE, meatBehind, meatIn, PIECES, REGIONS } from './regions'
import { columnAt, divisions, helpings, LIVE_KG, servings, shareKg, SHARES, STEER_LB, yearsOfHelpings } from './yield-model'

describe('from cow to meat', () => {
  it('follows the South Dakota worked example: 62.5% carcass, 41% meat', () => {
    expect(STEER_LB.carcass / STEER_LB.live).toBeCloseTo(.625, 3)
    expect(STEER_LB.meat + STEER_LB.fat + STEER_LB.bone).toBe(STEER_LB.carcass)
    expect(shareKg().meat / LIVE_KG).toBeCloseTo(.41, 2)
  })
  it('splits 600 kg into six parts that add back up', () => {
    const kg = shareKg()
    expect(kg).toEqual({ meat: 245, fat: 75, bone: 55, hide: 45, offal: 95, other: 85 })
    expect(SHARES.reduce((sum, name) => sum + kg[name], 0)).toBe(LIVE_KG)
    expect(Math.max(...Object.values(kg))).toBe(kg.meat)
  })
  it('says what that is in meals', () => {
    expect(helpings(245)).toBe(2450)
    expect(yearsOfHelpings(245)).toBe(6)
  })
  it('turns 0.5–1 kg of neck into 4–10 dips at 100–125 g', () => {
    expect(servings(.5, 1)).toEqual({ low: 4, high: 10 })
  })
  it('scales the 500 kg neck estimate to the 600 kg cow on screen', () => {
    expect(NECK_KG).toEqual({ low: .6, high: 1.2, cowKg: LIVE_KG })
    expect(servings(NECK_KG.low, NECK_KG.high)).toEqual({ low: 4, high: 12 })
  })
})

describe('the divided cow', () => {
  it('gives each part the picture area its weight says', () => {
    const at = divisions(), kg = shareKg()
    expect(at).toHaveLength(SHARES.length + 1)
    expect(at.every((x, i) => !i || x > at[i - 1])).toBe(true)
    let sum = 0
    SHARES.forEach((name, i) => { sum += kg[name]; expect(at[i + 1]).toBe(Math.round(columnAt(sum / LIVE_KG))) })
  })
})

describe('the knife', () => {
  it('starts with nothing cut and ends with all eleven in their dishes', () => {
    expect(PIECES.filter(piece => isCut(piece, KNIFE.start))).toHaveLength(0)
    expect(new Set(PIECES.filter(piece => isCut(piece, KNIFE.end)).map(piece => piece.cut)).size).toBe(11)
  })
  it('weighs more meat the further it goes, from none to all', () => {
    const steps = Array.from({ length: 60 }, (_, i) => meatBehind(KNIFE.start + (KNIFE.end - KNIFE.start) * i / 59))
    expect(steps[0]).toBe(0)
    expect(steps.at(-1)).toBeCloseTo(1, 6)
    expect(steps.every((part, i) => !i || part >= steps[i - 1])).toBe(true)
  })
  it('puts the tongue in its dish without weighing it', () => {
    const tongue = PIECES.find(piece => piece.cut === 'tongue')!
    expect(isCut(tongue, tongue.x[1])).toBe(true)
    expect(meatBehind(tongue.x[1])).toBe(0)
  })
  it('moves the scale only when a piece of meat has come off', () => {
    for (let column = KNIFE.start; column < KNIFE.end; column++) {
      const off = PIECES.filter(piece => piece.x[1] === column + 1).reduce((sum, piece) => sum + meatIn(piece), 0)
      expect(meatBehind(column + 1) - meatBehind(column)).toBeCloseTo(off, 9)
    }
  })
  it('numbers the pieces as the map does and finds the cut under a tap', () => {
    expect(PIECES.map(piece => piece.id)).toEqual(PIECES.map((_, i) => i + 1))
    REGIONS.forEach((region, i) => expect(PIECES[i].cut).toBe(region.id))
    expect(cutAt(0)).toBeUndefined()
    expect(cutAt(14 * 16)).toBe('flank')
  })
})

describe('Chaoshan cuts', () => {
  it('places all eleven cuts once on the map', () => {
    expect(new Set(cuts.map(cut => cut.atlas.join(','))).size).toBe(11)
    expect(REGIONS.map(region => region.id).sort()).toEqual(cuts.map(cut => cut.id).sort())
  })
  it('counts tongue and tripe as offal, not as meat', () => {
    expect(cuts.filter(cut => cut.primal === 'offal').map(cut => cut.id)).toEqual(['tongue', 'tripe'])
    expect(primals.offal.share).toBeNull()
  })
  it('keeps scoped culinary names instead of western cuts', () => {
    expect(translateExperienceText('en', '吊龙', { 吊龙: 'Diaolong' })).toBe('Diaolong')
  })
})

describe('the page', () => {
  const pages: Box[] = [
    { w: 1440, h: 900, top: 66, floor: 800, edge: 56, text: 210 }, { w: 1280, h: 620, top: 66, floor: 540, edge: 50, text: 200 },
    { w: 390, h: 844, top: 60, floor: 770, edge: 20, text: 170 }, { w: 360, h: 640, top: 60, floor: 566, edge: 19, text: 170 }, { w: 667, h: 375, top: 52, floor: 324, edge: 18, text: 130 },
  ]
  it('keeps the dishes above the bar and inside the page', () => {
    for (const box of pages) {
      const { dish, dishes } = layout('cut', box)
      expect(dishes).toHaveLength(11)
      for (const [x, y] of dishes) { expect(x - dish / 2).toBeGreaterThanOrEqual(0); expect(x + dish / 2).toBeLessThanOrEqual(box.w); expect(y + dish / 2).toBeLessThanOrEqual(box.floor) }
    }
  })
  it('keeps the whole animal in sight while it is cut, divided and named', () => {
    for (const box of pages) for (const step of ['cut', 'share', 'parts'] as const) {
      const { cow } = layout(step, box)
      expect(cow.x).toBeGreaterThanOrEqual(0)
      expect(cow.x + cow.w * (step === 'share' ? 1.11 : 1)).toBeLessThanOrEqual(box.w + 1)
      expect(cow.w).toBeGreaterThan(box.w * (shapeOf(box.w, box.h) === 'tall' ? .6 : .42))
    }
  })
  it('has a place for every step', () => {
    for (const box of pages) for (const step of STEPS) expect(layout(step, box).cow.w).toBeGreaterThan(0)
  })
})
