import * as T from 'three'
import { box, group, mat, mesh, rod, type Ink } from '../kit'
import type { P } from '../plan'

/** Small parts are drawn in millimetres about a local +Z front. */
export const porcelain=mat(0xf4f0e5,.33)
export const bone=mat(0xdcd9ce,.36)
export const carbon=0x212d34
export const slate=0x42505a
export const lead=mat(0x6d7a80,.38,.63)
export const steel=mat(0xcdd3d3,.31,.76)
export const brass=mat(0xe2a451,.30,.71)
export const copper=mat(0xd77745,.3,.66)
export type Host=T.Object3D
type Void=[x:number,y:number,width:number,height:number,radius:number,angle?:number]

function contour(shape:T.Path,x:number,y:number,w:number,h:number,r:number,angle=0){
  const a=w*.5,b=h*.5
  const c=Math.cos(angle),s=Math.sin(angle)
  const point=(u:number,v:number):[number,number]=>[x+c*u-s*v,y+s*u+c*v]
  shape.moveTo(...point(-a+r,-b))
  shape.lineTo(...point(a-r,-b))
  shape.quadraticCurveTo(...point(a,-b),...point(a,-b+r))
  shape.lineTo(...point(a,b-r))
  shape.quadraticCurveTo(...point(a,b),...point(a-r,b))
  shape.lineTo(...point(-a+r,b))
  shape.quadraticCurveTo(...point(-a,b),...point(-a,b-r))
  shape.lineTo(...point(-a,-b+r))
  shape.quadraticCurveTo(...point(-a,-b),...point(-a+r,-b))
  shape.closePath()
}

/** Rounded openings cut the material all the way through, including the inner bevel. */
export function plate(g:Host,at:P,[w,h,d]:P,r:number,b:number,ink:Ink,holes:Void[]=[],pick?:string) {
  const shape=new T.Shape()
  contour(shape,0,0,w-2*b,h-2*b,Math.max(.01,r-b))
  for(const [x,y,width,height,radius,a] of holes) {
    const hole=new T.Path()
    contour(hole,x,y,width+2*b,height+2*b,radius+b,a)
    shape.holes.push(hole)
  }
  const geometry=new T.ExtrudeGeometry(shape,{depth:d-2*b,curveSegments:4,
    bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:2})
  geometry.translate(0,0,-d/2+b)
  return mesh(g,geometry,ink,at,pick)
}

export function fastener(g:Host,x:number,y:number,z:number,r:number,ink:Ink=steel,hex=false){
  const seat=group(g,[x,y,z])
  seat.rotation.z=.13+Math.sin(x*2+y)*.37
  rod(seat,[0,0,-.28*r],[0,0,0],1.29*r,lead,undefined,16)
  rod(seat,[0,0,0],[0,0,.27*r],r,ink,undefined,hex?6:20)
  if(hex)rod(seat,[0,0,.28*r],[0,0,.48*r],.62*r,lead,undefined,12)
  else for(const a of [0,Math.PI/2]) box(seat,[0,0,.274*r],[1.4*r,.25*r,.039*r],carbon).rotation.z=a
}

/** Artwork is generated on the instrument at actual display resolution, in both locales. */
export function print(g:Host,at:P,w:number,h:number,res:number,draw:(c:CanvasRenderingContext2D)=>void,pick?:string){
  const canvas=document.createElement('canvas')
  canvas.width=res;canvas.height=Math.ceil(res*h/w)
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/w,canvas.height/h)
  draw(c)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=mat(0xffffff,.49,0,{map,transparent:true,depthWrite:false})
  const surface=mesh(g,new T.PlaneGeometry(w,h),material,at,pick)
  surface.castShadow=false
  return {c,map,surface,material}
}

export function type(c:CanvasRenderingContext2D,word:string,x:number,y:number,h:number,colour='#29383c',weight=600){
  c.fillStyle=colour
  c.font=weight+' '+h+'px Arial, sans-serif'
  c.textAlign='center';c.textBaseline='middle'
  c.fillText(word,x,y)
}
