import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { makeBlood } from './blood'
import { makeBreath } from './breath'
import { makeCell } from './cell'
import type { Lens } from './lens'
import { shotAt } from './trace'
import { makeVillus } from './villus'

/** Probe the rendered atom rather than a second table of expected points. */
function sample(lens: Lens, t: number, cut = 1) {
  const { at, beat } = shotAt(t)
  lens.frame({
    beat, age:at, time:at, dt:0, work:0, hours:0, nutrient:'starch', effort:0,
    reduced:true, focus:null, tracing:true, cut,
  })
  const point = new Vector3(), heading = new Vector3()
  expect(lens.marker!(point,heading)).toBe(true)
  expect([...point.toArray(),...heading.toArray()].every(Number.isFinite)).toBe(true)
  return { point, heading }
}

describe('projected carbon', () => {
  for (const [make, time] of [
    [makeVillus,11.8], [makeBlood,14.7], [makeCell,24], [makeCell,28], [makeCell,30], [makeBreath,38.5],
  ] as const) {
    it('retraces the same point and forward tangent at '+time+' s, including through a closed section', () => {
      const lens = make()
      const here = sample(lens,time)
      const there = sample(lens,time+.1)
      const direction = there.point.sub(here.point).normalize()
      expect(here.heading.clone().normalize().dot(direction)).toBeGreaterThan(.8)
      const behindWall = sample(lens,time,0)
      expect(behindWall.point.distanceTo(here.point)).toBeLessThan(.00001)
      expect(behindWall.heading.distanceTo(here.heading)).toBeLessThan(.00001)
      const again = sample(lens,time,1)
      expect(again.point.distanceTo(here.point)).toBeLessThan(.00001)
    })
  }
})
