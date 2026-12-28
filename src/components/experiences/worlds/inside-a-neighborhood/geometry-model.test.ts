import {describe,expect,it} from 'vitest'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,Raycaster,Texture,Vector3} from 'three'
import {bake,hitPart} from './batches'
import {bays,pillars,plugs} from './campus/layout'
import {carPose, rampY, run} from './campus/drive'
import {B1, hub, type P} from './plan'

const vector=(q:P)=>new Vector3(...q)

describe('compact static meshes',()=>{
  it('keeps the pick, dark paint, normals and mapped UVs on the same faces',()=>{
    const group=new Group(),shape=new BoxGeometry(.34,.78,.06)
    const matte=new MeshStandardMaterial({color:0x142331})
    const art=new MeshStandardMaterial({map:new Texture()})
    for(const [i,key] of ['first','second','label'].entries()){
      const item=new Mesh(shape,key==='label'?art:matte)
      item.userData.pick=key
      item.position.x=i
      item.rotation.y=.278
      group.add(item)
    }
    bake(group)
    group.updateMatrixWorld(true)
    expect(group.children.length).toBe(2)
    for(const [x,key] of ['first','second','label'].entries()){
      const ray=new Raycaster(new Vector3(x,.12,1),new Vector3(0,0,-1))
      const hit=ray.intersectObject(group,true)[0]
      expect(hitPart(hit)).toBe(key)
      const {normal,color}=(hit.object as Mesh).geometry.attributes
      expect(normal.array).toBeInstanceOf(Int16Array)
      expect(hit.normal?.x).toBeCloseTo(Math.sin(.278),4)
      if(key==='label'){
        expect(hit.uv?.y).toBeCloseTo(.5+.12/.78,5)
      }else{
        expect(hit.uv).toBeUndefined()
        expect(color.array).toBeInstanceOf(Uint16Array)
        expect(color.getX(0)).toBeCloseTo(matte.color.r,4)
      }
    }
  })
})

describe('the way into the car park',()=>{
  it('keeps the vehicle footprint clear of pillars and aligns it with its own charger',()=>{
    expect(bays).toHaveLength(186)
    expect(plugs.map(b=>b.ev)).toEqual(Array.from({length:24},(_,i)=>i+1))
    expect(rampY(0)).toBe(0);expect(rampY(run)).toBe(B1)
    // Leave a clear 0.3 m beside the gate cabinet at the entrance.
    const lane=carPose(.02).x
    expect(hub.gate[0]-.176-lane-.99).toBeGreaterThan(.3)
    expect(lane-.99+40.75).toBeGreaterThan(.5)
    let clearance=Infinity
    for(let i=0;i<=2500;i++){
      const c=carPose(i/2500),cs=Math.cos(c.yaw),sn=Math.sin(c.yaw)
      const pad=.305*(Math.abs(cs)+Math.abs(sn))
      for(const p of pillars){
        const dx=p.x-c.x,dz=p.z-c.z
        clearance=Math.min(clearance,Math.max(Math.abs(cs*dx-sn*dz)-.99-pad,Math.abs(sn*dx+cs*dz)-2.345-pad))
      }
    }
    expect(clearance).toBeGreaterThan(.90)
    const end=carPose(1)
    expect(vector([end.x,end.y,end.z]).distanceTo(vector(hub.parking))).toBeLessThan(1e-10)
    expect(plugs[0].x).toBeCloseTo(end.x,10);expect(plugs[0].z).toBeCloseTo(end.z,10)
  })
})
