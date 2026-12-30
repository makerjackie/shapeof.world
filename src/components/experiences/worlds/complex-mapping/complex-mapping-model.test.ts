import { describe, expect, it } from 'vitest'
import {
  alignTilt, bend, complexExp, complexLog, GLASS, inkAt, join, LAMP, LAMP_X, LENGTH, lensSample, outline,
  PERIOD, RATIO, registerPhase, sheetShape, TAU, TILT, unbend, wrap, zoomPhase, type Complex,
} from './complex-mapping-model'

function error(a: Complex, b: Complex) {
  return Math.hypot(a.re - b.re, a.im - b.im)
}

function sameInk(a: Complex, b: Complex) {
  expect(Math.abs(wrap(a.re - b.re, PERIOD))).toBeLessThan(1e-9)
  expect(Math.abs(wrap(a.im - b.im, TAU))).toBeLessThan(1e-9)
}

describe('one hanging print inside another', () => {
  it('agrees with de Smit and Lenstra’s idealized 256-fold print, p. 446', () => {
    const { scale, angle } = join(1, 256)
    expect(scale).toBeCloseTo(22.5836845286, 9)
    expect(angle * 360 / TAU).toBeCloseTo(157.6255960832, 9)
  })

  it('uses the round aperture of the canal scene for its own period', () => {
    const { scale, angle, tilt } = join(1)
    expect(RATIO).toBe(6)
    expect(scale).toBeCloseTo(5.2436123821, 9)
    expect(angle * 360 / TAU).toBeCloseTo(27.0737099137, 9)
    expect(tilt * 360 / TAU).toBeCloseTo(15.9164210705, 9)
  })

  it('winds the opening twice, with the exponent signed on the final print', () => {
    const { scale, angle, tilt, slope } = join(2)
    expect(slope).toBeCloseTo(Math.log(6) / Math.PI, 14)
    expect(scale).toBeCloseTo(3.8650856024, 9)
    expect(angle * 360 / TAU).toBeCloseTo(44.17982237, 8)
    expect(tilt * 360 / TAU).toBeCloseTo(29.6976146, 7)
  })

  it('pins a lantern on one lip and matches the other only after a full repeat', () => {
    for (const n of [.47,.877,.999,1,1.001,1.3]) {
      const { slope } = join(n), registration = registerPhase(slope)
      const lip = (im: number) => {
        const p = inkAt({ re: LAMP_X, im }, slope)
        return { re: p.re + registration.re, im: p.im + registration.im }
      }
      const north = lip(-Math.PI), south = lip(Math.PI)
      sameInk(north, LAMP)
      expect(south.re - north.re).toBeCloseTo(n * PERIOD, 13)
      if (n === 1) sameInk(north,south)
      else expect(Math.abs(wrap(south.re-north.re, PERIOD))).toBeGreaterThan(.001)
    }
    expect(alignTilt(TILT + .08, TILT - .06)).toBe(TILT)
    expect(alignTilt(TILT - .08, TILT + .06)).toBe(TILT)
    expect(alignTilt(TILT + .08, TILT)).toBeGreaterThan(TILT)
  })

  it('closes exactly after a rotation AND an equal change of scale in both directions', () => {
    for (const n of [-2, -1, 0, 1, 2]) {
      const { slope, tilt, angle, scale, contraction } = join(n)
      const run = Math.hypot(n * PERIOD, TAU)
      expect(run * contraction).toBeCloseTo(TAU, 13)
      expect(Math.tan(tilt) * TAU).toBeCloseTo(n * PERIOD, 13)
      const w = { re: -.855, im: .18 }
      sameInk(inkAt(w, slope), inkAt({ ...w, im: w.im + TAU }, slope))
      sameInk(inkAt(w, slope), inkAt({ re: w.re - Math.log(scale), im: w.im - angle }, slope))
      const phase = zoomPhase(654321 * Math.log(scale), 654321 * angle, slope)
      sameInk(phase, { re: 0, im: 0 })
    }
    const skew = Math.tan(join(1).tilt + .05)
    expect(Math.abs(wrap(skew * TAU, PERIOD))).toBeGreaterThan(.25)
  })

  it('keeps a pure zoom and twist equivalent when their phases wrap', () => {
    for (const logZoom of [-31, 0, 1, 29, 67231.51]) {
      const slope = join(1).slope
      const p = zoomPhase(logZoom, 1.52, slope)
      expect(Math.abs(p.re)).toBeLessThanOrEqual(PERIOD / 2)
      expect(Math.abs(p.im)).toBeLessThanOrEqual(Math.PI)
      sameInk(p, inkAt({ re: -logZoom, im: -1.52 }, slope))
    }
  })
})

describe('brass magnifier', () => {
  it('shows the whole inset, with stronger refraction near the edge and no ray crossings', () => {
    expect(lensSample(0)).toBeCloseTo(0, 12)
    let previous = 0, factor = 0
    for (let i = 1; i <= 100; i++) {
      const x = .277*i/100, u = lensSample(x)
      expect(u).toBeGreaterThan(previous)
      expect(lensSample(-x)).toBeCloseTo(-u, 12)
      expect(x/u).toBeGreaterThan(factor)
      expect(lensSample(x,.056)).toBeGreaterThan(u)
      previous = u
      factor = x/u
    }
    expect(.001/lensSample(.001)).toBeCloseTo(1.974, 3)
    expect(factor).toBeCloseTo(2.252, 3)
    expect(previous * GLASS.size).toBeGreaterThan(1 / RATIO)
    expect(previous * GLASS.size).toBeLessThan(1.1 / RATIO)
  })
})

describe('from the cut to the strip and back', () => {
  it('takes a vertical line to a circle and a horizontal line to a ray', () => {
    const w = { re: 1, im: 1.05 }
    expect(error(complexExp({ re: 0, im: Math.PI }), { re: -1, im: 0 })).toBeLessThan(1e-15)
    expect(Math.hypot(...Object.values(complexExp(w)))).toBeCloseTo(Math.E, 13)
    expect(complexLog(complexExp({ ...w, re: -12 })).im).toBeCloseTo(w.im, 13)
  })

  it('opens monotonically and never stretches a white margin over an open cut', () => {
    expect(sheetShape(0, 0)).toEqual({ curve: .967, square: 0 })
    expect(sheetShape(1, 0)).toEqual({ curve: 0, square: 0 })
    expect(sheetShape(0, 1)).toEqual({ curve: 1, square: 1 })
    for (let i = 1; i <= 100; i++) {
      const f = i / 100
      expect(sheetShape(f, 0).curve).toBeLessThan(sheetShape((i - 1) / 100, 0).curve)
      const { curve, square } = sheetShape(f, 1 - f)
      if (square > 0) expect(curve).toBeCloseTo(1, 14)
    }
  })

  it('inverts every intermediate bend on the opened sheet without folding over', () => {
    let worst = 0
    for (const a of [0, 1e-10, .01, .23, .499, .5, .681, .995, 1]) {
      const { center, width, height } = outline(a)
      for (let i = 0; i <= 18; i++) {
        for (let j = -17; j <= 17; j++) {
          const w = { re: -LENGTH * i / 18, im: Math.PI * j / 17 }
          const p = bend(w, a), back = unbend(p, a)
          worst = Math.max(worst, error(w, back), Math.abs(p.re - center) - width / 2, Math.abs(p.im) - height / 2)
        }
      }
    }
    expect(worst).toBeLessThan(1e-10)
    expect(outline(0)).toEqual({ center: -LENGTH / 2, width: LENGTH, height: TAU })
    expect(outline(1)).toEqual({ center: -1, width: 2, height: 2 })
  })

  it('preserves local angles and scale ratios, including during a drag', () => {
    const eps = .000001
    for (const a of [0, .034, .5, .88, 1]) {
      for (const n of [-1, 0, 1, 2]) {
        const p = bend({ re: -.93, im: .79 }, a)
        const map = (x: number, y: number) => complexExp(inkAt(unbend({ re: p.re + x * eps, im: p.im + y * eps }, a), join(n).slope))
        const east = map(1, 0), west = map(-1, 0), north = map(0, 1), south = map(0, -1)
        // Cauchy–Riemann equations, checked by independent central differences.
        expect((east.re - west.re) / eps).toBeCloseTo((north.im - south.im) / eps, 7)
        expect((east.im - west.im) / eps).toBeCloseTo((south.re - north.re) / eps, 7)
        expect(error(east, west)).toBeGreaterThan(eps / 2)
      }
    }
  })
})
