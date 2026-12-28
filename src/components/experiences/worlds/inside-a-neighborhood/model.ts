/**
 * Reduced household and site balances. Time here is physical seconds; only the
 * presenter accelerates the demonstration. All design choices are in SOURCE.md.
 */
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { inside, partitions, wallFootprints } from './footprint'
import { floorY, plan, port, type Appliance, type P, type Router, type Tap } from './plan'

export const bound = (v:number,min=0,max=1)=>Math.min(max,Math.max(min,v))
export const smooth = (t:number,a=0,b=1)=>{ const s=bound((t-a)/(b-a));return s*s*(3-2*s) }
export const lerp = (a:number,b:number,t:number)=>a+(b-a)*t
export const watts = {lights:88,ac:1250,tv:120,hair:2000,heater:2600,hob:2200,kettle:2000,washer:500,router:20,fridge:100}
// Steady-state cooling example. Watts of heat flow are not electrical load.
export function cooling(on:boolean) {
  const work=on?watts.ac:0
  const indoor=work*3.2
  return {indoor,work,outdoor:indoor+work}
}
export const appliances = Object.keys(watts) as Appliance[]
export const circuit = {lights:'light',ac:'cool',tv:'general',hair:'bath',heater:'bath',hob:'kitchen',kettle:'kitchen',washer:'laundry',router:'general',fridge:'kitchen'} as const
export const ratings = {light:10, general:16,cool:16,bath:16,kitchen:16,laundry:16,main:40}
export type Circuit = keyof typeof ratings
export const circuits = Object.keys(ratings) as Circuit[]
export const VOLTS = 220, EV_KW = 7
// Compare equal lengths of the same material at fixed resistivity.
// Both knobs are ratios, not installation data or current ratings.
export function wireComparison(area:number,current:number) {
  return {diameter:Math.sqrt(area),resistance:1/area,loss:current*current/area}
}
export const outlets = {sink:6,shower:9,washer:10,toilet:7,tub:15,basin:5}
export const taps = Object.keys(outlets) as Tap[]
export const routerAt:Record<Router,P> = {living:port.router, entry:[-1.33,1.10,-4.11], study:[-5.05,.846,-.653]}
export const phones:Record<string,P> = {living:port.phone,bedroom:[4.6,1,2.4],study:[-4.1,1.05,.12],balcony:[-.4,1,5.4],kitchen:[-3.38,1.1,-2.34]}
export type Wall = 'light'|'brick'|'concrete'
export const partitionLoss = {light:3,brick:8,concrete:18}
export interface Options {
  floor:number; grid:boolean; emergencySet:boolean; zone:boolean; head:number; demand:number; reserve:number
  open:Record<Tap,boolean>; plug:boolean; clog:number; valveClosed:boolean
  alarmSignal:boolean; heatedHead:boolean; areaRatio:number; currentRatio:number
  on:Record<Appliance,boolean>; sockets:boolean; evs:number
  router:Router; phone:string; probe?:P; fillOpenings:boolean; wall:Wall; fiber:boolean; ont:boolean; radio:boolean; local:boolean
  rain:number; drain:number; porous:number; pumps:number; furniture:number
}
export function options():Options {
  return {
    floor:12,grid:true,emergencySet:true,zone:true,head:270,demand:1,reserve:65,
    open:{sink:false,shower:false,washer:false,toilet:false,tub:false,basin:false},plug:true,clog:0,valveClosed:false,alarmSignal:false,heatedHead:false,areaRatio:2,currentRatio:1,
    on:{lights:true,ac:false,tv:true,hair:false,heater:false,hob:false,kettle:false,washer:false,router:true,fridge:false},sockets:true,evs:0,
    router:'living',phone:'living',fillOpenings:false,wall:'brick',fiber:true,ont:true,radio:true,local:true,
    rain:0,drain:1,porous:.64,pumps:2,furniture:0,
  }
}
function zeros(){return {light:0,general:0,cool:0,bath:0,kitchen:0,laundry:0,main:0}}
// Equivalent seconds at the illustrated lighting / controls load.
export const BATTERY_SECONDS=1800, GENERATOR_DELAY=8
export function dynamics(){
  return {
    age:0, blackout:0, restart:100, battery:BATTERY_SECONDS, startup:0, reserve:65, used:0, hot:54,
    bathL:0, pond:0, waste:0, seal:1, trapBase:.514, evaporated:0, flush:0, cistern:6,
    kwh:0, heat:zeros(), trip:zeros(), rain:stormStart(),
  }
}
export type Dynamic = ReturnType<typeof dynamics>

export function supply(o:Options,d:Dynamic) {
  const grid=o.grid && d.restart>=.35
  // The generator serves emergency loads and a separately prioritised sump, not the apartments.
  const backup=!o.grid && o.emergencySet && d.startup>=GENERATOR_DELAY
  const emergency=grid || backup || d.battery>0
  const source:'grid'|'genset'|'cells'=grid?'grid':backup?'genset':'cells'
  return {grid,backup,emergency,source,pump:grid && d.restart>=4,fan:grid && d.restart>=2,
    elevator:grid && d.restart>=6, optical:grid && d.restart>=7,
    drainPower:(grid && d.restart>=1)||backup,charge:grid && d.restart>=9}
}

// A thermostat or local switch can stop a load on a live circuit.
function loadState(o:Options,d:Dynamic,grid:boolean,k:Appliance) {
  if(!grid)return 'grid'
  if(d.trip.main)return 'main'
  if(d.trip[circuit[k]])return 'branch'
  if(circuit[k]==='general'&&!o.sockets)return 'sockets'
  if(!o.on[k])return 'off'
  if(k==='heater'&&d.hot>=60)return 'ready'
  return 'running'
}

export function electricity(o:Options,d:Dynamic) {
  const feed=supply(o,d), wattsBy=zeros(), powered={...o.on}
  const state={} as Record<Appliance,ReturnType<typeof loadState>>
  for(const k of appliances) {
    const c=circuit[k]
    state[k]=loadState(o,d,feed.grid,k)
    powered[k]=state[k]==='running'
    if(powered[k]) { wattsBy[c]+=watts[k]; wattsBy.main+=watts[k] }
  }
  const switchPowered=!!(feed.grid&&!d.trip.main&&!d.trip.general&&o.sockets)
  const ontPowered=o.ont&&switchPowered
  if(switchPowered) {wattsBy.general+=4;wattsBy.main+=4}
  if(ontPowered) {wattsBy.general+=8;wattsBy.main+=8}
  const evKW=feed.charge?o.evs*EV_KW:0
  return {wattsBy,powered,state,evKW,switchPowered,ontPowered,watts:wattsBy.main,amps:wattsBy.main/VOLTS,feed}
}

export type Supply = ReturnType<typeof supply>
export type Electricity = ReturnType<typeof electricity>
export const loadRatio=(e:Electricity,c:Circuit)=>e.wattsBy[c]/(VOLTS*ratings[c])

// A comparative thermal index, not a time-current curve or fuse selection guide.
export function heatStep(d:Dynamic, e:Electricity, dt:number){
  for(const c of circuits){
    if(d.trip[c]) continue
    const ratio=loadRatio(e,c)
    const heating=(ratio*ratio-1)*(c==='main'?.55:1)
    d.heat[c]=bound(d.heat[c]+dt*(heating>0?heating/90:-.003))
    if(d.heat[c]>=1) d.trip[c]=1
  }
}
export const GRAVITY = 9.81
export const zoneOf=(floor:number)=>floor<=5?0:floor<=14?1:2
export const zoneTop=[5,14,24]
export const waterWeight=(litres:number,itemsKg=0)=>(litres+itemsKg)*GRAVITY/1000
export const TOTAL_BATH=180
/** Integral of dV/dt = −1.68(1−c)√(V/180), with seconds and litres. */
export function bathAfter(litres:number,clog:number,seconds:number){
  return Math.max(0,Math.sqrt(litres)-.84*(1-clog)*seconds/Math.sqrt(TOTAL_BATH))**2
}

export function water(o:Options,d:Dynamic,e=electricity(o,d)){
  const zone=o.zone ? zoneOf(o.floor):0
  const boosted=zone>0, lift=floorY(o.floor)+1.6
  const charge=o.reserve>0?bound(d.reserve/o.reserve):0
  // Usable drawdown of a pressure vessel. The tank downstairs cannot lift water by itself.
  const nominal=GRAVITY*(floorY(zoneTop[zone])+18.5)
  const pressureSource=boosted ? e.feed.pump ? nominal : charge>0 ? nominal*(.7+.3*charge):0 : o.head
  const beforeValve=Math.max(0,pressureSource-GRAVITY*lift)
  const regulated=o.valveClosed?0:Math.min(195,beforeValve)
  const enabled={...o.open,washer:o.open.washer && e.powered.washer,toilet:o.open.toilet && d.cistern<6,tub:o.open.tub && d.bathL<TOTAL_BATH}
  let demand=0
  for(const tap of taps) if(enabled[tap]) demand+=outlets[tap]*o.demand
  // Q = K sqrt(p), p = p0 - R Q². K is calibrated at 150 kPa.
  const resistance=.071+.0009*lift
  const pressure=regulated/(1+resistance*demand*demand/150)
  const fraction=Math.sqrt(pressure/150)*o.demand
  const flows={} as Record<Tap,number>
  for(const tap of taps) flows[tap]=enabled[tap]?outlets[tap]*fraction:0
  const total=Object.values(flows).reduce((s,n)=>s+n,0)
  const bathDrain=o.plug?0:1.68*Math.sqrt(d.bathL/TOTAL_BATH)*(1-o.clog)
  const showerCapacity=.56*(1-o.clog)
  return {zone,boosted,lift,pressureSource,beforeValve,pressure,loss:regulated-pressure,flows,total,bathDrain,showerCapacity,
    outletTemp:Math.min(39,d.hot),fromVessel:boosted&&!e.feed.pump&&charge>0}
}

export type Water = ReturnType<typeof water>

function waterStep(o:Options,d:Dynamic,e:Electricity,w:Water,dt:number){
  const f=w.flows
  const limit=w.fromVessel && w.total>0?Math.min(dt/60,d.reserve/w.total):dt/60
  const shower=f.shower*limit
  const bath=Math.min(f.tub*limit,TOTAL_BATH-d.bathL)
  const refill=Math.min(6-d.cistern,f.toilet*limit)
  const through=(f.sink+f.washer+f.basin)*limit
  const used=shower+bath+refill+through
  const out=o.plug?0:Math.max(0,d.bathL-bathAfter(d.bathL,o.clog,dt))
  d.bathL=bound(d.bathL+bath-out,0,TOTAL_BATH)
  const showerOut=Math.min(d.pond+shower,dt*w.showerCapacity)
  d.pond=Math.max(0,d.pond+shower-showerOut)
  d.cistern+=refill
  const bowl=Math.min(d.flush,1.85*dt)
  d.flush-=bowl
  // The surveyed bend stores 0.800 L when full. Its two air paths meet below a 0.514 L residual.
  const baseFill=Math.min(showerOut,Math.max(0,.514-d.trapBase))
  d.trapBase+=baseFill
  const sealFill=Math.min(showerOut-baseFill,.286*(1-d.seal))
  d.seal=bound(d.seal+sealFill/.286)
  d.waste+=out+showerOut-baseFill-sealFill+through+bowl
  d.used+=used
  if(w.fromVessel) d.reserve=Math.max(0,d.reserve-used)
  if(e.feed.pump) d.reserve=Math.min(o.reserve,d.reserve+dt*.85)
  // 60 L mixed store, 18 °C inlet, thermostat cut-off at 60 °C. kJ, kg and seconds.
  const mix=bound((39-18)/Math.max(.1,d.hot-18))
  const draw=(shower+bath+f.sink*limit*.5)*mix
  const heat=e.powered.heater?watts.heater/1000:0
  d.hot=bound(18+(d.hot-18)*Math.exp(-draw/60)+heat*dt/(60*4.186),18,60)
}

export function dryTrap(d:Dynamic) {
  d.evaporated+=d.pond+d.trapBase+.286*d.seal
  d.pond=0
  d.trapBase=0;d.seal=0
}

export function flushToilet(d:Dynamic) {
  if(d.cistern<4 || d.flush>0)return false
  d.flush=d.cistern;d.cistern=0
  return true
}

/** The 140 × 132 m site. Areas in m², mm/h × m² / 3600 gives L/s. */
export const catchment={roof:1836,road:6124,garden:10300,ramp:220}
export { STORM_SECONDS }
export const SUMP_L=3600, PUMP_LPS=10, ROAD_M2=450, LOW_BAY_M2=110, CREST_MM=42
// Storage expands beyond the two shallow depressions. Above 120 mm on the
// road, runoff leaves the modelled perimeter through a surface overflow.
const SHOULDER_M2=5420, FLAT_BAY_M2=3360, SILL_MM=50
const ROAD_LIMIT=ROAD_M2*CREST_MM+SHOULDER_M2*(120-CREST_MM)
const depth=(l:number,area:number,sill:number,wider:number)=>
  Math.min(l/area,sill)+Math.max(0,l-area*sill)/wider
export const streetDepth=(s:Storm)=>depth(s.street,ROAD_M2,CREST_MM,SHOULDER_M2)
export const bayDepth=(s:Storm)=>depth(s.bay,LOW_BAY_M2,SILL_MM,FLAT_BAY_M2)
export const rainRate=(o:Options,s:Storm)=>s.duration<STORM_SECONDS?o.rain:0
export function stormStart() {
  return {street:0,sump:0,bay:0,pumpOn:false,fall:0,soil:0,pipe:0,lifted:0,outer:0,duration:0,first:'' as ''|'street'|'bay'}
}
export type Storm = ReturnType<typeof stormStart>
export function runoff(o:Options,intensity=o.rain) {
  const f=intensity/3600
  const roof=catchment.roof*f*.9, road=catchment.road*f*.88
  const garden=catchment.garden*f*(1-o.porous*.9)
  const ramp=catchment.ramp*f
  const rain=(catchment.roof+catchment.road+catchment.garden+catchment.ramp)*f
  return {roof,road,garden,ramp,rain,retained:rain-roof-road-garden-ramp}
}
export function stormStep(s:Storm,o:Options,power:boolean,dt:number){
  const rainTime=o.rain>0?Math.max(0,Math.min(dt,STORM_SECONDS-s.duration)):0
  const r=runoff(o)
  s.duration+=rainTime
  s.fall+=rainTime*r.rain
  s.soil+=rainTime*r.retained
  s.street+=rainTime*(r.roof+r.road+r.garden)
  const out=Math.min(s.street,dt*335*o.drain)
  s.street-=out; s.pipe+=out
  if(!s.first && s.street>ROAD_M2*2) s.first='street'
  // A raised ramp crest separates the low spot in the road from the driveway.
  const over=Math.min(55*dt,Math.max(0,s.street-ROAD_M2*CREST_MM))
  s.street-=over
  const spill=Math.max(0,s.street-ROAD_LIMIT)
  s.street-=spill; s.outer+=spill
  s.bay+=rainTime*r.ramp+over
  const ditch=Math.min(s.bay,dt*24*o.drain,SUMP_L-s.sump)
  s.sump+=ditch; s.bay-=ditch
  if(s.sump>=SUMP_L*.53) s.pumpOn=true
  if(s.sump<=SUMP_L*.14) s.pumpOn=false
  if(s.pumpOn && power && o.pumps>0) {
    const n=o.pumps>1 && s.sump>SUMP_L*.75 ? 2:1
    const pumped=Math.min(s.sump,dt*PUMP_LPS*n)
    s.sump-=pumped; s.lifted+=pumped
  }
  if(!s.first && s.bay>LOW_BAY_M2*2) s.first='bay'
  return over // Litres transferred from the road to the ramp in this step.
}
export function stormBalance(s:Storm){
  return s.fall-s.soil-s.pipe-s.lifted-s.outer-s.street-s.sump-s.bay
}

// Each wall run has a matching mesh in flat/walls. Use a half-open span
// so two pieces ending at the same cut do not count as two walls.
// The optional comparison fills the internal openings with the chosen material.
type Barrier=[alongX:boolean,start:number,end:number,fixed:number,glazing?:boolean]
const glazed:Barrier=[true,plan.balcony[0],plan.balcony[1],plan.balcony[2],true]
const openPlan:Barrier[]=partitions.map(([,axis,a,b,at])=>[axis==='x',a,b,at])
openPlan.push(glazed)
const filledPlan:Barrier[]=[
  [false,-1.25,4.3,-2.15],[false,-4.4,4.3,2.6],[false,-4.4,-1.25,-2.6],
  [true,-5.8,-2.15,-1.25],[true,-5.8,-2.15,1.05],[true,2.6,5.9,-1.25],glazed,
]
export const probeHeight=1.03
export function probeAt(x:number,z:number):P|undefined {
  if(!Number.isFinite(x)||!Number.isFinite(z))return
  x=Math.round(x*1000)/1000;z=Math.round(z*1000)/1000
  const within=([a,b,c,d]:readonly number[])=>a+.09<=x&&b-.09>=x&&c+.09<=z&&d-.09>=z
  if(!within(inside)&&!within(plan.balcony))return
  if(wallFootprints.some(([a,b,c,d])=>x>a-.08&&x<b+.08&&z>c-.08&&z<d+.08))return
  return [x,probeHeight,z]
}
export function signal(at:P,router:Router,wall:Wall,fillOpenings=false,intersections?:P[]) {
  const [x,y,z]=routerAt[router],dx=at[0]-x,dz=at[2]-z
  const distance=Math.hypot(dx,at[1]-y,dz)
  let crossed=0, glass=0
  for(const [alongX,a,b,c,glazing] of fillOpenings?filledPlan:openPlan){
    const axis=alongX?dz:dx
    if(Math.abs(axis)<1e-8)continue
    const t=(c-(alongX?z:x))/axis
    if(t<=0||t>=1)continue
    const p=alongX?x+t*dx:z+t*dz
    if(p<a||p>=b)continue
    crossed++
    if(glazing)glass++
    if(intersections)intersections.push([x+dx*t,y+(at[1]-y)*t,z+dz*t])
  }
  const penalty=(crossed-glass)*partitionLoss[wall]+5*glass
  const base=16-46.76-22*Math.log10(Math.max(1,distance))
  const dbm=base-penalty
  return {distance,crossed,glass,penalty,base,dbm,quality:bound((dbm+84)/30)}
}
export function network(o:Options,e:Electricity) {
  const rf=signal(o.probe??phones[o.phone]??phones.living,o.router,o.wall,o.fillOpenings)
  const router=e.powered.router
  const ont=e.ontPowered
  const wifi=router && o.radio && rf.dbm>=-81
  const fiber=o.fiber && e.feed.optical
  const lan=o.local && e.feed.emergency
  const reason=!router?'power':!o.radio?'radio':!wifi?'weak':!ont?'ont':!fiber?'fiber':'ok'
  return {rf,router,ont,wifi,fiber,lan,reason,connected:wifi&&ont&&fiber,
    wired:e.switchPowered&&router&&ont&&fiber,intercom:lan&&e.feed.grid}
}
export type Network=ReturnType<typeof network>

export function advance(o:Options,d:Dynamic,seconds:number) {
  // Subdivide even after a large seek, keeping all finite reservoirs non-negative.
  for(let t=0;t<seconds;t+=.25){
    const dt=Math.min(.25,seconds-t)
    d.age+=dt
    // Account for both sides of a changeover even when a tick straddles it.
    // The sump is outside this stored-energy budget.
    const onCells=Math.min(dt,o.grid?Math.max(0,.35-d.restart):
      o.emergencySet?Math.max(0,GENERATOR_DELAY-d.startup):dt)
    d.battery=Math.min(BATTERY_SECONDS,Math.max(0,d.battery-onCells)+(dt-onCells)/8)
    if(o.grid){d.restart+=dt;d.blackout=0;d.startup=0}
    else {
      d.blackout+=dt;d.restart=0
      d.startup=o.emergencySet?Math.min(GENERATOR_DELAY,d.startup+dt):0
    }
    const e=electricity(o,d)
    d.kwh+=e.watts*dt/3.6e6
    heatStep(d,e,dt)
    waterStep(o,d,e,water(o,d,e),dt)
    if(o.rain>0 || d.rain.fall>0) stormStep(d.rain,o,e.feed.drainPower,dt)
  }
}
