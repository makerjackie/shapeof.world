import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'

export const vesselX=-3.05, vesselZ=.37, neck=.723
// The water pocket has the volume of the useful drawdown, not the volume
// of the complete pressure vessel. Its aspect ratio is held at 1.86.
export function pocketRadius(litres:number){
  return Math.cbrt(Math.max(0,litres)*.001*3/(4*Math.PI*1.86))
}
function position(j:Journey,x:number,h:number,z:number):P{
  const p=j.layout.p.pump
  return [p[0]+x,p[1]+h-1,p[2]+z]
}
export function boosterPoints(j:Journey){
  const r=pocketRadius(j.d.reserve)
  return {
    wheel:position(j,.043,1.029,.119),
    water:position(j,vesselX,neck+1.86*r,vesselZ+r),
    gas:position(j,vesselX-.129,1.825,vesselZ-.108),
    gauge:position(j,vesselX+.435,1.837,vesselZ+.683),
    inlet:position(j,2.426,.704,.23),
    outlet:position(j,1.986,1.983,.61),
  }
}
export function boosterLens(j:Journey,v:Frame):Lens|undefined{
  if(v.focus==='pumpMotor')return {
    at:position(j,.07,1.593,.021),from:[.54,.25,1],width:1.14,height:1.22,fov:29,
  }
  if(v.focus!=='pump')return
  if(j.detail==='impeller')return {
    at:position(j,0,1.015,.046),from:[.247,.182,1],width:1.01,height:.92,fov:29,
  }
  if(j.detail==='vessel')return {
    at:position(j,vesselX,1.31,vesselZ),from:[-.13,.14,1],width:2.44,height:2.93,fov:29,
  }
  return {at:position(j,-.473,1.46,.125),from:[.234,.303,1],width:7.26,height:4.23,fov:30}
}
