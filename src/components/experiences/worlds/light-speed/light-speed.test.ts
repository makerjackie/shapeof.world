import { describe, expect, it } from 'vitest'
import english from '~/i18n/experience-en-overrides/light-speed.json'
import { afterglow, along, betaOf, C, CMB, fuelFor, FULL, gammaOf, glowOf, hue, hydrogen, notches, percent, places, pushOf, REACH, seenAt, shiftAt, shortOf, starChange, starlight, trip } from './physics'
import * as words from './words'

const degrees = Math.PI / 180

describe('light speed', () => {
  it('moves stars ahead and shifts their light', () => {
    const fast = pushOf(0.99)
    expect(gammaOf(fast)).toBeCloseTo(7.0888, 3)
    // Half the sky fits within 8.1° of straight ahead.
    expect(seenAt(90 * degrees, fast) / degrees).toBeCloseTo(8.11, 1)
    expect(shiftAt(0, fast)).toBeCloseTo(Math.exp(fast), 9); expect(shiftAt(Math.PI, fast)).toBeCloseTo(Math.exp(-fast), 9)
    // The classic form of the formula agrees.
    for (const a of [0.1, 0.9, 2.4]) expect(shiftAt(a, fast)).toBeCloseTo(1 / (gammaOf(fast) * (1 - 0.99 * Math.cos(a))), 9)
    expect(seenAt(2, 0)).toBeCloseTo(2, 12)
  })
  it('never reaches the speed of light', () => {
    expect(notches.map(b => percent(pushOf(b)))).toEqual(['0', '50', '90', '99', '99.99'])
    expect(betaOf(FULL)).toBeLessThan(1); expect(shortOf(30)).toBeGreaterThan(0); expect(percent(trip(places.centre).push)).toBe('99.99999974')
  })
  it('colours light as the eye does', () => {
    const [r, , b] = hue(glowOf(3000)), [r2, , b2] = hue(glowOf(20000)); expect(r).toBeGreaterThan(b); expect(b2).toBeGreaterThan(r2)
    expect(Math.max(...hue(glowOf(6500))) / Math.min(...hue(glowOf(6500)))).toBeLessThan(1.1)
    // Cool stars gain most from a blue shift, and every star fades once its light has left the visible range.
    expect(starChange(3300, 6)).toBeLessThan(-3); expect(starChange(5800, 140)).toBeGreaterThan(1.5); expect(starChange(5800, 1 / 7)).toBeGreaterThan(20)
  })
  it('lights up the Big Bang’s afterglow', () => {
    expect(CMB * Math.exp(7)).toBeCloseTo(2989, 0)
    const at = (push: number) => afterglow(push).magnitude; expect(at(4)).toBeGreaterThan(6); expect(at(6)).toBeLessThan(-3); expect(at(9.5)).toBeLessThan(-23.5)
    // About 40,000 full moons of 0.25 lux at its best.
    const best = Math.max(...[9, 9.25, 9.5, 9.75, 10].map(p => afterglow(p).lux)) / 0.25; expect(best).toBeGreaterThan(35000); expect(best).toBeLessThan(50000)
    expect(starlight(0)).toBeCloseTo(1, 2); expect(starlight(trip(places.centre).push)).toBeLessThan(0.02)
  })
  it('times a trip at 1 g', () => {
    expect(REACH).toBeCloseTo(0.9687, 4)
    const near = trip(places.proxima), centre = trip(places.centre), next = trip(places.andromeda)
    expect([near.ship, near.earth].map(v => +v.toFixed(2))).toEqual([3.54, 5.87]); expect(centre.ship).toBeCloseTo(19.81, 2); expect(Math.round(centre.earth)).toBe(26672); expect(next.ship).toBeCloseTo(28.6, 2)
    // Both halves of the trip join, and it ends at rest where it should.
    expect(along(places.centre, 0.5).push).toBeCloseTo(centre.push, 9); expect(along(places.centre, 0.5).gone).toBeCloseTo(places.centre / 2, 3); const end = along(places.centre, 1); expect(end.push).toBeCloseTo(0, 9); expect(end.gone).toBeCloseTo(places.centre, 6); expect(end.earth).toBeCloseTo(centre.earth, 6)
  })
  it('backs up the numbers in the text', () => {
    const text = words.leftOut.map(w => w.text).join('')
    expect(Math.round(fuelFor(places.proxima))).toBe(39); expect(text).toContain('39 吨'); expect((fuelFor(places.centre) / 1e8).toFixed(1)).toBe('7.6'); expect(text).toContain('7.6 亿吨')
    const heat = hydrogen(pushOf(0.99)); expect((heat / 1e4).toFixed(0)).toBe('193'); expect(Math.round(heat / 1361 / 100) * 100).toBe(1400)
    expect(Math.round((gammaOf(pushOf(0.99)) - 1) * 1e-6 * C * C / 4.184e9)).toBe(131)
    expect(trip(places.centre).ship * 2).toBeCloseTo(39.6, 1); expect(Math.round(trip(places.centre).earth * 2 / 1000)).toBe(53); expect(Math.round(trip(places.andromeda).ship * 2)).toBe(57); expect(trip(places.proxima).earth * 2).toBeCloseTo(11.7, 1)
  })
  it('has English for every line', () => {
    const lines: string[] = [], dig = (v: unknown) => { if (typeof v === 'string') lines.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(dig) }; dig(words)
    const known = new Set(Object.keys(english)); expect(lines.filter(l => /[\u4e00-\u9fff]/.test(l) && !known.has(l))).toEqual([])
  })
})
