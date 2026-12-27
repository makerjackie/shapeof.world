import * as T from 'three'
import { bake, box, group, pipe, rod } from '../kit'
import { CH, port, type Frame, type P } from '../plan'
import { axial, centre, copper, enamel, fanX, iron, rim, rotor, services, slate, supports } from '../climate/core'

/** The selected floor owns the projecting platform. The permanent tower uses its own low-detail bay. */
export function condenser(parent:T.Group):(v:Frame)=>void {
  const slab=group(parent,undefined,'outdoor')
  box(slab,[2.83,-.123,4.972],[.86,.183,.944],0xdcd4c3,.014)
  box(slab,[2.83,-.183,5.444],[.83,.022,.013],0xaa9e88)
  bake(slab)
  const fit=group(parent,undefined,'outdoor'),run=group(fit),fixed=group(fit)
  const unit=group(fixed,centre)
  unit.scale.setScalar(.001)
  supports(unit,false)
  box(unit,[0,0,-59],[706,708,278],0xb9bcb1,16)
  box(unit,[0,343,0],[716,26,397],enamel,10)
  box(unit,[0,-327,0],[705,54,391],enamel,9)
  box(unit,[265,0,142],[171,653,99],enamel,9)
  box(unit,[-89,-4,85],[522,628,12],0x34464c,10)
  for(const s of [-1,1])box(unit,[-89+248*s,0,147],[28,663,89],enamel,7)
  for(const s of [-1,1])box(unit,[fanX,275*s,151],[492,94,78],enamel,8)
  for(let k=0;k<8;k++){
    box(unit,[353,103-48*k,0],[4,13,269],slate)
    const a=k*Math.PI/4
    rod(unit,[fanX,0,210],[fanX+229*Math.cos(a),229*Math.sin(a),199],3.6,iron,undefined,5)
  }
  for(let i=0;i<6;i++)rim(unit,[fanX,0,208-2*i],48+i*36,i===5?8:3.4,iron,32)
  axial(unit,[fanX,0,211],45,12,iron,24)
  box(unit,[265,205,194],[105,28,7],slate)
  const fan=rotor(unit,false)
  // Bake the fixed parts without absorbing the movable rotor.
  unit.remove(fan)
  for(const {x,outer,bore,jacket} of services){
    const offset=x*.001,dy=offset
    const [ax,ay,az]=port.ac,tx=centre[0]+offset
    // Follow links.ac–outdoor in the partition, over the balcony opening and
    // through a sleeved solid return beside the door. Two individually insulated tubes.
    const points:P[]=[[ax+offset,ay+dy,az],[-2.105+offset,2.55+dy,az],[-2.105+offset,2.55+dy,4.264],
      [tx,2.55+dy,4.264],[tx,.67,4.264],[tx,.67,4.599]]
    pipe(run,points,outer*.001,jacket,'outdoor',.081,7)
    pipe(run,points,bore*.001,copper,'outdoor',.081,6)
    rod(fixed,[tx,.67,4.597],[tx,.67,4.722],outer*.001,jacket)
    rod(fixed,[tx,.67,4.598],[tx,.67,4.93],bore*.001,copper)
    for(const z of [4.61,4.695])rod(fixed,[tx,.67,z],[tx,.67,z+.012],outer*.001+.002,slate)
  }
  box(fixed,[2.83,.67,4.6],[.121,.087,.022],0x827a6a,.009)
  bake(run);bake(fixed)
  const axis=group(fit,centre)
  axis.scale.setScalar(.001);axis.add(fan)
  return v=>{
    slab.position.y=-.68*v.explode
    fit.visible=v.peel<.18&&(!(v.mask&CH.structure)||v.step==='weight')
    if(!fit.visible)return
    fit.position.y=v.explode*4.52
    // Suppress the elevated run with the cutaway wall it follows.
    run.visible=v.roof>.66||v.explode>.02||v.camera[1]-v.y<1.15||v.focus==='ac'||!!(v.mask&CH.air)
    if(v.powered.ac)fan.rotation.z=-v.time*6.43
  }
}
