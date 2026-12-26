import { B1, hub, type P } from '../plan'

// The straight ramp loses 5.2 m over 39 m. Each 4 m transition has
// half the average gradient of the central run and a continuous tangent.
export const ramps = [
  { x: -40.75, z: 44.4, sign: -1 },
  { x: 54.75, z: -36.4, sign: 1 },
] as const
export const run = 39, end = 4, grade = -B1 / (run - end)
export const rampY = (s: number): number => {
  if (s <= 0) return 0
  if (s >= run) return B1
  if (s < end) return -grade * s * s / (2 * end)
  if (s > run - end) return B1 - rampY(run - s)
  return -grade * (s - end / 2)
}
// The vehicle stays centred in the inbound lane. Its axis differs
// from both the controller pedestal and the boom pivot at the curb.
const R = 6, laneZ = -8, startZ = 50, cx = ramps[0].x + 1.75, dx = hub.parking[0]
const approach = startZ - laneZ - R, arc = Math.PI * R / 2
const aisle = dx - cx - 2 * R, finish = hub.parking[2] - laneZ - R
export const distance = approach + arc * 2 + aisle + finish
const ease = (t: number) => {
  // Nearly constant speed down the ramp, more time to steer into the bay.
  const u = Math.min(1, Math.max(0,t))
  return u * (1.22 + u * (.56 - u * .78))
}

function path(s: number) {
  if (s < approach) return { x:cx, z:startZ - s, yaw:Math.PI }
  s -= approach
  if (s < arc) {
    const a=s/R
    return { x:cx+R*(1-Math.cos(a)), z:laneZ+R*(1-Math.sin(a)), yaw:Math.PI-a }
  }
  s -= arc
  if (s < aisle) return { x:cx+R+s, z:laneZ, yaw:Math.PI/2 }
  s -= aisle
  if (s < arc) {
    const a=s/R
    return { x:dx-R*(1-Math.sin(a)), z:laneZ+R*(1-Math.cos(a)), yaw:Math.PI/2-a }
  }
  return { x:dx, z:laneZ+R+s-arc, yaw:0 }
}

/** Centre at the tyre contact plane. Average the two axles at grade changes. */
export function carPose(t: number) {
  const s = distance * ease(t)
  const { x, z, yaw }=path(s)
  const d=s-(startZ-ramps[0].z)
  const a=rampY(d+1.36), b=rampY(d-1.36)
  const y=(a+b)*.5
  return { x,y,z,yaw,pitch:Math.atan2(b-a,2.72),s }
}

/** Left-hand seat. The driver's gaze leads a turn slightly. */
export function drivePose(t: number): {eye:P; target:P} {
  const {x,y,z,yaw,pitch,s}=carPose(t)
  const ahead=path(s+2.4)
  const g=yaw*.68+ahead.yaw*.32
  const forward=1.22*Math.sin(pitch)-.117*Math.cos(pitch)
  const eye:P=[x+.32*Math.cos(yaw)+forward*Math.sin(yaw),y+.018+1.22*Math.cos(pitch)+.117*Math.sin(pitch),z-.32*Math.sin(yaw)+forward*Math.cos(yaw)]
  return { eye, target:[eye[0]+8*Math.sin(g),eye[1]-8*Math.tan(pitch+.054),eye[2]+8*Math.cos(g)] }
}

/** The trip covers the same road in the 27 s driving chapter and the condensed evening montage. */
export function instrument(t:number) {
  const u=Math.max(0,Math.min(1,t))
  const a=carPose(u)
  const speed=Math.round(distance*(1.22+1.12*u-2.34*u*u)*3.6/(27*Math.cos(a.pitch)))
  const turn=(path(a.s-1.454).yaw-path(a.s+1.454).yaw)*3.84
  return {speed,turn}
}

// Convert plan distances back to the progress scale used by the cockpit,
// maps and transport bar. It is intentionally slower near the parking bay.
export function driveAt(s:number){
  if(s<=0)return 0
  if(s>=distance)return 1
  let a=0,b=1
  for(let i=0;i<28;i++){
    const mid=(a+b)*.5
    if(distance*ease(mid)<s)a=mid
    else b=mid
  }
  return (a+b)*.5
}
export const landmarks={
  entrance:driveAt(startZ-ramps[0].z),
  middle:driveAt(startZ-ramps[0].z+run*.5),
  trench:driveAt(startZ-6.83),
  aisle:driveAt(approach+arc+.5*aisle),
  parking:1,
}
