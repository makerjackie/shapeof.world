import {describe,expect,it} from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { layers } from '../evidence'
import { createSweep, depthView } from '../depth'
import { initial,publish,restore,type Setup } from '../model'
import { vocabulary } from '../mini'
import { walk } from '../walker'
import { orderFor, selectStep, zoomTo } from './order'
import { changeUnit, outcome, visitUnit } from './intervene'
import { selectSignal, type Circuit } from './path'

function verify(q:Circuit){
  const totals=q.net.columns.map(c=>c.values.map(()=>0))
  const degrees=q.net.columns.map(c=>c.values.map(()=>0))
  for(let i=0;i<q.net.edges.length;i++){
    const h=q.net.edges[i],value=q.net.columns[h.from].values[h.i]
    if(!Number.isFinite(h.term)||!Number.isFinite(h.weight)||!Number.isFinite(value)||h.from>=h.to)
      throw Error(q.name+' invalid connection '+i)
    const nonlinear=h.kind==='selector'||h.kind==='activation'
    if(!nonlinear && h.term!==h.weight*value)throw Error(q.name+' incorrect product '+i)
    if(Boolean(q.notes[i])!==nonlinear)throw Error('missing operation label')
    totals[h.to][h.j]+=h.term
    degrees[h.to][h.j]++
  }
  q.net.columns.forEach((c,u)=>c.values.forEach((value,j)=>{
    if(!degrees[u][j])return
    const delta=Math.abs(value-totals[u][j])
    if(!(delta<1e-10))throw Error(q.name+' '+c.tag+'/'+j+' '+totals[u][j]+' vs '+value)
  }))
  if(!q.link||!Number.isFinite(q.value)||!q.siblings.includes(q.focus.edge))throw Error('unresolved highlight')
  return q.net.edges.length
}

describe('the forty-layer signal path',()=>{
  it('reopens and reverses a single gate in all four sentences without touching learned parameters',()=>{
    const engine=createSweep()
    for(const lang of ['zh','en'] as const)for(const scene of [0,1] as const){
      const start={...initial,at:'machine' as const,depth:1 as const,scene}
      const sample=engine.evaluate(start,lang)
      const pos=visitUnit(start,depthView(sample,start))
      const inspect={...start,...pos}
      const gate=selectSignal(depthView(sample,inspect),inspect)
      expect(gate.name).toBe('gate')
      expect(gate.step).toBe('SiLU')
      expect(gate.link.j).toBe(pos.channel)
      const changed={...inspect,...changeUnit(inspect,pos.channel)}
      const data=publish(changed,lang,false)
      expect(restore(decodeShareState(encodeShareState(data)),lang)).toEqual(changed)
      expect(publish(changed,lang,true).ab).toBeUndefined()
      const run=depthView(engine.evaluate(changed,lang),changed)
      const masked=selectSignal(run,changed)
      expect(masked.x).toBe(gate.y)
      expect(masked.y).toBe(0)
      expect(masked.link.weight).toBe(0)
      expect(run.projection.blocked).toBe(pos.channel)
      expect(run.changed).toBe((lang==='zh'?[25,3]:[35,25])[scene])
      const {change,original,after,now}=outcome(run)
      expect(change).toBe(lang==='en'||scene===0)
      expect(after.p).toBeLessThan(original.p)
      if(lang==='zh'&&scene===0){
        expect(after.p).toBeCloseTo(.317838074990623,12)
        expect(now.p).toBeCloseTo(.3200208693358523,12)
      }
      const visit=visitUnit({...changed,layer:39,branchRank:1,channel:2},run)
      expect(visit.layer).toBe(pos.layer)
      expect(visit.channel).toBe(pos.channel)
      expect(visit.branchRank).toBe(pos.branchRank)
      const reset={...changed,...changeUnit(changed,pos.channel)}
      expect(engine.evaluate(reset,lang).current.choices).toEqual(sample.current.choices)
      expect(selectSignal(depthView(sample,reset),reset).y).toBe(gate.y)
    }
  })
  it('retains the exact operation and connection while redacting file-associated state',()=>{
    for(const l of [0,1,2,14,20,24,39]){
      const s:Setup={...initial,at:'machine',layer:l,...zoomTo(l,'gate'),channel:10,branchRank:4,node:3009,edge:165,keyRow:2}
      const data=publish(s,'zh',false)
      expect(restore(decodeShareState(encodeShareState(data)),'zh')).toEqual(s)
      expect(publish(s,'zh',true).z).toBeUndefined()
      const steps=orderFor(l)
      const trail=[]
      for(let step=walk(s,true);step&&trail.length<25;step=walk(step))trail.push(steps[step.signal])
      expect(trail).toEqual(steps)
      expect(steps.includes('memory')).toBe(l===1||l===14)
      expect(steps.includes('global')).toBe([2,8,14,20].includes(l))
      expect(steps.includes('index')).toBe(l>=2)
    }
  })
  for(const lang of ['zh','en'] as const)it('reconciles every contribution and endpoint at 40 layers in '+lang,()=>{
    const engine=createSweep()
    let links=0,total=0
    for(const s of [
      {...initial,at:'machine' as const,scene:0 as const},
      {...initial,at:'machine' as const,scene:1 as const,against:2,dropRank:2},
      {...initial,at:'machine' as const,pick:0},
      {...initial,at:'machine' as const,against:7,dropRank:6,ablate:5},
      {...initial,at:'machine' as const,tail:Array(64).fill(vocabulary[lang][0].id)},
    ]){
      const result=engine.evaluate(s,lang)
      for(const {id} of layers){
        const fields={...s,depth:4 as const,layer:id,channel:id%12,branchRank:id===7?6:id%7}
        const d=depthView(result,fields)
        for(const [index] of orderFor(id).entries()){
          const state={...fields,...selectStep(index)}
          const q=selectSignal(d,state)
          links+=verify(q)
          if(q.axis==='row'){
            for(const keyRow of [0,q.size-1]){
              const j=selectSignal(d,{...state,keyRow})
              links+=verify(j)
            }
          }
          total++
        }
      }
    }
    expect(total).toBe(5*layers.reduce((s,l)=>s+orderFor(l.id).length,0))
    expect(links).toBeGreaterThan(120_000)
    console.log(JSON.stringify({lang,total,links}))
  })
})
