import * as T from 'three'
import { carPose } from './drive'
import type { Frame } from '../plan'

/** The overhead view reads the very same curve as the tyres, including the
 * quadratic grade transitions. No map coordinates or waypoints are duplicated. */
export function laneMark(parent:T.Group){
  let belt:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>|undefined
  const segments=234
  function setup(){
    const pos:number[]=[],index:number[]=[],colors:number[]=[]
    const color=new T.Color()
    for(let k=0;k<=segments;k++){
      const {x,y,z,yaw,s}=carPose(k/segments)
      const marker=(s+1)%4<.7
      color.setHex(marker?0xffedaa:0xffa64c)
      const width=marker?.16:.09
      for(const side of [-width,width]){
        pos.push(x+side*Math.cos(yaw),y+.079,z-side*Math.sin(yaw))
        colors.push(color.r,color.g,color.b)
      }
      if(k>0){const i=2*k;index.push(i-2,i-1,i,i,i-1,i+1)}
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(index)
    const skin=new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,opacity:.91,transparent:true,
      side:T.DoubleSide,depthWrite:false,toneMapped:false})
    const ribbon=new T.Mesh(geo,skin)
    ribbon.renderOrder=5;ribbon.userData.stay=true
    ribbon.userData.pick='lane'
    parent.add(ribbon)
    return ribbon
  }
  return (v:Frame)=>{
    if(v.focus!=='lane'){if(belt)belt.visible=false;return}
    belt??=setup()
    belt.visible=true
    const first=Math.max(0,Math.floor(v.drive*segments)-4)*6
    belt.geometry.setDrawRange(first,(segments*6)-first)
  }
}
