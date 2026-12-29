// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Matrix4, Mesh, PerspectiveCamera, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { Bed } from './bed'
import { placeCamera, trenchAt } from './camera'
import { Journey, restore } from './journey'
import { Cup, RIM } from './cup'
import { cupReturned, cupScale, ease, EVEREST, MAX_DEPTH, STOPS } from './model'
import { finish } from './organic'
import { MID, offset, POSTS, TOWARDS } from './relief'
import { cabinResponse, LoadChanges, strain, STRAIN_RATE } from './strain'
import { unpackSummit } from './summit'
import { unpack } from './unpack'
import { Trench } from './trench'
import { uniformSet } from './water'
import { skeleton } from './whale'

const asset = (id: string) => new Uint8Array(gunzipSync(readFileSync(join(import.meta.dirname, 'art', id+'.bin'))))
const sizes = [[1440,900],[390,844],[360,640],[844,390],[667,375],[1024,768],[810,806]]

describe('the recovered cup', () => {
  it('sets two copies of one profile side by side on a common surface without rescaling the control', () => {
    const uniforms=uniformSet()
    const cup=new Cup(uniforms)
    try {
      const cups: Mesh[]=[]
      cup.group.traverse(obj=>{
        if (obj instanceof Mesh && obj.geometry.type==='LatheGeometry') cups.push(obj)
      })
      expect(cups).toHaveLength(2)
      const [sample,control]=cups
      expect(control.geometry).toBe(sample.geometry)
      expect(cupReturned(72,72)).toBe(false)
      expect(cupReturned(650,650)).toBe(false)
      expect(cupReturned(72,650)).toBe(true)
      expect(control.parent!.visible).toBe(false)
      for (const depth of [650,2200,MAX_DEPTH]) {
        cup.update(depth,0,72,1)
        cup.group.updateMatrixWorld(true)
        expect(control.parent!.visible).toBe(true)
        const a=new Box3().setFromObject(control,true)
        const b=new Box3().setFromObject(sample,true)
        expect(a.min.y).toBeCloseTo(RIM.y-.112,5)
        expect(b.min.y).toBeCloseTo(a.min.y,5)
        expect(a.max.x).toBeLessThan(b.min.x)
        expect(a.getCenter(new Vector3()).z).toBeCloseTo(b.getCenter(new Vector3()).z,5)
        const h=a.max.y-a.min.y
        expect(h).toBeCloseTo(.1122,5)
        expect((b.max.y-b.min.y)/h).toBeCloseTo(cupScale(depth),5)
        for(const [w,h] of sizes) {
          const camera=new PerspectiveCamera(36,1,.05,75)
          const { pair }=placeCamera(camera,uniforms,w,h,STOPS.cup,false,0,-1,1)
          expect(pair).toBe(1)
          const m=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
          const both=new Box3(), v=new Vector3()
          for (const {geometry,matrixWorld} of cups) {
            const projection=m.clone().multiply(matrixWorld)
            const pos=geometry.attributes.position
            for(let i=0;i<pos.count;i++) both.expandByPoint(v.fromBufferAttribute(pos,i).applyMatrix4(projection))
          }
          const key=w+'×'+h
          expect(both.min.x,key).toBeGreaterThan(-.98)
          expect(both.max.x,key).toBeLessThan(.98)
          expect(both.min.y,key).toBeGreaterThan(-.78)
          expect(both.max.y,key).toBeLessThan(.83)
        }
      }
      cup.update(0,0,72,0)
      expect(control.parent!.visible).toBe(false)
    } finally {
      uniforms.uNoise.value.dispose()
      cup.group.traverse(obj=>{ if (obj instanceof Mesh) {obj.geometry.dispose(); obj.material.dispose()} })
    }
  })
})

describe('the complete hull in the distant views', () => {
  it('clears the viewport on both snow passes, between the walls, at touchdown and on ascent', async () => {
    const geo=await unpack(asset('fendouzhe'))
    const u=uniformSet()
    try {
      const position=geo.attributes.position
      const camera=new PerspectiveCamera(36,1,.05,75)
      const v=new Vector3(), m=new Matrix4()
      for(const [w,h] of sizes) {
        for(const depth of [2100,2490,3190,3300,3399.99,4220.01,4290,4800,5699,7700,10909,-1000,-4900,-7600,-10880]) {
          const frame=placeCamera(camera,u,w,h,Math.abs(depth),depth<0,0,-1)
          m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
          const bounds=new Box3()
          for (let i=0;i<position.count;i++) bounds.expandByPoint(v.fromBufferAttribute(position,i).applyMatrix4(m))
          const key=w+'×'+h+' at '+depth
          expect(bounds.min.x,key).toBeGreaterThan(-.98)
          expect(bounds.max.x,key).toBeLessThan(.98)
          expect(bounds.min.y,key).toBeGreaterThan(-.78)
          expect(bounds.max.y,key).toBeLessThan(.82)
          expect(bounds.max.z,key).toBeLessThan(1)
          if (depth===7700) {
            expect(frame.rocks).toBe(1)
            expect(camera.position.y).toBeLessThan(0)
            expect(camera.position.x).toBeLessThan(-5)
            expect(bounds.max.x-bounds.min.x).toBeLessThan(.83)
            expect(bounds.min.x).toBeLessThan(.06)
          }
        }
      }
    } finally { u.uNoise.value.dispose(); geo.dispose() }
  })
})

describe('preparing the landing site', () => {
  it('preserves every vertex if a depth jump interrupts the bed or the stones', () => {
    const u=uniformSet()
    const staged=new Bed(u), direct=new Bed(u)
    const meshes=(bed:Bed) => {
      const result:Mesh[]=[]
      bed.group.traverse(obj=>{ if(obj instanceof Mesh) result.push(obj) })
      return result
    }
    try {
      expect(staged.floorModel.next().done).toBe(false)
      expect(meshes(staged)).toHaveLength(0)
      // Advance into the second mesh, then finish in the same frame.
      while (!meshes(staged).length) expect(staged.floorModel.next().done).toBe(false)
      expect(staged.floorModel.next().done).toBe(false)
      expect(meshes(staged)).toHaveLength(1)
      finish(staged.floorModel)
      finish(staged.floorModel)
      finish(direct.floorModel)
      const a=meshes(staged), b=meshes(direct)
      expect(a).toHaveLength(2)
      for (const [i,mesh] of a.entries()) {
        for (const key of ['position','normal','kind']) {
          const x=mesh.geometry.getAttribute(key).array
          const y=b[i].geometry.getAttribute(key).array
          expect(x.length).toBe(y.length)
          expect(x.every((value,j)=>value===y[j] && Number.isFinite(value))).toBe(true)
        }
      }
    } finally {
      u.uNoise.value.dispose()
      for(const bed of [staged,direct]) {
        for(const mesh of meshes(bed)) {
          mesh.geometry.dispose()
          for(const material of [mesh.material].flat()) material.dispose()
        }
        bed.dispose()
      }
    }
  })
})

describe('the two trench walls', () => {
  it('can build both sides during release on an immediate return from a shared summit at 50 fps', () => {
    const u=uniformSet(), trench=new Trench(u)
    const trip=new Journey(restore({step:'compare'}))
    try {
      trip.ascend()
      for (let n=0;n<250;n++) {
        trip.tick(1/50,false)
        if (trenchAt(trip.view.depth)>0) break
        trench.wallsModel.next()
      }
      expect(trenchAt(trip.view.depth)).toBeGreaterThan(0)
      expect(trench.body.children).toHaveLength(2)
      trench.body.traverse(obj=>{
        if (obj instanceof Mesh) expect(obj.geometry.boundingSphere?.radius).toBeGreaterThan(0)
      })
      expect(trench.wallsModel.next().done).toBe(true)
    } finally {
      u.uNoise.value.dispose()
      trench.body.traverse(obj=>{if(obj instanceof Mesh){obj.geometry.dispose();obj.material.dispose()}})
    }
  })

  it('finishes both sides on a jump during preparation and never duplicates them on re-entry', () => {
    const u=uniformSet(), trench=new Trench(u)
    try {
      trench.update(0)
      expect(trench.body.visible).toBe(false)
      expect(trench.wallsModel.next().done).toBe(false)
      u.uRocks.value=1
      trench.update(7700)
      expect(trench.body.visible).toBe(true)
      const sides=[...trench.body.children]
      expect(sides).toHaveLength(2)
      expect(trench.wallsModel.next().done).toBe(true)
      for (let k=0;k<2;k++) {
        const face=sides[k].children[0] as Mesh
        const pos=face.geometry.attributes.position
        let nearest=Infinity
        for(let i=0;i<pos.count;i++) {
          if (Math.abs(pos.getX(i))>7) continue
          nearest=Math.min(nearest,(pos.getZ(i)+sides[k].position.z)*(2*k-1))
        }
        expect(nearest).toBeGreaterThan(4)
      }
      u.uRocks.value=0
      trench.update(MAX_DEPTH)
      expect(trench.body.visible).toBe(false)
      u.uRocks.value=1
      trench.update(7800)
      expect(trench.body.children).toHaveLength(2)
      expect(trench.body.children[0]).toBe(sides[0])
      expect(trench.body.children[1]).toBe(sides[1])
    } finally {
      u.uNoise.value.dispose()
      trench.body.traverse(obj=>{if(obj instanceof Mesh){obj.geometry.dispose();obj.material.dispose()}})
    }
  })
})

describe('the whale fall', () => {
  it('keeps sediment in the bone material range and grows four fine plumes at each root', () => {
    const {geometry,plumes}=finish(skeleton())
    try {
      const kind=geometry.attributes.kind.array
      expect(kind.every(v=>v===3 || v>=1 && v<=2)).toBe(true)
      expect(kind.some(v=>v>1.77 && v<=2)).toBe(true)
      expect(kind.some(v=>v<1.05)).toBe(true)
      const {root,stem,fan}=plumes.attributes
      expect(plumes.instanceCount).toBeGreaterThan(10000)
      expect(plumes.instanceCount%4).toBe(0)
      expect(plumes.instanceCount).toBe(root.count)
      const p=new Vector3(), v=new Vector3()
      let valid=true
      for(let i=0;i<root.count;i++) {
        if (i%4===0) p.fromBufferAttribute(root,i)
        const length=v.fromBufferAttribute(stem,i).length()
        valid &&= length>.014 && length<.048 && stem.getY(i)>0 && Math.hypot(fan.getX(i),fan.getY(i))<.017
          && p.equals(v.fromBufferAttribute(root,i)) && geometry.boundingSphere!.containsPoint(p)
      }
      expect(valid).toBe(true)
      // Check representative colonies against the indexed surface, not
      // just its bounds. A root above a sharply curving rib would float.
      const face=new Triangle(), index=geometry.index!, pos=geometry.attributes.position
      for (let k=0;k<16;k++) {
        p.fromBufferAttribute(root,Math.floor(root.count*k/16))
        let nearest=Infinity
        for (let j=0;j<index.count;j+=3) {
          face.a.fromBufferAttribute(pos,index.getX(j))
          face.b.fromBufferAttribute(pos,index.getX(j+1))
          face.c.fromBufferAttribute(pos,index.getX(j+2))
          face.closestPointToPoint(p,v)
          nearest=Math.min(nearest,p.distanceTo(v))
          if (nearest<.000002) break
        }
        expect(nearest).toBeLessThan(.000002)
      }
    } finally {geometry.dispose(); plumes.dispose()}
  })
})

describe('elevation and exposure on Everest', () => {
  it('follows the northeast crest and the southwest gully down to the actual valley data', async () => {
    const g=await unpackSummit(asset('everest'))
    try {
      const {position,irradiance}=g.attributes
      const at=(i:number,j:number)=>position.getY((j+MID)*POSTS+i+MID)
      // Independent bilinear samples from the original SRTM tiles. At +930 m
      // easting the NE ridge is higher than both its flanks. Across the SW
      // wall, posts ~800 m out along bearings 210°, 235° and 260° cut a gully.
      expect(offset(MID+33)).toBeCloseTo(930,0)
      expect([at(33,25),at(33,35),at(33,48)]).toEqual([8022,8378,8050])
      expect([at(-15,-25),at(-24,-17),at(-28,-5)]).toEqual([7914,7738,8015])
      expect(at(99,-1)).toBe(5386)
      expect(EVEREST-at(99,-1)).toBeGreaterThan(3400)
      expect(irradiance.array.every((v,i)=>i%3===2 ? Math.abs(v)<=.5 : v>=0 && v<=1)).toBe(true)
      // No part of the foreground may project below the tip. The depth
      // bracket measures the summit, even with the oblique projection.
      let deepest=0
      for(let i=0;i<position.count;i++) {
        const h=position.getY(i)
        const toward=position.getX(i)*TOWARDS[0]+position.getZ(i)*TOWARDS[1]
        const slope=ease(0,3740,h)*(1-ease(8420,EVEREST,h))
        deepest=Math.max(deepest,h-.19*toward*slope)
      }
      expect(deepest).toBeCloseTo(EVEREST,3)
    } finally {g.dispose()}
  })
})

describe('pressure sounds', () => {
  it('spaces the impacts irregularly and more widely at depth, with none during stops or ascent', () => {
    const changes=new LoadChanges(0,38942)
    const events:number[]=[]
    for(let z=1;z<=MAX_DEPTH;z++) {
      const seed=changes.advance(z,z-1,z/175)
      if (seed!==undefined) events.push(z)
    }
    expect(events.filter(x=>x<=2100).length).toBeGreaterThan(2*events.filter(x=>x>8809).length)
    expect(Math.max(...events)).toBeLessThan(MAX_DEPTH-280)
    expect(new Set(events.slice(1).map((x,i)=>x-events[i])).size).toBeGreaterThan(6)
    expect(changes.advance(MAX_DEPTH,MAX_DEPTH,150)).toBeUndefined()
    for(const z of [9900,3000,700,0]) expect(changes.advance(z,z+40,190)).toBeUndefined()
    expect(changes.advance(80,0,201)).toBeDefined()
    expect(changes.advance(9800,80,201.1)).toBeUndefined()
    expect(changes.advance(9800,9800,240)).toBeUndefined()
  })

  it('produces bounded, damped knocks and much lighter friction in the same dry signal path', () => {
    const rms=(a:Float32Array)=>Math.sqrt(a.reduce((sum,v)=>sum+v*v,0)/a.length)
    const peak=(a:Float32Array)=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0)
    const takes=Array.from({length:10},(_,i)=>strain(3994+i*784))
    expect(Math.max(...takes.map(peak))).toBeLessThan(.14)
    expect(Math.min(...takes.map(peak))).toBeGreaterThan(.005)
    expect(takes.some(a=>peak(a)<.025)).toBe(true)
    expect(takes.some(a=>peak(a)>.06)).toBe(true)
    for(const take of takes) {
      expect(Math.abs(take[take.length-1])).toBe(0)
      expect(rms(take.subarray(Math.round(STRAIN_RATE*.69)))).toBeLessThan(.06*rms(take))
    }
  })

  it('preserves the direct path and separate short reflections at each device sample rate', () => {
    for(const rate of [44100,48000]) {
      const left=cabinResponse(0,rate), right=cabinResponse(1,rate)
      expect(left[0]).toBeCloseTo(right[0],6)
      expect(left[0]).toBeGreaterThan(.7)
      expect(left.length).toBeLessThan(.5*rate)
      expect(left.some((v,i)=>Math.abs(v-right[i])>.1)).toBe(true)
      expect(left.subarray(Math.round(.4*rate)).every(x=>Math.abs(x)<.0001)).toBe(true)
    }
  })
})
