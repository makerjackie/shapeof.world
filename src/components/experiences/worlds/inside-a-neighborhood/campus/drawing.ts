import * as T from 'three'
import { box, group, mat, mesh, softSpot } from '../kit'
import type { Ink } from '../kit'
import type { P } from '../plan'

export type Holder = T.Object3D
export const chalk=0xe9eee5, ink=0x20323b, jade=0x13877f, sea=0x246b72, honey=0xffb445, concrete=0xc6c8c0, steel=0x758589

export { random } from './seed'
export const limit=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v))
export function glow(color:number, intensity:number) {
  const m=mat(0x646f74,.4,.08,{emissive:color,emissiveIntensity:intensity})
  m.userData.live=true
  return m
}
export function aura(color:number,opacity:number) {
  const m=new T.MeshBasicMaterial({color,map:softSpot(),transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  m.userData.live=true
  m.userData.ambient=true
  return m
}
const rect=new T.PlaneGeometry()
export function surface(g:Holder, at:P, w:number, d:number, ink:Ink, pick?:string) {
  const p=mesh(g,rect,ink,at,pick)
  p.rotation.x=-Math.PI/2
  p.scale.set(w,d,1)
  p.castShadow=false
  return p
}

type Shade=number|T.Color
/** A tiny indexed mesh writer for painted markings, railings and the bodywork stampings. */
export class Faces {
  pos:number[]=[]
  index:number[]=[]
  color:number[]=[]
  private c=new T.Color()
  private vertex(a:P, col:Shade, gain=1) {
    this.pos.push(...a)
    this.c.set(col).multiplyScalar(gain)
    this.color.push(this.c.r,this.c.g,this.c.b)
  }
  quad(a:P,b:P,c:P,d:P,col:Shade,gain=1,other=gain) {
    const i=this.pos.length/3
    this.vertex(a,col,gain)
    this.vertex(b,col,gain)
    this.vertex(c,col,other)
    this.vertex(d,col,other)
    this.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  tri(a:P,b:P,c:P,col:Shade) {
    const i=this.pos.length/3
    this.vertex(a,col);this.vertex(b,col);this.vertex(c,col)
    this.index.push(i,i+1,i+2)
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.color,3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

export function plate(g:Holder, points:[number,number][], col:Ink, pick?:string) {
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
  shape.closePath()
  const mark=mesh(g,new T.ShapeGeometry(shape),col,undefined,pick)
  mark.castShadow=false
  return mark
}
// A stencil arrow in the local XY plane, pointing up.
export const arrowPath:[number,number][]=[[-.12,-.5],[.12,-.5],[.12,.06],[.38,-.08],[0,.52],[-.38,-.08],[-.12,.06]]
export const boltPath:[number,number][]=[[-.11,.5],[.25,.5],[.01,.1],[.26,.1],[-.2,-.54],[-.05,-.09],[-.28,-.09]]
export function arrow(g:Holder, at:P, yaw:number, size:number, color:Ink=chalk,pick='parking') {
  const ag=group(g,at,pick)
  ag.rotation.y=yaw
  const mark=plate(ag,arrowPath,color)
  mark.rotation.x=-Math.PI/2;mark.scale.set(size*.5,size,1)
  return ag
}

const symbols:Record<string,string>={
  '0':'abcdef','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afedcg','7':'abc','8':'abcdefg','9':'abfgcd',
  A:'abcefg',B:'abcdefg',C:'afed',E:'afged',P:'afebg',F:'afeg','-':'g',
}
const lines:Record<string,[number,number,number,number]>={
  a:[0,.455,.53,.095],b:[.224,.23,.09,.49],c:[.224,-.23,.09,.49],d:[0,-.455,.53,.095],e:[-.224,-.23,.09,.49],f:[-.224,.23,.09,.49],g:[0,0,.53,.095],
}
// Bold, paintable floor and column stencils. No font or network dependency.
export function stencil(g:Holder, word:string, at:P, h:number, col:Ink, heading=0,pick?:string, flat=false) {
  const base=group(g,at,pick)
  base.rotation.y=heading
  const f=group(base)
  if(flat) f.rotation.x=-Math.PI/2
  const xyz:number[]=[], ids:number[]=[]
  const bar=(x:number,y:number,w:number,d:number)=>{
    const i=xyz.length/3
    xyz.push(x-w/2,y-d/2,0,x+w/2,y-d/2,0,x+w/2,y+d/2,0,x-w/2,y+d/2,0)
    ids.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(let n=0;n<word.length;n++) {
    const c=word[n],o=(n-(word.length-1)/2)*.715
    if(c==='.') { bar(o,-.4,.115,.115);continue }
    for(const k of symbols[c]??''){
      let [x,y,w,d]=lines[k]
      if(c==='B' && (k==='g'||k==='a'||k==='d')) {x-=.022; w-=.046}
      if(c==='B' && (k==='b'||k==='c')) {d-=.084; x+=.015}
      if(c==='1') {x=.028; w=.11}
      bar(o+x,y,w,d)
    }
    if(c==='1') {bar(-.025+o,.43,.2,.095);bar(o,-.455,.39,.095)}
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geom.setIndex(ids);geom.computeVertexNormals()
  const m=mesh(f,geom,col)
  m.castShadow=false
  m.scale.set(h,h,1)
  return base
}

export function island(g:Holder,x0:number,x1:number,z0:number,z1:number,lo:number,hi:number,col:Ink,pick?:string) {
  return box(g,[(x0+x1)*.5,(lo+hi)*.5,(z0+z1)*.5],[x1-x0,hi-lo,z1-z0],col,0,pick)
}
/** Divide a slab at real openings; no alpha or stencil trick. */
export type Rect=[number,number,number,number]
export function deck(g:Holder,[x0,x1,z0,z1]:Rect,holes:Rect[],lo:number,hi:number,color:Ink,pick:string) {
  const cuts=[x0,x1,...holes.flatMap(([a,b])=>[a,b])].filter(x=>x>=x0&&x<=x1).sort((a,b)=>a-b)
  for(let i=1;i<cuts.length;i++) {
    const l=cuts[i-1],r=cuts[i]
    if(r-l<.001)continue
    let start=z0
    for(const [a,b,c,d] of holes.filter(h=>h[0]<r&&h[1]>l).sort((p,q)=>p[2]-q[2])){
      if(!(a<r&&b>l))continue
      if(c-start>.001) island(g,l,r,start,Math.min(c,z1),lo,hi,color,pick)
      start=Math.max(start,d)
      if(start>=z1)break
    }
    if(start<z1-.001)island(g,l,r,start,z1,lo,hi,color,pick)
  }
}
