import * as T from 'three'
import {bake, box, group, rod} from '../kit'
import { B1, floorY, LEVELS, ROOF } from '../plan'
import { flights, stairX } from './mechanics'
import { brass, concrete, dark, graphite, pale, Panels, steel, stone } from './palette'

/** One flight pair per storey, two pairs through the deeper basement. */
export function stairSystem(parent:T.Group, floors:number[], detailed:boolean){
  const base=group(parent,undefined,'stairs'), rails=group(base,undefined,'stairs')
  const parts=new Panels()
  for(const f of floors){
    const y=floorY(f)
    const all=flights(f)
    for(const x of stairX){
      parts.add(x,y-.09,-5.505,2.93,.18,1.75,concrete,'stairs')
      for(let i=0;i<all.length;i++){
        const {start,end,h,n,dir,z,tread}=all[i]
        const lane=x+dir*.716
        for(let j=0;j<n-1;j++){
          const stepY=start+(j+1)*h, stepZ=z+dir*(j+.5)*tread
          parts.add(lane,stepY-h*.5-.053,stepZ,1.38,h+.106,tread,j%2?concrete:pale,'stairs')
          if(detailed)parts.add(lane,stepY+.0001,stepZ-dir*tread*.42,1.36,.009,.035,j===0||j===n-2?brass:graphite,'stairs')
        }
        const stop=z+dir*(n-1)*tread
        const dz=stop-z, dh=end-start-h
        const beam=box(rails,[lane,start+h+dh*.5-.259,z+dz*.5],[1.37,.133,Math.hypot(dz,dh)+.17],concrete)
        beam.rotation.x=-Math.atan(dh/dz)
        if(i<all.length-1||f===LEVELS||detailed){
          const landing=dir<0?-9.585:-5.505
          parts.add(x,end-.09,landing,2.93,.18,dir<0?1.93:1.75,concrete,'stairs')
        }
        const railX=x+dir*.066
        // Sloping handrail height is measured above the leading tread edge.
        const a=start+h+.942, b=end+.942
        rod(rails,[railX,a,z],[railX,b,stop],.028,graphite,undefined,7)
        for(let k=0;k<=n-1;k++){
          const s=k/(n-1),zz=z+s*dz, top=a+(b-a)*s
          if(detailed||k===0||k===n-1||k===4)parts.add(railX,top-.508,zz,.024,1.014,.024,dark,'stairs')
          if(detailed&&k<n-1)for(const q of [1/3,2/3]){
            const bottom=start+(k+1)*h, len=top+q*h-bottom
            parts.add(railX,bottom+len/2,zz+q*dir*tread,.017,len,.017,steel,'stairs')
          }
        }
        if(detailed){
          const far=x+dir*1.301
          rod(rails,[far,a,z],[far,b,stop],.034,brass)
          for(const t of [0,.5,1]){
            const pos=far+dir*.015
            rod(rails,[pos,a+(b-a)*t-.16,z+dz*t],[pos,start+h+dh*t-.046,z+dz*t],.019,graphite)
            rod(rails,[pos,a+(b-a)*t-.168,z+dz*t],[far,a+(b-a)*t-.168,z+dz*t],.019,graphite)
            rod(rails,[far,a+(b-a)*t,z+dz*t],[far,a+(b-a)*t-.161,z+dz*t],.013,graphite)

          }
          rod(rails,[railX,b,stop],[x-dir*.066,b,stop],.028,graphite)
        }
      }
    }
  }
  if(!detailed){
    for(const x of stairX){
      parts.add(x,ROOF+1.55,-10.51,3.03,3.1,.2,stone,'stairs')
      for(const d of [-1,1])parts.add(x+d*1.517,ROOF+1.55,-7.62,.2,3.1,5.97,stone,'stairs')
      parts.add(x,ROOF+3.17,-7.62,3.33,.165,6.12,stone,'stairs')
    }
  }
  parts.build(base)
  bake(rails)
  return base
}

/** The full-height stack has a paired outline of landings. The landing near the visitor has finer treads. */
export function flightStack(parent:T.Group){
  return stairSystem(parent,Array.from({length:LEVELS+1},(_,f)=>f),false)
}

export function floorStair(parent:T.Group,basement:boolean) {
  const base=group(parent)
  stairSystem(base,[basement?0:1],true)
  base.position.y=-(basement?B1:floorY(1))
  return base
}
