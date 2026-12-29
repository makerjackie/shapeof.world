import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { placeShadow, readTilt, tiltStop, yearCounts, yearOf, yearTime } from './tilt'

describe('one stop for the two paths of the Moon', () => {
  it('opens each old view at the shared date, with both solar views on the same stop', () => {
    for (const [view, stop] of [['far', 'far'], ['new', 'new'], ['flat', 'new'], ['full', 'full']]) {
      const link = readTilt({ step: view, year: '.372' }, false)
      expect(link.step).toBe(view)
      expect(link.year).toBe(.372)
      expect(tiltStop(link.step)).toBe(stop)
    }
    expect(readTilt({ step: 'new' }, false).year).toBe(1)
    expect(readTilt({ step: 'flat' }, false).year).toBe(1)
    expect(readTilt({ step: 'flat', year: '0' }, true).year).toBe(0)
    expect(readTilt({ step: 'full' }, true).year).toBe(1)
    expect(readTilt({ step: 'typo', year: 'bad' }, false)).toEqual({ step: 'far', year: 0 })
  })

  it('compares the same thirteen new Moons of 2027, including at each boundary', () => {
    const actual = yearOf('new', 1)
    const start = yearTime('new', 0), duration = yearTime('new', 1) - start
    expect(actual).toHaveLength(13)
    expect(yearOf('flat', 0)).toHaveLength(actual.length)
    for (const [i, m] of actual.entries()) {
      for (const offset of [-1, 1]) {
        const t = (m.time + offset - start) / duration
        const n = i + Number(offset > 0)
        expect(yearTime('new', t)).toBe(yearTime('flat', t))
        expect(yearCounts('new', t)).toMatchObject({ moons: n, eclipses: Number(n >= 2) + Number(n >= 8) })
        expect(yearCounts('flat', t)).toMatchObject({ moons: n, eclipses: n })
      }
    }
    expect(yearCounts('new', 1)).toEqual({ moons: 13, totalMoons: 13, eclipses: 2, totalEclipses: 2 })
    expect(yearCounts('flat', 1)).toEqual({ moons: 13, totalMoons: 13, eclipses: 13, totalEclipses: 13 })
  })

  it('lights each passing shadow when it reaches Earth, even mid-switch', () => {
    const actual = yearOf('new', 1), level = yearOf('flat', 0), position = new Vector3()
    const count = (flat: number) => actual.filter((moon, i) => placeShadow(moon, level[i], flat, position)).length
    expect(count(0)).toBe(2)
    expect(count(.5)).toBeGreaterThan(2)
    expect(count(.5)).toBeLessThan(13)
    expect(count(.9)).toBe(13)
    expect(count(1)).toBe(13)
    expect(count(0)).toBe(2)
  })

  it('restores the real orbit for the 2028 full Moons, even though the first is an eclipse', () => {
    expect(yearCounts('full', .05)).toEqual({ moons: 1, totalMoons: 13, eclipses: 1, totalEclipses: 3 })
    expect(yearCounts('full', 1)).toEqual({ moons: 13, totalMoons: 13, eclipses: 3, totalEclipses: 3 })
  })
})
