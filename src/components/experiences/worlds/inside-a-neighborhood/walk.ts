import { B1, DECK, hub, type P } from './plan'
import { bound, lerp, smooth } from './model'

type XZ=[number,number]
const pi=Math.PI
const [liftX,,liftZ]=hub.lift
const landingZ=-6.09
const gap=landingZ-liftZ
const blend=([x,z]:XZ,[u,w]:XZ,f:number):XZ=>[lerp(x,u,f),lerp(z,w,f)]
const bearing=([x,z]:XZ,[u,w]:XZ)=>Math.atan2(u-x,w-z)
const angle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
function dist([x,z]:XZ,[u,w]:XZ){return Math.hypot(x-u,z-w)}

/** Arc length drives the feet and the tracking shot. Fillets keep the carrier
 * on the pedestrian strip, including its dogleg around the plant room. */
function rail(points:XZ[],radius:number) {
  const route:XZ[]=[points[0]],lengths=[0]
  function add(p:XZ){
    const m=dist(route[route.length-1],p)
    if(m>.00001) {route.push(p);lengths.push(lengths[lengths.length-1]+m)}
  }
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1]
    const r=Math.min(dist(a,b)*.45,dist(b,c)*.45,radius)
    const start=blend(b,a,r/dist(a,b)),end=blend(b,c,r/dist(b,c))
    for(let n=0;n<=15;n++){
      const k=n/15
      add(blend(blend(start,b,k),blend(b,end,k),k))
    }
  }
  add(points[points.length-1])
  const length=lengths[lengths.length-1]
  function at(s:number):XZ {
    if(s<=0)return route[0]
    if(s>=length)return route[route.length-1]
    let lo=0,hi=route.length-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(lengths[mid]<s)lo=mid
      else hi=mid
    }
    return blend(route[lo],route[hi],(s-lengths[lo])/(lengths[hi]-lengths[lo]))
  }
  return {length,at,yaw:(s:number)=>bearing(at(s-.31),at(s+.32))}
}
const carX=hub.parking[0]-1.50, chargeZ=3.23
const garage=rail([[carX,chargeZ],[carX,5.82],[-8.22,5.82],[-8.22,-11.31],[-5.42,-11.31],
  [-5.42,-13.55],[.02,-13.55],[.02,landingZ],[liftX,landingZ]],1.16)
const hall=rail([[liftX,landingZ],[-.105,landingZ],[-.105,-4.982]],.60)
const entry=rail([[-.105,-4.982],[-.105,-3.343],[.455,-2.973],[.518,-1.779]],.62)

// Nearly constant speed, except for the first and last few steps.
function traverse(t:number,start:number,end:number,ramp:number){
  const u=bound((t-start)/(end-start))
  return (u<ramp?.5*u*u/ramp:u>1-ramp?1-ramp-.5*(1-u)**2/ramp:u-ramp*.5)/(1-ramp)
}
const walking=(s:number,len:number)=>smooth(s,0,.52)*smooth(len-s,0,.52)
const walkDistance=(t:number)=>traverse(t,.247,.415,.035)*garage.length
const upperDistance=(t:number)=>traverse(t,.663,.700,.115)*hall.length
const entryDistance=(t:number)=>traverse(t,.705,.747,.19)*entry.length

export type Stance = {
  x:number; z:number; yaw:number; steps:number; pace:number
  look:number; nod:number; reach:number; hand?:P; lean:number
}

/** A single local frame, facing +z. All hand targets are relative to the
 * floor but in world x/z, so they remain attached to the rotating lock. */
export function residentStep(t:number):Stance {
  if(t<.247){
    const walk=traverse(t,.215,.228,.18)
    const reach=smooth(t,.224,.235)*(1-smooth(t,.238,.245))
    return {x:carX,z:lerp(2.28,chargeZ,walk),yaw:smooth(t,.222,.230)*pi/2,
      steps:.95*walk,pace:walking(walk,1),look:.31*smooth(t,.215,.222)*(1-smooth(t,.222,.230)),
      nod:.47*reach,reach,hand:[-14.10,.726,3.444],lean:reach*.56}
  }
  if(t<.415) {
    const s=walkDistance(t), [x,z]=garage.at(s)
    const heading=garage.yaw(s), turn=angle(heading,pi,smooth(s,garage.length-.71,garage.length))
    const yaw=angle(pi/2,turn,smooth(s,0,.42))
    return {x,z,yaw,steps:s,pace:walking(s,garage.length),
      look:(angle(yaw,garage.yaw(Math.min(garage.length,s+.57)),.46)-yaw)*walking(s,garage.length),nod:0,reach:0,lean:0}
  }
  if(t<.663){
    const a=(t-.415)/.248
    const entering=smooth(a,0,.08),leaving=smooth(a,.93,1)
    const s=gap*(entering+leaving)
    const yaw=pi*(1-smooth(a,.055,.128))-.51*smooth(a,.98,1)
    return {x:liftX,z:landingZ-gap*(entering-leaving),yaw,
      steps:s,pace:walking(s<gap?s:s-gap,gap),
      look:-.24*smooth(a,.039,.075)*(1-smooth(a,.095,.16)),
      nod:-.13*smooth(a,.18,.27)*(1-smooth(a,.78,.89)),reach:0,lean:0}
  }
  if(t<.705) {
    const s=upperDistance(t),[x,z]=hall.at(s)
    const yaw=angle(-.51,hall.yaw(s),smooth(s,0,.48))
    const reach=smooth(t,.698,.705)
    return {x,z,yaw,steps:s,pace:walking(s,hall.length),look:-.19*reach,nod:.31*reach,
      reach,hand:[-.341,1.05,-4.588],lean:.086*reach}
  }
  const s=entryDistance(t), [x,z]=entry.at(s)
  const yaw=entry.yaw(s), reach=1-smooth(t,.709,.715)
  const turn=1.48*smooth(t,.705,.720)
  return {x,z,yaw,steps:s,pace:walking(s,entry.length),look:-.19*reach,nod:.31*reach,
    reach,hand:[.506-.847*Math.cos(turn)-.11*Math.sin(turn),1.05,-4.478+.847*Math.sin(turn)-.11*Math.cos(turn)],
    lean:(.086+.090*smooth(t,.705,.709))*reach}
}

/** The final two short walks have a pause to set down the backpack. */
export function roomSteps(t:number){
  const cross=smooth(t,.747,.763),walk=smooth(t,.777,.800)
  const gait=(u:number)=>Math.min(1,4.5*Math.min(u,1-u))
  return {cross,walk,steps:1.658*cross+2.04*walk,pace:gait(cross)+gait(walk)}
}

export const stride=1.334
/** Changes on each new foot contact, with separate indices for each walk. */
export function footfall(t:number){
  if(t<.215||t>=.800)return -1
  const {steps,pace}=t<.747?residentStep(t):roomSteps(t)
  if(pace<.07)return -1
  const leg=t<.247?0:t<.415?1:t<.663?2:t<.705?3:t<.747?4:t<.777?5:6
  return 100*leg+Math.floor(2*steps/stride)
}

/** The camera follows the painted turns at shoulder height. It crosses the
 * B1 entrance through its actual opening and stays in the corridor upstairs. */
export function walkPose(t:number):{eye:P;target:P;fov:number} {
  const {x,z}=residentStep(t)
  if(t<.415){
    const s=walkDistance(t)
    const start=smooth(t,.26,.281), leave=smooth(t,.241,.259)
    const bend=smooth(t,.347,.355)*(1-smooth(t,.356,.365))
    const orbit=smooth(t,.215,.235)
    const [a,b]=garage.at(s-3.22)
    const [cx,cz]=blend([lerp(-16.73,-15.41,orbit)-1.02*leave,lerp(8.26,7.21,orbit)+1.25*leave],
      [a+.987*bend,b+.197*bend],start)
    const tx=lerp(-14.18,x,smooth(t,.224,.251)), tz=lerp(3.27,z,smooth(t,.224,.251))
    return {eye:[cx,B1+2.166,cz],target:[tx,B1+1.014,tz],fov:60+14*bend}
  }
  const through=smooth(t,.713,.747)
  const turn=smooth(t,.672,.69)*(1-smooth(t,.694,.706))
  const cx=6.21-3.21*smooth(t,.664,.689)-2.69*smooth(t,.688,.704)
    -.934*smooth(t,.716,.730)+.508*smooth(t,.731,.745)
  const cy=lerp(1.825,1.546,through)+.58*turn
  const cz=-6.98-.166*smooth(t,.664,.691)-.898*smooth(t,.696,.705)+4.37*through
  return {eye:[cx,DECK+cy,cz],target:[x,DECK+1.049,z],
    fov:62+10*turn+18*through}
}
