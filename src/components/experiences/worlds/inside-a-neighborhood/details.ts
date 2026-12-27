import type { Journey } from './journey'
import type { Frame, P } from './plan'
import type { Lens } from './views'
import { safetyLens } from './safety/lens'
import { terminalLens } from './terminals/lens'
import { publicDataLens } from './publicData/lens'
import { boundaryLens } from './boundary/lens'
import { boosterLens } from './booster/lens'
import { strollDuration } from './campus/gardenLoop'
import { climateLens } from './climate/lens'
import { envelopeLens } from './envelope/lens'
import { electricLens } from './electric/lens'
import { communicationLens } from './communications/lens'

// Each microscope view has one authoritative lens. The camera, clip planes,
// zoom-out transition and asynchronous model selection all use this table.
function waterLens(_j:Journey,v:Frame):Lens|undefined{
  const k=v.focus
  const local=(x:number,h:number,z:number):P=>[x,v.y+h,z]
  const lens=(at:P,from:P,width:number,height:number,fov:number):Lens=>({at,from,width,height,fov})
  if(k==='trap'||k==='drain')return lens(local(5.46,-.316,-2.083),[-1,.25,.29],1.08,.95,31)
  if(k==='meter')return lens(local(2.12,1.174,-4.736),[-.68,1.2,.13],.54,.36,26)
  if(k==='valve')return lens(local(2.12,1.153,-4.644),[-1,.79,.46],.32,.235,29)
  if(k==='mixer')return lens(local(5.807,1.052,-1.87),[-1,.20,.28],.54,.38,30)
  if(k==='heater')return lens(local(3.46,2.042,-4.19),[.24,.21,1],1.21,.86,30)
}
const shots={climate:climateLens,booster:boosterLens,boundary:boundaryLens,publicData:publicDataLens,terminals:terminalLens,safety:safetyLens,envelope:envelopeLens,electric:electricLens,communications:communicationLens,waterworks:waterLens}
export type Detail=keyof typeof shots
const kinds=Object.keys(shots) as Detail[]
export function closeUp(j:Journey,v:Frame){
  for(const unit of kinds){
    const lens=shots[unit](j,v)
    if(lens)return {...lens,unit}
  }
}
export function detailDuration(key:string){
  switch(key){
    case 'stroll':return strollDuration
    case 'outdoor':return 4.8
    case 'trap':return 7.5
    case 'socket':case 'envelope':return 4.2
    case 'livingPort':case 'roomPort':case 'bedPort':return 6
    case 'camera':case 'security':case 'pa':return 4.6
    default:return 0
  }
}
