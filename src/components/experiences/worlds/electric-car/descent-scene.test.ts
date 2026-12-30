import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { HILL, runDescent } from '~/lib/drive-compare'
import { Director } from './camera'
import { resetHill, restoreHill } from './hill'
import { recoveryLevel } from './edrive-kinematics'
import { inverter } from './edrive-inverter'
import { RECOVERY } from './fabrication'
import { createPass, roadX } from './mountain-pass'
import { createPlatform } from './platform'
import { brakeLayers } from './sound'
import { start } from './tour'
import { createWheels } from './wheels'

const pitch=-Math.atan(HILL.grade/100)
const vertical=new T.Vector3(0,0,1)

describe('Electric car • downhill stage',()=>{
  it('registers both bay edges to the same stations in either level of detail, including after a seek',()=>{
    for(const small of [false,true]) {
      const pass=createPass(small)
      const bay=pass.root.getObjectByName('Arrival bay') as T.Mesh
      const marks=bay.geometry.getAttribute('position')
      expect(pass.stations.toArray()).toEqual([HILL.from,HILL.to,HILL.end])
      for(const distance of [HILL.from,HILL.to,HILL.end,0,HILL.from]) {
        pass.place(distance,pitch)
        pass.root.updateMatrixWorld()
        // The first quad covers the full painted strip along the guard rail.
        for(const [i,station] of [HILL.to,HILL.from].entries()) {
          const point=new T.Vector3().fromBufferAttribute(marks,i).applyMatrix4(bay.matrixWorld)
          point.applyAxisAngle(vertical,-pitch)
          expect(point.x).toBeCloseTo(distance-station,5)
          expect(point.x).toBeCloseTo(roadX(distance,station),5)
        }
      }
      let batches=0
      pass.root.traverse(part=>{
        if(!(part instanceof T.Mesh))return
        batches++
        for(const attr of ['position','color']) {
          expect(part.geometry.getAttribute(attr).array.every(Number.isFinite)).toBe(true)
        }
      })
      expect(batches).toBeLessThanOrEqual(6)

      // Repeat a jump to the middle of the hill and back. GPU instance
      // compaction must restore both the transforms and per-tree colours.
      const director=new Director(), s=start('brake')
      s.grade=HILL.grade
      s.downhill=true
      director.update(s,0,small?390:1440,small?844:900,0,true,false,0)
      const trees=pass.root.getObjectByName('Fir stands') as T.InstancedMesh
      const total=trees.count
      const land=(pass.root.getObjectByName('Ridges') as T.Mesh).geometry
      const all=land.index!.count
      expect(land.drawRange.count).toBe(all)
      function visible(travel:number) {
        pass.place(travel,pitch,director.eye)
        return {
          tiles:land.index!.array.slice(0,land.drawRange.count),
          count:trees.count,
          pose:trees.instanceMatrix.array.slice(0,trees.count*16),
          color:trees.instanceColor!.array.slice(0,trees.count*3),
        }
      }
      const top=visible(0)
      expect(top.tiles.length).toBeGreaterThan(0)
      expect(top.tiles.length).toBeLessThan(all*.5)
      expect(top.count).toBeGreaterThan(0)
      expect(top.count).toBeLessThan(total*.5)
      expect(visible(HILL.from)).not.toEqual(top)
      expect(visible(0)).toEqual(top)
      pass.place(0,pitch)
      expect(trees.count).toBe(total)
      expect(land.drawRange.count).toBe(all)
    }
  })

  it('keeps the bumper clear of the 37 px hillside controls on tall phones',()=>{
    const s=resetHill(start('brake')),camera=new Director()
    for(const [w,h] of [[320,780],[360,800],[375,812],[390,844],[412,915],[430,932]]) {
      camera.update(s,0,w,h,0,true,false,0)
      // Furthest projected point of the v2 nose, rounded outwards in metres.
      const bumper=new T.Vector3(-2.369,.558,.504).applyAxisAngle(vertical,pitch).project(camera.eye)
      const room=.975*w-37-(bumper.x+1)*w/2
      expect(room).toBeGreaterThan(8)
    }
  })

  it('approaches the starting line without rolling or overriding a chosen view',()=>{
    for(const [w,h] of [[1440,900],[390,844],[844,390]]) {
      const s=resetHill(start('brake')), camera=new Director(), still=new Director()
      still.update(s,0,w,h,0,true,false,0)
      expect(still.settled).toBe(true)
      camera.update(s,0,w,h,0,false,false,0)
      expect(camera.settled).toBe(false)
      expect(camera.eye.position.distanceTo(still.eye.position)).toBeGreaterThan(1)
      for(let i=0;i<72;i++)camera.update(s,1/60,w,h,0,false,false,0)
      expect(camera.settled).toBe(true)
      expect(camera.eye.position.distanceTo(still.eye.position)).toBeLessThan(1e-8)
      expect(s.hill!.frame.time).toBe(0)
      expect(s.travel).toBe(0)
      expect(s.tried).toBe(false)
      const clean=new Director()
      clean.update(s,0,w,h,0,false,true,0)
      expect(clean.settled).toBe(true)
      const manual=new Director()
      manual.update(s,0,w,h,0,false,false,0)
      manual.take(s,w,h,0,false)
      const initial=manual.eye.position.clone()
      manual.update(s,.12,w,h,0,false,false,0)
      expect(manual.settled).toBe(true)
      expect(manual.eye.position.distanceTo(initial)).toBeLessThan(.01)
      const replay=new Director()
      replay.update(restoreHill(start('brake'),{step:'compare',p:'26'}),0,w,h,0,false,false,0)
      expect(replay.settled).toBe(true)
    }
  })

  it('frames both downhill probes clear of the card, then restores the original projection',()=>{
    for (const [w,h] of [[320,568],[390,844],[768,1024],[568,320],[844,390],[800,820],[1440,900]]) {
      const s=restoreHill(start('brake'),{step:'compare',p:'26',layer:'1'}), camera=new Director()
      const frame=(dt:number,card:boolean,calm=false)=>camera.update(s,dt,w,h,0,calm,false,0,s.open,card)
      frame(0,false)
      const projection=camera.eye.projectionMatrix.clone()
      const view={...s.view}, time=s.hill!.frame.time
      frame(.1,true)
      expect(camera.reframing).toBe(true)
      frame(.21,true)
      expect(camera.reframing).toBe(false)
      for(const [x,y,z] of [[.56,.295,-.39],[-1.45,.36,-1.34]]) {
        const p=new T.Vector3(x,y,z).applyAxisAngle(vertical,pitch).project(camera.eye)
        const cx=(1+p.x)*w/2, cy=(1-p.y)*h/2
        expect(cx).toBeLessThan(w-20)
        expect(cy).toBeGreaterThan(72)
        expect(cy).toBeLessThan(h-90)
        if(w/h<=.9) expect(cy+15).toBeLessThan(.45*h)
        else expect(cx-15).toBeGreaterThan(Math.min(360,w*(h<=510?.51:.36))+(h<=510?18:.04*w))
      }
      frame(.30,false)
      expect(camera.eye.projectionMatrix.equals(projection)).toBe(true)
      frame(0,true,true)
      expect(camera.reframing).toBe(false)
      expect(camera.eye.projectionMatrix.equals(projection)).toBe(false)
      expect(s.hill!.frame.time).toBe(time)
      expect(s.view).toEqual(view)
    }
  })

  it('keeps the nose downhill, the near tyre clear of controls and the swept face under the inspection lens',()=>{
    for(const [w,h] of [[320,568],[390,844],[430,932],[768,1024],[640,360],[844,390],[926,428],[1024,768],[1440,900]]) {
      const s=start('brake'), camera=new Director()
      s.downhill=true
      s.grade=HILL.grade
      const project=(x:number,y:number,z:number)=>{
        const p=new T.Vector3(x,y,z).applyAxisAngle(vertical,pitch).project(camera.eye)
        return {x:(1+p.x)/2,y:(1-p.y)/2}
      }
      for(const skin of [0,1,2]) {
        s.skin=skin
        camera.update(s,0,w,h,0,true,false,0)
        const wheelZ=skin===0?-.812:-1.262
        const front=project(-1.45,0,wheelZ), back=project(1.45,0,wheelZ)
        expect(front.x).toBeGreaterThan(back.x)
        expect(front.y).toBeGreaterThan(back.y)
        expect(front.y).toBeLessThan(h<=510?.617:.71)
        if(w<h&&skin===0)expect(project(-2.25,.48,.68).x).toBeLessThan(.916)
        expect(front.x).toBeLessThan(.986)
        expect(back.x).toBeGreaterThan(.016)
      }
      s.detail=true
      camera.update(s,0,w,h,0,true,false,0)
      const center=project(-1.45,.36,-.931)
      expect(center.x).toBeCloseTo(w<h?.46:.62,1)
      expect(center.y).toBeGreaterThan(.36)
      expect(center.y).toBeLessThan(.49)
      expect(project(-1.45,.36-.185,-.931).y).toBeLessThan(.72)
    }
  })

  it('uses the inspected side for countersinks and hardware and holds the caliper fixed',()=>{
    const wheels=createWheels()
    const matrix=new T.Matrix4()
    for(const side of [-1,1,-1])for(const a of [.7,421.9,.7]) {
      wheels.update(a,.31,1,1,51,side)
      for(const [assembly,detail] of [['rotors','countersinks and threads'],['calipers','retainer and fasteners']]) {
        const mesh=wheels.root.getObjectByName(assembly) as T.InstancedMesh
        mesh.getMatrixAt(side===1?0:1,matrix)
        const relief=wheels.root.getObjectByName(detail)!
        relief.updateMatrix()
        expect(relief.matrix.elements.every((m,i)=>Math.abs(matrix.elements[i]-m)<1e-6)).toBe(true)
      }
    }
  })

  it('keeps audio and visual recovery cues tied to the accepted power during identical braking',()=>{
    const a=runDescent(), b=runDescent(undefined,{soc:HILL.near}), full=runDescent(undefined,{soc:1})
    const room=brakeLayers(a.peak), limited=brakeLayers(b.peak)
    expect(a.peak.time).toBe(b.peak.time)
    expect(room.generator).toBeGreaterThan(limited.generator)
    expect(room.pads).toBeLessThan(limited.pads)
    expect(brakeLayers(full.peak).generator).toBe(0)
    expect(brakeLayers(a.last)).toEqual({pads:0,generator:0})
    expect(brakeLayers(a.frames[0])).toEqual({pads:0,generator:0})
    const platform=createPlatform(), assembly=new T.Group(), drive=inverter(assembly)
    const lid=assembly.getObjectByName('Lift-off inverter lid') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const trace=platform.root.getObjectByName('Recovery to cells') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    function sample(s:typeof a.peak.car) {
      const recovery=recoveryLevel(s.regenKW)
      platform.update(s,.08,s.elapsed,1,1,0,true,0,0,recovery)
      drive({motorAngle:s.motorAngle,wheelAngle:s.wheelAngle,power:s.dcKW,torque:s.torque,
        split:0,cut:0,open:0,field:0,heat:0,recovery})
      return {visible:trace.visible,level:trace.material.uniforms.strength.value,
        shift:trace.material.uniforms.shift.value,blue:lid.material.color.b-lid.material.color.r}
    }
    const comparison=sample(a.peak.car)
    expect(comparison.visible).toBe(true)
    expect(trace.material.blending).toBe(T.NormalBlending)
    expect(trace.material.uniforms.tint.value.getHex()).toBe(RECOVERY)
    expect(trace.material.uniforms.reverse.value).toBe(-1)
    const restricted=sample(b.peak.car)
    expect(comparison.level).toBe(room.generator)
    expect(comparison.blue).toBeGreaterThan(restricted.blue)
    expect(sample(a.last.car).visible).toBe(false)
    expect(sample(full.peak.car).blue).toBe(0)
    expect(sample(a.peak.car)).toEqual(comparison)
  })
})
