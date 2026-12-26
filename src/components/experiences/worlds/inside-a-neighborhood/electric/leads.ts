import * as T from 'three'
import { group, mat, mesh, rod } from '../kit'
import { copper, type Host } from './forms'

export const conductors=[
  {name:'neutral',side:-1,tint:0x1674bc},
  {name:'earth',side:0,tint:0x58a062},
  {name:'line',side:1,tint:0xc13f29},
] as const

/** Re-form a constant diameter cable in place as the exploded diagram separates. */
export function cable(g:Host,wire:typeof conductors[number]){
  const {name,side,tint}=wire
  const x=side*4.64
  const z=side?-26:-23.5
  const stop=new T.Vector3(x,-39,z)
  const end=new T.Vector3(side*21,-22,-8)
  const bow=new T.CubicBezierCurve3(stop,new T.Vector3(),new T.Vector3(),end)
  const start=new T.Vector3(x,-103,z)
  const run=stop.distanceTo(start)
  const cuts=24,sides=16
  const geometry=new T.BufferGeometry()
  const xyz=new T.BufferAttribute(new Float32Array((cuts+2)*sides*3),3)
  const normals=new T.BufferAttribute(new Float32Array(xyz.array.length),3)
  const rgb=new T.BufferAttribute(new Float32Array(xyz.array.length),3)
  const index:number[]=[]
  for(let i=0;i<cuts+2;i++)for(let a=0;a<sides;a++){
    const k=i*sides+a,l=i*sides+(a+1)%sides
    const yellow=side===0&&((a+2)%8<4)
    new T.Color(yellow?0xffdc32:tint).toArray(rgb.array,k*3)
    if(i)index.push(k-sides,l-sides,k,l-sides,l,k)
  }
  geometry.setIndex(index)
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('normal',normals)
  geometry.setAttribute('color',rgb)
  const pvc=mat(0xffffff,.35,.04,{vertexColors:true})
  const sleeve=mesh(g,geometry,pvc,undefined,name)
  sleeve.frustumCulled=false
  rod(g,[x,-103,z],[x,-102.9,z],2.09,tint,name,16)
  rod(g,[x,-103.05,z],[x,-102.99,z],.97,copper,name,14)
  const n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3()
  const tangent=new T.Vector3(),last=new T.Vector3(),spin=new T.Quaternion()
  const p=new T.Vector3()
  const row=group(g,undefined,name)
  const pose=new T.Matrix4()
  let beads:T.InstancedMesh|undefined
  if(side) {
    const light=new T.MeshBasicMaterial({color:side>0?0xffde76:0x8dfaff})
    beads=new T.InstancedMesh(new T.SphereGeometry(2.45,9,7),light,9)
    beads.frustumCulled=false;beads.raycast=()=>{}
    row.add(beads)
  }
  let extension=-1,total=0
  function reform(k:number) {
    if(k===extension)return
    extension=k
    end.z=k-8
    bow.v1.set(x,-18+7*Math.abs(side),z)
    bow.v2.set(side*21,-22,end.z-13-.48*k)
    bow.updateArcLengths()
    total=run+bow.getLength()
    u.set(1,0,0)
    for(let i=0;i<=cuts+1;i++){
      if(i===0){p.copy(start);tangent.set(0,1,0)}
      else {
        bow.getPoint((i-1)/cuts,p)
        bow.getTangent((i-1)/cuts,tangent)
        u.applyQuaternion(spin.setFromUnitVectors(last,tangent)).normalize()
      }
      last.copy(tangent)
      v.crossVectors(tangent,u).normalize()
      for(let a=0;a<sides;a++){
        const angle=a*2*Math.PI/sides
        n.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle))
        const id=i*sides+a
        normals.setXYZ(id,n.x,n.y,n.z)
        n.multiplyScalar(2.1).add(p)
        xyz.setXYZ(id,n.x,n.y,n.z)
      }
    }
    xyz.needsUpdate=normals.needsUpdate=true
    geometry.computeBoundingSphere()
  }
  return (k:number,phase:number,on:boolean,detail:string)=>{
    reform(k)
    const selected=detail===name
    pvc.color.setScalar(!detail||selected?1:.28)
    pvc.emissive.set(tint).multiplyScalar(selected?.45:0)
    if(!beads)return
    row.visible=on
    if(!on)return
    for(let i=0;i<beads.count;i++){
      const d=(i+.5+side*.38*phase)*total/beads.count
      if(d<run)p.copy(start).lerp(stop,d/run)
      else bow.getPointAt((d-run)/(total-run),p)
      beads.setMatrixAt(i,pose.makeTranslation(p.x,p.y,p.z))
    }
    beads.instanceMatrix.needsUpdate=true
  }
}
