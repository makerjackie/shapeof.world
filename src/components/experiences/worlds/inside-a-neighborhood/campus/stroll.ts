import * as T from 'three'
import { B1, type Frame } from '../plan'
import { group, mesh } from '../kit'
import { resident } from '../tower/passenger'
import { circuitLength, gardenRing, onCircuit, strollAt } from './gardenLoop'

// The dashed curve is a projected walking route, not a marking on the floor.
// It is drawn over cars and other objects so that a parked car cannot hide it.
function projection(parent:T.Group){
  const g=group(parent,undefined,'stroll')
  // Thin screen-space lines disappear on high-DPI phones. Every dash gets
  // a width in metres and a dark rim so it reads over both paint and glass.
  const count=88
  for(const rim of [true,false]){
    const geo=new T.PlaneGeometry(rim?.126:.067,circuitLength/count*(rim?.698:.61))
    geo.rotateX(-Math.PI/2)
    const mat=new T.MeshBasicMaterial({
      color:rim?0x16364a:0xffd48e,transparent:true,opacity:rim?.63:.96,depthTest:false,
      depthWrite:false,toneMapped:false,side:T.DoubleSide,
    })
    const marks=new T.InstancedMesh(geo,mat,count)
    const m=new T.Matrix4()
    for(let i=0;i<count;i++){
      const p=onCircuit(circuitLength*i/count)
      marks.setMatrixAt(i,m.makeRotationY(p.yaw).setPosition(p.x,B1+.045,p.z))
    }
    marks.renderOrder=rim?10:11
    marks.raycast=()=>{}
    g.add(marks)
  }
  const mark=group(g)
  function ring(inner:number,outer:number,color:number,opacity:number,depth:number){
    const m=mesh(mark,new T.RingGeometry(inner,outer,48),new T.MeshBasicMaterial({
      color,transparent:true,opacity,depthWrite:false,depthTest:false,side:T.DoubleSide,toneMapped:false,
    }))
    m.rotation.x=-Math.PI/2
    m.castShadow=m.receiveShadow=false
    m.renderOrder=depth
  }
  ring(0,.431,0x16364a,.79,12)
  ring(.357,.426,0xffffff,.98,13)
  ring(0,.211,0xffb34c,1,14)
  return (x:number,z:number)=>mark.position.set(x,B1+.05,z)
}

export function gardenVisitor(above:T.Group,below:T.Group){
  const onPath=group(above),under=group(below)
  let actor:ReturnType<typeof resident>|undefined, target:ReturnType<typeof projection>|undefined
  return (v:Frame)=>{
    const active=v.focus==='stroll'
    onPath.visible=active&&v.place==='site'
    under.visible=active&&v.place==='garage'
    if(!active)return
    const p=strollAt(v.progress)
    if(onPath.visible){
      actor??=resident(onPath)
      const y=gardenRing.y+.012
      actor(y,v.time,{...p,look:.28+.12*Math.sin(p.steps*.47),nod:.045,reach:0,lean:.025*p.pace},true,y,'stroll')
    }
    if(under.visible){
      target??=projection(under)
      target(p.x,p.z)
    }
  }
}
