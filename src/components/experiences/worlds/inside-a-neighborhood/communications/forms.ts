import * as T from 'three'
import { ball, box, group, mat, mesh, rod, roundPath, softSpot, type Ink } from '../kit'
import type { Frame, P } from '../plan'

export type Host=T.Object3D
export const tau=Math.PI*2
export const ivory='#efece4', ink='#202c35', solder='#b3afb1', steel='#68747d', mint='#37e5b9'
export const gold='#d3a05b', wan='#3985c7', lan='#4fb7ab', jacket='#febe36'

/** Coordinates inside an instrument are millimetres. At the room boundary everything is metres. */
export function body(key:string){
  const root=new T.Group()
  root.userData.pick=key
  root.scale.setScalar(.001)
  return root
}

/** Rounded rectangular loft. Edge radius and corner radius are independent. */
export function panel(g:Host,p:P,[w,h,d]:P,r:number,b:number,finish:Ink,pick?:string){
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],idx:number[]=[]
  const n=7,m=4*(n+1)
  r=Math.min(r,w*.5,h*.5)
  b=Math.min(b,d*.499,r*.99)
  const vertex=(x:number,y:number,z:number,u:number,v:number,k:number)=>{
    positions.push(x,y,z);normals.push(u,v,k);uv.push(.5+x/w,.5+y/h)
  }
  for(let i=0;i<6;i++) {
    const a=([-2,-1,0,0,1,2][i])*tau/8,cs=Math.cos(a),sn=Math.sin(a)
    const z=(i<3?-1:1)*(d*.5-b)+b*sn
    for(let corner=0;corner<4;corner++)for(let j=0;j<=n;j++){
      const theta=(corner+j/n)*tau/4,x=Math.cos(theta),y=Math.sin(theta)
      const q=r-b+cs*b
      vertex((corner===0||corner===3?1:-1)*(w*.5-r)+x*q,(corner<2?1:-1)*(h*.5-r)+y*q,z,x*cs,y*cs,sn)
    }
    if(i)for(let j=0;j<m;j++){
      const q=(i-1)*m+j,t=(i-1)*m+(j+1)%m
      idx.push(q,t,q+m,q+m,t,t+m)
    }
  }
  vertex(0,0,-d*.5,0,0,-1);vertex(0,0,d*.5,0,0,1)
  for(let j=0;j<m;j++) {
    const k=(j+1)%m
    idx.push(m*6,k,j,m*6+1,j+5*m,k+5*m)
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geom.setIndex(idx)
  return mesh(g,geom,finish,p,pick)
}

export function disk(g:Host,[x,y,z]:P,r:number,d:number,c:Ink,sides=24){
  return rod(g,[x,y,z-d*.5],[x,y,z+d*.5],r,c,undefined,sides)
}

export function screw(g:Host,p:P,r=2.5){
  const m=group(g,p)
  disk(m,[0,0,0],r*1.2,.64,ink,14)
  disk(m,[0,0,.35],r,.87,solder,14)
  m.rotation.z=(p[0]*.75+p[1]*.84)%tau
  for(let k=0;k<2;k++)box(m,[0,0,.79],[r*1.27,r*.28,.1],steel).rotation.z=k*tau/4
}

export function canvas(w:number,h:number) {
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  const ctx=el.getContext('2d')!
  const map=new T.CanvasTexture(el)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return {ctx,map,el}
}

export function badge(g:Host,p:P,w:number,h:number,paint:(ctx:CanvasRenderingContext2D,w:number,h:number)=>void,res=320) {
  const {map,ctx,el}=canvas(res,Math.max(8,Math.round(res*h/w)))
  paint(ctx,el.width,el.height)
  const decal=mat(0xffffff,.59,.04,{map,alphaTest:.32,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  const item=mesh(g,new T.PlaneGeometry(w,h),decal,p)
  item.castShadow=false
  return item
}

export function live(){
  const m=mat('#1e3435',.19,.21,{emissive:'#1c1e23',emissiveIntensity:0})
  m.userData.live=true
  return m
}

export function led(m:T.MeshStandardMaterial,on:boolean,c:string=mint,power=1.24){
  m.color.set(on?c:'#263239')
  m.emissive.set(c)
  m.emissiveIntensity=on?power:0
}

export function aperture(g:Host,p:P,r:number,m:Ink){
  disk(g,p,r*1.31,.7,ink,16)
  ball(g,[p[0],p[1],p[2]+.4],[r*2,r*2,r*.88],m)
}

/** Controls stay responsive even if time was paused, reset or scrubbed. */
export function opening(seconds=.78){
  let t=0,from=0,goal=-1,last=0
  return (v:Frame,open:boolean)=>{
    if(goal!==Number(open)||v.time<last) {
      from=t;goal=Number(open);last=v.time
    }
    const a=v.paused||v.dt<=0?1:Math.min(1,(v.time-last)/seconds)
    t=from+(goal-from)*a*a*(3-2*a)
    return t
  }
}

export type Path={points:P[];r:number;bend?:number}
type Pulse={path:T.CurvePath<T.Vector3>;r:number;index:number;dir:number;colour:T.Color;shift:number;speed:number}
/** The same sampled route is used by the cable and the bright explanation markers. */
export function traffic(parent:Host,lines:Path[],arrows:[number,number,number,number?][]) {
  const paths=lines.map(l=>roundPath(l.points,l.bend??16))
  const pulses:Pulse[]=arrows.map(([index,dir,colour,offset],i)=>({
    path:paths[index],dir,index,colour:new T.Color(colour),shift:offset??i*.273,r:lines[index].r*1.33,
    speed:Math.min(2,140/paths[index].getLength()),
  }))
  const base=new T.MeshBasicMaterial({toneMapped:false})
  const dots=new T.InstancedMesh(new T.SphereGeometry(1,10,7),base,pulses.length*5)
  const halos=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:softSpot(),toneMapped:false,transparent:true,opacity:.61,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
  }),pulses.length)
  for(const m of [dots,halos]){m.frustumCulled=false;m.userData.pass=true;parent.add(m)}
  const point=new T.Vector3(),matrix=new T.Matrix4(),c=new T.Color()
  return (time:number,enabled:boolean[])=>{
    let k=0,h=0
    for(const {path,index,dir,shift,r,colour,speed} of pulses) {
      if(!enabled[index])continue
      const phase=(time*speed+shift)%1
      for(let i=0;i<5;i++) {
        const t=phase-i*.014
        if(t<0)break
        path.getPoint(dir===1?t:1-t,point)
        const s=r*(1-i*.097)
        dots.setMatrixAt(k,matrix.makeScale(s,s,s).setPosition(point))
        dots.setColorAt(k++,c.copy(colour).multiplyScalar(i?.99:2.7))
        if(!i) {
          halos.setMatrixAt(h,matrix.makeScale(r*8.4,r*8.4,1).setPosition(point))
          halos.setColorAt(h++,colour)
        }
      }
    }
    dots.count=k;halos.count=h
    for(const m of [dots,halos]){
      m.visible=!!m.count
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
  }
}
