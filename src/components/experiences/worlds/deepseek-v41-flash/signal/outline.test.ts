import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { initial, publish, restore, type Setup } from '../model'
import { walk } from '../walker'
import { locateOutline, locateStep, orderFor, outline, visitOutline } from './order'

describe('guided view of the same 724-address run',()=>{
  it('visits a full layer and each milestone in forward order, then reads out once',()=>{
    const s:Setup={...initial,at:'machine',...visitOutline(0),against:7,dropRank:6,branchRank:6,ablate:5}
    expect(outline).toHaveLength(26)
    expect(outline.filter(p=>p.layer===2).map(p=>p.name)).toEqual(orderFor(2))
    expect(outline.filter(p=>p.layer!==2).map(p=>p.layer)).toEqual([0,1,3,19,20,24,39])
    let cursor=walk(s,true)!
    let last=-1
    for(const [i,p] of outline.entries()){
      expect(locateOutline(cursor.layer,cursor.signal)).toBe(i)
      expect(locateStep(p.layer,p.signal)).toBeGreaterThan(last)
      last=locateStep(p.layer,p.signal)
      const again=restore(decodeShareState(encodeShareState(publish(cursor,'zh',false))),'zh')
      expect(again).toEqual(cursor)
      expect(cursor.tour).toBe(3)
      if(p.name==='phase')expect(cursor.node).toBe(1006)
      expect(cursor.ablate).toBe(5)
      cursor=walk(cursor)!
    }
    expect(cursor.depth).toBe(3)
    expect(walk(cursor)).toBeNull()
    expect(restore(decodeShareState(encodeShareState(publish(cursor,'zh',false))),'zh').tour).toBe(3)
  })
  it('falls back to single-layer controls for an off-path address',()=>{
    expect(restore({at:'machine',depth:'4',layer:'23',z:'1.-1.-1.-1.3'},'zh').tour).toBe(0)
    expect(restore({at:'machine',depth:'4',layer:'0',z:'0.-1.-1.-1.3'},'zh').tour).toBe(3)
  })
})
