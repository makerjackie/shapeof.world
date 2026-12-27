import { keyOf, mix, sample, type Connection, type Layout } from './links'
import { bound, smooth } from './model'
import type { Appliance, P, Place } from './plan'

export const names = ['water','hot','waste','sink','bath','washbasin','laundry','flush','pumpFeed','homeCable','pathLight','electric','lightsFeed','coolFeed','heatFeed','dryerFeed','hobFeed','kettleFeed','fridgeFeed','washerFeed','routerFeed','charger','standby','dewatering','packet','wired','call','answer','gate','broadcast','roof','road','garden','ramp','exhaust','cooling','fire','report','vent'] as const
export type Track=typeof names[number]
export const destinations={
  electric:'tv',lightsFeed:'lights',coolFeed:'ac',heatFeed:'heater',dryerFeed:'hair',hobFeed:'hob',
  kettleFeed:'kettle',fridgeFeed:'fridge',washerFeed:'washer',routerFeed:'router',
} as const satisfies Partial<Record<Track,Appliance>>
export const feeds=Object.keys(destinations) as (keyof typeof destinations)[]
export const loadFor=(k:Track|undefined):Appliance|undefined=>
  k&&Object.hasOwn(destinations,k)?destinations[k as keyof typeof destinations]:undefined

// Every still shot is time spent at a real node. The tracer remains on
// the port while a close-up is visible, including while dragging backwards.
type Dwell={focus:string;place:Place;duration:number}
const hold=(focus:string,place:Place,duration:number):Dwell=>({focus,place,duration})
function checkpoint(node:string,track:Track,edge:'start'|'end'|'middle',reply=false):Dwell|undefined{
  switch(node) {
    case 'phone':return hold(node,'flat',edge==='start'?.028:.058)
    case 'router':return reply?undefined:hold(node,'flat',.064)
    case 'ont':return reply?undefined:hold(node,'flat',.061)
    case 'media':return reply?hold(node,'flat',.053):undefined
    case 'switch':return reply?undefined:hold(node,'flat',.051)
    case 'livingPort':return reply?hold(node,'flat',.056):undefined
    case 'main':return hold(node,'flat',.061)
    case 'socket':return hold(node,'flat',.071)
    case 'heater':return hold(node,'flat',.068)
    case 'vessel':return hold('pump','garage',.075)
    case 'bell':return hold(node,'site',.05)
    case 'access':return hold(node,'site',.187)
    case 'intercom':return hold(node,'flat',.104)
    case 'camera':return hold(node,'site',.121)
    case 'gate':return hold(node,'site',.165)
    case 'pa':return hold(node,'site',.138)
    case 'security':return hold(node,'garage',edge==='start'?.126:.135)
    case 'alarm':return hold(node,'flat',.11)
    case 'alarmPanel':return hold(node,'site',.127)
    case 'sprinkler':return hold(node,'garage',.135)
    case 'cells':case 'genset':return hold(node,'garage',.14)
    case 'transfer':return hold(node,'garage',.082)
    case 'emergencyBus':return hold(node,'garage',.094)
    case 'safeLight':case 'sumpPower':return hold(node,'garage',.19)
    case 'washer':case 'fridge':case 'dryer':case 'kettle':case 'hob':case 'ac':
      return hold(node,'flat',edge==='end'?.112:.106)
    case 'sink':case 'hood':return hold(node,'flat',.09)
    case 'blower':return hold(node,'garage',.199)
    case 'louvre':return hold(node,'site',.18)
    case 'lamp':return hold(node,'flat',.094)
    case 'tv':return hold(node,'flat',edge==='start'?.041:.065)
    case 'grid':return hold(node,'site',.079)
    case 'transformer':return hold(node,'garage',.086)
    case 'isp':return hold(node,'site',.078)
    case 'pump':return hold(node,'garage',.061)
    case 'pumpMotor':return hold(node,'garage',edge==='start'?.087:.19)
    case 'light':return hold(node,'site',.195)
    case 'panel':return track==='homeCable'||track==='pumpFeed'||track==='pathLight'?hold(node,'garage',.088):undefined
    case 'basin':case 'toilet':return hold(node,'flat',.117)
    case 'inlet':return hold(node,'site',.052)
    case 'outfall':return hold(node,'site',.096)
    case 'sewer':return hold(node,'site',.072)
    case 'meter':return hold(node,'flat',.051)
    case 'trap':return hold(node,'flat',.057)
    case 'tub':return hold(node,'flat',track==='waste'?.069:.082)
    case 'outdoor':return hold(node,'flat',.316)
    case 'roofVent':return hold(node,'tower',.159)
    case 'ev':return hold(node,'garage',.115)
  }
}
export type Leg={line:Connection;reverse:boolean;node:string;to:string;start:number;end:number;returning:boolean;
  depart:number;arrive:number;before?:Dwell;after?:Dwell}
export type Ride={name:Track;legs:Leg[];ids:string[];seconds:number}
// These are presentation times. Hydraulic and electrical quantities advance
// on the simulation clock even if the number of visible stops changes.
const duration:Partial<Record<Track,number>>={
  packet:27,gate:13,broadcast:11,call:10,waste:18,water:34,hot:34,
}
type Inputs={vessel:boolean;hotOnly:boolean;source?:'grid'|'genset'|'cells'}
export function buildRide(name:Track, map:Layout, water:Inputs={vessel:false,hotOnly:false}):Ride {
  const source=(!map.zone?'inlet waterMain':water.vessel?'vessel pumpHeader':'inlet waterMain supplyTank pump pumpHeader')+' waterBase water meter valve coldTee'
  const tap=' mixer shower drain trap branch stack stackFoot cleanout sewer'
  const electric='grid transformer panel'
  const switched=water.source==='genset'?'genset transfer':water.source==='cells'?'transfer':electric+' transfer'
  const shared=' bus wiring meterPower main '
  const home=electric+shared
  const toTV='outletJunction outletRun socket tv'
  const request='router ont media fibre fiberBase optical isp optical fiberBase fibre media ont router'
  const specs:Record<Track,string>={
    water:source+(water.hotOnly?' heater hotTee':'')+tap,hot:source+' heater hotTee'+tap,waste:'tub plug branch stack stackFoot cleanout sewer',
    sink:source+' sink kitchenStack kitchenFoot cleanout sewer',bath:source+' mixer bathTap tub',
    washbasin:source+' basin branch stack stackFoot cleanout sewer',
    laundry:source+' washer balconyStack balconyFoot cleanout sewer',
    flush:'toilet branch stack stackFoot cleanout sewer',
    pumpFeed:electric+' pumpMotor',pathLight:electric+' light',
    // The first leg is a camera looking upstream, never power exported from a motor.
    homeCable:'pumpMotor panel'+shared+toTV,electric:home+toTV,
    lightsFeed:home+'split lamp',coolFeed:home+'acRun ac',heatFeed:home+'split heater',
    dryerFeed:home+'split dryer',hobFeed:home+'split hob',kettleFeed:home+'split kettle',
    fridgeFeed:home+'split fridge',washerFeed:home+'split washer',routerFeed:home+'outletJunction router',
    standby:(water.source==='cells'?'cells':switched)+' emergencyBus safeLight',
    dewatering:switched+' sumpPower',
    charger:electric+' ev',packet:'phone '+request+' phone',
    wired:'tv livingPort dataRun patch switch '+request+' switch patch dataRun livingPort tv',
    call:'bell security comms entryBus intercom',answer:'intercom entryBus comms security access',
    gate:'camera security gate',broadcast:'security pa',
    roof:'roofDrain roofFoot stormMain outfall',road:'road gully stormMain outfall',
    garden:'garden grate rainGarden stormMain outfall',ramp:'ramp trench sump pumpOutlet break stormMain outfall',
    exhaust:'hob hood flue roofVent',cooling:'ac outdoor',fire:'fire sprinkler',report:'alarm alarmBus alarmPanel',vent:'fan blower louvre',
  }
  const ids=specs[name].split(' ')
  const legs:Leg[]=[]
  let time=0
  for(let i=1;i<ids.length;i++){
    const a=ids[i-1],b=ids[i]
    const forward=map.byId[keyOf(a,b)]
    const line=forward??map.byId[keyOf(b,a)]
    if(!line) throw new Error('Missing connection '+a+' → '+b)
    const seconds=.7+.78*Math.log(1+line.length*1.35)
    const returning=(name==='packet'||name==='wired') && i>ids.indexOf('isp')
    const before=checkpoint(a,name,i===1?'start':'middle',returning)
    const after=i===ids.length-1?checkpoint(b,name,'end'):undefined
    legs.push({line,reverse:!forward,node:a,to:b,start:time,end:time+seconds,returning,before,after,depart:0,arrive:0})
    time+=seconds
  }
  const holds=legs.reduce((d,l)=>d+(l.before?.duration??0)+(l.after?.duration??0),0)
  let cursor=0
  for(const leg of legs){
    const run=(leg.end-leg.start)*(1-holds)/time
    leg.start=cursor
    leg.depart=cursor+(leg.before?.duration??0)
    leg.arrive=leg.depart+run
    cursor=leg.end=leg.arrive+(leg.after?.duration??0)
  }
  legs[legs.length-1].end=1
  return {name,legs,ids,seconds:duration[name]??bound(legs.length*2.5,13,34)}
}
export type Riding=ReturnType<typeof travel>
export function travel(ride:Ride, progress:number){
  const t=bound(progress)
  const index=ride.legs.findIndex(l=>t<l.end)
  const i=index<0?ride.legs.length-1:index, leg=ride.legs[i]
  const f=bound((t-leg.depart)/(leg.arrive-leg.depart))
  const stop=t<leg.depart?leg.before:t>=leg.arrive?leg.after:undefined
  const part=leg.reverse?1-f:f
  const point=sample(leg.line,part)
  const place:Place=stop?stop.place:leg.line.reach==='room'?'flat':leg.line.reach==='shaft'||leg.line.reach==='roof'?'tower':
    leg.line.reach==='street'&&(point[1]>=-1.5||point[0]<-51||point[0]>60)?'site':'garage'
  const active=f>.69?leg.to:leg.node
  // Pan towards the next node with a slower speed at elbows. The bright tracer stays on its pipe.
  let aim:P=point
  if(f>.84 && i<ride.legs.length-1) aim=mix(point,sample(leg.line,leg.reverse?0:1),smooth(f,.84,1)*.54)
  // Short links inside the same cabinet stay in the cabinet's coordinate system.
  const cabinet=leg.line.from==='media'&&leg.line.to==='ont'
  const focus=stop?.focus??(cabinet?leg.returning?'media':'ont':'follow')
  return {index:i,leg,part,point,aim,active,place,focus,progress:t}
}

/** Use ordered occurrences instead of a node lookup. The same router is
 * visited twice during an internet round trip. */
export function stopIndex(r:Riding){
  return r.index+Number(r.active===r.leg.to)
}
export function stopTime(ride:Ride,i:number) {
  const l=ride.legs[i]
  return l?(l.start+l.depart)/2:1
}

/** A changed supply can alter the upstream itinerary while the same parcel
 * is already downstream. Hold its fractional distance along shared links. */
export function reviseTime(previous:Ride,next:Ride,t:number) {
  if(t<=0||t>=1)return bound(t)
  const {leg}=travel(previous,t)
  const segment=next.legs.find(l=>l.node===leg.node&&l.to===leg.to&&l.returning===leg.returning)
  if(!segment)return next.legs.find(l=>l.node===leg.node)?.start??0
  if(leg.start===segment.start&&leg.depart===segment.depart&&leg.arrive===segment.arrive&&leg.end===segment.end)return t
  const map=(lo:number,hi:number,toLo:number,toHi:number)=>toLo+(toHi-toLo)*bound((t-lo)/Math.max(1e-12,hi-lo))
  if(t<leg.depart)return map(leg.start,leg.depart,segment.start,segment.depart)
  if(t>=leg.arrive)return map(leg.arrive,leg.end,segment.arrive,segment.end)
  return map(leg.depart,leg.arrive,segment.depart,segment.arrive)
}

export function neighbours(map:Layout,node:string){
  return map.lines.filter(l=>l.from===node||l.to===node).map(line=>({
    node:line.from===node?line.to:line.from,up:line.to===node,line,
  }))
}
