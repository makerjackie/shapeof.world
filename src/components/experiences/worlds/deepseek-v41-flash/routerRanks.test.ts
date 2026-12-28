import { describe, expect, it } from 'vitest'
import { createSweep } from './depth'
import { routeCrossing } from './routerRanks'
import { initial, type Setup } from './model'

const run=createSweep()
const s:Setup={...initial,at:'machine',depth:2,layer:12,against:7,dropRank:6,ablate:5}

describe('comparing the actual top-six boundary',()=>{
  it('places only the union on screen, preserves full ranks and reconstructs both linear scores',()=>{
    let count=0
    for(const lang of ['zh','en'] as const){
      const {current,before,switches}=run.evaluate(lang==='zh'?s:{...s,against:-1},lang)
      for(const layer of current.layers){
        const ref=before.layers[layer.id]
        const m=routeCrossing(ref,layer)
        expect(m.a.order.slice(0,6)).toEqual(ref.gate.selected)
        expect(m.b.order.slice(0,6)).toEqual(layer.gate.selected)
        expect(m.left.slice(0,6)).toEqual(ref.gate.selected)
        expect(m.right.slice(0,6)).toEqual(layer.gate.selected)
        expect(m.lines.length).toBe(6+switches[layer.id])
        if(!switches[layer.id])continue
        count++
        const check=(i:number)=>{
          const v=m.inspect(i)
          expect(v.sum+v.prior.linear).toBeCloseTo(v.now.linear,11)
          expect(v.prior.bias).toBe(v.now.bias)
          expect(v.prior.corrected>=m.a.boundary).toBe(v.prior.weight>0)
          expect(v.now.corrected>=m.b.boundary).toBe(v.now.weight>0)
          return v
        }
        for(const l of m.lines){
          const sample=check(l.id)
          expect(l.start).toBe(m.a.order.indexOf(l.id)+1)
          expect(l.end).toBe(m.b.order.indexOf(l.id)+1)
          expect(m.left[l.from]).toBe(l.id)
          expect(m.right[l.to]).toBe(l.id)
          expect(l.motion==='in').toBe(sample.prior.weight===0)
          expect(l.motion==='out').toBe(sample.now.weight===0)
        }
        if(lang==='zh' && layer.id===12 && process.env.DS12_GAP_PROBE==='1'){
          console.log('RANK-CROSSING',JSON.stringify({lines:m.lines,thresholds:[m.a.boundary,m.b.boundary],
            old:m.inspect(227).prior.corrected,new:m.inspect(227).now.corrected}))
        }
      }
    }
    expect(count).toBeGreaterThan(25)
  })
  it('breaks ties by lower ID and rejects unmatched layers',()=>{
    const {current}=run.evaluate(s,'zh')
    const a=current.layers[0]
    expect(()=>routeCrossing(a,current.layers[1])).toThrow()
    const tied={...a,gate:{...a.gate,scores:Array(384).fill(1),bias:Array(384).fill(0),selected:[0,1,2,3,4,5]}}
    expect(routeCrossing(tied,tied).a.order).toEqual(Array.from({length:384},(_,i)=>i))
  })
})
