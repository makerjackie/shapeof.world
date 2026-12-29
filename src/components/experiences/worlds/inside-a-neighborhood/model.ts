/**
 * The water balance of the site during the storm. Time is physical seconds, and only the
 * presenter speeds it up. Assumptions are in SOURCE.md.
 */
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { port, type P, type Router } from './plan'

export const bound = (v:number,min=0,max=1)=>Math.min(max,Math.max(min,v))
export const smooth = (t:number,a=0,b=1)=>{ const s=bound((t-a)/(b-a));return s*s*(3-2*s) }
export const lerp = (a:number,b:number,t:number)=>a+(b-a)*t
/** Where the router and the phone stand in the home. */
export const routerAt:Record<Router,P> = {living:port.router, entry:[-1.33,1.10,-4.11], study:[-5.05,.846,-.653]}
export const phones:Record<string,P> = {living:port.phone,bedroom:[4.6,1,2.4],study:[-4.1,1.05,.12],balcony:[-.4,1,5.4],kitchen:[-3.38,1.1,-2.34]}
/** Seconds from the start of a power cut until the generator carries its loads, as the picture shows it. */
export const GENERATOR_DELAY = 8

export type Options = { rain:number; drain:number; porous:number; pumps:number }
export const options = ():Options => ({ rain:0, drain:1, porous:.64, pumps:2 })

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
