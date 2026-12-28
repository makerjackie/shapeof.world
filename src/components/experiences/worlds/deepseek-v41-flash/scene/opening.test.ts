import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { entranceFixture, lensFixture } from './lens-fixture'
import { polarity } from './parts'
import { resolveFocus } from './select'
import { fit, movingBlock, project, rayPick } from './space'
import { arrive, depart, unfold, viewKey } from './transit'

describe('miniature neural opening', () => {
  it('shows the actual 96 and 78 matrix terms and the weighted expert contributions', () => {
    for (const lang of ['zh','en'] as const) for (const sentence of [0,1] as const) {
      const p=entranceFixture(lang,sentence)
      const m=assemble(p,1.38)
      const {router,mix}=p.explore!.entrance!
      const head=p.explore!.net!, graph=p.explore!.flow!
      expect(m.blocks.some(b=>b.surface==='board')).toBe(false)
      const signals=(id:number)=>m.blocks.filter(b=>b.surface==='orb' && b.pick?.[0]==='module' && b.pick[1]===id)
      for (let k=0;k<=5;k++) expect(signals(k)).toHaveLength(graph.points[k].value.length)
      const routerLines=m.paths.filter(line=>line.pick?.[0]==='module' && line.pick[1]===6 && line.points.length>2)
      const projections=router.edges.filter(e=>e.from===0 && e.to===1)
      expect(routerLines).toHaveLength(12*8)
      expect(routerLines.map(line=>line.color)).toEqual(projections.map(e=>polarity(e.term)))
      expect(signals(6).filter(b=>b.hot)).toHaveLength(graph.points[6].value.length)
      for (const i of [7,8,9]) {
        const weighted=graph.points[i].value
        expect(signals(i).map(b=>b.color)).toEqual(weighted.map(polarity))
        const branch=mix.columns.findIndex(c=>c.tag===graph.points[i].tag)
        expect(mix.edges.filter(e=>e.from===branch).map(e=>e.term)).toEqual(weighted)
      }
      const wires=m.paths.filter(line=>line.pick?.[0]==='edge')
      expect(wires).toHaveLength(13*6)
      expect(wires.map(line=>line.color)).toEqual(head.edges.map(e=>polarity(e.term)))
      expect(wires.map(line=>line.pick![1])).toEqual(head.edges.map((_,i)=>i))
      const labels=m.blocks.filter(b=>b.mark && b.pick?.[0]==='node' && b.pick[1]>=1000)
      expect(labels.map(b=>b.mark!.title)).toEqual(head.columns[1].labels)
      expect(labels.find(b=>b.hot)?.pick).toEqual(['node',resolveFocus(head).node])
    }
  })
  it('preserves all operation targets, selected token and exact readout nodes in each layout', () => {
    const p=entranceFixture()
    for (const [w,h] of [[900,700],[606,214],[606,360],[390,575],[390,365],[320,126]]) {
      const m=assemble(p,w/h), f=fit(m,w,h)
      expect(m.blocks.some(b=>b.mark?.title===(p.lang==='zh'?'两层微型实算':'2-layer mini'))).toBe(true)
      const reachable=new Set<number>()
      for (const b of m.blocks.filter(b=>b.pick)) {
        const [x,y]=project(f,b.at)
        const hit=rayPick(f,m.blocks,x,y,m.paths,true)
        if (hit?.[0]==='module' && hit[1]===b.pick![1]) reachable.add(hit[1])
        if (b.pick?.[0]==='node' && b.surface==='orb') expect(hit,w+' '+b.pick[1]).toEqual(b.pick)
        if (b.carry && b.mark) expect(hit).toEqual(['token',p.selected])
      }
      expect([...reachable].sort((a,b)=>a-b)).toEqual(Array.from({length:12},(_,i)=>i))
    }
  })
  it('leaves the first hidden channel and first score clear of the portrait captions', () => {
    for (const lang of ['zh','en'] as const) {
      const m=assemble(entranceFixture(lang),390/575), frame=fit(m,390,575)
      const captions=lang==='zh' ? ['汇合','得分'] : ['Mix','Scores']
      for (const [i,name] of captions.entries()) {
        const plate=m.blocks.find(b=>b.mark?.title===name)!
        const first=m.blocks.find(b=>b.surface==='orb' && b.pick?.[0]==='node' && b.pick[1]===i*1000)!
        const dx=project(frame,first.at)[0]-project(frame,plate.at)[0]
        expect(dx/frame.scale).toBeGreaterThan((first.size[0]+plate.size[0])/2)
      }
    }
  })
  it('preserves the physical token and distinct orbits when unfolding the normal 40-layer view', () => {
    const a={...entranceFixture(),reduced:false}, b={...lensFixture('tokens'),reduced:false}
    expect(viewKey(a)).not.toBe(viewKey(b))
    const source=assemble(a,1.36), target=assemble(b,1.36)
    expect(target.blocks.filter(p=>p.surface==='board')).toHaveLength(40)
    const flight=depart(fit(source,900,660),source,a,b)!
    const frame=unfold(fit(target,900,660),target,flight)
    frame.carry=arrive(frame,target,flight)
    const chip=target.blocks.find(b=>b.mark && b.carry)!
    const [x,y]=project(frame,movingBlock(frame,chip).at)
    expect(x/frame.width).toBeCloseTo(flight.x,9)
    expect(y/frame.height).toBeCloseTo(flight.y,9)
    expect(depart(frame,source,a,{...b,reduced:true})).toBeUndefined()
  })
})
