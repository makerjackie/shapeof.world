// @vitest-environment node
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { expect, it } from 'vitest'
import { AZIMUTH, COOL, ELEVATION, RELEASE, heat } from './foundry'
import { decode } from './load'
import { Mould } from './mould'

const view=new T.Vector3().setFromSphericalCoords(1,Math.PI/2-ELEVATION,AZIMUTH)
async function assemble() {
  const data=await readFile(import.meta.dirname+'/art/clay.bin')
  const geometry=await decode(new Uint8Array(data).buffer)
  return new Mould(geometry,new T.Texture(),new T.Data3DTexture(),new T.Texture())
}

it('holds the glow until the body core has cleared the arch and then cools monotonically',()=>{
  expect(heat(RELEASE)).toBe(1)
  expect(heat(COOL)).toBe(0)
  expect(heat(COOL*.58)).toBeGreaterThan(.42)
  for(let t=0;t<=11;t+=.01) expect(heat(t)).toBeLessThanOrEqual(heat(t-.01))
})

it('turns four real negative faces towards the viewer, preserving their coordinates on the cheek',async()=>{
  const mould=await assemble()
  const {position,normal,uv,finish,magnify,turn}=mould.mesh.geometry.attributes
  const parts=new Set<number>()
  for(let i=0;i<finish.count;i++){
    if(magnify.getX(i)<=1 || finish.getW(i)<.95) continue
    const id=finish.getX(i)-16
    const n=new T.Vector3().fromBufferAttribute(normal,i)
    const p=new T.Vector3().fromBufferAttribute(position,i)
    const axis=new T.Vector3().fromBufferAttribute(turn,i)
    expect(uv.getY(i)).toBeCloseTo(1-p.y,3)
    expect(uv.getX(i)).toBeGreaterThan(.23)
    expect(uv.getX(i)).toBeLessThan(.77)
    if (n.z<-.62 && n.applyAxisAngle(axis,turn.getW(i)).dot(view)>.68) parts.add(id)
  }
  expect([...parts].sort((a,b)=>a-b)).toEqual([9,10,11,56])
  mould.dispose()
})

it('stops redrawing after cooling, rejoins even after a late frame and preserves a reduced-motion reveal',async()=>{
  const mould=await assemble()
  const draw=(now:number,open:number|null,changed:number,calm=false)=>
    mould.draw(now,open,1,view,calm,true,1.68,changed)
  expect(draw(0,null,0)).toBe(false)
  expect(draw(2110,0,0)).toBe(true)
  expect(mould.settled).toBe(false)
  expect(draw(2300,0,0)).toBe(true)
  expect(mould.settled).toBe(true)
  expect(draw(9000,0,0)).toBe(false)
  expect(mould.heat.value).toBe(0)
  expect(draw(10150,null,9700)).toBe(true)
  expect(mould.pin).toBe(0)
  expect(draw(11200,null,9700)).toBe(false)
  expect(mould.pin).toBe(1)
  expect(draw(12000,12000,12000,true)).toBe(false)
  expect(mould.settled).toBe(true)
  expect(mould.air.value).toBe(0)
  expect(mould.heat.value).toBe(1)
  mould.dispose()
})

