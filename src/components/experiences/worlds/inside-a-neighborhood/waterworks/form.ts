import * as T from 'three'
import { mat, mesh, type Ink } from '../kit'
import type { P } from '../plan'

export const tau = 2 * Math.PI
export type Host = T.Object3D
/** Each point carries the normal to the section line in the XY plane. */
export interface Station { x:number, y:number, nx:number, ny:number }
export const axial = (x:number,y=0):Station => ({x,y,nx:0,ny:1})
export const down = (y:number,x=0):Station => ({x,y,nx:1,ny:0})

export function metalwork() {
  return {
    nickel:mat('#c9d3d4',.25,.82), steel:mat('#87969c',.4,.73),
    brass:mat('#d8a967',.3,.7), nut:mat('#4e5d66',.42,.65),
    seal:mat('#233038',.87), hot:mat('#ba5341',.35,.22),cold:mat('#3186a8',.35,.22),
    edge:mat('#ffdfa0',.36,.39), bore:mat('#384955',.52,.17),
    cover:mat('#aed6e7',.15,.45,{transparent:true,depthWrite:false,opacity:.18}),
  }
}
export type Metals = ReturnType<typeof metalwork>

export function random(seed:number) {
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}

export function grid(columns:number,rows:number,point:(i:number,j:number)=>P,flip=false) {
  const xyz:number[]=[],uv:number[]=[],index:number[]=[]
  for(let i=0;i<columns;i++){
    for(let j=0;j<rows;j++) {
      xyz.push(...point(i,j))
      uv.push(i/(columns-1),j/(rows-1))
      if(i===0 || j===0) continue
      const k=i*rows+j
      if(flip) index.push(k-rows-1,k-rows,k-1,k-1,k-rows,k)
      else index.push(k-rows-1,k-1,k-rows,k-1,k,k-rows)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Sector of a turned shell, or a bent shell with the same circular section. */
export function sector(parent:Host,path:Station[],radius:number|number[],ink:Ink,start=0,end=Math.PI,sides=22,inside=false) {
  const geometry=grid(path.length,sides+1,(i,j)=>{
    const {x,y,nx,ny}=path[i]
    const r=typeof radius==='number'?radius:radius[i]
    const a=start+(end-start)*j/sides
    const u=Math.cos(a)*r
    return [x+nx*u,y+ny*u,-Math.sin(a)*r]
  },inside)
  return mesh(parent,geometry,ink)
}

/** Leave a real wall thickness on each sawn edge. */
export function section(parent:Host,path:Station[],outer:number,inner:number,skin:Ink,bore:Ink,cut:Ink,glass?:Ink,sides=24) {
  sector(parent,path,outer,skin,0,Math.PI,sides)
  sector(parent,path,inner,bore,0,Math.PI,sides,true)
  for(const sign of [-1,1]) {
    mesh(parent,grid(path.length,2,(i,j)=>{
      const {x,y,nx,ny}=path[i],u=(j?outer:inner)*sign
      return [x+nx*u,y+ny*u,0]
    },sign<0),cut)
  }
  for(const [i,id] of [0,path.length-1].entries()) {
    sector(parent,[path[id],path[id]],i?[outer,inner]:[inner,outer],cut,0,Math.PI,sides)
  }
  if(glass) {
    const window=sector(parent,path,outer,glass,Math.PI,tau,sides)
    window.castShadow=false
    window.renderOrder=5
    window.raycast=()=>{}
  }
}

export function ring(parent:Host,x:number,y:number,r:number,gauge:number,ink:Ink,half=true) {
  const m=mesh(parent,new T.TorusGeometry(r,gauge,6,half?24:48,half?Math.PI:tau),ink,[x,y,0])
  m.rotation.set(0,Math.PI/2,-Math.PI/2)
  return m
}

/** A pool of moving ellipsoids. A single draw, including per-instance tints. */
export class Specks {
  readonly mesh:T.InstancedMesh
  size=1
  private cursor=0
  private pose=new T.Object3D()
  constructor(parent:Host,capacity:number,paint:T.Material,pick?:string) {
    const m=new T.InstancedMesh(new T.SphereGeometry(1,8,5),paint,capacity)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.frustumCulled=false
    m.raycast=()=>{}
    if(pick)m.userData.pick=pick
    parent.add(m)
    this.mesh=m
  }
  add(x:number,y:number,z:number,a:number,b:number,c:number,angle=0,tint?:T.Color){
    const p=this.pose
    p.scale.set(a*this.size,b*this.size,c*this.size)
    p.position.set(x,y,z)
    p.rotation.z=angle
    p.updateMatrix()
    if(tint)this.mesh.setColorAt(this.cursor,tint)
    this.mesh.setMatrixAt(this.cursor++,p.matrix)
  }
  show(){
    const m=this.mesh
    m.count=this.cursor
    m.visible=this.cursor>0
    if(m.visible) {
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
    this.cursor=0
  }
}
