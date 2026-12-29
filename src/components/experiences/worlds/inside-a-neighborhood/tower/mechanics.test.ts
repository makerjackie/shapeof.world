import { describe, expect, it } from 'vitest'
import { B1, floorY, LEVELS } from '../plan'
import { bendPath, drive, flights, liftX, motion, redirect, returnX, ropeZ, top } from './mechanics'

describe('residential tower',()=>{
  it('keeps both suspension ends and moving sheaves synchronized throughout travel',()=>{
    const bottom=motion(B1,1)
    for(let i=0;i<=160;i++){
      const cabin=B1+(top-B1)*i/160
      const m=motion(cabin,0)
      expect(m.cabin+m.counterweight).toBeCloseTo(B1+top,8)
      expect(m.toCar+m.toCounter).toBeCloseTo(bottom.toCar+bottom.toCounter,8)
      expect(m.toCar).toBeGreaterThan(0)
      expect(m.toCounter).toBeGreaterThan(0)
      expect(m.driven*drive.r).toBeCloseTo(B1-cabin,8)
      expect(m.free*redirect.r).toBeCloseTo(B1-cabin,8)
    }
    for(const z of ropeZ){
      const path=bendPath(z)
      expect(path[0][0]).toBeCloseTo(liftX,8)
      expect(path[path.length-1][0]).toBeCloseTo(returnX,8)
    }
  })

  it('only opens aligned landing doors',()=>{
    for(let floor=0;floor<=LEVELS;floor++){
      const y=floorY(floor)
      expect(motion(y,1)).toMatchObject({floor,opening:1})
      expect(motion(y,0).opening).toBe(0)
      if(floor<LEVELS)expect(motion(y+.15,1).opening).toBe(0)
    }
    expect(motion(B1-10,0).cabin).toBe(B1)
    expect(motion(top+10,0).cabin).toBe(top)
  })

  it('joins every landing from B1 up to the roof with alternating flights',()=>{
    for(let floor=0;floor<=LEVELS;floor++){
      const run=flights(floor)
      expect(run.reduce((n,f)=>n+f.n,0)).toBe(floor===0?34:18)
      run.forEach((f,i)=>{
        expect(f.start).toBeCloseTo(i===0?floorY(floor):run[i-1].end,8)
        expect(f.dir).toBe(i%2===0?-1:1)
        expect(f.h).toBeLessThanOrEqual(.175)
        expect(f.tread).toBeGreaterThanOrEqual(.26)
      })
      expect(run[run.length-1].end).toBeCloseTo(floorY(floor+1),8)
    }
  })
})
