import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { aim, entrance, viewFor } from './view'
import { locateNames, pointsFor } from './points'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { Director, observe, start, watchpoint, type Guide } from './director'
import { crossingX, heroX, loop, trailingOffset } from './car-motion'
import { catchment, initialDrainage } from './model'
import { describe as snapshot, restore } from './share'
import { floorAt, floors, ids, story } from './story'
import { trainPhase } from './metro'

function run(camera:Director,p:Guide,seconds:number) {
  for(let i=0;i<Math.round(seconds*30);i++)camera.tick(p,1/30,false)
  return camera.tick(p,0,false)
}

describe('Tidewater Bay guide',()=>{
  it('opens on the whole block in dry daylight and hands over the camera on drag',()=>{
    const p=start('street')
    const d=new Director(p,false)
    const first=run(d,p,2)
    expect(first.moving).toBe(true)
    expect(first.f).toMatchObject({stage:'street',rain:0,pond:0,live:1,halted:false})
    expect(d.view[6]).toBeGreaterThan(140)
    d.orbitBy(.1,.1,.85)
    const grabbed=[...d.view]
    expect(run(d,p,10).manual).toBe(true)
    expect(d.view).toEqual(grabbed)
  })
  it('holds the picture still in reduced motion',()=>{
    const p=start('street')
    const d=new Director(p,true)
    d.tick(p,0,true)
    const view=[...d.view]
    expect(d.tick(p,6,true).moving).toBe(false)
    expect(d.view).toEqual(view)
    const lamp={...start('lamp',1),acted:true}
    expect(d.tick(lamp,1/60,true).f.live).toBe(0)
    expect(d.view).toEqual(viewFor(lamp))
  })
  it('walks down through every layer in order, and each one is the only one lit',()=>{
    let last=-1
    for(let i=0;i<=100;i++){
      const at=floorAt(i/100)
      expect(at.metres).toBeGreaterThanOrEqual(last)
      last=at.metres
    }
    expect(floors.map((_,i)=>floorAt(i/(floors.length-1)).name)).toEqual(floors.map(f=>f.name))
    const p={...start('slice'),depth:.8}
    const f=run(new Director(p,false),p,2).f
    expect(f.layer).toBe('metro')
    expect(pointsFor(p).map(([,name])=>name)).toEqual(['地铁'])
  })
  it('lets one switch reach the rest of the city',()=>{
    const off=(id:Guide['step'])=>{
      const p=start(id), d=new Director(p,false)
      const before=run(d,p,3).f
      const after=run(d,{...p,acted:true,trial:1},id==='outfall'?22:3).f
      return {before,after}
    }
    const lamp=off('lamp')
    expect(lamp.before.live).toBe(1)
    expect(lamp.after.live).toBeLessThan(.01)
    expect(lamp.after.slow).toBeGreaterThan(.8)
    const metro=off('metro')
    expect(metro.after.rush).toBeGreaterThan(.99)
    expect(off('pile').after.sink).toBeGreaterThan(.95)
    const pumps=off('outfall')
    expect(pumps.before.pond).toBeLessThan(.02)
    expect(pumps.before.rise).toBe(0)
    expect(pumps.after).toMatchObject({halted:true,pump:0,rise:1})
    expect(pumps.after.fill).toBeGreaterThan(.98)
    expect(pumps.after.pond).toBeGreaterThan(.06)
    expect(pumps.after.slow).toBeGreaterThan(.3)
  })
  it('syncs both cars in the kerb lane without teleporting a spray over the drain',()=>{
    for(const x of [-3.7,-1.43,0,1.43,6.1]){
      expect(crossingX(x+3.5)).toBeCloseTo(x)
      expect(crossingX(x+loop-trailingOffset)).toBeCloseTo(x)
      expect(Math.abs(heroX(x+loop-trailingOffset))).toBeGreaterThan(40)
    }
  })
  it('keeps the entire tour and the two ends of every transition finite',()=>{
    const d=new Director(start('street'),false)
    for(const [n,id] of [...ids,...[...ids].reverse()].entries()) {
      const p=start(id,n)
      for(let i=0;i<92;i++){
        const {f}=d.tick(p,.05,false)
        if(!d.view.every(Number.isFinite)||d.view[5]<=0||d.view[6]<=0||!Object.values(f).every(v=>typeof v!=='number'||Number.isFinite(v)))throw new Error(id)
      }
      expect(run(d,p,0).f.stage).toBe(id)
    }
  })
  it('shows the same stored water from the pump and the street, even while paused',()=>{
    const p=start('storm')
    const d=new Director(p,false)
    const before=run(d,p,5)
    expect(before.f.slow).toBeGreaterThan(.2)
    expect(before.f.blocked).toBe(1)
    const stopped={...p,away:true,running:false}
    const parked=d.water
    const fromPump=run(d,stopped,5)
    expect(fromPump.f.pond).toBe(before.f.pond)
    expect(d.view[0]).toBeGreaterThan(50)
    expect(d.water).toEqual(parked)
    const opened={...p,acted:true,trial:1}
    expect(run(d,opened,0).f.pond).toBe(before.f.pond)
    const pumping=run(d,opened,2)
    expect(pumping.f.pump).toBeGreaterThan(.9)
    expect(pumping.f.pond).toBeLessThan(before.f.pond)
  })
  it('visits the entrance without restarting a flood or disconnecting its barrier',()=>{
    const p=start('storm')
    const d=new Director(p,false)
    const street=run(d,p,5)
    const gate=observe({...p,running:false},'metro')
    const held=d.water
    const after=run(d,gate,3)
    expect(after.f.rise).toBeGreaterThan(.94)
    expect(after.f.pond).toBe(street.f.pond)
    expect(d.water).toBe(held)
    expect(d.view).toEqual(entrance())
    const saved=restore(decodeShareState(encodeShareState(snapshot(gate,held))))
    expect(watchpoint(saved)).toBe('metro')
    expect(watchpoint(observe(saved,'tide'))).toBe('tide')
    expect(watchpoint(observe(saved,'storm'))).toBe('storm')
    const clear={...gate,acted:true,trial:1,running:true,rain:0}
    const dry=run(d,clear,12)
    expect(dry.f.rise).toBeLessThan(.001)
    expect(dry.f.pond).toBe(0)
  })
  it('keeps an intermediate gate position in step with the water even when paused',()=>{
    const p=restore({step:'storm',d:'61',gate:'1',run:'0',rain:'160'})
    const d=new Director(p,false)
    const height=run(d,p,.1).f.rise
    expect(height).toBeGreaterThan(.33)
    expect(height).toBeLessThan(.43)
    expect(run(d,p,4).f.rise).toBe(height)
    expect(run(d,{...p,running:true},2).f.rise).toBe(1)
  })
  it('stops both discharges after the stored stormwater has drained',()=>{
    const p=start('tide')
    const d=new Director(p,false)
    const high=run(d,p,2)
    expect(high.f.gravity).toBeCloseTo(catchment.highTailwater/catchment.gravity)
    expect(high.f.pump).toBeGreaterThan(0)
    const empty={...p,acted:true,rain:0}
    const falling=run(d,empty,.7)
    expect(falling.f.gravity).toBeGreaterThan(high.f.gravity)
    const dry=run(d,empty,24)
    expect([dry.f.gravity,dry.f.pump,dry.f.pond,dry.f.fill,dry.f.flow]).toEqual([0,0,0,0,0])
  })
  it('restores a paused trial including pump hysteresis and a manually chosen angle',()=>{
    const p:Guide={...start('tide'),acted:true,trial:1,away:true,running:false,rain:32,hold:[3,2,6,.34,.68,21,14]}
    const w={...initialDrainage(52,5),pumping:true,pumpRate:catchment.pump}
    const decoded=restore(decodeShareState(encodeShareState(snapshot(p,w))))
    expect(decoded).toMatchObject(p)
    expect(decoded.initial?.pumping).toBe(true)
    expect(decoded.initial?.well).toBeCloseTo(5)
    const d=new Director(decoded,false)
    expect(run(d,decoded,4).f.pond).toBeCloseTo(.052)
    expect(d.view).toEqual(p.hold)
  })
  it('preserves both outlets and the inlet in a frozen view of the low-tide experiment',()=>{
    const p:Guide={...start('tide'),acted:true,trial:1}
    const d=new Director(p,false)
    const last=run(d,p,.72).f
    const packed=encodeShareState(snapshot({...p,running:false},d.water))
    const next=restore(decodeShareState(packed))
    const viewed=run(new Director(next,false),next,1.5).f
    for(const key of ['gravity','pump','flow','fill','pond'] as const){
      expect(last[key]).toBeGreaterThan(0)
      expect(viewed[key]).toBeCloseTo(last[key],4)
    }
    expect(next.running).toBe(false)
  })
  it('rejects invalid steps and bounds shares from outside the page',()=>{
    expect(restore({step:'bogus'}).step).toBe('street')
    const p=restore({step:'tide',rain:'-1',well:'999',d:'1e30',v1:'NaN',qp:'-1',qi:'888',qg:'NaN'})
    expect(p.hold).toBeUndefined()
    expect(p.rain).toBe(0)
    expect(p.initial?.well).toBe(catchment.wetWell)
    expect(p.initial?.street).toBe(initialDrainage(190).street)
    expect(p.initial?.inletRate).toBe(catchment.inlet)
    expect(p.initial?.outletRate).toBe(0)
  })
  it('sends links to steps that are gone to the part that tells the same thing',()=>{
    for(const [old,now] of [['inlet','storm'],['source','tap'],['sewer','tap'],['generator','lamp'],['furnace','lamp'],['cooling','slice'],['gas','slice'],['fiber','slice'],['waste','return']]){
      const p=restore({step:old,v0:'95',v1:'6',v2:'6',v3:'.2',v4:'.2',v5:'17',v6:'24'})
      expect(p.step,old).toBe(now)
      expect(p.hold,old).toBeUndefined()
    }
    expect(restore({step:'slice',lift:'.4'})).toMatchObject({step:'slice',depth:0})
    const walked={...start('slice'),depth:.42,running:false}
    expect(restore(decodeShareState(encodeShareState(snapshot(walked,initialDrainage())))).depth).toBeCloseTo(.42)
  })
  it('keeps every name on the subject at every screen size, and the finale clickable',()=>{
    const lens=new PerspectiveCamera(26,1,.02,1000)
    for(const [w,h] of [[390,844],[360,640],[844,390],[667,375],[768,1024],[1180,830],[1440,900],[1920,1080]]) {
      for(const id of ids){
        const p={...start(id),acted:!!story[id].after,depth:.5}
        const d=new Director(p,true)
        d.resize(w,h)
        d.tick({...p},0,true)
        aim(lens,d.view,w,h,id==='street')
        const seen=pointsFor(p,w<h*.96).filter(([,,at])=>{
          const pin=new Vector3(...at).project(lens)
          return Math.abs(pin.x)<.95&&Math.abs(pin.y)<.9
        })
        if(id!=='street')expect(seen.length,id+w).toBeGreaterThan(0)
      }
    }
    const held:Guide={...start('return'),hold:[5,1,-4,.3,.2,60,120]}
    const replay=restore(decodeShareState(encodeShareState(snapshot(held,initialDrainage()))))
    expect(pointsFor(replay)).toHaveLength(4)
    held.hold!.forEach((v,i)=>expect(replay.hold?.[i]).toBeCloseTo(v,4))
  })
  it('separates names from all four true tap targets on a small phone',()=>{
    const anchors=[[87,440,81],[210,301,81],[254,211,94],[243,262,60]]
      .map(([x,y,width])=>({x,y,width,height:30,out:false}))
    const occupied=[{x:12,y:52,r:306,b:148},{x:12,y:158,r:180,b:196},
      {x:158,y:445,r:310,b:488},{x:8,y:493,r:310,b:552}]
    const pins=locateNames(anchors,occupied,320,568)
    pins.forEach((pin,i)=>{
      if(!pin?.caption)throw Error('Missing label')
      const {x,y,caption:[dx,dy]}=pin
      const width=anchors[i].width
      expect([x,y]).toEqual([anchors[i].x,anchors[i].y])
      expect(x+dx).toBeGreaterThanOrEqual(4)
      expect(x+dx+width).toBeLessThanOrEqual(316)
      for(const a of anchors)expect(x+dx>=a.x+20||x+dx+width<=a.x-20||
        y+dy>=a.y+20||y+dy+30<=a.y-20).toBe(true)
    })
    const lookingAway=anchors.map((p,i)=>({...p,out:i===0}))
    expect(locateNames(lookingAway,occupied,320,568)[0]).toBeUndefined()
  })
  it('keeps the labels inside both side insets without moving a landmark',()=>{
    const edges=[{x:0,y:0,r:59,b:393},{x:793,y:0,r:852,b:393}]
    const landmarks=[85,767].map(x=>({x,y:176,width:94,height:30,out:false}))
    const pins=locateNames(landmarks,edges,852,393)
    for(const [i,pin] of pins.entries()){
      if(!pin?.caption)throw Error('The name should fit beside the marker')
      expect(pin.x).toBe(landmarks[i].x)
      expect(pin.x+pin.caption[0]).toBeGreaterThanOrEqual(59)
      expect(pin.x+pin.caption[0]+landmarks[i].width).toBeLessThanOrEqual(793)
    }
    const clipped=landmarks.map(a=>({...a,x:55}))
    expect(locateNames(clipped,edges,852,393)[0]).toBeUndefined()
  })
  it('opens the rolling stock only while it is stationary at the platform',()=>{
    let open=false
    for(let i=0;i<2800;i++){
      const {x,open:amount}=trainPhase(i/100)
      if(amount>.0001){
        open=true
        if(x!==-12)throw new Error('doors open in motion')
      }
    }
    expect(open).toBe(true)
  })
})
