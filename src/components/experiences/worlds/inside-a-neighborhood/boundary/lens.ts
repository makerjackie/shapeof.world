import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import type { Lens } from '../views'

export type Edge='inlet'|'isp'|'grid'|'sewer'|'outfall'
export function isEdge(key:string):key is Edge {
  return key==='inlet'||key==='isp'||key==='grid'||key==='sewer'||key==='outfall'
}

/** Keep both the street datum and the centre of the active pipe in frame. */
export function boundaryLens(j:Journey,v:Frame):Lens|undefined {
  if(!isEdge(v.focus))return
  const [x,y,z]=j.layout.p[v.focus]
  const frame=(offset:P,from:P,width:number,height:number):Lens=>({
    at:[x+offset[0],y+offset[1],z+offset[2]],from,width,height,fov:29,
  })
  switch(v.focus){
    case 'inlet':return frame([.13,.509,-.04],[.77,.57,1],4.12,3.33)
    case 'grid':
    case 'isp':return frame([.01,-y*.38,-.17],[.4,.35,1],3.49,-y+1.03)
    case 'sewer':
    case 'outfall':return frame([.9,-y*.5-.37,-.32],[.242,.32,1],5.85,-y+1.68)
  }
}
