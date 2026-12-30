import { describe, expect, it } from 'vitest'
import {
  balance,
  FACE_AREA,
  passed,
  RING_MINUTES,
  shield,
  surface,
  transverse,
  TRIM,
  TRIM_MINUTES,
  TROUGH,
  VOLUME,
} from './model'

describe('tunnel-shield', () => {
  it('closes the six segments and leaves room for the grout', () => {
    expect(shield.segments.reduce((a, b) => a + b, 0)).toBe(360)
    expect((shield.liningOD - shield.liningID) / 2).toBeCloseTo(0.35)
    expect(shield.diameter).toBeGreaterThan(shield.liningOD)
    expect(VOLUME).toBeCloseTo(39.58, 2)
    expect(RING_MINUTES).toBeCloseTo(24)
  })
  it('balances the in-situ excavation and accounts for the entire difference over a stroke', () => {
    for (let step = -10; step <= 10; step++) {
      const b = balance(step / 10)
      expect(b.inlet * RING_MINUTES).toBeCloseTo(FACE_AREA * shield.width, 10)
      expect(b.inlet * (RING_MINUTES - TRIM_MINUTES) + b.rate * TRIM_MINUTES).toBeCloseTo(b.discharged, 10)
      expect(b.inlet + b.exchange).toBeCloseTo(b.rate, 10)
      expect(b.screwRpm / shield.screwRpm).toBeCloseTo(b.rate / b.inlet, 10)
      expect(b.discharged - VOLUME).toBeCloseTo(b.lossArea * shield.width, 10)
    }
  })
  it('keeps the street still only at balance, then sinks as more soil leaves', () => {
    expect(balance(0).peak).toBe(0)
    expect(balance(0).pressure).toBe(shield.pressureKPa)
    for (let i = -100; i < 100; i++) {
      const a = balance(i / 100),
        b = balance((i + 1) / 100)
      expect(a.pressure).toBeGreaterThan(b.pressure)
      expect(a.peak).toBeLessThan(b.peak)
      if (i) expect(Math.abs(a.peak)).toBeGreaterThan(Math.abs(balance(0).peak))
    }
    expect(balance(1).peak * 1000).toBeCloseTo(11.75, 1)
    expect(balance(-5)).toEqual(balance(-1))
  })
  it('limits the comparison to one minute at up to 15 percent change', () => {
    expect(balance(1).screwRpm).toBeCloseTo(shield.screwRpm * (1 + TRIM))
    expect(balance(-1).screwRpm).toBeCloseTo(shield.screwRpm * (1 - TRIM))
    expect(balance(1).pressure).toBeCloseTo(220)
    expect(balance(-1).pressure).toBeCloseTo(260)
    expect(balance(1).discharged / VOLUME - 1).toBeCloseTo(0.00625, 6)
    expect(balance(1).peak).toBeCloseTo(-balance(-1).peak, 9)
  })
  it('integrates the transverse trough back to the lost cross section', () => {
    const { peak, lossArea } = balance(1)
    let area = 0
    for (let j = -800; j <= 800; ++j) area += (transverse(peak, (j * TROUGH) / 100) * TROUGH) / 100
    expect(area).toBeCloseTo(lossArea, 9)
    expect(transverse(peak, TROUGH)).toBeCloseTo(peak / Math.sqrt(Math.E), 9)
  })
  it('uses a cumulative profile along the drive, with half of the settlement at the face', () => {
    expect(passed(-10 * TROUGH)).toBeCloseTo(1, 6)
    expect(passed(TROUGH)).toBeCloseTo(0.15865525, 6)
    expect(passed(TROUGH) + passed(-TROUGH)).toBeCloseTo(1, 9)
    expect(surface(1, 0)).toBe(0.5)
    expect(surface(1, 100)).toBeCloseTo(0, 6)
  })
})
