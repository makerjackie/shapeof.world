import { describe, expect, it } from 'vitest'
import { networkOps } from '../mini/network-types'
import { stations } from '../pathway'
import { assemble } from './assemble'
import { lensFixture } from './lens-fixture'
import { fit, project, rayPick } from './space'

describe('short, wide side pane', () => {
  it('uses the available width without losing the E and H scale or the token aspect ratio', () => {
    const w=606
    for (const [stage,h] of [
      ['tokens',214],['machine',172],['board',177],['flow',194],['neurons',167],['context',158],
    ] as const) {
      const p=lensFixture(stage)
      const m=assemble(p,w/h)
      const f=fit(m,w,h)
      const x=m.blocks.flatMap(b=>[-1,1].map(i=>project(f,[b.at[0]+i*b.size[0]/2,b.at[1],b.at[2]])[0]))
      expect((Math.max(...x)-Math.min(...x))/w,stage).toBeGreaterThan(.68)
      expect(Math.min(...x),stage).toBeGreaterThan(0)
      expect(Math.max(...x),stage).toBeLessThan(w)
      const token=m.blocks.find(b=>b.carry && b.mark)!
      expect(token.size[1]/token.size[0],stage).toBeCloseTo(.63,9)
      if (stage==='context') {
        const baseline=assemble(p,1.1)
        expect(m.blocks.map(b=>b.size[1])).toEqual(baseline.blocks.map(b=>b.size[1]))
      }
    }
  })
  it('keeps dependencies and component taps intact across each operator layout', () => {
    const p=lensFixture('board')
    for (const unit of [0,1,2,3,17,23,28,43,44,45]) {
      const modules=stations(unit)
      const explore={ ...p.explore!,modules,module:0 }
      const m=assemble({ ...p,explore,layer:unit>=3 && unit<43 ? unit-3 : p.layer },606/159)
      const frame=fit(m,606,159)
      expect(m.paths.filter(line=>line.interval)).toHaveLength(modules.reduce((n,mod)=>n+mod.from.length,0))
      modules.forEach((item,i)=>{
        const part=m.blocks.find(b=>b.mark && b.pick?.[0]==='module' && b.pick[1]===i)!
        const [x,y]=project(frame,part.at)
        expect(part.mark?.title).toBe(item.tag)
        expect(rayPick(frame,m.blocks,x,y,m.paths,true)).toEqual(['module',i])
      })
    }
  })
})

describe('expanded phone stage', () => {
  it('retains selectable nodes across every miniature operation in portrait', () => {
    for (const op of networkOps) {
      const m = assemble(lensFixture('neurons',op),390/575)
      const f = fit(m,390,575)
      for (const b of m.blocks.filter(b=>b.surface==='orb')) {
        const [x,y] = project(f,b.at)
        expect(rayPick(f,m.blocks,x,y,m.paths,true),op+' '+b.pick?.[1]).toEqual(b.pick)
      }
    }
  })
  it('preserves the 40 layer plates, 384 routing keys, 13 flow stations and 19 dependency paths', () => {
    for (const [w,h] of [[390,575],[606,360]]) {
      for (const stage of ['tokens','machine'] as const) {
        const m = assemble(lensFixture(stage),w/h)
        const plates = m.blocks.filter(b=>b.surface==='board' && b.pick?.[0]==='layer')
        expect(plates.map(b=>b.pick![1])).toEqual(Array.from({length:40},(_,i)=>i))
      }
      const grid = assemble(lensFixture('moe'),w/h)
      const slots = grid.blocks.filter(b=>b.pick?.[0]==='expert' && !b.mark)
      expect(slots.map(b=>b.pick![1])).toEqual(Array.from({length:384},(_,i)=>i))
      const flow = assemble(lensFixture('flow'),w/h)
      const ids = new Set(flow.blocks.filter(b=>b.pick?.[0]==='module').map(b=>b.pick![1]))
      expect(ids.size).toBe(13)
      expect(flow.paths.filter(b=>b.interval && b.opacity!>.5)).toHaveLength(19)
    }
  })
  it('matches zero and signed tick positions after stacking E and H', () => {
    const p = lensFixture('context')
    const m = assemble({...p,reference:p},390/575)
    const bars = m.blocks.filter(b=>b.size[2]===.15 && !b.mark && !b.pick)
    const marks = m.blocks.filter(b=>b.color===0xffcf72)
    expect(marks).toHaveLength(24)
    const values = [...p.embedding,...p.hidden]
    marks.forEach((tick,i)=>{
      expect(tick.at[0]).toBeCloseTo(bars[i].at[0],12)
      expect(tick.at[1]).toBeCloseTo(bars[i].at[1]+Math.sign(values[i])*bars[i].size[1]*.5,12)
    })
  })
})
