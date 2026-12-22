import {map,mix} from './kit.js'
// Piecewise animation around six public milestones. The slider uses
// stage indices and cannot be interpreted as elapsed time in orbit.
export function assemblyAt(u){
  const launch=i=>u<i+.025?-.4+map(u,i,i+.025)*.40:u<i+1?.419*map(u,i+.025,i+1):.419+.581*map(u,i+1,i+2)
  // The two transient end-on chapters show only primary assembly.
  // The last stop jumps to the actual two-visitor October 2023 configuration.
  const ships=u>4.12
  const dist=map(u,4.23,5)
  return {
   mt:launch(2),wt:launch(0),ships,
   depart:ships&&dist<.999?dist*39:-1,
   offset:[5*(map(u,1,2)-map(u,2,3.8)),0,6.9*(1-map(u,0,.65))],
   range:mix(.68,1.08,map(u,-.08,.8)),pitch:mix(.52,1.16,map(u,0,1.37))-.685*map(u,4,4.5),
   yaw:.45-.345*map(u,0,1.37)+.55*map(u,4,4.68)
  }
 }
