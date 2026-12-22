// Local axes are fixed to the three published T-configuration directions.
// Node, passage lengths, clearances and upright poses are illustrative.
// The forward frame is -Z, nadir is -Y, and Wentian is to starboard.
import {roomLength} from './equipment.js'
import {clamp,map,cos,sin} from './kit.js'
export const hub=3
export const doors=[1.61,2.235,2.235]
export const heading=[0,Math.PI*.5,-Math.PI*.5,0]
const centre=roomLength.map((d,i)=>doors[i]+d*.5)
export function pointInStation(i,[x,y,z]){
 if(i===0)return [x,y,centre[0]+z]
 if(i===1)return [centre[1]-z,y,x]
 if(i===2)return [z-centre[2],y,-x]
 return [x,y,z]
}
export function pointInRoom(i,[x,y,z]){
 if(i===0)return [x,y,z-centre[0]]
 if(i===1)return [z,y,centre[1]-x]
 if(i===2)return [-z,y,centre[2]+x]
 return [x,y,z]
}
export function rebase(old,next,a){return pointInRoom(next,pointInStation(old,a))}
export const inward=i=>i===0?-1:1
export const face=i=>inward(i)*roomLength[i]*.5
export const distanceIn=(i,z)=>(face(i)-z)*inward(i)
export const axisIn=(i,d)=>face(i)-inward(i)*d
export const hubAngles=[Math.PI,Math.PI*.5,-Math.PI*.5]
export const exits=[
 [[0,0,1.095],'进入天和'],[[1.095,0,0],'进入问天'],[[-1.095,0,0],'进入梦天'],
 [[0,0,-.84],'前向口 · 神舟十七号'],[[0,-.84,0],'径向口 · 空置'],[[0,.84,0],'出舱口 · 备用']
]
// Clip the head to a flared, circular aperture. The radius is intentionally
// smaller than the visible ring so peripheral rays never see its back face.
function limit(x,y,r){
 const k=Math.max(1,Math.hypot(x,y)/r)
 return [x/k,y/k]
}
export function transitBounds(i,x,y,z,ordinary){
 if(i===hub){
  z=Math.max(-.534,z)
  const side=Math.abs(x)>z
  const a=side?Math.abs(x):z
  const [b,c]=limit(side?z:x,y,.604-.303*map(a,.306,.713))
  return side?[clamp(x,-1.422,1.422),c,b]:[b,c,clamp(z,-.534,1.422)]
 }
 const d=distanceIn(i,z)
 if(d>.96)return ordinary(i,x,y,z)
 const wall=ordinary(i,x,y,z)
 const [a,b]=limit(wall[0],wall[1],.301+.71*map(d,.055,.97))
 const f=axisIn(i,Math.max(d,1.073-doors[i]))
 return [a,b,f]
}
export function transfer(i,[x,y,z]){
 if(i!==hub)return distanceIn(i,z)+doors[i]<1.181?hub:i
 if(z>=1.345)return 0
 if(Math.abs(x)>=1.345)return x>0?1:2
 return hub
}
// A glance centred on a side port should land inside the passage. Retain
// manual control over yaw, pitch, forward/back, strafe and elevation.
export function enterPassage(target,at,time){
 const k=clamp((time-.26)/.39)
 const d=doors[target]+(target===0?.735:.897)
 const u=Math.min(d,Math.max(0,time-.302)*1.648)
 const t=(1-map(time,.021,.581))
 const [x,y,z]=at
 return [x*t+u*sin(hubAngles[target]),y*t+.088*k,z*t-u*cos(hubAngles[target])]
}
