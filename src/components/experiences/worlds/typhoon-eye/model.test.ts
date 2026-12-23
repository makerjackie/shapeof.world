import { describe, expect, it } from 'vitest'
import { eyeOpening, flight, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, megi, nextWind, pressureFor, risingAir, settledWind, windAt } from './model'

const after = (wind: number, sea: number, hours: number) => nextWind(wind, sea, hours)

describe('the storm', () => {
  it('matches Megi over 29 °C water', () => {
    expect(settledWind(megi.sea)).toBeCloseTo(75, 5)
    expect(after(33, megi.sea, 72)).toBeGreaterThan(68)
    // Aircraft measured 890 hPa on 17 October; the best track minimum is 885 hPa.
    expect(Math.abs(pressureFor(75) - 890)).toBeLessThan(6)
    expect(gradeFor(75)).toBe('超强台风')
  })
  it('grows on warm water and dies on cold water', () => {
    expect(after(75, 30, 96)).toBeGreaterThan(82)
    expect(settledWind(30)).toBeLessThan(90)
    expect(after(75, 21, 240)).toBeLessThan(17.2)
    expect(after(10, 29, 240)).toBeGreaterThan(60)
  })
  it('is calm in the middle and wildest in the eyewall', () => {
    expect(windAt(2)).toBeLessThan(3)
    expect(windAt(14)).toBe(75)
    expect(windAt(300)).toBeLessThan(17)
    expect(eyeOpening(75)).toBe(1)
    expect(eyeOpening(30)).toBe(0)
  })
})

describe('the air', () => {
  it('rises wet and warm, arrives cold and dry', () => {
    expect(risingAir(0).water).toBeGreaterThan(22)
    expect(risingAir(15).water).toBeLessThan(0.3)
    expect(risingAir(15).temperature).toBeLessThan(-45)
  })
  it('has a stop for each stage and never jumps within the loop', () => {
    for (const id of loopStages) expect(heatLoop(loopStarts[id]).stage).toBe(id)
    for (let s = 0; s < 0.81; s += 0.005) {
      const a = heatLoop(s), b = heatLoop(s + 0.005)
      expect(Math.hypot(a.radius - b.radius, (a.height - b.height) * 4)).toBeLessThan(6)
    }
  })
})

describe('the flight', () => {
  it('passes every stop, keeps closing in and stays above the sea', () => {
    for (const id of flightStages) expect(flightStageAt(flightStops[id])).toBe(id)
    let last = Infinity
    for (let s = 0; s <= 1; s += 0.01) {
      const { radius, height } = flight(s)
      expect(radius).toBeLessThanOrEqual(last + 1e-6)
      expect(height).toBeGreaterThan(1.5)
      last = radius
    }
  })
})
