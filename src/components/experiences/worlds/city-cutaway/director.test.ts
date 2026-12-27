import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { aim, panorama } from './view'
import { locateNames, pointsFor } from './points'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { Director, observe, start, watchpoint, type Guide } from './director'
import { crossingX, heroX, trailingOffset } from './car-motion'
import { catchment, initialDrainage } from './model'
import { describe as snapshot, restore } from './share'
import { ids } from './story'
import { trainPhase } from './metro'

function run(camera:Director,p:Guide,seconds:number) {
  for(let i=0;i<Math.round(seconds*30);i++)camera.tick(p,1/30,false)
  return camera.tick(p,0,false)
}

describe('Tidewater Bay guide',()=>{
  it('lets the car get past the crossing before opening, and hands over the camera on drag',()=>{
    const p=start('street')
    const d=new Director(p,false)
    const first=run(d,p,2)
    expect(first.f.distance).toBeGreaterThan(5)
    expect(first.f.cut).toBe(0)
    const middle=run(d,p,3)
    expect(middle.f.cut).toBeGreaterThan(.1)
    expect(middle.f.cut).toBeLessThan(1)
    d.orbitBy(.1,.1,.85)
    const grabbed=[...d.view]
    expect(run(d,p,10).f.cut).toBe(middle.f.cut)
    expect(d.view).toEqual(grabbed)
    expect(run(d,start('slice',1),5).f.cut).toBe(1)
  })
  it('keeps the opening subject in view and lets the visitor reveal the cut in reduced motion',()=>{
    const street=start('street')
    const d=new Director(street,true)
    const first=d.tick(street,0,true)
    const later=d.tick(street,6,true)
    expect(later.f.distance).toBe(first.f.distance)
    expect(later.moving).toBe(false)
    expect(later.f.cut).toBe(0)
    expect(d.tick(start('slice',1),1/60,true).f.cut).toBe(1)
  })
  it('syncs both cars in the kerb lane without teleporting a spray over the drain',()=>{
    for(const x of [-3.7,-1.43,0,1.43,6.1]){
      expect(crossingX(x+3.5)).toBeCloseTo(x)
      expect(crossingX(x+128-trailingOffset)).toBeCloseTo(x)
      expect(Math.abs(heroX(x+128-trailingOffset))).toBeGreaterThan(40)
    }
  })
  it('keeps the entire tour and the two ends of every transition finite',()=>{
    const d=new Director(start('street'),false)
    for(const [n,id] of [...ids,...[...ids].reverse()].entries()) {
      const p=start(id,n)
      for(let i=0;i<92;i++){
        const {f}=d.tick(p,.05,false)
        if(!d.view.every(Number.isFinite)||d.view[5]<=0||d.view[6]<=0||f.cut<0||f.cut>1)throw new Error(id)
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
    expect(d.view[0]).toBeGreaterThan(58)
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
    expect(d.view[0]).toBeLessThan(-12)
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
  it('frames all three districts when the phone rotates and restores a hand-held finale',()=>{
    const street=start('return')
    const city={...street,acted:true,trial:1}
    const d=new Director(street,false)
    const lens=new PerspectiveCamera(32,1,.02,1000)
    for(const [w,h] of [[390,844],[844,390],[320,568],[768,1024],[960,1000],[1180,830],[1440,900],[1920,1080]]) {
      d.resize(w,h)
      expect(run(d,city,4.2).f.cut).toBe(1)
      expect(d.view).toEqual(panorama(w/h))
      aim(lens,d.view,w,h)
      for(const [,label,at] of pointsFor(city)) {
        const pin=new Vector3(...at).project(lens)
        expect(Math.abs(pin.x),label).toBeLessThan(.94)
        expect(Math.abs(pin.y),label).toBeLessThan(.81)
      }
    }
    d.orbitBy(.02,-.01,1.03)
    const held={...city,hold:d.view}
    const packed=encodeShareState(snapshot(held,d.water))
    const replay=restore(decodeShareState(packed))
    expect(replay.acted).toBe(true)
    expect(pointsFor(replay)).toHaveLength(4)
    held.hold.forEach((v,i)=>expect(replay.hold?.[i]).toBeCloseTo(v,4))
    expect(run(d,street,4.3).f.cut).toBe(0)
    expect(d.view[5]).toBeLessThan(18)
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
