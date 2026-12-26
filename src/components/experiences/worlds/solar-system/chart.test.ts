import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { WIDTH, projection } from './chart'
import { aim, makeFlight, startAtEarth } from './flight'
import { AU, UNIT_KM } from './model'

describe('flight chart uses ecliptic projections, not artificial route lengths', () => {
  for (const follow of [true, false]) it('keeps common scale and ecliptic distances with follow=' + follow, () => {
    for (const day of [0, 9102.5, 9810.5, 10200.5]) {
      const f = makeFlight(day), eye = new Vector3()
      startAtEarth(f, eye, true)
      const c = projection(f, eye, follow)
      expect(c.local).toBe(false)
      for (const p of Object.values(f.at)) {
        const dx = c.px(p) - c.px(eye), dy = c.py(p) - c.py(eye)
        expect(Math.hypot(dx, dy) / c.scale).toBeCloseTo(Math.hypot(p.x - eye.x, p.z - eye.z) / AU, 11)
      }
      if (follow) {
        expect(c.py(f.at.jupiter)).toBeCloseTo(c.py(f.at.earth))
        expect(c.px(f.at.jupiter)).toBeGreaterThan(c.px(f.at.earth))
        expect(c.px(f.at.jupiter)).toBeLessThan(WIDTH)
      }
    }
  })
  it('shows a kilometre scale in the Earth–Moon system', () => {
    const f = makeFlight(9855.5), eye = new Vector3()
    startAtEarth(f, eye, false); aim(f, 'moon')
    const c = projection(f, eye, false)
    expect(c.local).toBe(true)
    expect(c.px(f.at.earth)).toEqual(WIDTH / 2)
    expect((c.px(f.at.moon) - c.px(f.at.earth)) / c.scale).toBeCloseTo((f.at.moon.x - f.at.earth.x) * UNIT_KM)
    expect(projection(f, f.at.jupiter, false).local).toBe(false)
  })
})
