import * as T from 'three'
import { build, curve, glow, TAU, type Workshop, type XYZ } from './workshop'
import { clamp, smooth } from './model'
import { trace } from './flow'
import type { StepId } from './story'

// The run lies below the pavement (8.628 m) and passes along the
// outside edge of the station stairwell (front edge at z = 9.623 m).
// The physical cable, the light bands and the pulse share the same bends.
const send:XYZ[]=[
  [-26.81,18.3,8.343],[-26.81,8.92,8.343],[-26.81,7.818,9.797],
  [-6.854,7.818,9.797],[-6.854,6.59,9.797],[-6.215,6.59,7.728],
  [-5.039,6.593,7.791],[-3.654,5.964,8.347],[-2.131,7.283,7.764],
]
const receive:XYZ[]=send.map(([x,y,z],i)=>[
  x+(i<3?.132:-.124),y-(i===2||i===3?.233:.107),z+.037,
])
export function feeder(c:Workshop){
  c.bend(send.slice(1,6),.069,0x9a6ccf,'paint',.185)
  c.bend(receive.slice(1,6),.069,0x4d9caa,'paint',.185)
  for(let i=0;i<8;i++){
    const x=-25.91+i*2.61
    c.box(x,8.582,9.797,.294,.112,.363,0x637582,'steel')
    c.rod([x,7.477,9.686],[x,8.59,9.686],.042,0x92a5b1,'steel',7)
    c.box(x,7.458,9.803,.137,.081,.364,0x748f9f,'steel')
    c.box(x,7.62,9.949,.087,.368,.059,0x708798,'steel')
  }
}

/** Light bands show direction. The brighter pulse has its own round-trip
 * clock and follows the actual bends down from the antenna to the rack. */
export function packets(main:T.Group,antenna:T.Group,map:T.Texture){
  const up=send, down=[...receive].reverse()
  const path=curve(up,.174), replyPath=curve(down,.174)
  const beam=trace(main,'Fibre uplink',up.slice(1),.104,0xe3a5ff,['fiber'],12)
  const back=trace(main,'Fibre return',down.slice(0,-1),.104,0x78fff2,['fiber'],12)
  const riser=trace(antenna,'Antenna feeder',[[0,8.622,.156],[0,.05,.156]],.069,0xd49aff,['fiber'],11)
  const blink=glow(main,map,[-2.131,7.282,7.784],2.98,1.531,0x63ffbb,.21)
  const pulse=build(main,'Packet in flight',c=>{
    c.ellipsoid(0,0,0,.328,.239,.239,0xfef9ff,'light')
  })
  const light=glow(pulse,map,[0,0,0],4.72,3.84,0xbc9aff,.97)
  const antennaGlow=glow(antenna,map,[0,8.522,.233],3.52,3.92,0xd480ff,.29)
  const radio=Array.from({length:3},(_,j)=>{
    const arc=build(antenna,'Radio link',c=>{
      for(const side of [-1,1]){
        const points:XYZ[]=[]
        for(let i=0;i<=16;i++){
          const a=(i/16-.5)*TAU*.244
          points.push([side*Math.cos(a),Math.sin(a),.03])
        }
        c.bend(points,.028,0xf3d4ff,'light',.01,5)
      }
    },[0,8.578,.232])
    const material=(arc.children[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material
    material.transparent=true
    material.depthWrite=false
    return {arc,material,j}
  })
  const tangent=new T.Vector3()
  const axis=new T.Vector3(1,0,0)
  return (t:number,stage:StepId,action:number,elapsed:number)=>{
    const on=stage==='fiber'
    const outgoing=elapsed<2.41
    const phase=clamp((elapsed-(outgoing?.071:2.41))/(outgoing?2.339:2.31))
    const transmitting=on && action>.017 && elapsed<4.72
    const response=on && action>.017 && !outgoing
    const power=on?(transmitting?1:.42):.39
    beam(t,stage,power*(transmitting&&!outgoing?.17:1))
    back(t+.22,stage,power*(transmitting&&outgoing?.17:.66))
    riser(t,stage,on&&transmitting&&outgoing?1:0)
    blink.material.opacity=.146+.081*Math.cos(t*7.9)+(transmitting?.81:0)*Math.exp(-((elapsed-2.41)**2)*9.)
    pulse.visible=transmitting
    if(transmitting){
      const route=outgoing?path:replyPath
      route.getPointAt(phase,pulse.position)
      route.getTangentAt(phase,tangent)
      pulse.quaternion.setFromUnitVectors(axis,tangent)
      light.material.color.setHex(outgoing?0xc181ff:0x6cf9ea)
    }
    antennaGlow.visible=on
    const reception=response&&elapsed>4.2&&elapsed<5.37
    const active=(transmitting && elapsed<1.17)||reception
    antennaGlow.material.opacity=active?.92:.14
    for(const {arc,material,j} of radio){
      arc.visible=on
      if(!on)continue
      const wave=((active?elapsed*1.13:t*.48)+j/3)%1
      const progress=outgoing?1-wave:wave
      arc.scale.setScalar(.613+progress*2.433)
      material.opacity=(active?.94:.372)*smooth(.0,.1,wave)*(1-smooth(.47,1,wave))
      material.color.setHex(response?0x6bf9ee:0xe1afff)
    }
  }
}
