// @vitest-environment node
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { expect, it } from 'vitest'
import { Lens, TILT, axis, inHall } from './camera'
import { Ensemble } from './ensemble'
import { SEATS } from './layout'
import { decode, type RackArt } from './load'
import { STRIKE, rim } from './model'
import { CHIMES } from './register'
import { END, LAST, WALK, viewpoint } from './tour'

it('walks every physical row once, ascending within each run from the lowest to the highest bell',()=>{
  expect(WALK.map(n=>n.bell.row).sort((a,b)=>a-b)).toEqual(CHIMES.map(b=>b.row))
  const hz=WALK.map(({bell,strike})=>bell[strike])
  expect(hz[0]).toBe(65.1)
  expect(hz.at(-1)).toBe(2339)
  for (let i=1;i<WALK.length;i++) {
    const prev=WALK[i-1],cur=WALK[i]
    expect(cur.ms-prev.ms).toBeGreaterThan(250)
    if (prev.run===cur.run) expect(hz[i]).toBeGreaterThan(hz[i-1])
  }
  for(const {ms} of WALK) {
    const a=viewpoint(ms-.01), b=viewpoint(ms+.01)
    expect(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z,b.width-a.width)).toBeLessThan(.001)
  }
  expect(END).toBeGreaterThan(LAST)
})

async function geometry() {
  const keys=['niu','short','plain','long','large','bo','solo','bearer','foot','rails','timber'] as const
  const ensemble={} as RackArt['ensemble']
  for(const key of keys) {
    const file=await readFile(import.meta.dirname+'/art/'+(key==='timber'?'room':key)+'.bin')
    ensemble[key]=await decode(new Uint8Array(file).buffer,key==='timber'?2048:key==='rails'?8192:15360)
  }
  const texture=new T.Texture<HTMLImageElement>()
  return new Ensemble({ensemble,paint:texture,depth:texture,wire:texture,dispose(){
    texture.dispose()
    for(const g of Object.values(ensemble)) g.dispose()
  }},new T.Data3DTexture())
}

it('keeps a clear line of sight to all 65 strikes, including beside hands and posts',async()=>{
  const lens=new Lens(),rack=await geometry()
  const camera=lens.camera, ray=new T.Raycaster()
  const obstructed: number[]=[]
  lens.select('rack',true)
  lens.follow(0)
  for(const {ms, bell:{row}, strike} of WALK) {
    expect(lens.look(390,844,ms+60)).toBe(true)
    const ndc=rack.point(row,strike,camera)
    expect(Math.abs(ndc.x),String(row)).toBeLessThan(.76)
    expect(ndc.y,String(row)).toBeGreaterThan(-.66)
    expect(ndc.y,String(row)).toBeLessThan(.326)
    ray.setFromCamera(new T.Vector2(ndc.x,ndc.y),camera)
    const hit=ray.intersectObjects(rack.root.children,false).find(o=>o.instanceId!==undefined)
    if (!hit || (hit.object as T.InstancedMesh).instanceColor!.getX(hit.instanceId!)!==row) obstructed.push(row)
  }
  expect(obstructed).toEqual([])
  expect(lens.look(390,844,END+100)).toBe(false)
  expect(lens.travelling).toBe(0)
  rack.dispose()
})

it('frames an entire mouth above the controls on narrow and short screens',()=>{
  const lens=new Lens()
  lens.select('rack',true)
  lens.follow(0)
  for(const [w,h] of [[320,568],[390,844],[375,932],[768,1024]]) {
    for(const {ms,bell} of WALK) {
      lens.look(w,h,ms)
      const {x,y,z,cross,h:size}=SEATS[bell.row-1]
      const tip=(s:number)=>inHall(x+(cross?0:s)*size,y,z+(cross?s:0)*size).project(lens.camera)
      const a=tip(-.394),b=tip(.394)
      expect(Math.max(Math.abs(a.x),Math.abs(b.x)),String(bell.row)).toBeLessThan(.99)
      expect(Math.min(a.y,b.y)).toBeGreaterThan(-.714)
      expect(Math.abs(a.x-b.x)*w*.5).toBeGreaterThan(48)
    }
  }
})

it('keeps the full strike targets below the header and the rim clear of the bar in low landscape',()=>{
  const lens=new Lens()
  lens.select('round',true)
  for(const [w,h] of [[568,320],[740,360],[667,375],[844,390],[932,430]]) {
    lens.look(w,h,performance.now())
    for(const round of [0,.25,.5,.75,1]) {
      const y=(angle:number,height:number)=>{
        const scene=new T.Vector3(...rim(angle,round,height)).applyAxisAngle(axis,TILT)
        return h*(1-scene.project(lens.camera).y)*.5
      }
      for(const {angle} of Object.values(STRIKE)) {
        expect(y(angle,.038)-23).toBeGreaterThanOrEqual(64)
      }
      expect(y(Math.PI,0)).toBeLessThan(h-56)
    }
  }
})

it('returns to the same wide view on stop, rotation or the natural end of a walk',()=>{
  const lens=new Lens()
  lens.select('rack',true)
  const start=performance.now()
  lens.look(390,844,start)
  const wide=lens.camera.position.clone()
  lens.follow(start)
  expect(lens.look(390,844,start+100)).toBe(true)
  expect(lens.travelling).toBe(1)
  expect(lens.camera.position.distanceTo(wide)).toBeGreaterThan(1)
  expect(lens.look(844,390,start+200)).toBe(false)
  expect(lens.travelling).toBe(0)
  expect(lens.look(390,844,start+250)).toBe(true)
  lens.stop()
  expect(lens.look(390,844,performance.now()+1100)).toBe(false)
  expect(lens.camera.position.distanceTo(wide)).toBeLessThan(.00001)
  lens.follow(start)
  lens.look(390,844,start+END+1)
  expect(lens.camera.position.distanceTo(wide)).toBeLessThan(.00001)
  lens.follow(start)
  lens.stop(true)
  expect(lens.look(390,844,start+1)).toBe(false)
  expect(lens.travelling).toBe(0)
})

