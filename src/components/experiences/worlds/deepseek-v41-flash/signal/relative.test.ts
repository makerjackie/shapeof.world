import { describe, expect, it } from 'vitest'
import { createSweep } from '../depth'
import { initial } from '../model'
import { rotation } from '../evidence/operations'
import { depthSpec } from '../mini/depth'
import { relativePhase } from './offsets'

const engine=createSweep()
describe('query and key at a relative offset',()=>{
  it('preserves every local score under shared shifts, including fractional angular rates',()=>{
    let count=0
    for(const lang of ['zh','en'] as const)for(const scene of [0,1] as const){
      const {current}=engine.evaluate({...initial,at:'machine',depth:4,scene},lang)
      for(const l of current.layers){
        for(let i=0;i<l.attention.localCount;i++){
          const row=l.attention.rows[i]
          const base=relativePhase(l,i,0,0)
          const both=relativePhase(l,i,33,0)
          const diff=relativePhase(l,i,48,9)
          const just=relativePhase(l,i,0,9)
          expect(base.score).toBe(row.score)
          expect(both.score).toBeCloseTo(row.score,12)
          expect(diff.score).toBeCloseTo(just.score,12)
          expect(diff.path[9]).toBeCloseTo(diff.score,12)
          expect(diff.distance).toBe(l.position-row.position+9)
          expect(diff.query.slice(0,6)).toEqual(base.query.slice(0,6))
          expect(diff.memory.slice(0,6)).toEqual(base.memory.slice(0,6))
          depthSpec.rotaryPairs.forEach((pair,j)=>{
            const k=6+2*j
            const target=rotation(l.id,diff.qPosition,pair,l.attention.qRaw[k],l.attention.qRaw[k+1])
            expect(diff.query[k]).toBeCloseTo(target.u,12)
            expect(diff.query[k+1]).toBeCloseTo(target.v,12)
            expect(both.terms[k]+both.terms[k+1]).toBeCloseTo(base.terms[k]+base.terms[k+1],12)
          })
          count++
        }
      }
    }
    expect(count).toBeGreaterThan(700)
  })
  it('holds the local key fixed and does not cross the global-bank boundary',()=>{
    const l=engine.evaluate({...initial,at:'machine',depth:4},'zh').current.layers[14]
    const base=relativePhase(l,0,0,0)
    const move=relativePhase(l,0,0,1)
    expect(base.memory).toEqual(move.memory)
    expect(base.score).not.toBeCloseTo(move.score,5)
    expect(()=>relativePhase(l,l.attention.localCount,0,1)).toThrow()
    expect(()=>relativePhase(l,0,49,1)).toThrow()
    if(process.env.DS12_GAP_PROBE==='1')console.log('RELATIVE',base.score,relativePhase(l,0,7,0).score,move.score)
  })
})
