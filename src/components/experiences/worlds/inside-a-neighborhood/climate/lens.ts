import type { Journey } from '../journey'
import type { Frame } from '../plan'
import type { Lens } from '../views'
import { smooth } from '../model'

export const climateOpen=(j:Journey,v:Frame)=>j.track==='cooling'?1:smooth(v.progress,.26,.92)

export function climateLens(j:Journey,v:Frame):Lens|undefined {
  if(v.focus!=='outdoor')return
  const [x,y,z]=j.layout.p.outdoor,u=climateOpen(j,v)
  return {
    at:[x,y-.213,z+.03+.094*u],
    from:[.55+.185*u,.345+.067*u,1],
    width:1.31+.185*u,height:1.171+.057*u,fov:29,
  }
}
