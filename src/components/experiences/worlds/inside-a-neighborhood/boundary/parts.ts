import * as T from 'three'
import { mesh, type Ink } from '../kit'
import { TAU } from '../flat/forms'
import type { P } from '../plan'
import { traffic } from '../communications/forms'

type Profile=[number,number][]
export const back:[number,number]=[Math.PI*.5,Math.PI]

/** Lathed shells with separate inside, outside and saw faces.
 * The profile runs up the outside then down the inside. Coordinates in metres. */
export function spin(g:T.Group,outline:Profile,ink:Ink,cut?:[number,number],sides=48){
  const [a,angle]=cut??[0,TAU]
  const xy:number[]=[],n:number[]=[],index:number[]=[]
  for(let h=0;h<outline.length;h++){
    const [r0,y0]=outline[h],[r1,y1]=outline[(h+1)%outline.length]
    const dr=r1-r0,dy=y1-y0,l=Math.hypot(dr,dy)
    if(l<1e-7)continue
    for(let i=0;i<=sides;i++){
      const q=a+angle*i/sides,s=Math.sin(q),c=Math.cos(q)
      const k=xy.length/3
      xy.push(s*r0,y0,c*r0,s*r1,y1,c*r1)
      for(let j=0;j<2;j++)n.push(s*dy/l,-dr/l,c*dy/l)
      if(i)index.push(k-2,k,k-1,k,k+1,k-1)
    }
  }
  if(cut){
    const profile=outline.map(p=>new T.Vector2(...p))
    const caps=T.ShapeUtils.triangulateShape(profile,[])
    for(const [i,q] of [a,a+angle].entries()){
      const s=Math.sin(q),c=Math.cos(q),sign=i?1:-1
      const base=xy.length/3
      for(const [r,y] of outline){xy.push(s*r,y,c*r);n.push(c*sign,0,-s*sign)}
      for(const [u,v,w]of caps)index.push(base+u,base+(i?w:v),base+(i?v:w))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xy,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  geo.setIndex(index)
  return mesh(g,geo,ink)
}

export function tube(g:T.Group,x0:number,x1:number,r:number,inner:number,c:Ink,cut?:[number,number],edge=.0015){
  const b=Math.min(edge,(x1-x0)*.28,(r-inner)*.37)
  const o=spin(g,[[inner,x0],[r-b,x0],[r,x0+b],[r,x1-b],[r-b,x1],[inner,x1]],c,cut,cut?28:48)
  o.rotation.z=-Math.PI/2
  return o
}

/** A layer of moving highlights above the actual cut, with no hydraulic or
 * electrical scale attached to their speed. No pulses outside an active link. */
export function signal(g:T.Group,points:P[],r:number,color:number,reply?:number){
  const draw=traffic(g,[{points,r,bend:.16}],[
    [0,1,color,0],[0,1,color,.48],...(reply?[[0,-1,reply,.31] as [number,number,number,number]]:[]),
  ])
  return (time:number,active:boolean)=>{
    g.visible=active
    if(active)draw(time*.158,[true])
  }
}

type Point=(t:number,v:number)=>P
export function patch(g:T.Group,m:T.Material,fn:Point,n:number,k:number){
  const points=[],index=[]
  for(let i=0;i<=n;i++)for(let j=0;j<=k;j++){
    const q=i*(k+1)+j
    points.push(...fn(i/n,j/k))
    if(i&&j)index.push(q-k-2,q-1,q,q-k-2,q,q-k-1)
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.Float32BufferAttribute(points,3))
  surface.setIndex(index)
  surface.computeVertexNormals()
  return mesh(g,surface,m)
}
