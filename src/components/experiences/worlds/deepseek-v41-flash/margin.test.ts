import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { createSweep, depthRecords, depthView } from './depth'
import { edit, enter, initial, publish, restore, type Setup } from './model'
import { compareLeaders, firstReroute } from './margin'
import { exampleUnit } from './signal/intervene'
import { assemble } from './scene/assemble'
import { depthFixture } from './scene/depth-fixture'
import { viewKey } from './scene/transit'
import { gold, polarity } from './scene/parts'

const engine=createSweep()
const fruit:Setup={...initial,at:'machine',depth:3,layer:7,against:7,dropRank:6,ablate:5,margin:true}
const cases=[['zh',0],['zh',1],['en',0],['en',1]] as const

describe('a twelve-term change in the lead',()=>{
  it('reconstructs both logit gaps without making linear claims about earlier layers',()=>{
    for(const [lang,scene] of cases){
      const {layer,slot,k}=exampleUnit({...fruit,scene},lang)
      for(const mode of ['gate','whole','other','last','same'] as const){
        const against=mode==='other'?-1:mode==='last'?39:mode==='same'?-2:layer
        const {current,before,first,switches,gap}=engine.evaluate({...fruit,scene,dropRank:slot,against,ablate:mode==='gate'?k:-2},lang)
        const g=gap??compareLeaders(before,current)
        expect(g.a0.id).toBe(before.choices[0].id)
        expect(g.b1.id).toBe(current.choices.find(c=>c.id!==g.a0.id)!.id)
        expect(g.terms).toHaveLength(12)
        g.terms.forEach((value,i)=>{
          const ref=before.terms[g.b][i]-before.terms[g.a][i]
          const after=current.terms[g.b][i]-current.terms[g.a][i]
          expect(value).toBeCloseTo(after-ref,12)
        })
        expect(g.shift).toBeCloseTo(g.positive+g.negative,12)
        expect(g.start+g.shift).toBeCloseTo(g.end,12)
        expect(g.start).toBeCloseTo(before.logits[g.b]-before.logits[g.a],12)
        expect(g.end).toBeCloseTo(current.logits[g.b]-current.logits[g.a],12)
        expect(Math.abs(g.terms[g.strongest])).toBe(Math.max(...g.terms.map(Math.abs)))
        expect(first?.id??-1).toBe(switches.findIndex(n=>n>0))
        if(first){
          const {id,incoming,outgoing,slot}=first
          expect(outgoing.length).toBe(switches[id])
          expect(incoming.length).toBe(switches[id])
          expect(current.layers[id].gate.selected[slot]).toBe(incoming[0])
          expect(incoming.every(n=>!before.layers[id].gate.selected.includes(n))).toBe(true)
          if(against>=0)expect(id).toBeGreaterThan(against)
        }
        if(mode==='same'||mode==='last')expect(firstReroute(before,current)).toBeNull()
      }
    }
  })
  it('observes the actual reversal and separates logits from probabilities and sampling',()=>{
    const d=depthView(engine.evaluate(fruit,'zh'),fruit)
    const g=d.gap!
    expect(d.graph.comparison).toBe(g)
    expect(g.a1.text.trim()).toBe('皮')
    expect(g.b1.text.trim()).toBe('品牌')
    expect(g.start).toBeLessThan(0)
    expect(g.end).toBeGreaterThan(0)
    expect(g.end).toBeCloseTo(Math.log(g.b1.p/g.a1.p),12)
    const zero=engine.evaluate({...fruit,temp:0,seed:44},'zh').gap!
    expect(zero.terms).toEqual(g.terms)
    expect(zero.b1.p).toBe(1)
    expect(zero.a1.p).toBe(0)
    expect(depthRecords(d,fruit,'fruit').find(r=>r.operation==='depthMargin')?.values)
      .toEqual([g.a0.id,g.b0.id,g.start,g.shift,g.end])
    if(typeof process!=='undefined' && process.env.DS12_GAP_PROBE==='1')
      console.log('FRUIT-GAP',JSON.stringify({g,first:d.first}))
  })
  it('shares only valid views, without transferring any private-derived cursor',()=>{
    const state={...fruit,channel:11}
    expect(restore(decodeShareState(encodeShareState(publish(state,'zh',false))),'zh')).toEqual(state)
    expect(publish(state,'zh',true).gap).toBeUndefined()
    expect(restore({at:'machine',depth:'3',gap:'1'},'zh').margin).toBe(false)
    expect(enter(state,'machine').margin).toBe(false)
    expect(edit(state,{scene:1}).margin).toBe(false)
  })
  it('draws signed input pairs and 12 products with one pickable path per coordinate in both orientations',()=>{
    const {props}=depthFixture(3)
    const d=depthView(engine.evaluate(fruit,'zh'),fruit)
    const gap=d.gap!
    const model={...props,explore:{...props.explore!,depth:{...d.graph,channel:gap.strongest}}}
    expect(viewKey(model)).not.toBe(viewKey(props))
    for(const aspect of [0.57,1.38,2.21,3.62]){
      const scene=assemble(model,aspect)
      const balls=scene.blocks.filter(b=>b.surface==='orb')
      expect(balls).toHaveLength(36)
      gap.terms.forEach((n,i)=>{
        const picks=balls.filter(b=>b.pick?.[0]==='node'&&b.pick[1]===i)
        expect(picks.map(b=>b.color)).toEqual([gap.state[i],gap.weights[i],n].map(polarity))
        expect(picks.every(b=>(b.ring===gold)===(i===gap.strongest))).toBe(true)
      })
    }
  })
})
