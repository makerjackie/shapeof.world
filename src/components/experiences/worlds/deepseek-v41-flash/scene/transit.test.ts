import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { lensFixture } from './lens-fixture'
import { fit, movingBlock, project } from './space'
import { arrive, depart, unfold } from './transit'

describe('exploring a selected component', () => {
  it('grows from the tap and retains the actual token position through the camera transform', () => {
    for (const [parent,child] of [
      ['tokens','machine'], ['machine','board'], ['board','neurons'],
      ['tokens','neurons'], ['flow','neurons'],
    ] as const) {
      const source = { ...lensFixture(parent), reduced:false }
      const target = { ...lensFixture(child), reduced:false }
      const a = assemble(source,1.3), b = assemble(target,1.3)
      const before = fit(a,910,700), after = fit(b,910,700)
      const flight = depart(before,a,source,target,[.73,.22])!
      const first = unfold(after,b,flight)
      expect(first.scale).toBeLessThan(after.scale)
      expect(.5 + (after.x - first.x) * first.scale / first.width).toBeCloseTo(.73,8)
      expect(.5 - (after.y - first.y) * first.scale / first.height).toBeCloseTo(.22,8)
      first.carry = arrive(first,b,flight)
      const chip = b.blocks.find(item => item.mark && item.carry)!
      const [x,y] = project(first,movingBlock(first,chip).at)
      expect(x / first.width).toBeCloseTo(flight.x,8)
      expect(y / first.height).toBeCloseTo(flight.y,8)
      expect(unfold(after,b,{...flight,elapsed:1})).toEqual(after)
      const reverse = depart(after,b,target,source)!
      expect(unfold(before,a,reverse).scale).toBeGreaterThan(before.scale)
      expect(unfold(before,a,{...reverse,elapsed:1})).toEqual(before)
      expect(depart(before,a,source,{...target,reduced:true})).toBeUndefined()
      expect(depart(before,a,source,{...target,reset:target.reset+1})).toBeUndefined()
    }
  })
  it('leaves unrelated chapters and within-stage selections untouched', () => {
    const source = { ...lensFixture('machine'), reduced:false }
    const target = { ...lensFixture('context'), reduced:false }
    const a = assemble(source,1), b = assemble(target,1)
    const frame = fit(a,390,390), after = fit(b,390,390)
    const flight = depart(frame,a,source,target)!
    expect(unfold(after,b,flight)).toBe(after)
    expect(depart(frame,a,source,{...source,layer:7})).toBeUndefined()
  })
})
