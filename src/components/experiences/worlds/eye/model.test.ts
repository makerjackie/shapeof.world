import { describe, expect, it } from 'vitest'
import { blurAt, card, focus, laser, lengthFor, lensAt, look, pupilFor, refraction, rest, rodShare } from './optics'

describe('the eye', () => {
  it('sees far things sharply at rest', () => {
    expect(focus(0, lensAt(0))).toBeCloseTo(rest.length, 2)
    expect(refraction(rest.length)).toBeCloseTo(0, 2)
  })
  it('gets about 2.6 dioptres short-sighted for each extra millimetre', () => {
    const one = -refraction(rest.length + 1), two = -refraction(rest.length + 2)
    expect(one).toBeGreaterThan(2.5); expect(one).toBeLessThan(2.7)
    // Each further millimetre counts a little less.
    expect(two - one).toBeLessThan(one)
    // One bank card is close to two dioptres.
    expect(-refraction(rest.length + card)).toBeCloseTo(2, 1)
  })
  it('agrees with a plain estimate from the second principal point', () => {
    // 1336 / (length − 1.6 mm), as quoted by Mutti et al. 2023 for the Gullstrand eye.
    const plain = 1336 / (rest.length - 1.6) - 1336 / (rest.length + 1 - 1.6)
    expect(-refraction(rest.length + 1)).toBeCloseTo(plain, 0)
  })
  it('is put right by the glasses it asks for, near and far', () => {
    for (const d of [-1, -3, -6]) {
      const length = lengthFor(d), glasses = d / (1 + 0.012 * d)
      expect(refraction(length)).toBeCloseTo(d, 3)
      expect(look({ length, near: 0, glasses, pupil: 5 }).blur).toBeLessThan(1e-4)
      expect(look({ length, near: 3, glasses, pupil: 5 }).blur).toBeLessThan(1e-4)
    }
  })
  it('sees near things without effort when short-sighted', () => {
    const now = look({ length: lengthFor(-3), near: 3, glasses: 0, pupil: 5 })
    expect(now.effort).toBeLessThan(0.02); expect(now.blur).toBeLessThan(1e-4)
  })
  it('works harder, not blurrier, behind glasses that are too strong', () => {
    const now = look({ length: lengthFor(-2), near: 0, glasses: -4, pupil: 5 })
    expect(now.effort).toBeGreaterThan(1.7); expect(now.blur).toBeLessThan(1e-4)
  })
  it('smears a point wider than the full moon at three dioptres in the evening', () => {
    const now = look({ length: lengthFor(-3), near: 0, glasses: 0, pupil: 5 })
    expect(now.blur * 180 / Math.PI).toBeCloseTo(0.86, 1)
    // The same patch measured on the retina, from the crossing rays, 16.7 mm behind the nodal point.
    const wide = 5 * 0.94 * (lengthFor(-3) - now.meets) / (now.meets - 7.3)
    expect(wide / (16.7 + lengthFor(-3) - rest.length)).toBeCloseTo(now.blur, 2)
  })
  it('blurs the far street while a book is held close', () => {
    const now = look({ length: rest.length, near: 3, glasses: 0, pupil: 5 })
    expect(blurAt(now, 3, 0, 5)).toBeLessThan(1e-4); expect(blurAt(now, 0, 0, 5)).toBeCloseTo(0.015, 3)
  })
  it('makes the lens rounder and thicker for near things', () => {
    const near = lensAt(4), far = lensAt(0)
    expect(near.front).toBeLessThan(far.front); expect(near.back).toBeLessThan(far.back); expect(near.lens).toBeGreaterThan(far.lens); expect(near.chamber).toBeLessThan(far.chamber)
    expect(focus(-4, near)).toBeCloseTo(rest.length, 3)
  })
  it('flattens the cornea by a few dozen micrometres and leaves the length alone', () => {
    const cut = laser(3)
    expect(cut.depth).toBeCloseTo(35.9, 0); expect(refraction(lengthFor(-3), cut.cornea)).toBeCloseTo(0, 1)
  })
})
describe('light and dark', () => {
  it('opens the pupil from about 2 to about 8 millimetres', () => {
    expect(pupilFor(20000)).toBeLessThan(2.2); expect(pupilFor(0.0002)).toBeGreaterThan(7.4); expect(pupilFor(10)).toBeGreaterThan(pupilFor(1000))
  })
  it('hands over to the rods in the dark', () => { expect(rodShare(0.001)).toBe(1); expect(rodShare(100)).toBe(0) })
})
