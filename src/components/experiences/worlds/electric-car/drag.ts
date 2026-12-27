import type { Point } from './fabrication'
import { commands, LAYER_LIFT, ONE_TURN, type Part, type Visit } from './tour'
import { stepCar } from './model'

export type Linkage='lift'|'pack'|'inverter'|'rotor'|'rail'|'plug'|'gear'|'case'
type XY = {x:number;y:number}
export type Pull = { kind:Linkage; from:Point; to:Point; value:number }

/** The same gesture has to work after orbiting the car. Each axis is authored
 * as two vehicle-space endpoints and projected through the current lens. */
export function motion(s:Visit,part:Part|null,touchedGun=false):Pull|null {
  if(s.detail)return null
  const open=s.open
  if(s.id==='layers'&&part==='shell')return {kind:'lift',from:[0,.69,.67],to:[0,.69+LAYER_LIFT.body,.67],value:open}
  if(s.id==='pack'&&part==='pack')return {kind:'pack',from:[0,.31,0],to:[0,.87,-1.19],value:open}
  if(s.id==='inverter'&&part==='inverter')return {kind:'inverter',from:[1.3225,.525,.05],to:[1.3225,.679,-.229],value:open}
  if(s.id==='rotor'&&part==='motor')return {kind:'rotor',from:[1.725,.32,.15],to:[1.725,.32,.485],value:open}
  if(s.id==='rear'&&part==='rear')return {kind:'rail',from:[-.142,.85,.387],to:[.068,.85,.387],value:(s.slide+.105)/.21}
  if(s.id==='cargo'&&part==='cargo')return {kind:'case',from:[2.198,.606,0],to:[1.557,.802,0],value:s.loading/3}
  if(s.id==='plug'&&touchedGun)return {kind:'plug',from:[2.67,1.269,1.852],to:[1.82,.85,.945],value:s.lead}
  return null
}

/** Select the mechanism only when the gesture follows its travel. A swipe
 * across the rail, a second finger or an end-on view remains an orbit/zoom. */
export function projectedPull(pull:Pull,project:(p:Point)=>XY,first:XY) {
  const a=project(pull.from),b=project(pull.to),dx=b.x-a.x,dy=b.y-a.y
  const length=Math.hypot(dx,dy)
  if(length<9)return null
  const scalar=({x,y}:XY)=>(x*dx+y*dy)/length
  const along=scalar(first)
  if(pull.kind!=='plug') {
    if(Math.abs(along)<Math.hypot(first.x,first.y)*.68)return null
    if(pull.value>=.996&&along>0||pull.value<=.004&&along<0)return null
  }
  if(pull.kind==='case') {
    // Load one case per push. Pull towards the sill to remove one.
    const span=Math.max(length,67)
    return (delta:XY)=>Math.max(0,Math.min(1,pull.value+Math.max(-1,Math.min(1,scalar(delta)/span))/3))
  }
  const size=pull.kind==='plug'?length:Math.max(length,64)
  return (delta:XY)=>Math.max(0,Math.min(1,pull.value+scalar(delta)/size))
}

export function pullPart(s:Visit,kind:Linkage,value:number) {
  if(kind==='plug'){
    s.lead=value
    s.plugged=false
    stepCar(s.car,commands(s),0)
  } else if(kind==='case'){
    s.loading=Math.max(0,Math.min(3,value*3))
    stepCar(s.car,commands(s),0)
  } else if(kind==='gear'){
    s.angle=ONE_TURN*value
    s.paused=true
  } else if(kind==='rail'){
    s.slide=(Math.round(value*42)-21)*.005
    s.tried=true
  } else {
    s.open=value
    if(kind==='rotor')s.tried=true
  }
}


/** Cancel returns the entire latch to its prior position, including the
 * paused electrical state. Only a completed insertion can close the circuit. */
export function releasePlug(s:Visit,restore?:Pick<Visit,'lead'|'plugged'|'paused'>) {
  if(restore) {
    s.lead=restore.lead
    s.plugged=restore.plugged
    s.paused=restore.paused
  } else {
    s.plugged=s.lead>=.66
    if(s.plugged)s.tried=true
    s.paused=false
  }
  stepCar(s.car,commands(s),0)
}

/** Only a case that crosses the middle of its path will settle in the
 * trunk. A second touch cancels the movement and restores the prior load. */
export function releaseCase(s:Visit,restore?:Pick<Visit,'loading'|'bags'|'paused'>) {
  if(restore) {
    s.loading=restore.loading
    s.bags=restore.bags
    s.paused=restore.paused
  } else {
    const count=Math.round(s.loading)
    if(count!==s.bags)s.tried=true
    s.bags=count
    s.paused=false
  }
  stepCar(s.car,commands(s),0)
}

/** Invert the apparent ellipse of the ring gear at the current view.
 * Unwrap successive angles, so crossing the ±π seam never jumps a turn. */
export function spinGear(s:Visit,project:(p:Point)=>XY,at:XY,first:XY) {
  if(s.id!=='gears'||!s.detail)return null
  const o=project([1.45,.36,-.271]),u=project([1.56,.36,-.271]),v=project([1.45,.47,-.271])
  const a=u.x-o.x,b=v.x-o.x,c=u.y-o.y,d=v.y-o.y,det=a*d-b*c
  if(Math.abs(det)<120)return null
  function local(dx:number,dy:number) {
    const x=at.x-o.x+dx,y=at.y-o.y+dy
    return {x:(d*x-b*y)/det,y:(a*y-c*x)/det}
  }
  const origin=local(0,0),r=Math.hypot(origin.x,origin.y)
  if(r<.39||r>1.21)return null
  const p=local(first.x,first.y)
  const tangent=Math.abs(origin.x*p.y-origin.y*p.x)/r
  if(tangent<.54*Math.hypot(p.x-origin.x,p.y-origin.y))return null
  let last=Math.atan2(origin.y,origin.x),angle=s.angle
  return (delta:XY)=>{
    const pos=local(delta.x,delta.y)
    if(Math.hypot(pos.x,pos.y)<.19)return angle/ONE_TURN
    const now=Math.atan2(pos.y,pos.x)
    const diff=Math.atan2(Math.sin(now-last),Math.cos(now-last))
    last=now
    angle=Math.min(ONE_TURN,Math.max(0,angle+diff))
    return angle/ONE_TURN
  }
}
