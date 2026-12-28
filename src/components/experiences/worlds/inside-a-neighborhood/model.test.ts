import { describe, expect, it } from 'vitest'
import { bayDepth, catchment, options, runoff, stormBalance, stormStart, stormStep, streetDepth, SUMP_L, STORM_SECONDS } from './model'
import { B1, DECK, floorY, HEIGHT, LEVELS, ROOF } from './plan'

describe('one block from parking to roof',()=>{
  it('shares one set of datums',()=>{
    expect(floorY(0)).toBe(B1)
    expect(floorY(12)).toBeCloseTo(DECK)
    expect(ROOF).toBeCloseTo(.45+LEVELS*HEIGHT)
    for(let f=1;f<LEVELS;f++) expect(floorY(f+1)-floorY(f)).toBeCloseTo(3.1)
  })
  it('keeps street runoff, infiltration, pit storage and basement overflow in balance',()=>{
    expect(Object.values(catchment).reduce((a,b)=>a+b,0)).toBe(140*132)
    const o=options()
    for(const [rain,drain,porous,pumps] of [[15,1,.88,2],[80,1,1,2],[165,.25,.2,1],[190,.6,.22,0],[90,0,.6,2]]){
      Object.assign(o,{rain,drain,porous,pumps})
      const s=stormStart()
      for(let i=0;i<4000;i++) stormStep(s,o,true,.25)
      expect(Math.abs(stormBalance(s))).toBeLessThan(1e-5)
      expect(s.sump).toBeLessThanOrEqual(SUMP_L)
      expect(s.sump).toBeGreaterThanOrEqual(0)
      expect(s.bay).toBeGreaterThanOrEqual(0)
      if(!pumps) expect(s.bay).toBeGreaterThan(0)
      expect(s.fall).toBeCloseTo(runoff(o).rain*STORM_SECONDS)
      expect(streetDepth(s)).toBeLessThanOrEqual(120)
      expect(bayDepth(s)).toBeLessThan(90)
    }
  })
})
