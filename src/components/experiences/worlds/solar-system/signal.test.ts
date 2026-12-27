import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { arrange, HALF, makeSlots, sizeOf } from './layout'
import { EARTH_MOON_KM, UNIT_KM } from './model'
import { advancePulse, errorMs, estimateAt, guessSeconds, MARKER_SCALE, MAX_GUESS, MIN_GUESS, SIGNAL_TIME } from './signal'
import { publish, readTour } from './tour'

const read = (params: Record<string, string> = {}) => readTour({ mode: 'real', step: 'signal', ...params }, false, true, 0)
describe('the Earth–Moon light ruler', () => {
  it('measures a stationary one-way path and distinguishes early, late and matching guesses', () => {
    expect(SIGNAL_TIME).toBeCloseTo(384400 / 299792.458, 12)
    expect(errorMs(1)).toBe(-282)
    expect(errorMs(1.5)).toBe(218)
    expect(errorMs(1.282)).toBe(0)
    let low = 0, high = 0
    for (let i = 0; i < 12; i++) low = advancePulse(low, 1 / 12)
    for (let i = 0; i < 60; i++) high = advancePulse(high, 1 / 60)
    expect(low).toBeCloseTo(high, 12)
    expect(advancePulse(low, .3)).toBe(1)
  })
  it('reads the projection along a diagonal, disregarding transverse thumb movement', () => {
    expect(estimateAt(150, -200, 300, -400)).toBe(guessSeconds(SIGNAL_TIME / 2))
    expect(estimateAt(190, -170, 300, -400)).toBe(guessSeconds(SIGNAL_TIME / 2))
    expect(estimateAt(-2, -10, 100, 0)).toBe(MIN_GUESS)
    expect(estimateAt(0, 200, 0, 100)).toBe(MAX_GUESS)
    expect(estimateAt(100, 0, 0, 0)).toBeNull()
  })
  for (const [w, h] of [[800, 520], [320, 410], [389, 136], [340, 140], [650, 900]]) {
    it(`keeps both centres and the whole baseline locked in a ${w} × ${h} frame`, () => {
      const { live, flight } = read(), slots = makeSlots()
      const frame = { w, h, clean: false, x: .5, y: .5, blocks: [] }
      const layout = () => arrange(slots, { mode: 'real', step: 'signal' }, live, frame, h, flight)
      const enlarged = layout(), moon = slots.moon.p.clone()
      expect(slots.earth.r).toBe(MARKER_SCALE)
      expect(slots.moon.r).toBeCloseTo(sizeOf('moon') * MARKER_SCALE)
      for (const { p, r } of [slots.earth, slots.moon]) {
        const horizontal = HALF * w / h
        // Shortest distance to each frustum plane exceeds the radius.
        expect(enlarged.away * horizontal - Math.abs(p.x - enlarged.target.x)).toBeGreaterThan(r * Math.hypot(1, horizontal))
        expect(enlarged.away * HALF - Math.abs(p.y - enlarged.target.y)).toBeGreaterThan(r * Math.hypot(1, HALF))
      }
      live.signal.large = false
      const exact = layout()
      expect(exact).toEqual(enlarged)
      expect(slots.moon.p).toEqual(moon)
      expect(slots.earth.p.distanceTo(moon) * UNIT_KM).toBeCloseTo(EARTH_MOON_KM, 6)
      expect(slots.earth.r).toBe(1)
      expect(slots.moon.r).toBeCloseTo(sizeOf('moon'))
    })
  }
  it('restores a frozen measurement via the existing share format, bounding hostile parameters', () => {
    const { page, live, flight } = read({ large: '0', estimate: '1.5', pulse: '.42', zoom: '.14' })
    const packed = encodeShareState(publish(page, live, flight, true, 'mean', null))
    const next = readTour(decodeShareState(packed), true, false)
    expect(next.page).toEqual(page)
    expect(next.live.signal).toEqual({ large: false, estimate: 1.5, progress: .42 })
    expect(next.shown).toBe(true)
    expect(next.live.pose.zoom).toBe(1)
    expect(read({ estimate: 'NaN', pulse: 'Infinity', large: 'falsey' }).live.signal).toEqual({ estimate: 1, progress: 0, large: true })
    expect(read({ estimate: '999', pulse: '-2' }).live.signal).toEqual({ estimate: MAX_GUESS, progress: 0, large: true })
  })
})
