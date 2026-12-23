import { describe, expect, it } from 'vitest'
import { D_MOON_MAX, D_MOON_MIN, EARTH_UMBRA_LEN, KM_PER_UNIT, MOON_UMBRA_MEAN, R_MOON, createEclipseState, measure } from './eclipses-model'
import { meetings, placeAt } from './ephemeris'

/*
 * 这个世界的科普价值全靠几何是真的：影锥长度、地面影斑宽度、
 * 全食 / 环食的分界、错过的次数都不能是「画上去的」。
 * 期望值来自公开天文数值和 NASA 的日月食表，任何一条挂掉都说明模型被改坏了。
 */
const state = createEclipseState()
const at = (iso: string) => { const p = placeAt(Date.parse(iso)); return measure(p.moon, p.sun, state) }

describe('eclipse geometry stays true to scale', () => {
  it('puts the Moon’s umbra tip right around Earth’s distance', () => {
    // 月球本影长约 374 000 km，恰好落在月地距离的变化范围内，才会有「有时全食、有时环食」。
    expect(MOON_UMBRA_MEAN * KM_PER_UNIT).toBeCloseTo(374_300, -3)
    expect(MOON_UMBRA_MEAN).toBeGreaterThan(D_MOON_MIN)
    expect(MOON_UMBRA_MEAN).toBeLessThan(D_MOON_MAX)
  })

  it('gives Earth a shadow long enough to swallow the Moon', () => {
    expect(EARTH_UMBRA_LEN * KM_PER_UNIT).toBeCloseTo(1_382_000, -4)
    expect(EARTH_UMBRA_LEN).toBeGreaterThan(D_MOON_MAX * 3)
  })

  it('makes the 2027 shadow a sliver with a continental half-shade', () => {
    at('2027-08-02T10:06:38Z')
    expect(state.kind).toBe('total-solar')
    expect(state.angRatio).toBeGreaterThan(1.07)
    expect(state.angRatio).toBeLessThan(1.09)
    expect(state.axisMiss).toBeCloseTo(0.142, 2) // NASA gamma 0.1421
    const umbra = state.groundUmbraR * KM_PER_UNIT * 2, penumbra = state.groundPenumbraR * KM_PER_UNIT * 2
    expect(umbra).toBeGreaterThan(240)
    expect(umbra).toBeLessThan(275)
    expect(penumbra).toBeGreaterThan(6_000)
    expect(penumbra).toBeLessThan(8_000)
  })

  it('leaves a ring when the Moon is far away', () => {
    at('2030-06-01T06:28:00Z')
    expect(state.kind).toBe('annular')
    expect(state.angRatio).toBeLessThan(1)
  })

  it('sizes Earth’s shadow at the Moon the way observers measure it', () => {
    at('2028-12-31T16:52:00Z')
    expect(state.kind).toBe('total-lunar')
    expect(state.earthUmbraR * KM_PER_UNIT).toBeGreaterThan(4_400)
    expect(state.earthUmbraR * KM_PER_UNIT).toBeLessThan(4_900)
    expect(state.earthPenumbraR * KM_PER_UNIT).toBeGreaterThan(7_900)
    expect(state.earthPenumbraR * KM_PER_UNIT).toBeLessThan(8_400)
  })
})

describe('eclipses stay rare because the orbit is tilted', () => {
  const day = (time: number) => new Date(time).toISOString().slice(0, 10)

  it('finds exactly NASA’s two solar eclipses among the new Moons of 2027', () => {
    const year = meetings(2027, 0)
    expect(year).toHaveLength(13)
    expect(year.filter(m => m.kind !== 'none').map(m => [day(m.time), m.kind])).toEqual([['2027-02-06', 'annular'], ['2027-08-02', 'total-solar']])
  })

  // https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html : umbral and penumbral magnitude.
  it.each([
    [2024, [['2024-03-25', 'penumbral', -0.1325, 0.9557], ['2024-09-18', 'partial-lunar', 0.0848, 1.0372]]],
    [2026, [['2026-03-03', 'total-lunar', 1.1507, 2.1838], ['2026-08-28', 'partial-lunar', 0.9299, 1.9645]]],
    // July 2027 is the faintest of the century: only a thousandth of the Moon enters the light outer shadow.
    [2027, [['2027-02-20', 'penumbral', -0.0569, 0.9266], ['2027-07-18', 'penumbral', -1.068, 0.0014], ['2027-08-17', 'penumbral', -0.5254, 0.5456]]],
    [2028, [['2028-01-12', 'partial-lunar', 0.0662, 1.0468], ['2028-07-06', 'partial-lunar', 0.3892, 1.4266], ['2028-12-31', 'total-lunar', 1.2463, 2.2742]]],
  ] as const)('agrees with NASA’s catalogue on every lunar eclipse of %i', (year, listed) => {
    const found = meetings(year, 180).filter(m => m.kind !== 'none')
    expect(found.map(m => [day(m.time), m.kind])).toEqual(listed.map(([date, kind]) => [date, kind]))
    listed.forEach(([, , umbral, penumbral], i) => {
      const p = placeAt(found[i].time), s = measure(p.moon, p.sun, createEclipseState()), share = (radius: number) => (radius + R_MOON - s.shadowOffset) / (2 * R_MOON)
      expect(Math.abs(share(s.earthUmbraR) - umbral)).toBeLessThan(0.002)
      expect(Math.abs(share(s.earthPenumbraR) - penumbral)).toBeLessThan(0.002)
    })
  })

  it('lands every shadow once the orbit is laid flat', () => {
    for (const m of meetings(2027, 0, 0)) expect(['total-solar', 'annular']).toContain(m.kind)
    for (const m of meetings(2028, 180, 0)) expect(m.kind).toBe('total-lunar')
  })

  it('throws the shadow several Earths wide on an ordinary new Moon', () => {
    expect(Math.max(...meetings(2027, 0).map(m => Math.abs(m.miss)))).toBeGreaterThan(5)
  })
})
