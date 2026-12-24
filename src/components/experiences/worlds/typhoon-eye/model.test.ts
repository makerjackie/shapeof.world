import { describe, expect, it } from 'vitest'
import { coreRate, driftAt, innerRadius, outerRadius, outerRate, renewalAngle, shearAt, vortexPhase } from './vortex'
import { eyeOpening, flight, flightPace, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, locateProbe, megi, nextWind, probeReach, pressureFor, risingAir, senses, settledWind, waveHeight, windAt, windMap } from './model'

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

describe('cloud motion', () => {
  const turn = Math.PI * 2
  const speed = (r: number) => outerRate * driftAt(r) + (coreRate - outerRate) * shearAt(r)

  it('moves in one direction with no fixed annulus or sudden jump to the distant cloud map', () => {
    expect(speed(0)).toBeCloseTo(coreRate)
    expect(speed(outerRadius)).toBeCloseTo(outerRate)
    for (let r = innerRadius; r < 1600; r++) {
      expect(speed(r)).toBeGreaterThan(speed(r + 1))
      expect(speed(r + 1)).toBeGreaterThan(0)
      expect(speed(r + 1) / speed(r)).toBeGreaterThan(0.96)
    }
  })

  // Angles of both cloud generations for a point at r, as in traceAt().
  const trace = (r: number, seconds: number) => {
    const { drift, shear, blend, outerBlend } = vortexPhase(seconds)
    const far = r > outerRadius
    const angle = drift * driftAt(r) + shear * shearAt(r)
    const separation = far ? turn * driftAt(r) : renewalAngle * shearAt(r)
    return { a: angle, b: angle - separation, weight: far ? outerBlend : blend }
  }

  it('advects both generations at exactly the reprojection velocity as they blend', () => {
    for (const r of [14, 22, 35, 55, 115, 250, 500, 725, 950]) {
      const t = r > outerRadius ? Math.PI / outerRate : 0.5 * renewalAngle / (coreRate - outerRate)
      const start = trace(r, t), end = trace(r, t + 0.1)
      expect(start.weight).toBeCloseTo(0.5, 6)
      expect(end.a - start.a).toBeCloseTo(0.1 * speed(r), 8)
      expect(end.b - start.b).toBeCloseTo(0.1 * speed(r), 8)
    }
  })

  it('keeps the cloud position and the eyewall continuous across a renewal', () => {
    const dt = 0.001
    const innerPeriod = renewalAngle / (coreRate - outerRate)
    for (const r of [14, 35, 55, 150, 252, 680, 820, 1050]) {
      const t = r > outerRadius ? turn / outerRate : innerPeriod
      const old = trace(r, t - dt), next = trace(r, t + dt)
      expect(old.weight).toBe(1)
      expect(next.weight).toBe(0)
      expect(next.a - old.b).toBeCloseTo(2 * dt * speed(r), 8)
      expect(vortexPhase(t + dt).wall - vortexPhase(t - dt).wall).toBeCloseTo(2 * dt * coreRate, 8)
    }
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

describe('wind probe', () => {
  it.each([[390, 844], [844, 390], [1440, 900], [320, 568]])('projects distances without stretching at %i × %i', (w, h) => {
    const { centreX, centreY, scale } = windMap(w, h)
    expect(locateProbe(centreX, centreY, w, h).radius).toBe(0)
    expect(scale * probeReach).toBeLessThan(Math.min(centreX, centreY, w - centreX, h - centreY))
    for (const radius of [4, 14, 19.5, 54, 60]) {
      for (const angle of [-1.57, 0, 1, 2.7]) {
        const hit = locateProbe(centreX + radius * scale * Math.cos(angle), centreY + radius * scale * Math.sin(angle), w, h)
        expect(hit.radius).toBe(radius)
        expect(hit.angle).toBeCloseTo(angle, 6)
        expect(windAt(hit.radius)).toBeLessThanOrEqual(megi.wind)
      }
    }
    expect(locateProbe(2 * w, -h, w, h).radius).toBe(probeReach)
  })
  it('peaks at the eyewall and falls off on both sides', () => {
    for (let r = 0; r < probeReach; r += 0.5) {
      const diff = windAt(r + 0.5) - windAt(r)
      expect(r < megi.windRadius ? diff > 0 : diff < 0).toBe(true)
    }
    expect(windAt(megi.windRadius) * 3.6).toBe(270)
  })
})

describe('arrival in the eye', () => {
  it('clears the glass, levels out and looks up within a kilometre of the centre', () => {
    const stop = flightStops.eye
    const eye = flight(stop)
    expect(eye.radius).toBeLessThan(1)
    expect(eye.pitch).toBeGreaterThan(84)
    expect(senses(stop)).toMatchObject({ rain: 0, glass: 0, rough: 0, spray: 0, inEye: 1 })
    expect(flight(1).pitch).toBeLessThan(90)
    expect(flight(flightStops.wall).radius).toBeGreaterThan(megi.windRadius)
    expect(flight(0.79).radius).toBeLessThan(megi.windRadius)
  })
})
