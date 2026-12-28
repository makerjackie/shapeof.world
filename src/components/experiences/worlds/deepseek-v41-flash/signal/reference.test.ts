import { describe,expect,it } from 'vitest'
import { layers } from '../evidence'
import { locateCopy } from '../evidence/shards'
import { FIRST,stations } from '../pathway'
import { orderFor } from './order'
import { signalForPart, structuralSite } from './reference'

describe('from a miniature signal to the public checkpoint',()=>{
  it('maps every stop to an applicable station in both expert branches',()=>{
    let steps=0
    for(const layer of layers){
      const names=orderFor(layer.id)
      for(const [i] of stations(FIRST+layer.id).entries())expect(names).toContain(signalForPart(layer.id,i))
      for(const name of names){
        steps++
        for(const shared of [true,false]){
          const {unit,source,rows}=structuralSite(layer.id,name,shared)
          expect(source.name[1].length).toBeGreaterThan(0)
          const rule=['phase','product','sum','attend'].includes(name)||
            name==='entry'&&layer.id!==0||name==='send'&&layer.id<39
          expect(rows.length===0,name+' L'+layer.id).toBe(rule)
          if(name==='index')expect(unit).toBe(FIRST+layer.index!)
          for(const row of rows){
            const last=locateCopy(row,row.copies-1)
            expect(last.weight.id).toBeGreaterThanOrEqual(1)
            expect(last.weight.id).toBeLessThanOrEqual(48)
            if(name==='gate'||name==='up'||name==='down')expect(row.copies).toBe(shared?1:384)
          }
        }
      }
    }
    expect(steps).toBe(724)
  })
  it('keeps source layers, archive placement and parameter groups distinct',()=>{
    const routed=structuralSite(7,'gate',false).rows[0]
    const shared=structuralSite(7,'gate',true).rows[0]
    expect(locateCopy(routed,383).weight.name).toBe('layers.7.ffn.experts.383.w1.weight')
    expect(locateCopy(shared,0).weight).toMatchObject({name:'layers.7.ffn.shared_experts.w1.weight',id:10})
    expect(shared.shape).toEqual([2304,5120])
    expect(structuralSite(14,'memory',true).rows.map(r=>locateCopy(r,0).weight.id)).toEqual([48,48,48,48])
    expect(structuralSite(29,'index',false).rows.map(r=>r.key.split('.')[1])).toEqual(['28','28','20','20'])
    expect(structuralSite(2,'router',true).rows.map(r=>r.key)).toEqual(['layers.2.ffn.gate.weight','layers.2.ffn.gate.bias'])
  })
})
