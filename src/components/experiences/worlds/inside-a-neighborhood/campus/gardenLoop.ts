import { bays, parkedByBay, pillars } from './layout'

// The centre line is shared with the paved ring and both planter curbs.
// Distances in metres, starting at the path beside the pergola.
export const gardenRing={x:9,z:21,rx:8.56,rz:6.94,y:.041}
const {x,z,rx,rz}=gardenRing
const slices=360,delta=Math.PI*2/slices
const stations=[0]
for(let i=1;i<=slices;i++){
  const a=i*delta-Math.PI/2,b=a-delta
  const step=Math.hypot(rx*(Math.cos(a)-Math.cos(b)),rz*(Math.sin(a)-Math.sin(b)))
  stations.push(stations[i-1]+step)
}
export const circuitLength=stations[slices]
const speed=1.26, ramp=1.1
export const strollDuration=circuitLength/speed+ramp

export function strollAt(progress:number){
  const time=Math.max(0,Math.min(1,progress))*strollDuration
  const edge=Math.min(time,strollDuration-time)
  const pace=Math.min(1,edge/ramp)
  const eased=speed*edge**2/(2*ramp)
  const steps=edge<ramp?(time<ramp?eased:circuitLength-eased):speed*(time-ramp*.5)
  return {...onCircuit(steps),pace}
}

export function onCircuit(steps:number){
  let lo=0,hi=slices
  while(hi-lo>1){
    const mid=(hi+lo)>>1
    if(stations[mid]<steps)lo=mid
    else hi=mid
  }
  const a=delta*(lo+(steps-stations[lo])/(stations[hi]-stations[lo]))-Math.PI/2
  const c=Math.cos(a),s=Math.sin(a)
  const yaw=Math.atan2(-rx*s,rz*c)
  return {x:x+rx*c,z:z+rz*s,steps,yaw,c,s}
}

const nearbyBays=bays.filter(b=>Math.abs(b.x-x)<rx+2&&Math.abs(b.z-z)<rz+3)
const nearbyColumns=pillars.filter(p=>Math.abs(p.x-x)<rx+8&&Math.abs(p.z-z)<rz+8)
export function underfoot(progress:number){
  const at=strollAt(progress)
  const bay=nearbyBays.find(b=>Math.abs(b.x-at.x)<=b.width/2&&Math.abs(b.z-at.z)<=b.depth/2)
  const occupied=!!(bay&&parkedByBay[bay.index-1].car)
  const pillar=nearbyColumns.reduce((a,b)=>Math.hypot(a.x-at.x,a.z-at.z)<=Math.hypot(b.x-at.x,b.z-at.z)?a:b)
  const distance=Math.hypot(pillar.x-at.x,pillar.z-at.z)
  const column=Math.max(Math.abs(pillar.x-at.x),Math.abs(pillar.z-at.z))<=.305
  const aisle=at.z>21.18&&at.z<26.82
  return {...at,bay,occupied,pillar,distance,column,aisle}
}
