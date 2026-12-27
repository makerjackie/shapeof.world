import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'
import { smooth } from '../model'

/** Close-ups share the utility anchors. All offsets below are metres. */
export function electricLens(j:Journey,v:Frame):Lens|undefined {
  const {focus,progress}=v
  function shot(offset:P,from:P,width:number,height:number,fov=29):Lens {
    const [x,y,z]=j.layout.p[focus]
    return {at:[x+offset[0],y+offset[1],z+offset[2]],from,width,height,fov}
  }
  if(focus==='gauge')return {at:j.layout.p.socket,from:[.83,.316,1],width:.121,height:.108,fov:25}
  if(focus==='socket'){
    const t=smooth(progress,.0,.88)
    if(progress>.98 && (j.detail==='line'||j.detail==='neutral'||j.detail==='earth'))
      return shot([.071,-.003,0],[1,.24,j.detail==='line' ? -.42 : .42],.133,.1,22)
    return shot([.015+.088*t,-.023+.009*t,0],[1-.14*t,.23+.16*t,.35+.65*t],.168+.187*t,.193+.031*t,26)
  }
  if(focus==='main')return shot([0,.002,.034],[.22,.18,1],.613,.462,30)
  if(focus==='meterPower')return shot([0,.004,-.02],[.29,.16,-1],.203,.242)
  if(focus==='transformer')return shot([0,-.226,0],[.46,.40,1],3.82,3.16,33)
}
