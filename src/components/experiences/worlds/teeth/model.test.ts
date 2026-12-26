import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { press } from '~/components/experiences/world-kit/steps'
import { CANALS, FLOOR, FORK, MOLAR, ROOF, SHOTS, arrive, canalAt, decayStage, lesionAt, pitCenter, pitRadius, publish, restore, sectionZ, toothState, treatment, lumenPart } from './model'
import { aim, blend, ease } from './camera'
import { assembly } from './restorations'
import { landmarks } from './exhibit'
import { demos, explain, track } from './guide'
import { anatomy, scenes } from './story'

describe('a reversible visit', () => {
  it('steps through every view, offering a demonstration once at each hands-on stop', () => {
    const rail=SHOTS.map(id=>({id,chapter:scenes[id].chapter,show:demos[id]?()=>{}:undefined}))
    for(const [i,id] of SHOTS.entries()){
      const result=press(rail,id,false)
      if(demos[id])expect(result).toBe('show')
      expect(press(rail,id,true)).toBe(i===rail.length-1?'leave':i+1)
      for(const t of [0,.25,.5,.75,1]) {
        const v={...arrive(id),value:t}
        const hand={yaw:-1.3,pitch:.12,zoom:1.45}
        const link=encodeShareState(publish(v,hand))
        expect(restore(decodeShareState(link))).toEqual({visit:v,view:hand,labels:true})
        expect(restore(decodeShareState(encodeShareState(publish(v,hand,false)))).labels).toBe(false)
        expect(explain(v).length).toBeGreaterThan(3)
        expect(landmarks(v).every(p=>anatomy[p].text.length>0)).toBe(true)
        if(demos[id])expect(track(v)).not.toBeNull()
        expect(Object.values(aim(v,0,false)).every(Number.isFinite)).toBe(true)
      }
    }
  })
  it('constrains the inputs to a known shot, allowed parts and the visible range', () => {
    const result=restore({shot:'unknown',part:'__proto__',v:'-2',yaw:'Infinity',pitch:'-100',zoom:'23',protect:'true'})
    expect(result.visit).toEqual(arrive('whole'))
    expect(result.view).toEqual({yaw:0,pitch:-3,zoom:3.6})
  })
  it('uses the short way around the tooth even after an interrupted turn',()=>{
    const f={x:0,y:0,z:0,yaw:3.1,pitch:0,roll:0,radius:34,px:200,py:250}
    const dest={...f,yaw:-3.1,radius:62}
    expect(blend(f,dest,0).yaw).toEqual(f.yaw)
    expect(blend(f,dest,1)).toEqual(dest)
    expect(blend(f,dest,.5).yaw).toBeGreaterThan(3.1)
    expect([ease(-1),ease(.5),ease(2)]).toEqual([0,.5,1])
  })
})

describe('anatomy and conditions',()=>{
  it('follows two different roots while preserving the hidden lingual canal',()=>{
    expect(MOLAR.cusps).toHaveLength(5)
    expect(ROOF-FLOOR).toBeCloseTo(1.54)
    expect(FORK).toBeCloseTo(-3.15)
    for(const y of [-2,-4,-7,-9,-11,-12]){
      const [mb,ml,d]=CANALS.map(c=>canalAt(c,y))
      expect(mb.x).toBeLessThan(d.x)
      expect(ml.z).toBeLessThan(mb.z)
      expect(Math.abs(sectionZ(mb.x,y,1)-mb.z)).toBeLessThan(mb.radius)
      expect(Math.abs(sectionZ(d.x,y,1)-d.z)).toBeLessThan(d.radius)
      expect(sectionZ(ml.x,y,1)).toBeGreaterThan(ml.z+ml.radius)
    }
  })
  it('keeps mineral recovery in the intact range and enlarges advanced lesions below the surface',()=>{
    const early=arrive('mineral')
    const healthy=toothState({...early,protect:true,value:1})
    const risk=toothState({...early,value:1})
    expect(healthy.damage).toBeLessThan(risk.damage)
    expect(lesionAt(risk.damage).opening).toEqual(0)
    expect([0,.17,.42,.69,1].map(decayStage)).toEqual([0,1,2,3,4])
    for(let i=0;i<100;i++){
      const a=lesionAt(i/100),b=lesionAt((i+1)/100)
      expect(a.depth).toBeLessThanOrEqual(b.depth)
      expect(a.width).toBeLessThanOrEqual(b.width)
    }
  })
  it('keeps the lesion narrower at the surface and matches each prepared restoration',()=>{
    const lesion=lesionAt(.945), depth=lesion.depth*.73
    const r=(a:number,d:number)=>pitRadius(a,d,depth,0,lesion.opening,lesion.width)
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24
      expect(r(a,1.6)).toBeGreaterThan(r(a,.01))
      expect(r(a,depth)).toBeLessThan(.006)
      expect(pitRadius(a,1,5.48,2,0,0)).toBeCloseTo(1.335)
      expect(pitRadius(a,1,2.9,1,0,0)).toBeCloseTo(1.168)
    }
    expect(pitCenter(2,1)).toEqual(pitCenter(2,2))
    expect(pitCenter(2,0)).not.toEqual(pitCenter(0,0))
  })
  it('seals only cleaned canals, stopping at the floor before closing the crown',()=>{
    for(let i=0;i<101;i++){
      const t=i/100, a=treatment(t)
      if(a.seal>0)expect(a.clean).toBe(1)
      if(a.core>0)expect(a.seal).toBe(1)
      expect(a.sealEdge).toBeLessThanOrEqual(FLOOR+1e-6)
      if(t<.82)expect(a.core).toBe(0)
    }
    expect(lumenPart(-11,.3)).toBe('canal')
    expect(lumenPart(-9,.72)).toBe('seal')
    expect(lumenPart(-1.4,.55)).toBe('canal')
    expect(lumenPart(.5,1)).toBe('resin')
    expect(lumenPart(-1.4,1)).toBe('seal')
  })
  it('distinguishes local restoration, canal cleaning, crown and replacement cases',()=>{
    const fill=toothState({...arrive('filling'),value:1})
    expect([fill.access,fill.clean,fill.seal,fill.restoration]).toEqual([1,0,0,1])
    const middle=toothState({...arrive('endo'),value:.43})
    expect([middle.access,middle.clean,middle.seal]).toEqual([2,1,0])
    expect(toothState({...arrive('endo'),value:1}).seal).toBe(1)
    expect(toothState(arrive('cap')).implant).toBe(false)
    expect(toothState(arrive('implant')).crown).toBe(false)
    expect(assembly(.4).fixture).toBe(0)
    expect(assembly(.4).cap).toBeGreaterThan(assembly(.4).abutment)
    expect([assembly(1).fixture,assembly(1).abutment,assembly(1).cap]).toEqual([0,0,0])
  })
})
