import type { Group } from 'three'
import type { Area } from './footprint'
/** Metres, +x east, +z south, +y up. y=0 is the garden walk. */
export type P = [number, number, number]
export const HEIGHT = 3.1, LEVELS = 24, HOME = 12, B1 = -5.2
export const floorY = (floor: number) => floor === 0 ? B1 : .45 + (floor - 1) * HEIGHT
export const DECK = floorY(HOME), ROOF = floorY(LEVELS + 1)
export const atHome = ([x,y,z]: P, floor = HOME): P => [x,floorY(floor)+y,z]
export const plan = {
  // West home in a two-dwelling floor. [x0,x1,z0,z1]
  flat: [-6,6,-4.5,4.5], balcony: [-1.8,2.4,4.5,5.9],
  kitchen: [-6,-2.6,-4.5,-1.25], entry: [-2.6,2.6,-4.5,-1.25],
  bath: [2.6,6,-4.5,-1.25], study: [-6,-2.15,-1.25,1.05],
  bedroom: [2.6,6,-1.25,4.5], living: [-2.15,2.6,-1.25,4.5],
  smallBedroom: [-6,-2.15,1.05,4.5],
  tower: [-6,18,-10.8,5.9], core: [-6,18,-10.8,-4.5],
  garage: [-50,62,-36,44], site: [-64,76,-78,54],
}
export const centres: Record<string,P> = {
  living:[.1,.65,2.2], kitchen:[-4.32,1,-2.8], bath:[4.32,.72,-2.8],
  bedroom:[4.25,.74,1.6], study:[-4.15,.8,-.1], balcony:[.25,.8,5.15],
  smallBedroom:[-4,.7,2.85], entry:[0,1,-3.4],
}
export const port:Record<string,P> = {
  door:[0,1.1,-4.5], main:[1.58,1.65,-4.37], media:[-1.32,1.15,-4.37],
  phone:[.3,.54,1.94], router:[-1.85,.66,1.84], intercom:[.82,1.46,-4.36],
  tv:[-2.07,1.21,1.95], socket:[-2.075,.33,2.68], ac:[-2,2.42,.9],
  lamp:[.13,2.52,1.7], desk:[-4.65,.86,-1.15],
  sink:[-5.44,.98,-2.57], hob:[-4.17,.91,-3.95],
  heater:[3.46,2.07,-4.22], tub:[5.26,.55,-3.34], plug:[5.46,.13,-3.81],
  shower:[5.76,2.04,-1.87], drain:[5.43,0,-1.91], toilet:[4.14,.37,-3.95],
  basin:[3.05,.94,-2.21], dryer:[2.706,1.18,-1.515], washer:[1.94,.56,5.25],
  hot:[3.4,1.78,-4.23], meter:[2.12,1.13,-4.8], water:[2.18,.45,-5.08],
  stack:[5.69,-.38,-4.24], kitchenStack:[-5.78,-.34,-4.22], vent:[5.53,.08,-4.23],
  wiring:[1.48,1.7,-5.02], fibre:[-1.34,1.36,-5.04], corner:[.24,0,3.66],
}
// Service leads turn up at the faceplates, then pass through the narrow
// gap behind the console. The visible cords and tracer use these same bends.
export const tvLeads:Record<'power'|'data',P[]>={
  power:[[-2.009,.351,2.68],[-2.009,.461,2.68],[-2.087,.498,2.595],[-2.087,.603,2.041],[-2.087,.993,2.041]],
  data:[[-2.01,.33,2.774],[-2.01,.425,2.774],[-2.083,.461,2.593],[-2.083,.555,1.95],[-2.083,.993,1.95]],
}
// Public path lights have their own switched branch at the B1 board.
// The night slider is an illustrative daylight control, not a lux reading.
export const parkLights=(grid:boolean,night:number)=>grid && night>=.55
export const lightPole:P=[-4.226,.023,-15.714]
export const collectionPoint:P=[-28.28,.061,29.68]
export const binKeys=['dryPaper','kitchenWaste','spentLamp','usedTissue']
export const binX=(i:number)=>-2.024+i*1.361
export const hub:Record<string,P> = {
  light:[lightPole[0],4.094,lightPole[2]+.859],
  supplyTank:[-9.51,-4.496,-15.2],pumpHeader:[-13.4,-4.496,-15.39],vessel:[-16.45,-4.46,-15.63],
  water:[-64,-1.65,-17], pump:[-13.4,-4.2,-16], pumpMotor:[-13.146,-3.426,-15.941], sewer:[62,-4.24,-14.2], outfall:[62,-2.2,22],
  grid:[-64,-1.8,-25], transformer:[-25,-3.73,-22], panel:[-20,-3.82,-22], ev:[-13,-4.12,4.8],
  isp:[-64,-1.55,-30], optical:[-9,-3.83,-20], bell:[0,1.45,-10.91],access:[0,1.809,-10.922],
  gate:[-37.51,1.083,43], camera:[-36,3.8,43], pa:[-15,3.9,17],
  sump:[-35,-5.9,9.6], lift:[3.25,B1,-8.94], fire:[-13,-4.1,-24.8], genset:[-21.04,-4.28,-28],
  transfer:[-24.12,-3.84,-30.16],emergencyBus:[-25.12,-3.84,-30.16],cells:[-26.12,-3.84,-30.16],
  safeLight:[-23.28,-2.311,-6.004],sumpPower:[-35.741,-4.623,10.404],
  roofDrain:[15.91,ROOF,-4.11], garden:[9,.02,21], parking:[-13,B1,2.2],
}
export const neighbours: P[] = [[-35,0,-3],[47,0,-1],[-18,0,-54],[28,0,-54]]
export const emergencyUnit=(key:string)=>['transfer','emergencyBus','cells','genset','safeLight','sumpPower'].includes(key)
export const applianceShot=(key:string)=>['light','lamp','tv','ac','washer','dryer','hob','kettle','fridge','hood','sink','toilet','basin','ev','tub','roofVent','louvre','blower'].includes(key)
export const CH = {water:1,power:2,data:4,structure:8,below:16,rain:32,air:64} as const
export type System = keyof typeof CH
export type Place = 'flat'|'core'|'tower'|'site'|'garage'|'drive'|'footing'|'sample'
export type Router = 'living'|'entry'|'study'
export type Appliance = 'lights'|'ac'|'tv'|'hair'|'heater'|'hob'|'kettle'|'washer'|'router'|'fridge'
export type Tap = 'sink'|'shower'|'washer'|'toilet'|'tub'|'basin'
export interface Frame {
  time:number; dt:number; step:string; place:Place; focus:string; selected:string; floor:number; y:number
  mask:number; ghost:boolean; night:number; area?:Area; cut:number; explode:number; corner:number; peel:number
  roof:number; rise:number; liftY:number; doors:number; homeDoor:number; rider:number; drive:number
  camera:P; target:P; distance:number; span?:number; mobile:boolean; paused:boolean
  grid:boolean; emergency:boolean; backup:boolean; battery:number; pump:boolean; fan:boolean; powered:Record<Appliance,boolean>
  evs:number; rain:number; wet:number; street:number; sump:number; pumping:boolean; drainPower:boolean; flood:number; pressure:number
  crestLps?:number; rampLps?:number; pumpLps?:number
  flows:Record<Tap,number>; flushL:number; bathL:number; drainLps:number; clog:number; seal:number
  phone?:string; phoneAt?:P; router:Router; network:boolean; wifi:number; bell:boolean; entryReply:boolean; video:boolean; tvVideo:boolean; ontPowered:boolean;gateSignal:number
  load:number; furniture:number; force:number; person:number; progress:number
}
// The vehicle, stalls and utility rooms can be built independently of the
// surface. Keep the lazy loader in lockstep with the underground cutaway.
export function garageVisible(v:Frame) {
  return v.focus==='lane'||v.place==='garage'||v.place==='drive'||v.camera[1]<-1.5||
    !!(v.mask&CH.below)||v.cut>0||v.rise>0
}
export type Assembly = {root:Group; update:(v:Frame)=>void; dispose?:()=>void}
