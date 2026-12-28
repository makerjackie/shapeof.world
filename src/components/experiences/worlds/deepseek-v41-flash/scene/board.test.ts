import { describe, expect, it } from 'vitest'
import { DRAFT, DRAW, ENTRY, FIRST, HEAD, MERGE, VISION, stations } from '../pathway'
import { assemble } from './assemble'
import { lensFixture } from './lens-fixture'

function build(unit:number) {
  const p=lensFixture('board')
  return assemble({ ...p,explore:{ ...p.explore!,modules:stations(unit),module:0 } },1.35)
}

function ports(unit:number, name:string) {
  const i=stations(unit).findIndex(item=>item.tag===name)
  expect(i).toBeGreaterThanOrEqual(0)
  return build(unit).blocks.filter(b=>b.pick?.[0]==='module' && b.pick[1]===i && b.size[2]===.064)
}

describe('operator board markings', () => {
  it('uses the actual board input for a patch, hidden state, scores or draft states', () => {
    for (const [unit,title] of [
      [VISION,'RGB · 3×14×14'],[HEAD,'L39 · 4×5120'],[DRAW,'z × 129280'],[DRAFT,'L37–39 · 4×5120'],
    ] as const) {
      const model=build(unit)
      expect(model.blocks.some(b=>b.pick?.[0]==='token')).toBe(false)
      const mark=model.blocks.find(b=>b.carry && b.mark)!
      expect(mark.mark?.title).toBe(title)
      expect(model.paths.some(path=>path.moving && path.points[0]===mark.at)).toBe(true)
    }
  })
  it('only sends a chip ID into the embedding lookup', () => {
    for (const unit of [ENTRY,MERGE,FIRST,FIRST+1,FIRST+14,FIRST+39]) {
      const model=build(unit)
      const mark=model.blocks.find(b=>b.mark && b.pick?.[0]==='token')!
      expect(model.paths.some(path=>path.moving && path.points[0]===mark.at)).toBe(unit===MERGE)
    }
  })
  it('draws only the identified group counts, with no router slots on c or attention slots on P', () => {
    expect(ports(DRAFT,'c')).toHaveLength(0)
    expect(ports(DRAW,'P')).toHaveLength(0)
    expect(ports(DRAFT,'× 3')).toHaveLength(3)
    expect(ports(DRAFT,'37–39')).toHaveLength(3*4)
    expect(ports(FIRST,'Σ KV')).toHaveLength(8)
    expect(ports(FIRST,'384 → 6')).toHaveLength(6)
    expect(ports(VISION,'16 H')).toHaveLength(16)
    expect(ports(VISION,'3 × 3')).toHaveLength(9)
  })
})
