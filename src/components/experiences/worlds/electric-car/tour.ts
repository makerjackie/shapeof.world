import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { advanceHill, type Trial } from './hill'
import { CAR, createCar, stepCar, type CarState, type DriveInput } from './model'

export const ROUTE = [
  ['car', 'strip', '拆开一辆新能源汽车'],
  ['layers', 'strip', '掀开车身'],
  ['frame', 'strip', '一块会跑的底盘'],
  ['pack', 'strip', '脚下的 108 颗电芯'],
  ['inverter', 'drive', '把电变成三股浪'],
  ['motor', 'drive', '磁铁追着磁场跑'],
  ['rotor', 'drive', '抽出转子'],
  ['gears', 'drive', '九圈换一圈'],
  ['launch', 'road', '踩下电门'],
  ['grade', 'road', '同样快，爬坡呢？'],
  ['lift', 'road', '松开电门'],
  ['brake', 'road', '刹车能收回多少电？'],
  ['heat', 'energy', '热量去了哪里？'],
  ['plug', 'energy', '最后两成，慢一点'],
  ['front', 'space', '坐进驾驶席'],
  ['rear', 'space', '后排还剩多少空间？'],
  ['cargo', 'space', '放进行李'],
  ['whole', 'space', '同一台电机，也能发电'],
] as const

export type Stop = typeof ROUTE[number][0]
export type Chapter = typeof ROUTE[number][1]

// Keep every old stop addressable. A side visit appears only while it is
// selected, so Back and Next lead to the adjacent main stops even on reload.
export const MAIN = ['car','layers','frame','pack','inverter','motor','rotor','gears','launch','descent','compare','whole'] as const
type Scene = Stop | 'descent' | 'compare'
export const EXTRAS = ROUTE.filter(([id]) => !MAIN.some(step => step === id))
export function itinerary(now: Scene): readonly Scene[] {
  if (MAIN.some(step => step === now)) return MAIN
  const after = ['front','rear','cargo'].includes(now) ? 'layers'
    : ['grade','lift','brake'].includes(now) ? 'launch' : 'compare'
  return MAIN.flatMap<Scene>(step => step === after ? [step, now] : [step])
}

export function visitStop(id: Stop, previous?: Visit, reduced = false) {
  const s = start(id, previous)
  // The mechanism is already in motion on arrival. No second press to see it.
  if (id === 'rotor' || id === 'gears' || id === 'launch') experiment(s)
  if (reduced) {
    s.paused = true
    if (id === 'gears') s.angle = ONE_TURN
  }
  return s
}
export const INSPIRATION = ['shell','cabin','rear','cargo','wheel','platform','pack','inverter','motor','gear','cooling','charge','front'] as const
export type Part = typeof INSPIRATION[number]
export const isMotor = (id:Stop) => ['inverter','motor','rotor','gears'].includes(id)
export const onRoad = (id:Stop) => ['launch','grade','lift','brake'].includes(id)
export const within = (id:Stop) => id==='rear'||id==='front'
export const hasShow = (id:Stop) => ['pack','inverter','motor','rotor','gears','launch','grade','lift','brake','plug','rear','cargo'].includes(id)
export const RATE = {slow:120,heat:30,plug:120}
export const ONE_TURN=2*Math.PI
export const DEMO_SECONDS=7.2
export const BAG_KG=18
export const LAYER_LIFT={body:2.37,cabin:.678} as const
export const loadedBags=(s:Visit)=>s.id==='cargo'?Math.floor(s.loading):s.bags

export type Bearing = { yaw:number; pitch:number; zoom:number; manual:boolean }
export const bearing = ():Bearing=>({yaw:0,pitch:0,zoom:1,manual:false})
export type Visit = {
  id:Stop; tried:boolean; paused:boolean; pins:boolean
  downhill?:boolean; hill?:Trial
  car:CarState; view:Bearing
  open:number; skin:number; detail:boolean
  pedal:number; grade:number; cruise:number; full:boolean; trial:boolean; generator:boolean
  plugged:boolean; limit:number; slide:number; bags:number
  /** Values that ease over time but never decide the next step. */
  lead:number; loading:number; travel:number; angle:number; lensTime:number
}

export function start(id:Stop,previous?:Visit):Visit {
  const fast=onRoad(id)
  const speedKmh = id==='brake'?100:id==='lift'?80:id==='launch'?20:id==='grade'?60:
    id==='heat'?90:id==='rotor'?0:isMotor(id)?24:id==='frame'?16:id==='front'||id==='rear'?52:
      id==='car'||id==='whole'?58:0
  const car = createCar({speedKmh,soc:id==='plug' ? .68 : .62, motorC:id==='heat'?49:32})
  const bags=previous?.bags??0
  const s:Visit = {
    id,car,view:bearing(),lensTime:0,tried:false,paused:false,pins:id==='frame',
    open:id==='rotor'||id==='car'?0:1,skin:fast?1:0,detail:false,
    pedal:0,grade:id==='heat'?8:0,cruise:speedKmh,full:false,generator:false,trial:id==='brake',plugged:false,
    limit:.95,slide:previous?.slide??0,bags,lead:0,loading:bags,travel:previous?.travel??0,angle:previous?.angle??0,
  }
  // Every step is an independent reproducible experiment, including direct links.
  if (id==='cargo') {s.bags=0;s.loading=0}
  if (id==='rear') s.slide=0
  stepCar(car,commands(s),0)
  return s
}

export function commands(s:Visit):DriveInput {
  const input:DriveInput={loadKg:loadedBags(s)*BAG_KG+75,grade:s.grade}
  // Keep the close-up under a steady motoring load, so rotor and winding
  // frequencies stay locked and the three phase amplitudes are legible.
  if(s.id==='gears'&&s.detail)return {...input,cruiseKmh:0}
  if(isMotor(s.id)&&s.id!=='rotor') input.grade=s.generator?-6:4
  if(s.id==='plug') {
    input.charging = s.plugged && s.lead>=1 && !chargeComplete(s)
  } else if(s.cruise>=0) input.cruiseKmh=s.cruise
  else {
    input.throttle=Math.max(0,s.pedal)
    input.brake=Math.max(0,-s.pedal)
    input.regen=1
  }
  return input
}

export const matchedCruise=(s:Visit)=>s.cruise===60 && Math.abs(s.car.speedKmh-60)<=.05
export const chargeComplete=(s:Visit)=>s.car.soc>=s.limit-1e-10

export function experiment(s:Visit) {
  const id=s.id
  if(id==='pack'||id==='motor') {
    s.detail=!s.detail
    s.lensTime=0
    s.view=bearing()
    s.open=1
  }
  if(id==='inverter') { s.generator=!s.generator; s.open=1 }
  if(id==='rotor') s.open=s.open>.5?0:1
  if(id==='gears') {
    s.detail=!s.detail
    s.open=1
    s.angle=0
    s.cruise=s.detail?0:24
    s.car=createCar({speedKmh:s.cruise})
  }
  if(id==='launch') {
    if(s.car.speedKmh>130 || s.car.soc<.01) s.car=createCar({speedKmh:20})
    s.cruise=-1;s.pedal=.68
  }
  if(id==='grade') {s.grade=s.grade>0?0:8;s.cruise=60;s.pedal=0}
  if(id==='lift'||id==='brake') {
    if(s.tried || s.full || s.car.speedKmh<1) {
      s.car=createCar({speedKmh:id==='brake'?100:80,soc:s.full?1:.62})
    }
    // Neutral is a real request for lift-off braking. Preserve it just as
    // we preserve the driver's choice of foot-brake effort on a repeat run.
    s.pedal=id==='brake'?(s.cruise<0&&s.pedal<=0?s.pedal:-.66):0
    s.cruise=-1
    s.trial=id==='brake'
  }
  if(id==='plug') {
    if(chargeComplete(s)) {
      s.car=createCar({soc:Math.min(.68,s.limit-.08)})
      s.plugged=true
    } else s.plugged=!s.plugged
  }
  if(id==='rear') s.slide=s.slide>=.08?-.105:.105
  if(id==='cargo') s.bags=s.bags===3?0:3
  s.tried=true;s.paused=false
  stepCar(s.car,commands(s),0)
}

export function pedal(s:Visit,amount:number) {
  s.cruise=-1
  s.pedal=Math.min(1,Math.max(-1,amount))
  // The initial kinetic energy is a meaningful reference only until the
  // driver injects more work through the accelerator.
  if(s.pedal>0)s.trial=false
  s.paused=false;s.tried=true
  stepCar(s.car,commands(s),0)
}

/** Do not let a charging interval inject energy beyond a user-selected limit.
 * The point of crossing is found in time so heat and the energy counters agree. */
function charge(s:Visit,input:DriveInput,seconds:number) {
  const c=s.car
  if(!input.charging) {stepCar(c,input,seconds);return}
  const before={...c}
  stepCar(c,input,seconds)
  if(c.soc<s.limit-1e-10) return
  let lo=0,hi=seconds
  for(let i=0;i<25;i++) {
    const t=(lo+hi)*.5
    if(stepCar(Object.assign(c,before),input,t).soc<s.limit) lo=t
    else hi=t
  }
  stepCar(Object.assign(c,before),input,hi)
  stepCar(c,{...input,charging:false},seconds-hi)
}

export function advance(s:Visit,seconds:number,gripping=false) {
  if(s.paused) return
  if(s.hill) return advanceHill(s, seconds)
  const dt=Math.max(0,Math.min(.125,seconds))
  if(s.id==='gears'&&s.detail) {
    // A kinematic turn counter on a disconnected bench. One common angle
    // drives all shafts. No electrical energy can appear from hand turning.
    s.angle=Math.min(ONE_TURN,s.angle+dt*ONE_TURN/DEMO_SECONDS)
    if(s.angle>=ONE_TURN-1e-9){s.angle=ONE_TURN;s.paused=true}
    return
  }
  const toward=(a:number,b:number,step:number) => a<b?Math.min(b,a+step):Math.max(b,a-step)
  const docking=(1-s.lead)/1.1
  if(!gripping) s.lead=toward(s.lead,Number(s.plugged),dt*1.1)
  if(!gripping) s.loading=toward(s.loading,s.bags,dt*1.16)
  const c=s.car
  const d=c.distance
  const input=commands(s)
  if(s.id==='plug') {
    const wait=input.charging?Math.min(dt,docking):0
    if(wait) stepCar(c,{...input,charging:false},wait*RATE.plug)
    charge(s,input,(dt-wait)*RATE.plug)
  }
  else stepCar(c,input,dt*(isMotor(s.id)?1/RATE.slow:s.id==='heat'?RATE.heat:1))
  const travelled=(c.distance-d)/(s.id==='heat'?RATE.heat:1)
  s.travel+=travelled
  s.angle+=travelled/CAR.radius
}

export function publish(s:Visit):ShareState {
  const c=s.car, a=s.view
  const state:ShareState={step:s.id,done:s.tried,hold:s.paused,pins:s.pins,speed:c.speedKmh,soc:c.soc,
    open:s.open,slide:s.slide,bags:s.bags,hot:c.motorC,pack:c.packC,brake:c.brakeC,pump:c.cooling}
  if(onRoad(s.id)) delete state.open
  if(s.id==='brake') Object.assign(state,{disc:c.frictionWh,trial:s.trial})
  if(s.id==='inverter'||s.id==='motor') state.gen=s.generator
  if(s.id==='front') state.lock=s.cruise
  if(s.id==='pack'||s.id==='motor'||s.id==='brake'||s.id==='gears') state.detail=s.detail
  if(s.id==='plug') state.layer=s.skin
  if(onRoad(s.id)) Object.assign(state,{layer:s.skin,pedal:s.pedal,lock:s.cruise,full:s.full})
  if(s.id==='heat'||s.id==='grade') state.hill=s.grade
  if(s.id==='plug') Object.assign(state,{plug:s.plugged,lead:s.lead,limit:s.limit,seconds:c.chargeSeconds})
  if(s.id==='cargo') state.load=s.loading
  if(a.manual) Object.assign(state,{yaw:a.yaw,pitch:a.pitch,zoom:a.zoom})
  if(!a.manual&&s.paused&&(s.id==='car'||s.id==='whole'||s.id==='motor'&&s.detail)) state.lens=s.lensTime
  state.wh=s.id==='plug'?c.chargedWh:c.recoveredWh
  state.turn=s.id==='gears'&&s.detail?s.angle:s.angle%ONE_TURN
  return state
}

export function restore(args:Record<string,string>,pauseByDefault=false) {
  const id=readOption(args,'step',ROUTE.map(r=>r[0]),'car')
  const s=start(id)
  const num=(key:string,def:number,min:number,max:number)=>readNumber(args,key,def,{min,max})
  s.tried=readBoolean(args,'done',false)
  s.paused=readBoolean(args,'hold',pauseByDefault)
  s.pins=readBoolean(args,'pins',s.pins)
  s.open=num('open',s.open,0,1)
  if(onRoad(id)||id==='plug') s.skin=Math.round(num('layer',s.skin,0,2))
  if(id==='pack'||id==='motor'||id==='brake'||id==='gears') s.detail=readBoolean(args,'detail',false)
  if(s.detail&&id!=='brake') s.open=1
  if(s.detail&&id==='brake'&&s.skin===0)s.skin=1
  s.slide=num('slide',0,-.105,.105)
  s.bags=Math.round(num('bags',0,0,3));s.loading=id==='cargo'?num('load',s.bags,0,3):s.bags
  if(onRoad(id)) {
    s.pedal=num('pedal',0,-1,1)
    s.trial=id==='brake'&&s.pedal<=0&&readBoolean(args,'trial',true)
    if(id==='grade')s.grade=num('hill',0,0,15)
    s.cruise=num('lock',s.cruise,-1,CAR.maxKmh)
    s.full=readBoolean(args,'full',false)
  }
  if(id==='inverter'||id==='motor') s.generator=readBoolean(args,'gen',false)
  if(id==='front') s.cruise=num('lock',52,0,110)
  if(id==='heat') s.grade=num('hill',8,0,15)
  if(id==='plug') {
    s.plugged=readBoolean(args,'plug',false)
    s.limit=num('limit',.95,.7,1)
    s.lead=num('lead',Number(s.plugged),0,1)
  }
  s.car=createCar({speedKmh:['pack','plug','rotor','cargo','layers'].includes(id)?0:num('speed',s.car.speedKmh,0,CAR.maxKmh),
    soc:num('soc',s.car.soc,0,1),motorC:num('hot',s.car.motorC,0,130),packC:num('pack',26,-30,60)})
  s.car.cooling=num('pump',0,0,1)
  s.car.brakeC=num('brake',23,10,550)
  if(id==='plug') {
    s.car.chargedWh=num('wh',0,0,80000)
    s.car.chargeSeconds=num('seconds',0,0,86400)
  }
  else s.car.recoveredWh=num('wh',0,0,80000)
  if(id==='brake') s.car.frictionWh=num('disc',0,0,80000)
  s.lensTime=num('lens',0,0,1e7)
  s.angle=num('turn',0,0,ONE_TURN)
  if(id==='gears'&&s.detail) {
    s.cruise=0
    s.car.speed=s.car.speedKmh=0
    if(s.angle>ONE_TURN-.00001)s.angle=ONE_TURN
  }
  // Only a finite, explicit yaw means someone took over the camera.
  const yaw=num('yaw',Number.NaN,-Math.PI,Math.PI)
  if(Number.isFinite(yaw)) s.view={manual:true,yaw,pitch:num('pitch',0,-1.4,1.54),zoom:num('zoom',1,.26,2.65)}
  stepCar(s.car,commands(s),0)
  return s
}
