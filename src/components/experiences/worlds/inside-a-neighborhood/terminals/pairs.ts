import * as T from 'three'
import { bake, box, group, mat, mesh, rod } from '../kit'
import type { Host } from '../electric/forms'
import { bound, lerp, smooth } from '../model'
import type { terminalPose } from './lens'

type Pose=ReturnType<typeof terminalPose>
export const colours=[0x3181d4,0xd2652c,0x31a368,0x965331]
const cream=0xf1ede2
const sheath=mat(0x347dc0,.48)
const insulator=mat(0xdbdbd6,.48)

export function terminal(i:number){
  return {x:(i%2?-1:1)*5.68,y:(i<2?1:-1)*4.82}
}

/** Four independently pitched pairs fan out to the two banks of the jack.
 * The exposed length changes in the exploded drawing. Wire diameter does not. */
function pairPoint(p:T.Vector3,i:number,k:number,u:number,{jack,jacket,fan}:Pose){
  const {x,y}=terminal(i)
  const ramp=lerp(.90,.62,fan)
  const v=bound((u-.02)/ramp), flare=smooth(v), rise=6*v*(1-v)/ramp
  const a=1.087*Math.sign(x), b=1.087*Math.sign(y)
  const spread=(1.5-i)*1.46*fan
  const cx=lerp(a,x,flare)
  const cy=lerp(b,y,flare)+spread*Math.sin(Math.PI*u)**2
  // Rotate the line joining the two conductors in the normal plane of the
  // curved pair. Finish the turn *before* separating the ends for the slots.
  const dx=(x-a)*rise, dy=(y-b)*rise+spread*Math.PI*Math.sin(2*Math.PI*u)
  const dz=jack-7.58-jacket+.05, xz=Math.hypot(dx,dz), length=Math.hypot(xz,dy)
  const turns=u<.76?u-.88:-((1-u)**2)/.48
  const phi=Math.PI*.5+2*Math.PI*turns*(.01+(4.57-.44*i)*fan)
  const r=lerp(.536,1.23,smooth(u,lerp(.92,.79,fan),1))*(k?-1:1)
  const rx=r*Math.cos(phi),ry=r*Math.sin(phi)
  p.set(cx+(rx*dz-ry*dy*dx/length)/xz,cy+ry*xz/length,
    jacket-.05+u*dz-(rx*dx+ry*dy*dz/length)/xz)
}

function loom(parent:Host){
  const length=88, sides=9, count=(length+1)*sides*8
  const geometry=new T.BufferGeometry()
  const xyz=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const normal=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const color=new T.BufferAttribute(new Float32Array(count*3),3)
  const indices:number[]=[]
  const trig=Array.from({length:sides},(_,k)=>[Math.cos(k*Math.PI*2/sides),Math.sin(k*Math.PI*2/sides)])
  const tint=new T.Color()
  for(let h=0;h<8;h++) {
    const pair=h>>1
    for(let j=0;j<=length;j++) {
      const base=(h*(length+1)+j)*sides
      for(let k=0;k<sides;k++){
        // Each pale mate carries a tracer in the matching colour.
        const c=(h%2&&((j+3*pair)%11>1))?cream:colours[pair]
        tint.setHex(c)
        const a=base+k,b=base+(k+1)%sides
        color.setXYZ(a,tint.r,tint.g,tint.b)
        if(j)indices.push(a-sides,b-sides,a,b-sides,b,a)
      }
    }
  }
  geometry.setAttribute('position',xyz)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',color)
  geometry.setIndex(indices)
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,0,40),56)
  const cord=mesh(parent,geometry,mat(0xffffff,.43,.01,{vertexColors:true}),undefined,'ethernetDetail')
  cord.name='U/UTP'
  const path=Array.from({length:length+1},()=>new T.Vector3())
  const tangent=new T.Vector3(),side=new T.Vector3(),n=new T.Vector3(),axis=new T.Vector3()
  const prev=new T.Vector3(),twist=new T.Quaternion()
  return (p:Pose)=>{
    let idx=0
    for(let h=0;h<8;h++) {
      for(let j=0;j<=length;j++)pairPoint(path[j],h>>1,h%2,j/length,p)
      for(let j=0;j<=length;j++){
        tangent.subVectors(path[Math.min(length,j+1)],path[Math.max(0,j-1)]).normalize()
        if(j===0)axis.set(0,1,0).cross(tangent).normalize()
        else axis.applyQuaternion(twist.setFromUnitVectors(prev,tangent)).normalize()
        side.crossVectors(tangent,axis)
        prev.copy(tangent)
        for(const [a,b] of trig){
          n.copy(axis).multiplyScalar(a).addScaledVector(side,b)
          normal.setXYZ(idx,n.x,n.y,n.z)
          n.multiplyScalar(.501).add(path[j])
          xyz.setXYZ(idx++,n.x,n.y,n.z)
        }
      }
    }
    xyz.needsUpdate=normal.needsUpdate=true
  }
}

/** Incoming cable turns smoothly into the back of the module. The sheath ends
 * in a real annular cut around a non-conductive separator, with no metal shield. */
export function cable(parent:Host) {
  const g=group(parent,undefined,'ethernetDetail')
  const fixed=group(g)
  rod(fixed,[0,-101,-34],[0,-22,-34],3,sheath,undefined,24)
  const bend=new T.TorusGeometry(22,3,24,24,Math.PI/2)
  const arc=mesh(fixed,bend,sheath,[0,-22,-12])
  arc.rotation.y=Math.PI/2
  bake(fixed)
  const pull=rod(g,[0,0,0],[0,0,1],3,sheath,undefined,24)
  const end=group(g)
  rod(end,[0,0,-.31],[0,0,.055],3,sheath,undefined,24)
  rod(end,[0,0,.05],[0,0,.098],2.58,0x234060,undefined,24)
  for(const a of [0,Math.PI/2]){
    box(end,[0,0,1.46],[4.42,.078,2.93],insulator,.033).rotation.z=a
  }
  bake(end)
  const wires=loom(g)
  let previous=-1
  return (p:Pose)=>{
    if(previous===p.jack)return
    previous=p.jack
    pull.visible=p.jacket>-11.95
    pull.scale.y=Math.max(.001,p.jacket+12)
    pull.position.z=(p.jacket-12)*.5
    end.position.z=p.jacket
    wires(p)
  }
}
