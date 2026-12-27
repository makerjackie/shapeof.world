import { B1, floorY, HEIGHT, hub, LEVELS, ROOF, type P } from '../plan'

/** A compact 1:1 traction system. One suspension end is fixed to each moving frame. */
type Wheel = {x:number; y:number; r:number}
export const liftX=hub.lift[0], liftZ=hub.lift[2]
export const returnX=liftX+1.54, top=floorY(LEVELS)
export const machineSlab=ROOF+1.45
export const drive:Wheel={x:liftX+.45,y:machineSlab+1.14,r:.45}
export const redirect:Wheel={x:returnX-.30,y:machineSlab+.48,r:.30}
export const carHitch=2.86, returnHitch=2.36
export const ropeZ=[-.06,-.03,0,.03,.06].map(z=>z+liftZ)
const dx=redirect.x-drive.x, dy=redirect.y-drive.y
/** Outward normal at both ends of the straight tangent between the sheaves. */
export const tangent=Math.atan2(dy,dx)+Math.acos((drive.r-redirect.r)/Math.hypot(dx,dy))
export const clamp01=(x:number)=>Math.max(0,Math.min(1,x))
export const clampY=(y:number)=>Math.max(B1, Math.min(top,y))

export function bendPath(z:number):P[] {
  const points:P[]=[]
  function wrap(w:Wheel,a:number,b:number,n:number) {
    for(let i=0;i<=n;i++){
      const t=a+(b-a)*i/n
      points.push([w.x+w.r*Math.cos(t),w.y+w.r*Math.sin(t),z])
    }
  }
  wrap(drive,Math.PI,tangent,29)
  wrap(redirect,tangent,0,11)
  return points
}

const first=floorY(1)
export function nearestFloor(y:number) {
  return y<(B1+first)*.5 ? 0 : Math.max(1,Math.min(LEVELS,Math.round((y-first)/HEIGHT)+1))
}

export function motion(y:number,doors:number) {
  const cabin=clampY(y), counterweight=B1+top-cabin, floor=nearestFloor(cabin)
  // Show a landing door only at the level the car is actually aligned with.
  const opening=Math.abs(floorY(floor)-cabin)<.012 ? clamp01(doors) : 0
  return {
    cabin,counterweight,floor,opening,
    driven:-(cabin-B1)/drive.r, free:-(cabin-B1)/redirect.r,
    toCar:drive.y-cabin-carHitch, toCounter:redirect.y-counterweight-returnHitch,
  }
}

/** Flights along z with paired switchbacks and an intermediate platform. */
export function flights(floor:number){
  const basement=floor===0, y=floorY(floor), rise=floorY(floor+1)-y
  const counts=basement?[9,8,9,8]:[9,9]
  const h=rise/counts.reduce((a,b)=>a+b,0)
  let at=y
  return counts.map((n,i)=>{
    const start=at, end=at+n*h
    const dir=i%2===0?-1:1
    const z=dir<0?-6.38:-8.62
    at=end
    return {start,end,h,n,dir,z,tread:2.24/(n-1)}
  })
}

export const raftTop=-5.25, raftBase=-6.85, toe=-29.35
export const pileX=Array.from({length:8},(_,i)=>-4.5+i*3)
export const pileZ=Array.from({length:5},(_,i)=>-9.3+i*3)
export const pileRadius=.45
export const belowLiftPit=(x:number,z:number)=>z<-8&&x>=1.5&&x<=7.5

/** The last 0.1 m of the shaft is within the raft. */
export const shaftTop=raftBase+.10

export const structureY={top:ROOF-.06,undercroft:first-.18,roof:machineSlab+2.98}
export const stairX=[-4.34,16.34]
export const lift2X=6.84
export const rear=-10.8, front=-7.61, facing=-4.50
export const floorStep=.18, slab=.12, finish=.06
export const targetJoint:P=[5.9,-.12,-1.25]
