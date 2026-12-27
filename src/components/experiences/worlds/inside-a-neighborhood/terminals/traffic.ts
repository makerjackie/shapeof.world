import * as T from 'three'
import type { P } from '../plan'
import { roundPath } from '../kit'
import type { terminalPose } from './lens'

type Pose=ReturnType<typeof terminalPose>

/** A slow overlay of the complete path in the assembled circuit. Direction is
 * shown by a fading train, never by assigning a pair to one-way traffic. */
export function traffic(root:T.Group,lead:number){
  const count=5, length=6
  const heads=new T.InstancedMesh(new T.SphereGeometry(1,9,6),new T.MeshBasicMaterial({toneMapped:false}),count*length)
  const matrix=new T.Matrix4(), p=new T.Vector3(), colour=new T.Color()
  for(let i=0;i<count;i++)for(let n=0;n<length;n++) {
    colour.set(i===0?0xcb91ff:0x7de8ff)
    heads.setColorAt(i*length+n,colour.multiplyScalar(1.37-.16*n))
  }
  heads.name='TV data'
  heads.raycast=()=>{}
  heads.frustumCulled=false
  root.add(heads)
  let curve:T.CurvePath<T.Vector3>,last=-1
  return (on:boolean,time:number,t:number,{jack,plug,jacket}:Pose)=>{
    heads.visible=on
    if(!on)return
    if(last!==t){
      last=t
      const points:P[]=[[-2.3,-100,-31.86],[-2.3,-22,-31.86]]
      for(let i=1;i<=8;i++) {
        const a=i*Math.PI/16
        points.push([-2.3,-22+24.14*Math.sin(a),-12-19.86*Math.cos(a)])
      }
      points.push([-2.3,2.14,jacket],[-4.97,4.82,(jacket+jack-8)*.5],[-5.65,5.51,jack-8],
        [-2.54,6.4,jack+1],[-2.54,6.4,jack+13],[-2.54,3.5,jack+7.6],[-2.54,3.5,plug+7.6],
        [-2.54,3.5,plug+18],[-4.5,4.23,plug+23],[-3.4,3.5,plug+34],[-2.23,2.68,plug+44],
        [-2.23,2.38,plug+lead-11],[-2.23,8.36,plug+lead-4],[-2.23,18,plug+lead+2],[-2.23,53,plug+lead+2])
      curve=roundPath(points,2.1)
    }
    const span=curve.getLength()
    for(let i=0;i<count;i++)for(let n=0;n<length;n++) {
      const outward=i!==0
      const u=(1+.26*time+(outward?i*.263:.13)-n*1.18/span)%1
      curve.getPoint(outward?u:1-u,p)
      const radius=(.94-.138*n)*(1-.18*t)
      heads.setMatrixAt(i*length+n,matrix.makeScale(radius,radius,radius).setPosition(p))
    }
    heads.instanceMatrix.needsUpdate=true
  }
}
