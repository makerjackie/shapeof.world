import * as T from 'three'
import { bake, box, group, mat, mesh, rod } from './kit'
import type { Connection } from './links'
import type { P } from './plan'

// Street-scale ends of the same runs as the section models. The short
// public lengths beyond the interface give direction, not network extent.
const steel=0x687a7f, concrete=0xbcb9a9, iron=0x43555a
function sleeve(g:T.Group,x:number,w:number,r:number,c:number){
  rod(g,[x-w*.5,0,0],[x+w*.5,0,0],r,c,undefined,14)
}
function distribution(g:T.Group) {
  const blue=0x387487
  rod(g,[0,0,-4.1],[0,0,4.1],.236,blue,undefined,16)
  for(const z of [-3.54,-.48,.48,3.54])rod(g,[0,0,z-.06],[0,0,z+.06],.294,steel)
  sleeve(g,.32,.62,.162,blue)
  for(const x of [.27,.52,1.31])sleeve(g,x,.084,.212,0x759baa)
  rod(g,[1.05,0,0],[1.05,.365,0],.121,blue)
  rod(g,[1.05,.35,0],[1.05,.413,0],.165,steel)
  rod(g,[1.05,.4,0],[1.05,.56,0],.034,0xb8894f)
  const ring=mesh(g,new T.TorusGeometry(.232,.025,5,22),iron,[1.05,.56,0])
  ring.rotation.x=Math.PI/2
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3
    rod(g,[1.05,.56,0],[1.05+.23*Math.cos(a),.56,.23*Math.sin(a)],.015,iron)
  }
}
function conduit(g:T.Group,power:boolean) {
  const ink=power?0xc87842:0x635a89,r=power?.094:.054
  box(g,[-1.85,-.168,0],[4.4,.105,.65],0xbab4a6,.017)
  for(let i=-1;i<=1;i++){
    const z=i*.203
    rod(g,[-4.03,0,z],[0,0,z],r,i===0?ink:steel)
    for(const x of [-3.77,-2.4,-.85]){
      rod(g,[x-.05,0,z],[x+.05,0,z],r*1.17,iron)
      if(!i)box(g,[x,-.102,0],[.103,.041,.62],steel)
    }
  }
  for(const x of [-.13,.14,.92])sleeve(g,x,.068,r*1.44,ink)
}
function chamber(g:T.Group,depth:number,rain:boolean) {
  const r=rain?.405:.348
  const lining=mat(concrete,.78,.09,{side:T.DoubleSide})
  sleeve(g,.41,.955,rain?.14:.12,steel)
  sleeve(g,2.58,1.94,r,steel)
  const half=mesh(g,new T.CylinderGeometry(.56,.56,depth+.428,20,1,true,Math.PI*.57,Math.PI*.88),
    lining,[1.22,(depth-.64)*.5,0])
  half.rotation.y=.25
  for(let h=.24;h<depth-.31;h+=.72){
    const ring=mesh(g,new T.TorusGeometry(.563,.041,4,20,Math.PI),0x8f938b,[1.22,h,0])
    ring.rotation.x=-Math.PI/2
  }
  rod(g,[1.22,-.575,0],[1.22,-.453,0],.621,concrete,undefined,22)
  rod(g,[1.22,depth-.19,0],[1.22,depth-.021,0],.577,concrete,undefined,22)
  rod(g,[1.22,depth-.021,0],[1.22,depth+.004,0],.416,iron,undefined,22)
  for(let i=-3;i<=3;i++)box(g,[1.22,depth+.006,i*.081],[.58-.017*i*i,.013,.019],steel)
  for(const x of [0,.36,1.92,3.36])sleeve(g,x,.092,x<1?.201:r+.05,0x83928f)
  rod(g,[3.54,0,0],[11.2,-.135,0],r,steel)
}
function confluence(g:T.Group) {
  // The horizontal junction is overhead in B1. The actual chamber is
  // outside the retaining wall. No open well passes through a parking bay.
  sleeve(g,0,.71,.14,0xc9d4c8)
  for(const x of [-.39,-.318,.32,.394])sleeve(g,x,.059,.17,steel)
  rod(g,[0,-.034,.16],[0,.014,-.21],.092,0xa3afa7)
  rod(g,[-.17,0,0],[-.35,.24,.2],.099,0x96a79c)
  rod(g,[-.354,.231,.192],[-.4,.3,.25],.126,steel)
  const cap=box(g,[-.398,.3,.249],[.099,.082,.103],0x95a7a2,.012)
  cap.rotation.z=.59
  for(const x of [-.65,.65]){
    rod(g,[x,-.177,-.15],[x,1.312,-.15],.014,iron)
    rod(g,[x,-.177,.15],[x,1.312,.15],.014,iron)
    box(g,[x,-.166,0],[.073,.049,.354],steel)
    box(g,[x,1.288,0],[.126,.043,.43],steel)
  }
}

export function serviceEnds(host:T.Group,lines:Connection[],points:Record<string,P>) {
  const visible=new Set<string>()
  for(const l of lines){
    if(l.reach!=='street'&&l.reach!=='below')continue
    visible.add(l.from);visible.add(l.to)
  }
  const root=group(host)
  for(const key of ['inlet','grid','isp','cleanout','sewer','outfall']){
    if(!visible.has(key))continue
    const g=group(root,points[key],key)
    if(key==='inlet')distribution(g)
    else if(key==='grid'||key==='isp')conduit(g,key==='grid')
    else if(key==='cleanout')confluence(g)
    else chamber(g,-points[key][1],key==='outfall')
  }
  if(!root.children.length)return
  bake(root)
}
