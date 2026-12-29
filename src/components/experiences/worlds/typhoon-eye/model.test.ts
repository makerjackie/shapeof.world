import { describe, expect, it } from 'vitest'
import { coreRate, driftAt, innerRadius, outerRadius, outerRate, renewalAngle, shearAt, vortexPhase } from './vortex'
import { between, cloudVeil, cutView, crossesPeak, eyeOpening, eyePitch, eyeStart, eyeStops, flight, flightEntries, flightPace, flightStageAt, flightStages, flightStops, gradeFor, heatLoop, loopStages, loopStarts, locateProbe, megi, nextWind, plates, probeRadius, probeReach, probeStart, readProbe, pressureFor, risingAir, senses, settledWind, lightingPhase, eyeLayerRates, wallTurn, waveHeight, windAt, windMap } from './model'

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
  const speed = (r: number, h = 0) => outerRate * driftAt(r, h) + (coreRate - outerRate) * shearAt(r, h)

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
  const trace = (r: number, seconds: number, h = 0) => {
    const { drift, shear, blend, outerBlend } = vortexPhase(seconds)
    const far = r > outerRadius
    const angle = drift * driftAt(r, h) + shear * shearAt(r, h)
    const separation = far ? turn * driftAt(r, h) : renewalAngle * shearAt(r, h)
    return { a: angle, b: angle - separation, weight: far ? outerBlend : blend }
  }

  it.each([14, 50, 110, 360])('separates low, middle, high and ice cloud at r = %i km over a complete turn', r => {
    const heights = [1, 8, 14, 16.4]
    const speeds = heights.map(h => speed(r, h))
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]).toBeLessThan(speeds[i - 1])
    // An east-facing sample should move north even as generations change.
    // Match each surviving generation across a reset, never the one renewing.
    const dt = 0.25
    for (const h of heights) {
      let min = Infinity, max = -Infinity, total = 0
      for (let t = 0; t < 900; t += dt) {
        const a = trace(r, t, h), b = trace(r, t + dt, h)
        const delta = b.a - (b.weight < a.weight ? a.b : a.a)
        const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
        min = Math.min(min, angle)
        max = Math.max(max, angle)
        total += angle
      }
      expect(min).toBeGreaterThan(0)
      expect(max).toBeCloseTo(min, 8)
      expect(total).toBeGreaterThan(turn)
      expect(total).toBeCloseTo(speed(r, h) * 900, 7)
    }
  })

  it('matches the two advection fields at every height and keeps the outer bands moving', () => {
    for (const h of [0, 1, 8, 14, 16.4, 18]) {
      expect(speed(outerRadius - 0.001, h)).toBeCloseTo(speed(outerRadius + 0.001, h), 10)
      expect(speed(1100, h)).toBeGreaterThan(0)
      expect(speed(innerRadius, h)).toBeGreaterThan(speed(90, h))
      expect(speed(90, h)).toBeGreaterThan(speed(outerRadius, h))
    }
  })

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
    for (const join of [0.36, 0.62]) {
      const a = heatLoop(join - 0.000001), b = heatLoop(join)
      for (const key of ['radius', 'height', 'temperature', 'water'] as const) expect(a[key]).toBeCloseTo(b[key], 3)
    }
    for (let s = 0; s < 0.81; s += 0.005) {
      const a = heatLoop(s), b = heatLoop(s + 0.005)
      expect(Math.hypot(a.radius - b.radius, (a.height - b.height) * 4)).toBeLessThan(6)
    }
  })
})

describe('the flight', () => {
  it('passes every stop, keeps closing in and stays above the sea', () => {
    for (const id of flightStages) expect([flightStops[id], flightEntries[id]].map(flightStageAt)).toEqual([id, id])
    // Nobody who goes on from the wall should miss the way out of it.
    expect(cloudVeil(flightEntries.eye)).toBe(0)
    expect(flightEntries.eye).toBeLessThan(eyeStart)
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
  it('has nothing but the wall at the window from the stop there to the way out', () => {
    for (const at of [0, flightStops.bands, flightStops.sea, eyeStart, flightStops.eye]) expect(senses(at).deep).toBe(0)
    let last = 0
    for (let at = 0.73; at < eyeStart - 0.001; at += 0.001) {
      expect(senses(at).deep).toBeGreaterThanOrEqual(last)
      last = senses(at).deep
    }
    expect(senses(flightStops.wall).deep).toBe(1)
    // The white of the way out covers the change from this picture to the next.
    expect(last * cloudVeil(eyeStart - 0.001)).toBe(1)
  })
  it('raises waves two or three storeys high', () => {
    expect(waveHeight(50)).toBeGreaterThan(6)
    expect(waveHeight(50)).toBeLessThan(11)
    expect(waveHeight(10)).toBeLessThan(3)
  })
})

describe('wind probe', () => {
  it.each([[390, 844], [360, 640], [844, 390], [667, 375], [1440, 900], [320, 568]])('projects distances without stretching at %i × %i', (w, h) => {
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
  it('opens old centre, eyewall and outer-band shares at the same point on the one map', () => {
    for (const r of [5, 0, 10, 14, 29, 54, 60]) {
      const point = readProbe({ mode: 'wind', r: String(r), a: '-1.73' })
      expect(point).toEqual({ radius: r, angle: -1.73 })
      expect(windAt(point.radius) === megi.wind).toBe(r === 14)
    }
    expect(readProbe({})).toEqual(probeStart)
    expect(probeStart.radius).toBe(0)
    expect(readProbe({ r: 'bad', a: 'NaN' })).toEqual(probeStart)
    expect(probeRadius(-100)).toBe(0)
    expect(probeRadius(200)).toBe(60)
    expect(probeRadius(13.51)).toBe(13.5)
    expect(probeRadius(14.48)).toBe(14.5)
  })

  it('samples a skipped maximum only on a continuous drag, in either direction', () => {
    const at = (radius: number) => ({ radius, angle: .8 })
    expect(crossesPeak(at(13.5), at(17))).toBe(true)
    expect(crossesPeak(at(45), at(4))).toBe(true)
    expect(crossesPeak(at(14), at(21))).toBe(false)
    expect(crossesPeak(at(0), at(13.5))).toBe(false)
    expect(crossesPeak(at(24), at(14.5))).toBe(false)
  })

  it('gives the map a small magnetic target without rounding the adjacent slider steps', () => {
    const { centreX, centreY, scale } = windMap(844, 390)
    for (const offset of [-1, 0, 1]) {
      expect(locateProbe(centreX + megi.windRadius * scale + offset, centreY, 844, 390).radius).toBe(megi.windRadius)
    }
    expect(probeRadius(14.5)).toBe(14.5)
    expect(probeRadius(13.5)).toBe(13.5)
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
  it('keeps the cloud tops clear and veils only the change of view at the inner rim', () => {
    expect(cloudVeil(0.28)).toBe(0)
    expect(cloudVeil(0.31)).toBeLessThan(0.5)
    expect(cloudVeil(eyeStart)).toBe(1)
    expect(cloudVeil(eyeStops[0][1])).toBeLessThan(0.25)
    for (const stage of flightStages) expect(cloudVeil(flightStops[stage])).toBe(0)
  })

  it('looks up only after entering the eye and preserves the original horizon view', () => {
    for (const at of [0, 0.45, 0.778, eyeStart]) {
      expect(eyePitch(at, flight(at).pitch, true)).toBe(flight(at).pitch)
    }
    expect(eyePitch(1, flight(1).pitch, false)).toBe(flight(1).pitch)
    expect(eyePitch(1, flight(1).pitch, true)).toBe(35)
    expect(eyePitch(0.86, 15, true)).toBeGreaterThan(22)
  })

  it('comes out of the wall below the rim and ends well inside, looking at the wall and the sky', () => {
    const stop = flightStops.eye
    const eye = flight(stop)
    expect(eye.radius).toBeLessThan(5)
    // Level with the lower half of a wall 15 km tall, above the low cloud.
    expect(eye.height).toBeGreaterThan(2)
    expect(eye.pitch).toBeGreaterThan(10)
    expect(eye.pitch).toBeLessThan(40)
    expect(senses(stop)).toMatchObject({ rain: 0, glass: 0, rough: 0, spray: 0, inEye: 1 })
    expect(flight(flightStops.wall).radius).toBeGreaterThan(megi.windRadius)
    expect(flight(0.79).radius).toBeLessThan(megi.windRadius)
  })
})

describe('pictures along the way', () => {
  it('stands exactly where each picture was taken when it shows alone', () => {
    const stops = eyeStops
    for (const [id, at] of stops) {
      const { x, z, height } = flight(at)
      expect(Math.hypot(plates[id].at[0] - x, plates[id].at[1] - (height - (x * x + z * z) / 12742), plates[id].at[2] - z)).toBeLessThan(1e-9)
      const [first, second, amount] = between(stops, at)
      expect(first === id || second === null || amount === 0).toBe(true)
    }
  })
  it('goes from one to the next without a jump', () => {
    const stops = eyeStops
    const low = stops[0][1], high = stops[stops.length - 1][1]
    for (let i = 0; i < 200; i++) {
      const share = (at: number) => { const [first, second, amount] = between(stops, at); return { [first]: 1 - amount, ...(second ? { [second]: amount } : {}) } as Record<string, number> }
      const a = share(low + ((high - low) * i) / 200), b = share(low + ((high - low) * (i + 1)) / 200)
      for (const [id] of stops) expect(Math.abs((a[id] ?? 0) - (b[id] ?? 0))).toBeLessThan(0.2)
    }
  })
  it('wraps each eye-wall detail layer without flipping or halting at the seam', () => {
    const tau = Math.PI * 2, dt = 0.015
    for (const [i, rate] of eyeLayerRates.entries()) {
      const spin = rate * wallTurn
      expect(spin).toBeGreaterThan(0)
      if (i > 0) expect(rate).toBeLessThan(eyeLayerRates[i - 1])
      for (const turns of [1, 2, 12, 100]) {
        const at = turns * tau / spin
        const a = lightingPhase(at - dt).bands[i], b = lightingPhase(at + dt).bands[i]
        expect(Math.atan2(Math.sin(b - a), Math.cos(b - a))).toBeCloseTo(2 * dt * spin, 9)
      }
    }
  })

  it('turns continuously around the eye, including both material renewals', () => {
    const dt = 0.0001
    expect(wallTurn).toBeGreaterThan(0.01)
    for (const time of [2.8, 5.6, 8.4, 11.2, 89.6]) {
      const a = lightingPhase(time - dt), b = lightingPhase(time + dt)
      expect(a.share).toBeCloseTo(b.share)
      expect(b.turn - a.turn).toBeCloseTo(dt * 2 * wallTurn, 8)
      expect(a.share < 0.5 ? b.young - a.young : b.old - a.old).toBeCloseTo(dt * 2, 8)
    }
  })

  it('keeps every normal view inside the depth field', () => {
    for (const aspect of [0.46, 0.68, 1.6, 2.15, 3.1]) {
      const lens = aspect < 0.9 ? 66 : 38, shift = aspect < 0.9 ? 0 : 0.08
      for (let at = 0; at <= 1; at += 0.005) {
        const { yaw, pitch } = cutView(at, aspect, lens, shift, ...plates.cut.at)
        const angle = lens * Math.PI / 360
        expect(Math.abs(yaw) + Math.atan(Math.tan(angle) * aspect * (1 + 2 * shift))).toBeLessThan(1.34)
        expect(pitch + angle).toBeLessThan(0.64)
        expect(pitch - angle).toBeGreaterThan(-1.02)
      }
    }
  })
})
