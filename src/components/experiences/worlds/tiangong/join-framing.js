import {map,mix,pi} from './kit.js'

// Hands-on docking only. Look back at Tianhe from the incoming lab.
// Distances in these compositions are a field of view, not flight data.
export function joinFraming(width,height,small,lateral){
 const low=small?map(height,730,635):0
 const fov=small?46:34.5
 const focal=.5/Math.tan(fov*pi/360)
 const shift=small?0:lateral?mix(.435,.381,map(width,690,820)):.337
 const roll=small?.036:.062
 const yaw=small?-.249:-.335
 const pitch=small?mix(.56,.387,low):lateral?.416:.486
 // Sky rotation used to keep the horizon below the copy.
 const horizon=small?mix(.411,.36,low):lateral?.286:.342
 // Required horizontal and vertical spans at the focal plane in metres,
 // point to look at in the station plane, then its height on the screen.
 const frame=(span,tall,x,z,y,angle=pitch,bearing=yaw)=>({
  radius:Math.max(span*height/width,tall)*focal,offset:[x,0,z],
  shift,rise:1-2*y,pitch:angle,yaw:bearing,roll,fov,az:1.41,lift:pi-angle-horizon
 })
 // These views do not move with the user's hand. Only the projected grip
 // and the module should change as the user traces out a quarter circle.
 const wait=small?frame(30.8,57.5,mix(1.27,.56,low),-12,.539):frame(64,lateral?43:38,0,-11,.478)
 const around=small?frame(49,60,11.4,0,.54):frame(82,46,12,0,.458)
 const spin=small?frame(45,57,0,0,.54):frame(75,45,0,0,.46)
 const entry=small?frame(32,62,.9,-14,.562):frame(68,47,0,-15,.476)
 const first=small?frame(40,73.5,3,-4,mix(.566,.598,low)):frame(lateral?111:98,56,0,-6,.456)
 const port=small?frame(20,41,mix(2.64,.72,low),1.6,.602,mix(.168,.123,low),-.366):frame(46,28,3,1,.449)
 const second=small?frame(47,102,-1.2,-3,mix(.558,.594,low)):frame(lateral?107:104,lateral?72:67,0,-5,lateral?.426:.448)
 const joined=small?frame(57,81,mix(-2.25,-3.12,low),-3,.555,mix(.777,.687,low))
  :frame(lateral?100:94,lateral?51.7:56,-1,-5,lateral?.464:.492,lateral?.448:.616)

 function between(a,b,t,tilt=t){
  if(t<=0&&tilt<=0)return a
  if(t>=1&&tilt>=1)return b
  const angle=mix(a.pitch,b.pitch,tilt)
  return {
   radius:mix(a.radius,b.radius,t),offset:[mix(a.offset[0],b.offset[0],t),0,mix(a.offset[2],b.offset[2],t)],
   shift,rise:mix(a.rise,b.rise,t),pitch:angle,yaw:mix(a.yaw,b.yaw,tilt),roll,fov,az:1.41,lift:pi-angle-horizon
  }
 }

 return (stage,value,side,elapsed)=>{
  switch(stage){
   case 'side':return side<.5?between(wait,around,map(side,0,.44)):between(around,spin,map(side,.565,.98))
   case 'spin':return spin
   case 'front':return value<.58?between(entry,wait,map(value,.29,.57)):between(wait,first,map(value,.582,.975))
   case 'turnW':return first
   case 'come':
    // Dip to the port first. Back away as Mengtian comes into view, then
    // tilt up once the approaching array is clear of the phone caption.
    if(value<=2.08)return between(first,port,map(elapsed,0,.89))
    return between(port,second,map(value,2.08,2.835),map(value,2.318,2.74))
   case 'turnM':return second
   case 'done':return between(second,joined,map(elapsed,0,.95))
   default:return wait
  }
 }
}
