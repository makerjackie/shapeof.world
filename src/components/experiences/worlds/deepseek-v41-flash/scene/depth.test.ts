import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { depthFixture } from './depth-fixture'
import { gold, peak, polarity } from './parts'
import { dot, fit, project, rayPick, type Assembly, type Block, type V } from './space'
import { depart, viewKey } from './transit'
import { lensFixture } from './lens-fixture'

const displays=[[900,700],[390,575],[390,365],[375,200],[606,173],[320,126]]
const balls=(m:Assembly)=>m.blocks.filter(b=>b.surface==='orb')

describe('40-layer teaching model',()=>{
  it('keeps the 480 signed layer readings in order and connects only whole layers',()=>{
    const {props,graph}=depthFixture(1)
    const m=assemble(props,1.39)
    const max=peak(graph.outputs.map(peak))
    expect(balls(m)).toHaveLength(40*12)
    expect(balls(m).map(b=>b.color)).toEqual(graph.outputs.flat().map(polarity))
    expect(balls(m).map(b=>b.energy)).toEqual(graph.outputs.flat().map(x=>Math.sqrt(Math.abs(x)/max)))
    expect(balls(m).filter(b=>b.ring===gold)).toHaveLength(12)
    const routes=m.paths.filter(l=>l.moving)
    expect(routes).toHaveLength(41)
    expect(routes.slice(0,40).map(l=>l.pick?.[1])).toEqual(Array.from({length:40},(_,i)=>i))
    for (const i of [0,19,20,39,props.layer]) {
      expect(m.blocks.find(b=>b.mark?.title==='L'+i)?.pick).toEqual(['layer',i])
    }
  })
  it('keeps 40 whole pillars, seven experts and all 18 endpoints selectable after reflow',()=>{
    for (const view of [1,2,3] as const) {
      const {props}=depthFixture(view,'en')
      for (const [w,h] of displays) {
        const m=assemble(props,w/h), f=fit(m,w,h)
        const misses=m.blocks.filter(b=>b.pick && (b.surface==='orb' || b.mark)).flatMap(b=>{
          const [x,y]=project(f,b.at)
          const got=rayPick(f,m.blocks,x,y,m.paths,true)
          if (got?.[0]===b.pick![0] && got?.[1]===b.pick![1]) return []
          return [{at:b.mark?.title ?? 'orb',expected:b.pick,got}]
        })
        expect(misses.slice(0,5),'view '+view+' at '+w+'×'+h).toEqual([])
      }
    }
  })
  it('keeps every tilted holder fully behind its two end spheres',()=>{
    const {props}=depthFixture(1)
    for (const [w,h] of displays) {
      const m=assemble(props,w/h), f=fit(m,w,h)
      const holders=m.blocks.filter(b=>b.back && b.pick?.[0]==='layer')
      expect(holders).toHaveLength(40)
      for (const b of holders) {
        const reach=.5*b.size.reduce((s,d,k)=>s+d*Math.abs(f.near[k]),0)
        const front=dot(f.near,b.at)+reach
        const back=Math.min(...balls(m).filter(s=>s.pick?.[1]===b.pick?.[1]).map(s=>dot(f.near,s.at)-s.size[0]/2))
        expect(front).toBeLessThan(back)
      }
    }
  })
  it('reserves room for the selected layer, both neighbours and all landmarks',()=>{
    const {props}=depthFixture(1,'en',0,14,14)
    const half=(b:Block,v:V)=>.5*b.size.reduce((s,d,k)=>s+d*Math.abs(v[k]),0)
    for (const [w,h] of displays) for (let layer=0;layer<40;layer++) {
      const m=assemble({...props,layer},w/h), f=fit(m,w,h)
      const marks=m.blocks.filter(b=>b.mark)
      const ids=marks.filter(b=>b.pick?.[0]==='layer').map(b=>b.pick![1])
      expect(ids).toContain(layer)
      if (layer>0) expect(ids).toContain(layer-1)
      if (layer<39) expect(ids).toContain(layer+1)
      const overlaps:string[]=[]
      marks.forEach((a,i)=>marks.slice(i+1).forEach(b=>{
        const gap=(v:V)=>Math.abs(dot(a.at,v)-dot(b.at,v))-half(a,v)-half(b,v)
        if (gap(f.right)<-.021 && gap(f.up)<-.021) overlaps.push(a.mark!.title+' and '+b.mark!.title)
      }))
      expect(overlaps,w+'×'+h+' L'+layer).toEqual([])
    }
  })
  it('lets a tap between the two middle beads select the whole layer',()=>{
    const {props}=depthFixture(1)
    for (const [w,h] of displays) {
      const m=assemble(props,w/h), f=fit(m,w,h), readings=balls(m)
      const misses:number[]=[]
      for (let i=0;i<40;i++) {
        const [a,b]=readings.slice(i*12+5,i*12+7).map(s=>project(f,s.at))
        const got=rayPick(f,m.blocks,Math.round((a[0]+b[0])/2),Math.round((a[1]+b[1])/2),m.paths,true)
        if (got?.[0]!=='layer' || got[1]!==i) misses.push(i)
      }
      expect(misses,w+'×'+h).toEqual([])
    }
  })
  it('renders a signed change only where the actual values differ',()=>{
    const {props,graph}=depthFixture(1,'en',0,8,14)
    const m=assemble(props,1.54)
    expect(balls(m).map(b=>b.color)).toEqual(graph.differences!.flat().map(polarity))
    expect(balls(m).slice(0,14*12).every(b=>b.energy===0 && b.phase===undefined)).toBe(true)
    expect(balls(m).slice(14*12).some(b=>b.energy!>0)).toBe(true)
    expect(m.blocks.find(b=>b.mark?.title==='Δ L14')?.pick).toEqual(['layer',14])
    const other=assemble(depthFixture(1,'en',0,8,-1).props,.68)
    expect(other.blocks.some(b=>b.mark?.title==='Δ')).toBe(true)
    expect(other.blocks.some(b=>b.pick && b.pick[1]<0)).toBe(false)
  })
  it('draws each weighted contribution once and separates the seven-way sum from mHC output',()=>{
    for (const rank of [0,6]) {
      const {props,graph,run}=depthFixture(2,'en',0,14,14,rank)
      const m=assemble(props,1.61)
      const raw=balls(m).filter(b=>!b.pick)
      const l=run.layers[14]
      expect(raw.map(b=>b.color)).toEqual([l.input,l.afterAttention,l.expertInput,l.ffn,l.output].flat().map(polarity))
      expect(balls(m).filter(b=>b.pick?.[0]==='expert')).toHaveLength(7*12)
      graph.branches.forEach(b=>{
        const paths=m.paths.filter(p=>p.pick?.[0]==='expert' && p.pick[1]===b.id)
        const terms=paths.slice(2)
        expect(terms).toHaveLength(12)
        if (b.id===graph.muted) {
          expect(paths.every(p=>!p.moving)).toBe(true)
          expect(balls(m).filter(o=>o.pick?.[1]===b.id).every(o=>o.energy===0)).toBe(true)
        } else expect(terms.map(p=>p.color)).toEqual(b.contribution.map(polarity))
      })
    }
  })
  it('indexes 72 real weight products in vocabulary order without a bias coordinate',()=>{
    const {props,graph}=depthFixture(3,'en',0,14,14)
    const m=assemble(props,1.44)
    const edges=m.paths.filter(l=>l.pick?.[0]==='edge')
    expect(edges).toHaveLength(72)
    expect(balls(m).filter(b=>b.pick?.[0]==='node')).toHaveLength(12)
    expect(balls(m).filter(b=>b.pick?.[0]==='candidate').map(b=>b.pick![1])).toEqual(graph.head.map(h=>h.candidate.id))
    const sorted=[...edges].sort((a,b)=>a.pick![1]-b.pick![1])
    expect(sorted.map(e=>e.pick![1])).toEqual(Array.from({length:72},(_,i)=>i))
    expect(sorted.map(e=>e.color)).toEqual(graph.head.flatMap(h=>h.terms.map(polarity)))
    const selected=graph.head.findIndex(h=>h.candidate.id===graph.target)
    expect(edges.at(-1)?.pick).toEqual(['edge',selected*12+graph.channel])
  })
  it('leaves a separate, integer-pixel tap target on each of the 72 readout wires',()=>{
    const {props}=depthFixture(3,'en',0,14,14)
    for (const [w,h] of displays) {
      const m=assemble(props,w/h), f=fit(m,w,h)
      const wires=m.paths.filter(l=>l.pick?.[0]==='edge')
      const misses=wires.filter(line=>!line.points.slice(3,-3).some(v=>{
        const [x,y]=project(f,v)
        const got=rayPick(f,m.blocks,Math.round(x),Math.round(y),m.paths,true)
        return got?.[0]==='edge' && got[1]===line.pick![1]
      })).map(l=>l.pick![1])
      expect(misses,w+'×'+h).toEqual([])
    }
  })
  it('keeps an independent camera for each lens and opens at the selected layer',()=>{
    const views=[lensFixture('machine'),...[1,2,3].map(n=>depthFixture(n as 1|2|3).props)]
    expect(new Set(views.map(viewKey)).size).toBe(4)
    const a={...views[1],reduced:false}, b={...views[2],reduced:false}
    const m=assemble(a,1.23)
    expect(depart(fit(m,900,730),m,a,b,[.25,.41])?.opening).toEqual([.25,.41])
    expect(depart(fit(m,900,730),m,b,a)?.returning?.layer).toBe(a.layer)
  })
})
