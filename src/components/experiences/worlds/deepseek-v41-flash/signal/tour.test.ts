import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { initial, publish, restore, type Setup } from '../model'
import { walk } from '../walker'
import { addresses, locateStep, orderFor, tourLength, visitStep } from './order'

describe('continuous signal playback',()=>{
  it('addresses the 724 visible stops without counting borrowed reads as fresh computations',()=>{
    expect(tourLength).toBe(724)
    const host=Array.from({length:40},(_,id)=>orderFor(id).length)
    expect(host[14]).toBe(20)
    for(const tour of [1,2] as const){
      const start:Setup={...initial,at:'machine',...visitStep(139),
        tour,against:7,dropRank:6,branchRank:6,channel:5,ablate:5}
      let s=walk(start,true)!
      for(const [i,v] of addresses.entries()){
        expect(s.layer).toBe(v.layer)
        expect(s.signal).toBe(v.signal)
        expect(locateStep(s.layer,s.signal)).toBe(i)
        expect(s.tour).toBe(tour)
        expect(s.ablate).toBe(5)
        expect(s.against).toBe(7)
        expect(s.channel).toBe(5)
        if(v.signal===0||v.signal===host[v.layer]-1){
          const link=encodeShareState(publish(s,'zh',false))
          expect(restore(decodeShareState(link),'zh')).toEqual(s)
        }
        s=walk(s)!
      }
      expect(s.depth).toBe(3)
      expect(walk(s)).toBeNull()
    }
  })
  it('bounds the slider and retains the original one-layer mode for old URLs',()=>{
    expect(visitStep(-7)).toEqual(visitStep(0))
    expect(visitStep(999)).toEqual(visitStep(tourLength-1))
    expect(restore({at:'machine',layer:'7',depth:'4',z:'11.-1.-1.-1'},'zh').tour).toBe(0)
    expect(restore({at:'machine',layer:'7',depth:'4',z:'11.-1.-1.-1.5'},'zh').tour).toBe(0)
  })
})
