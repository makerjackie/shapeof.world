import { describe, expect, it } from 'vitest'
import { Group, InstancedMesh, Raycaster, Vector3 } from 'three'
import { B1, floorY, type Frame, LEVELS } from '../plan'
import { forces, reinforcement } from './foundation'
import { bayJoint, closeTie, contextWeight, jointMove, wallOffset } from './joint'
import { bendPath, drive, flights, liftX, motion, pileX, pileZ, redirect, returnX, ropeZ, top } from './mechanics'

describe('residential tower',()=>{
  it('puts the two callouts on real steel at the selected storey, including after a close view',()=>{
    const model=new Group(),draw=reinforcement(model)
    for(const floor of [1,12,24]){
      const y=floorY(floor)
      for(const span of [3,.14,3]){
        draw({y,span} as Frame)
        model.updateMatrixWorld(true)
        const side=new Vector3(...bayJoint(y,-.25,.51,wallOffset))
        const above=new Vector3(...bayJoint(y,-.45,.1,.18))
        const wall=new Raycaster(side,new Vector3(1,0,0)).intersectObject(model,true)[0]
        const slab=new Raycaster(above,new Vector3(0,-1,0)).intersectObject(model,true)[0]
        expect(wall.point.x).toBeCloseTo(6-.06-.008,4)
        expect(slab.point.y).toBeCloseTo(y-.088+.005,4)
        const cross=new Vector3(...closeTie(y))
        expect(cross.y-y).toBeCloseTo(.376,6)
        expect(cross.x).toBeCloseTo(5.933,6)
        expect(cross.z).toBeCloseTo(-1.207,6)
      }
    }
  })

  it('can zoom across three orders of magnitude in both directions at different frame rates',()=>{
    for(const [from,to] of [[.18,240],[240,.18]]){
      for(const dt of [1/120,1/60,.089]){
        let d=from
        for(let time=dt;time<=2.24+dt;time+=dt){
          const ratio=jointMove(time,dt,2.24)
          expect(ratio>=0&&ratio<=1).toBe(true)
          d*=Math.exp(Math.log(to/d)*ratio)
        }
        expect(d).toBeCloseTo(to,6)
      }
    }
    const weight=(span:number)=>contextWeight({focus:'rebar',span})
    expect(weight(.18)).toBe(0)
    expect(weight(9.85)).toBeCloseTo(.5,8)
    expect(weight(120)).toBe(1)
  })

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

  it('renders both loads on the highest floor within the allocated arrow buffers',()=>{
    expect(pileX.length*pileZ.length).toBe(40)
    const scene=new Group()
    const draw=forces(scene)
    const view={distance:12,force:1,load:4,bathL:180,furniture:220,y:top} as Frame
    draw(view)
    const buffers:InstancedMesh[]=[]
    scene.traverse(part=>{if(part instanceof InstancedMesh)buffers.push(part)})
    expect(buffers.map(part=>part.count)).toEqual([30,62,14])
    for(const part of buffers)expect(part.count).toBeLessThan(part.instanceMatrix.count)
    draw({...view,force:0})
    for(const part of buffers)expect(part.count).toBe(0)
  })
})
