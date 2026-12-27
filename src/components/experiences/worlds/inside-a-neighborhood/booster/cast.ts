import * as T from 'three'
import { box, mat, mesh, rod, shade, type Ink } from '../kit'
import type { P } from '../plan'
import { grid, tau, type Host } from '../waterworks/form'

export function paints(){
  const steel=(color:number)=>mat(color,.333,.734)
  const coat=(color:number)=>mat(color,.411,.302)
  return {
    body:coat(0x256477),teal:coat(0x37899b),shade:coat(0x1b4656),
    grey:coat(0x586267),rubber:mat(0x29373c,.73,.09),lip:steel(0xf1c38a),
    bright:steel(0xc7d5d3),iron:steel(0x717e86),bronze:steel(0xe2a458),
    gasket:mat(0x22303a,.621,.02),brass:steel(0xc99756),
    glass:mat(0xace8ef,.223,.213,{transparent:true,depthWrite:false,opacity:.146}),
    liquid:mat(0x1889bc,.19,.21,{emissive:0x085386,emissiveIntensity:.51}),
  }
}
export type Paints=ReturnType<typeof paints>
type Profile=[number,number][]
export function disk(g:Host,h:number,len:number,r:number,ink:Ink,sides=40){
  return rod(g,[0,h,0],[0,h+len,0],r,ink,undefined,sides)
}
export const radial=(a:number,y:number,r:number):P=>[r*Math.sin(a),y,r*Math.cos(a)]
export function turned(g:Host,profile:Profile,ink:Ink,sides=42,cut=0){
  const outline=profile.map(([r,h])=>new T.Vector2(r,h))
  return mesh(g,new T.LatheGeometry(outline,sides,cut,tau-2*cut),ink)
}

// A cut surface has its own material on the exposed thickness. The bore
// reverses winding, so the interior is still visible from above.
export function shell(g:Host,path:Profile,thickness:number,cut:number,skin:Ink,lining:Ink,edge:Ink){
  const inside=path.map(([r,h]):[number,number]=>[r-thickness,h])
  turned(g,path,skin,46,cut)
  turned(g,[...inside].reverse(),lining,46,cut)
  if(cut)for(const s of [-1,1]) {
    mesh(g,grid(path.length,2,(i,j)=>{
      const [r,h]=(j===0?inside:path)[i]
      return radial(s*cut,h,r)
    },s>0),edge)
  }
  const k=path.length-1
  turned(g,[inside[0],path[0]],edge,46,cut)
  turned(g,[path[k],inside[k]],edge,46,cut)
}
export function ring(g:Host,h:number,r:number,t:number,ink:Ink){
  mesh(g,new T.TorusGeometry(r,t,6,44),ink,[0,h,0]).rotation.x=-Math.PI/2
}
export function nuts(g:Host,y:number,r:number,size:number,n:number,p:Paints,start=0){
  for(let i=0;i<n;i++) {
    const a=start+i*tau/n
    rod(g,radial(a,y,r),radial(a,y+size*.26,r),size*1.22,p.iron,undefined,10)
    rod(g,radial(a,y+size*.26,r),radial(a,y+size,r),size,p.bright,undefined,6)
  }
}
export function plinth(g:Host,w:number,d:number,p:Paints){
  shade(g,[0,.001,0],w*1.59,d*2.01,.43)
  shade(g,[0,.2585,0],w*.98,d,.31)
  box(g,[0,.091,0],[w,.182,d],0xa8b0ae,.025)
  box(g,[0,.211,0],[w-.129,.057,d-.129],p.shade,.012)
  box(g,[0,.249,0],[w-.087,.019,d-.087],p.iron,.005)
  for(const s of [-1,1])for(const t of [-1,1]){
    const x=s*(w/2-.121),z=t*(d/2-.125)
    rod(g,[x,.254,z],[x,.263,z],.036,p.grey)
    rod(g,[x,.263,z],[x,.282,z],.025,p.bright,undefined,6)
  }
}
