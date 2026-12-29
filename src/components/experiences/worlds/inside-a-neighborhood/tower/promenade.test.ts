import {describe,expect,it} from 'vitest'
import {Vector3} from 'three'
import {B1, DECK, hub, port, type P} from '../plan'
import {evening, stepsEvening} from '../evening'
import {Director, start} from '../director'
import {createPromenade} from '../promenade'
import {settle, supper} from '../household'
import {teardown} from '../resources'
import {clearKit} from '../kit'
import {pillars} from '../campus/layout'
import {residentStep, footfall, walkPose} from '../walk'

describe('returning home',()=>{
  it('keeps the resident on the open part of the B1 walk, clear of columns and the pump room',()=>{
    let previous=residentStep(.215), clearance=Infinity, length=0
    for(let i=2151;i<=4150;i++){
      const current=residentStep(i/10000),{x,z}=current
      const d=Math.hypot(previous.x-x,previous.z-z)
      length+=d
      previous=current
      for(const p of pillars){
        clearance=Math.min(clearance, Math.hypot(Math.max(0,Math.abs(x-p.x)-.31),Math.max(0,Math.abs(z-p.z)-.31)))
      }
      const room=Math.hypot(Math.max(0,x+6.38),Math.max(0,z+11.765))
      const stairs=Math.hypot(Math.max(0,-6-x,x+2.72),Math.max(0,-10.8-z,z+4.5))
      const lobby=Math.hypot(Math.max(0,-2.73-x,1.09-Math.abs(x)),Math.max(0,Math.abs(z+10.72)-.072))
      clearance=Math.min(clearance,room,stairs,lobby)
    }
    expect(clearance).toBeGreaterThan(.32)
    expect(length).toBeGreaterThan(35)
    expect(length).toBeLessThan(50)
  })

  it('only crosses each lift sill when the doors are open and the car is at the landing',()=>{
    for(let i=4150;i<6630;i+=4){
      const t=i/10000, {lift}=evening(t), p=residentStep(t)
      expect(p.x).toBeCloseTo(hub.lift[0])
      if(Math.abs(p.z+7.74)<.37){
        expect(lift.doors).toBe(1)
        expect(lift.liftY).toBeCloseTo(t<.5?B1:DECK,7)
      }
      if(lift.liftY>B1+.01&&lift.liftY<DECK-.01){
        expect(p.z).toBeCloseTo(hub.lift[2],7)
        expect(footfall(t)).toBe(-1)
      }
    }
  })

  it('pushes the correct leaf inwards, clears it and passes the dining chairs',()=>{
    let gap=Infinity
    for(let i=6990;i<=7470;i++){
      const t=i/10000, p=residentStep(t)
      const angle=1.48*evening(t).homeDoor
      const dx=p.x-.506,dz=p.z+4.478,c=Math.cos(angle),s=Math.sin(angle)
      const u=Math.min(1.01,Math.max(0,-dx*c+dz*s))
      gap=Math.min(gap,Math.hypot(dx+c*u,dz-s*u))
      if(Math.abs(p.z+4.5)<.1)expect(Math.abs(p.x)).toBeLessThan(.17)
      if(Math.abs(p.z+2.463)<.43)expect(p.x).toBeGreaterThan(.32)
    }
    expect(gap).toBeGreaterThan(.37)
  })

  it('keeps a continuous tracking shot throughout each walk and can seek backwards',()=>{
    for(const [a,b] of [[.215,.4149],[.663,.7469]]){
      let last=walkPose(a).eye
      for(let i=Math.round(a*1e4)+1;i<=b*1e4;i++){
        const t=i/1e4
        const {eye,target}=walkPose(t)
        expect(Math.hypot(...eye.map((x,k)=>x-last[k]))).toBeLessThan(.12)
        expect(Math.hypot(...eye.map((x,k)=>x-target[k]))).toBeGreaterThan(1.85)
        last=eye
      }
      const saved=residentStep(b)
      residentStep(a)
      expect(residentStep(b)).toEqual(saved)
    }
  })

  it('drives interior footsteps and hand actions from the same clock as the power switches',()=>{
    const [, , , , , ,home,ac, ,hob,tv]=stepsEvening
    const arrival=settle(home)
    expect(arrival.x).toBeCloseTo(residentStep(home).x)
    expect(arrival.z).toBeCloseTo(residentStep(home).z)
    expect(footfall(.754)).toBeGreaterThan(0)
    expect(footfall(.774)).toBe(-1)
    expect(footfall(.789)).toBeGreaterThan(0)
    expect(footfall(.817)).toBe(-1)
    for(const [t,device] of [[ac,port.ac],[tv,port.tv]] as const){
      const remote=settle(t).remote!
      expect(remote).toMatchObject({held:1,press:1})
      remote.aim.forEach((v,i)=>expect(v).toBeCloseTo(device[i],8))
    }
    expect(supper(hob)).toMatchObject({reach:1,support:1})
    expect(settle(tv).seated).toBe(1)
  })

  it('reaches each control, avoids the furniture, and restores the same pose after a rewind',()=>{
    const guide=start('evening'), d=new Director(guide,true), scene=createPromenade()
    let seek=0
    const poseAt=(t:number)=>{
      d.tick({...guide,running:false,t,seek:++seek},0,0,true)
      const frame={...d.f}
      scene.update(frame)
      scene.root.updateWorldMatrix(true,true)
      return frame
    }
    const part=(who:string,name:string)=>scene.root.getObjectByName(who)!.getObjectByName(name)!
    const hand=(who:string,side:string)=>part(who,side+' sleeve').localToWorld(new Vector3(0,-.241,0))
    const close=(p:Vector3,goal:P,y:number)=>expect(p.distanceTo(new Vector3(goal[0],goal[1]+y,goal[2]))).toBeLessThan(.042)
    try{
      poseAt(.236)
      close(hand('Resident','Right'),residentStep(.236).hand!,B1+.024)
      poseAt(.706)
      close(hand('Resident','Right'),residentStep(.706).hand!,DECK+.012)
      poseAt(.774)
      const bag=part('Resident','Backpack')
      const parked=bag.getWorldPosition(new Vector3())
      close(hand('Resident','Left'),bag.localToWorld(new Vector3(0,.464,0)).toArray(),0)
      poseAt(.785)
      const remote=part('Resident','Remote control')
      close(hand('Resident','Left'),remote.getWorldPosition(new Vector3()).toArray(),0)
      for(let i=7860;i<8150;i+=2){
        poseAt(i/10000)
        for(const side of ['Left','Right']){
          const knee=part('Resident',side+' calf').getWorldPosition(new Vector3())
          if(i<8030)expect(knee.x).toBeLessThan(1.09)
          if(Math.abs(knee.y-DECK-.49)<.10){
            expect(Math.hypot((knee.x-.286)/1.125,knee.z-1.937)).toBeGreaterThan(.50)
          }
        }
      }
      const frame=poseAt(.895),cook=supper(.895)
      expect(frame.powered.hob).toBe(true)
      close(hand('Cook','Left'),cook.left!,DECK)
      close(hand('Cook','Right'),cook.hand!,DECK)
      poseAt(.945)
      expect(bag.getWorldPosition(new Vector3()).distanceTo(parked)).toBeLessThan(.001)
      const point=remote.getWorldPosition(new Vector3())
      poseAt(.23)
      expect(scene.root.getObjectByName('Cook')?.visible).toBe(false)
      expect(remote.visible).toBe(false)
      poseAt(.945)
      expect(remote.getWorldPosition(new Vector3()).distanceTo(point)).toBeLessThan(.001)
    }finally{
      teardown(scene)
      clearKit()
    }
  })
})
