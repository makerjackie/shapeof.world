import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { examples, layers } from './evidence'
import { vocabulary } from './mini'
import { createSweep, depthRecords, depthView } from './depth'
import { edit, enter, initial, publish, restore, type Setup } from './model'
import { walk } from './walker'

const open:Setup={...initial, at:'machine', depth:1, layer:0}
const sweep=createSweep()
const cases=[['zh',0],['zh',1],['en',0],['en',1]] as const

describe('the 40-layer text experiment',()=>{
  it('keeps the experiment inside the machine, bounds the wire protocol, and discards private state',()=>{
    const q:Setup={...open,depth:3,layer:27,against:11,branchRank:5,dropRank:6,channel:11,outputRow:3,
      tail:Array(64).fill(vocabulary.zh[0].id),seed:0,temp:0,image:true}
    const token=encodeShareState(publish(q,'zh',false))
    const again=restore(decodeShareState(token),'zh')
    expect(again).toEqual(q)
    expect(enter(q,'board').depth).toBe(0)
    expect(edit(q,{scene:1}).against).toBe(-2)
    const redacted=publish(q,'zh',true)
    expect(redacted.d).toBeUndefined()
    expect(redacted.t).toBeUndefined()
    expect(restore({at:'tokens',depth:'3'},'zh').depth).toBe(0)
    expect(restore({at:'machine',depth:'1',d:'7.40.7.6.12'},'zh').against).toBe(-2)
    expect(restore({at:'machine',depth:'1',d:'6.0.6.-1.0'},'zh').against).toBe(0)
  })
  it('plays exactly L0…39 and then the six-row head, without revisiting the drafting branch',()=>{
    let next=walk({...open,layer:9},true)
    const timeline=[]
    while(next && timeline.length<44){timeline.push(next.depth===3?'head':next.layer);next=walk(next)}
    expect(timeline).toEqual([...layers.map(l=>l.id),'head'])
  })
  for(const [lang,scene] of cases){
    it('follows every layer, expert term and vocabulary row for '+lang+' example '+scene,()=>{
      const s={...open,scene,against:-1}
      const c=sweep.evaluate(s,lang)
      expect(c.current.token).toBe(examples[lang][scene].ids.at(-1))
      expect(c.before.embedding).toEqual(c.current.embedding)
      expect(Math.max(...c.deltas)).toBeGreaterThan(0)
      for(const {id} of layers){
        const lens=depthView(c,{...s,layer:id,branchRank:id%7})
        const g=lens.graph
        expect(g.input).toEqual(id?g.outputs[id-1]:c.current.embedding)
        expect(g.branches).toHaveLength(7)
        expect(g.branches[id%7].contribution).toEqual(lens.projection.output)
        expect(g.differences?.[id]).toEqual(g.outputs[id].map((v,i)=>v-c.before.layers[id].output[i]))
        for(const item of g.head)
          expect(item.terms.reduce((a,b)=>a+b,0)).toBeCloseTo(item.candidate.logit,12)
      }
    })
    it('separates executions and records a single targeted change with its downstream effects for '+lang+scene,()=>{
      const s:Setup={...open,scene,against:14,layer:14,dropRank:6,branchRank:6}
      const c=sweep.evaluate(s,lang)
      const lens=depthView(c,s)
      const records=depthRecords(lens,s,'test')
      expect(records.every((r,i)=>r.stage==='machine' && r.source==='mini' && r.order===i && r.values.every(Number.isFinite))).toBe(true)
      expect(records.filter(r=>r.operation==='depthOutput')).toHaveLength(40)
      expect(lens.graph.branches[6].contribution).toEqual(Array(12).fill(0))
      expect(c.deltas.slice(0,14).every(x=>x===0)).toBe(true)
      expect(c.deltas[14]).toBeGreaterThan(0)
      expect(c.current.layers[14].gate).toEqual(c.before.layers[14].gate)
      expect(sweep.evaluate({...s,against:-2},lang).current.logits).toEqual(c.before.logits)
    })
  }
})

if(process.env.DS_DEPTH_SWEEP==='1')it('enumerates every participating branch and checks causal differences',()=>{
  for(const [lang,scene] of cases){
    const scans=[]
    for(let against=0;against<40;against++)for(let dropRank=0;dropRank<7;dropRank++){
      const {before,current,changed,deltas}=sweep.evaluate({...open,scene,against,dropRank},lang)
      const best=before.choices[0]
      const after=current.choices.find(c=>c.id===best.id)!
      if(!deltas.slice(0,against).every(x=>x===0) || !deltas.every(Number.isFinite) || deltas[against]===0)
        throw new Error('bad propagation '+[lang,scene,against,dropRank])
      const reranked=current.choices[0].id!==best.id
      const distance=current.choices.reduce((s,c)=>s+Math.abs(c.p-before.choices.find(b=>b.id===c.id)!.p),0)*.5
      scans.push({layer:against,slot:dropRank,id:current.muted?.expert,changed,distance,reranked,
        from:best.text,p:best.p,after:after.p,to:current.choices[0].text,top:current.choices[0].p})
    }
    const spread=(a:{distance:number},b:{distance:number})=>b.distance-a.distance
    const flips=scans.filter(x=>x.reranked).sort(spread)
    console.log(JSON.stringify({lang,scene,n:scans.length,flips:flips.length,strongest:scans.sort(spread)[0],
      bestFlip:flips[0],mostSwaps:scans.sort((a,b)=>b.changed-a.changed||spread(a,b))[0]}))
    expect(scans).toHaveLength(280)
  }
},60000)
