import { describe, expect, it } from 'vitest'
import { eyeOpening, flight, flightPace, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, megi, nextWind, pressureFor, risingAir, senses, settledWind, waveHeight, windAt } from './model'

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
      // The lowest pass clears waves eight metres high.
      expect(height).toBeGreaterThan(0.025)
      last = radius
    }
    expect(flight(flightStops.sea).height).toBeLessThan(0.06)
  })
  it('lasts about a minute, with time for the sea and the eyewall', () => {
    const spent = { space: 0, bands: 0, sea: 0, wall: 0, eye: 0 }
    for (let s = 0; s < 1; s += 0.001) spent[flightStageAt(s)] += (58 * 0.001) / flightPace(s)
    expect(spent.sea).toBeGreaterThan(9)
    expect(spent.wall).toBeGreaterThan(6)
    const total = Object.values(spent).reduce((sum, value) => sum + value)
    expect(total).toBeGreaterThan(55)
    expect(total).toBeLessThan(85)
  })
  it('feels rain, spray and bumps under the storm and none in the eye', () => {
    const space = senses(0), sea = senses(0.68), wall = senses(0.77), eye = senses(0.92)
    for (const still of [space, eye]) expect([still.rain, still.rough, still.mist]).toEqual([0, 0, 0])
    expect(sea.spray).toBeGreaterThan(0.3)
    expect(wall.rain).toBeGreaterThan(sea.rain)
    expect(wall.rough).toBeGreaterThan(sea.rough)
    expect(wall.mist).toBeGreaterThan(0.9)
    expect(eye.inEye).toBe(1)
  })
  it('raises waves two or three storeys high', () => {
    expect(waveHeight(50)).toBeGreaterThan(6)
    expect(waveHeight(50)).toBeLessThan(11)
    expect(waveHeight(10)).toBeLessThan(3)
  })
})
