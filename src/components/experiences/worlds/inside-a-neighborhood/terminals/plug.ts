import * as T from 'three'
import { bake, box, group, mat, pipe, rod } from '../kit'
import { brass, copper, plate, type Host } from '../electric/forms'
import { colours } from './pairs'
import { pitch, stamp } from './jack'

const clear=mat(0xaddbeb,.18,.07,{transparent:true,opacity:.31,depthWrite:false})
const edge=mat(0x91c3d0,.21,.14)
const rubber=mat(0x245a77,.54)
const trim=mat(0x477f98,.56)
const flex=mat(0x3886bd,.46)
const both=[-1,1]

function tongue(parent:Host) {
  const clip=group(parent,[0,-3.48,6.86],'jackLatch')
  const s=new T.Shape()
  s.moveTo(0,0)
  s.lineTo(2.26,0)
  s.lineTo(4.64,-1.41)
  s.lineTo(13.65,-4.52)
  s.quadraticCurveTo(14.55,-4.8,14.01,-5.52)
  s.lineTo(4.2,-2.32)
  s.lineTo(.31,-.95)
  s.closePath()
  stamp(clip,s,0,3.22,edge,.12)
  for(const d of both)box(clip,[d*1.92,-1.41,3.53],[1.01,1.32,3.04],edge,.18).rotation.x=.31
  for(let k=0;k<4;k++)box(clip,[0,-4.58-.25*k,10.36+k*.74],[3.61,.44,.34],edge,.16).rotation.x=.31
  return bake(clip)
}

/** Eight plated blades, clear plug body, sprung latch, and ribbed strain relief. */
export function patch(parent:Host,lead:number){
  const g=group(parent,undefined,'tv'),core=group(g)
  const clip=tongue(g)
  box(core,[0,-1.19,14.37],[11.72,4.93,19.72],clear,.33)
  box(core,[0,1.61,16.42],[11.56,3.72,15.54],clear,.21)
  for(const d of both){
    box(core,[d*5.18,1.85,8.65],[1.54,3.14,8.3],clear,.17)
    box(core,[d*5.45,-3.31,13.99],[.78,.68,18.68],edge,.2)
    box(core,[d*5.39,3.14,14.13],[.87,.49,18.26],edge,.14)
    box(core,[d*5.86,-.12,18.68],[.44,1.66,6.23],edge,.15)
  }
  box(core,[0,-3.59,7.44],[4.82,.54,3.04],edge,.14)
  box(core,[0,-1.82,5],[10.85,2.94,.84],clear,.14)
  for(let i=0;i<8;i++){
    const x=pitch(i),c=i%2?0xf6eee0:colours[i>>1]
    const u=(i-3.5)*.55, v=(i%2?1:-1)*.74
    pipe(core,[[x,1.06,6.16],[x,1.06,13.85],[u,v,19.14],[u,v,26]],.48,c,undefined,2.82,10)
    rod(core,[x,1.06,5.89],[x,1.06,6.19],.29,copper)
    box(core,[x,2.18,7.52],[.54,1.86,4.83],brass,.15)
    for(const d of both)box(core,[x,1.36,7.5+d*1.64],[.38,1.44,.62],brass,.14)
    box(core,[x,2.93,7.53],[.58,.48,4.19],brass,.17)
  }
  for(let i=0;i<9;i++)box(core,[(i-4)*1.02,2.41,8.32],[.3,2.48,7.5],clear,.1)
  // Flexible boot wraps the cable. Open recesses between ribs show the core.
  plate(core,[0,0,25.18],[12.98,9.56,6.43],2.39,.64,rubber)
  plate(core,[0,0,23.46],[13.3,9.93,1.35],2.43,.34,trim)
  rod(core,[0,0,26],[0,0,42.18],3.48,rubber,undefined,24)
  for(let i=0;i<6;i++){
    const w=12.52-.92*i,h=9.68-.43*i
    plate(core,[0,0,28.78+i*2.38],[w,h,1.68],h*.42,.38,i===0?trim:rubber)
  }
  for(const d of both){
    box(core,[0,3.38*d,34.01],[2.31,1.05,13.05],rubber,.43)
    for(let k=0;k<3;k++)box(core,[d*6.49,0,24.88+k*.98],[.26,3.17,.29],trim,.11)
  }
  rod(core,[0,0,41.4],[0,0,45],3.77,trim,undefined,24)
  pipe(core,[[0,0,44.9],[0,0,lead],[0,53,lead]],2.89,flex,undefined,21,24)
  rod(core,[0,52.86,lead],[0,53,lead],2.88,flex,undefined,24)
  rod(core,[0,53,lead],[0,53.12,lead],2.46,0x28485d,undefined,24)
  for(let i=0;i<4;i++)for(const s of both){
    const x=(i%2?-1:1)*1.04+s*.48, z=lead+(i<2?1:-1)*.96
    rod(core,[x,53.09,z],[x,53.28,z],.47,s<0?colours[i]:0xf1eee3)
    rod(core,[x,53.28,z],[x,53.39,z],.265,copper)
  }
  bake(core)
  return {g,clip}
}
