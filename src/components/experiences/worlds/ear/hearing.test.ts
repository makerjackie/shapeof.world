import { describe, it, expect } from 'vitest'
import { place } from './model'
import {
  brushPitch,
  peakLevel,
  CENTRE,
  CUT_DB,
  exposure,
  FILTERS,
  injuryWeight,
  NOTCH_MM,
  remaining,
  response,
  severity,
} from './hearing'

describe('loud sound illustration', () => {
  it('centres each brush on the selected pitch and keeps the low end deeper inside', () => {
    expect(brushPitch(0, 1175)).toBe(1175)
    expect(brushPitch(-2, 1175)).toBeGreaterThan(1175)
    expect(brushPitch(3, 1175)).toBeLessThan(1175)
    expect(brushPitch(-5, 8000)).toBe(8000)
    expect(brushPitch(5, 90)).toBe(90)
  })
  it('uses an equal-energy exposure comparison and never repairs a simulated permanent injury on release', () => {
    expect(exposure(80, 40)).toBeCloseTo(exposure(90, 4))
    expect(severity(70)).toBe(0)
    expect(severity(108)).toBe(1)
    const peak = peakLevel(70, 101)
    expect(severity(peakLevel(peak, 71))).toBe(severity(101))
    expect(peakLevel(peak, 108)).toBeGreaterThan(peak)
  })
  it('puts a notch in the 3–6 kHz region rather than removing the highest frequencies', () => {
    expect(NOTCH_MM).toBeGreaterThan(place(6000))
    expect(NOTCH_MM).toBeLessThan(place(3000))
    for (const rate of [44100, 48000, 96000]) {
      expect(20 * Math.log10(response(CENTRE, 1, rate))).toBeCloseTo(-FILTERS * CUT_DB, 6)
      expect(response(8000, 1, rate)).toBeGreaterThan(response(5200, 1, rate))
      expect(response(500, 1, rate)).toBeGreaterThan(0.96)
      expect(remaining(place(4200), 1, rate)).toBeCloseTo(response(4200, 1, rate), 7)
      for (let f = 40; f < 17000; f += 15) {
        expect(response(f, 0, rate)).toBe(1)
        expect(response(f, 0.71, rate)).toBeLessThanOrEqual(1)
      }
    }
    expect(injuryWeight(0)).toBeCloseTo(1)
    expect(injuryWeight(-5)).toBeLessThan(0.28)
    expect(injuryWeight(4)).toBeLessThan(0.28)
  })
})
