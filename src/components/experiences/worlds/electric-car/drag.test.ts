import { describe, expect, it } from 'vitest'
import { Mesh, Vector3 } from 'three'
import { createShell } from './shell'
import { shellFixture } from './tools/shell-fixture'
import { motion, projectedPull, pullPart, releaseCase, releasePlug, spinGear, type Pull } from './drag'
import { Director } from './camera'
import type { Point } from './fabrication'
import { advance, commands, experiment, loadedBags, start } from './tour'
import { CAR } from './model'

const front=([x,y]:number[])=>({x:x*190,y:-y*190})
const back=([x,y]:number[])=>({x:-x*190,y:-y*190})
const horizontal:Pull={kind:'rail',from:[-.5,0,0],to:[.5,0,0],value:.5}

describe('Electric car • direct manipulation in projected coordinates',()=>{
  it('uses the current camera direction and leaves transverse drags to the camera',()=>{
    expect(projectedPull(horizontal,front,{x:6,y:0})?.({x:95,y:3})).toBe(1)
    expect(projectedPull(horizontal,back,{x:6,y:0})?.({x:95,y:3})).toBe(0)
    expect(projectedPull(horizontal,back,{x:2,y:10})).toBeNull()
    expect(projectedPull(horizontal,()=>({x:0,y:0}),{x:3,y:4})).toBeNull()
    expect(projectedPull({...horizontal,value:1},front,{x:10,y:1})).toBeNull()
  })
  it('only moves the part selected in this scene and clamps both seat stops to the rails',()=>{
    const s=start('rear')
    expect(motion(s,'wheel')).toBeNull()
    expect(motion(s,'rear')?.kind).toBe('rail')
    pullPart(s,'rail',0)
    expect(s.slide).toBeCloseTo(-.105)
    pullPart(s,'rail',1)
    expect(s.slide).toBeCloseTo(.105)
    expect(s.tried).toBe(true)
    const pack=start('pack')
    expect(motion(pack,'pack')?.kind).toBe('pack')
    experiment(pack)
    expect(motion(pack,'pack')).toBeNull()
    for(const id of ['pack','rotor'] as const){
      const demo=start(id)
      experiment(demo)
      advance(demo,.1)
      expect(demo.car.rpm).toBe(0)
      expect(demo.car.current).toBe(0)
    }
  })
  it('pushes one case across the sill, cancels cleanly and changes mass only on loading',()=>{
    const s=start('cargo'), initial={...s}
    const project=([x,y]:Point)=>({x:-60*x,y:-150*y})
    const axis=motion(s,'cargo')!
    const inward=projectedPull(axis,project,{x:9,y:-7})!
    expect(inward).toBeTypeOf('function')
    expect(projectedPull(axis,project,{x:-9,y:7})).toBeNull()
    pullPart(s,'case',inward({x:32,y:-25}))
    const held=s.loading
    advance(s,.125,true)
    expect(s.loading).toBeCloseTo(held)
    expect(loadedBags(s)).toBe(0)
    releaseCase(s,initial)
    expect(s.bags+s.loading).toBe(0)
    for(let i=0;i<3;i++){
      const push=projectedPull(motion(s,'cargo')!,project,{x:9,y:-7})!
      pullPart(s,'case',push({x:235,y:-153}))
      releaseCase(s)
      advance(s,.1)
      expect(s.bags).toBe(i+1)
      expect(s.car.mass).toBe(CAR.curbKg+75+(i+1)*18)
    }
    expect(s.tried).toBe(true)
    expect(projectedPull(motion(s,'cargo')!,project,{x:9,y:-7})).toBeNull()
    const pull=projectedPull(motion(s,'cargo')!,project,{x:-9,y:7})!
    pullPart(s,'case',pull({x:-235,y:153}))
    releaseCase(s)
    advance(s,.1)
    expect(s.bags).toBe(2)
    expect(s.car.mass).toBe(CAR.curbKg+75+36)
  })
  it('prevents a held, even fully inserted plug from energising before release',()=>{
    const s=start('plug')
    expect(motion(s,'charge')).toBeNull()
    expect(motion(s,null,true)?.kind).toBe('plug')
    for(const u of [.24,.58,.97,1]) {
      pullPart(s,'plug',u)
      advance(s,.1,true)
      expect(s.lead).toBe(u)
      expect(commands(s).charging).toBe(false)
      expect(s.car.chargedWh).toBe(0)
    }
    s.plugged=true
    advance(s,.1)
    expect(s.car.chargedWh).toBeGreaterThan(0)
    pullPart(s,'plug',.85)
    advance(s,.1,true)
    expect(s.car.charging).toBe(false)
  })
  it('leaves the two magnet colours legible and the bearing clear at the end of the pull',()=>{
    for(const [w,h] of [[320,568],[390,844],[568,320],[667,375],[844,390],[1440,900]]) {
      const s=start('rotor'),camera=new Director()
      experiment(s)
      camera.update(s,0,w,h,0,false,false,0)
      const extent=(z:number,r:number)=>{
        const xs=Array.from({length:64},(_,i)=>{
          const a=2*Math.PI*i/64
          const point=new Vector3(1.725+r*Math.cos(a),.32+r*Math.sin(a),z)
          return w*(1+point.project(camera.eye).x)/2
        })
        return [Math.min(...xs),Math.max(...xs)]
      }
      const [left,right]=extent(.433,.075)
      const [front,back]=extent(.535,.038)
      const [rim,edge]=extent(.69,.156)
      expect(right-left).toBeGreaterThan(26)
      expect(left-back).toBeGreaterThan(4)
      expect(front-edge).toBeGreaterThan(4)
      expect(rim).toBeGreaterThan(10)
    }
  })
  it('keeps the inverter lid clear of the action and the board clear of the phone controls',()=>{
    for(const [w,h] of [[320,568],[360,640],[375,667],[390,844],[568,320],[640,360],[844,390]]) {
      const s=start('inverter'),camera=new Director()
      camera.update(s,0,w,h,0,false,false,0)
      const screenY=(p:Point)=>h*(1-new Vector3(...p).project(camera.eye).y)/2
      const raisedCorner=screenY([1.507,.945,-.278])
      const boardCorner=screenY([1.138,.407,.252])
      const grip=screenY([1.3225,.671,-.224])
      expect(raisedCorner).toBeGreaterThan(w<h?220:3)
      expect(boardCorner).toBeLessThan(h-(w<h?178:96))
      expect(grip).toBeGreaterThan(raisedCorner+33)
      expect(grip).toBeLessThan(boardCorner-33)
    }
  })
  it('frames the open liftgate below the phone caption and leaves the sill draggable',()=>{
    const shell=createShell(shellFixture())
    shell.update(0,0,1)
    shell.root.updateMatrixWorld()
    const lid=shell.root.getObjectByName('liftgate')!
    for(const [w,h] of [[320,568],[360,640],[375,667],[375,812],[390,844],[402,874],[430,932]]){
      const s=start('cargo'),camera=new Director(),point=new Vector3()
      camera.update(s,0,w,h,0,false,false,0)
      let top=h
      lid.traverse(part=>{
        if(!(part instanceof Mesh))return
        const position=part.geometry.getAttribute('position')
        for(let k=0;k<position.count;k++){
          point.fromBufferAttribute(position,k).applyMatrix4(part.matrixWorld).project(camera.eye)
          top=Math.min(top,h*(1-point.y)/2)
        }
      })
      const project=(pt:Point)=>{
        point.set(...pt).project(camera.eye)
        return {x:w*(1+point.x)/2,y:h*(1-point.y)/2}
      }
      const axis=motion(s,'cargo')!
      const sill=project(axis.from),end=project(axis.to)
      const delta={x:end.x-sill.x,y:end.y-sill.y}
      expect(top).toBeGreaterThan(h<=720?168:212)
      expect(sill.y-top).toBeGreaterThan(135)
      expect(sill.y).toBeLessThan(h-(h<=720?193:239))
      expect(Math.hypot(delta.x,delta.y)).toBeGreaterThan(30)
      expect(projectedPull(axis,project,delta)).toBeTypeOf('function')
    }
  })
  it('keeps the front bumper above the grade readout on the shortest phones',()=>{
    for(const [w,h] of [[320,568],[360,640],[375,667],[390,844]]) {
      const s=start('grade'),camera=new Director()
      camera.update(s,0,w,h,0,false,false,0)
      const bumper=new Vector3(-2.36,.31,.7).project(camera.eye)
      expect(h*(1-bumper.y)/2).toBeLessThan(h-222)
    }
  })
  it('lets the finger stop exactly over the socket in both landscape and portrait',()=>{
    for(const [w,h] of [[1440,900],[390,844],[360,640],[320,568],[844,390],[667,375],[768,1024]]) {
      for(const skin of [0,1,2]) {
        const s=start('plug'),camera=new Director()
        s.skin=skin
        camera.update(s,0,w,h,0,false,false,0)
        const project=(point:Point)=>{
          const p=new Vector3(...point).project(camera.eye)
          return {x:w*(1+p.x)*.5,y:h*(1-p.y)*.5}
        }
        const pull=motion(s,null,true)!
        const from=project([2.67,1.269,1.852]),socket=project([1.82,.85,.945])
        const delta={x:socket.x-from.x,y:socket.y-from.y}
        expect(Math.hypot(delta.x,delta.y)).toBeGreaterThan(38)
        const slider=projectedPull(pull,project,delta)!
        pullPart(s,'plug',slider(delta))
        expect(s.lead).toBeCloseTo(1)
        expect(s.car.charging).toBe(false)
        releasePlug(s)
        advance(s,.1)
        expect(s.car.chargeKW).toBeCloseTo(150)
      }
    }
  })
  it('breaks contact instantly, then restores a paused, latched plug on cancel',()=>{
    const s=start('plug')
    experiment(s)
    for(let i=0;i<12;i++)advance(s,.1)
    s.paused=true
    const snapshot={lead:s.lead,paused:s.paused,plugged:s.plugged}
    const delivered=s.car.chargedWh
    expect(s.car.chargeKW).toBeGreaterThan(0)
    pullPart(s,'plug',.37)
    expect(s.car.chargeKW).toBe(0)
    expect(s.car.current).toBe(0)
    releasePlug(s,snapshot)
    advance(s,.1)
    expect(s).toMatchObject(snapshot)
    expect(s.car.chargeKW).toBeGreaterThan(0)
    expect(s.car.chargedWh).toBe(delivered)
    pullPart(s,'plug',.23)
    releasePlug(s)
    expect(s.plugged).toBe(false)
    expect(s.car.chargeKW).toBe(0)
  })
  it('unwraps a full hand turn on a foreshortened gear without discontinuities at ±π',()=>{
    const s=start('gears')
    const screen=([x,y]:Point)=>({x:50+(1.45-x)*720+(y-.36)*57,y:70+(y-.36)*-561})
    const from=screen([1.55,.36,-.271])
    const at=(a:number)=>{
      const xy=screen([1.45+.1*Math.cos(a),.36+.1*Math.sin(a),-.271])
      return {x:xy.x-from.x,y:xy.y-from.y}
    }
    expect(spinGear(s,screen,from,at(.17))).toBeNull()
    experiment(s)
    expect(spinGear(s,screen,from,{x:10,y:0})).toBeNull()
    const turn=spinGear(s,screen,from,at(.17))!
    for(let n=1;n<=36;n++) {
      pullPart(s,'gear',turn(at(n*Math.PI/18)))
      expect(s.angle).toBeCloseTo(n*Math.PI/18,7)
      expect(s.paused).toBe(true)
    }
    pullPart(s,'gear',turn(at(-Math.PI/3)))
    expect(s.angle).toBeCloseTo(Math.PI*5/3)
    expect(s.car.current).toBe(0)
  })
  it('changes payload as each case lands, then uses that mass on the road',()=>{
    const s=start('cargo')
    experiment(s)
    for(let n=1;n<=30;n++){
      advance(s,.1)
      expect(loadedBags(s)).toBe(Math.min(3,Math.floor(n*.116)))
      expect(s.car.mass).toBe(CAR.curbKg+75+loadedBags(s)*18)
    }
    expect(start('grade',s).car.mass).toBe(s.car.mass)
  })
})
