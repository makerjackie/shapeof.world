import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly, Frame, P } from '../plan'
import { bake, box, group, mat, rod } from '../kit'
import { smooth } from '../model'
import { back, patch, signal, tube } from './parts'
import { chamber, c, ri, surroundings } from './well'
import type { Finish } from './street'

export type Drain={
  rain:boolean
  h:number
  grade:number
  inlet:number
  outer:number
  radius:(x:number)=>number
  centre:(x:number)=>number
}

function profile(j:Journey,rain:boolean):Drain {
  const line=j.layout.byId[rain?'stormMain-outfall':'cleanout-sewer']
  const [x,y]=line.points.at(-1)!,prev=line.points.at(-2)!
  const grade=(prev[1]-y)/(x-prev[0]),inlet=line.radius
  const a=inlet-(rain?.017:.012),b=rain?.25:.2
  const radius=(x:number)=>a+(b-a)*smooth(x,c-ri,c+ri)
  const centre=(x:number)=>-grade*x+a-radius(x)
  return {rain,h:-y,grade,inlet,outer:rain?.305:.245,radius,centre}
}

/** At the two chamber connections the pipe ends follow the inside face of
 * the circular wall. The original grade is retained through the wall sleeve. */
function run(g:T.Group,d:Drain,east:boolean){
  const {grade,centre,radius,rain}=d
  const anchor=east?c+ri:c-ri,a=east?anchor:-1.46,b=east?3.37:anchor
  const r=east?d.outer:d.inlet,inner=radius(anchor)
  const barrel=group(g,[0,centre(anchor)+anchor*grade,0])
  barrel.rotation.z=-Math.atan(grade)
  barrel.scale.x=Math.hypot(1,grade)
  const paint=east?'#c5bcb0':rain?'#387e7a':'#956345'
  const skin=tube(barrel,a,b,r,inner,paint,back,.003)
  const p=skin.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getY(i),z=p.getZ(i)
    if(Math.abs(x-anchor)<.008)p.setY(i,x+(east?-1:1)*(ri-Math.sqrt(ri*ri-z*z)))
  }
  for(const x of east?[2.253,3.139]:[-1.13,-.426,.328]){
    const w=east?.079:.035
    tube(barrel,x-w,x+w,r+.017,r-.003,east?'#aaa092':'#48585c',back,.005).position.z=.001
    for(const sign of [-1,1]){
      const s=x+sign*w*.73
      tube(barrel,s-.006,s+.006,r+.019,r+.014,east?'#827969':'#acb8b8',back).position.z=.0018
    }
  }
  if(east)return
  const steel=mat('#b3b5ae',.38,.57)
  tube(barrel,-.183,.184,r+.038,r+.002,steel,back).position.z=.001
  for(const s of [-1,1]){
    tube(barrel,s*.167-.013,s*.167+.013,r+.067,r+.012,'#57646b',back).position.z=.002
  }
  const x=-.789
  rod(g,[x,centre(x),-r-.043],[x,d.h-1.31,-r-.043],.011,steel)
  box(g,[x,d.h-1.318,-r-.043],[.128,.036,.13],steel,.006)
  tube(barrel,x-.024,x+.024,r+.017,r-.001,steel,back)
  box(g,[x,centre(x),-r-.022],[.058,.052,.056],steel,.004)
}

/** The sewer is partly filled, so its cut face has a horizontal free
 * surface across the bore and falls along the channel. */
function surface(g:T.Group,d:Drain){
  const color=d.rain?'#2fb4a3':'#69987c'
  const side=mat(color,.25,.14,{side:T.DoubleSide,emissive:color,emissiveIntensity:.26})
  const top=mat(d.rain?'#78e9de':'#a3c9b0',.16,.25,{side:T.DoubleSide,emissive:color,emissiveIntensity:.33})
  const wet=group(g),length=4.83,height=d.rain?.86:.68
  const station=(t:number)=>{
    const x=-1.46+t*length,r=d.radius(x),y=d.centre(x)-r
    return {x,y,level:y+r*height,width:r*Math.sqrt(height*(2-height))}
  }
  patch(wet,side,(a,u)=>{
    const {x,y,level}=station(a)
    return [x,y+(level-y)*u,.001]
  },96,1)
  patch(wet,top,(a,u)=>{
    const {x,level,width}=station(a)
    return [x,level,.001-u*width]
  },96,1)
  for(const a of [0,1]){
    const {x,y}=station(a),r=d.radius(x)
    patch(wet,side,(t,u)=>{
      const z=r*Math.sqrt(height*t*(2-height*t))
      return [x,y+height*r*t,-u*z]
    },13,1)
  }
  bake(wet)
  const path:P[]=Array.from({length:26},(_,i)=>{
    const {x,level}=station(i/25)
    return [x,level-.011,.018]
  })
  const flow=signal(group(g),path,.017,d.rain?0xb5fff4:0xe1f4c8)
  return (v:Frame,active:boolean,passed:boolean)=>{
    wet.visible=active||passed
    flow(v.time,active)
  }
}

export function drain(j:Journey,rain:boolean,f:Finish):Assembly {
  const root=new T.Group(),g=group(root),d=profile(j,rain)
  surroundings(g,f,d)
  chamber(g,d,f)
  run(g,d,false);run(g,d,true)
  bake(g)
  const water=surface(root,d)
  return {root,update(v){
    const flows=v.flows
    if(rain){
      const moving=j.o.drain>0&&(v.rain>0||v.street>0)||v.pumping
      water(v,moving,j.ridingNow&&(j.d.rain.pipe>0||j.d.rain.lifted>0))
    }else{
      const shower=v.clog<1&&v.seal>=.99999&&(flows.shower>0||j.d.pond>0)
      const moving=shower||flows.sink+flows.basin+flows.washer>0||v.drainLps>0||j.d.flush>0
      water(v,moving,j.ridingNow&&j.track==='waste'&&j.d.waste>0)
    }
  }}
}
