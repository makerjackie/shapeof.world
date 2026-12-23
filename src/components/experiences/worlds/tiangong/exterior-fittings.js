// Features resolved on the zenith side in the three Shenzhou-16
// fly-around images. Coordinates are estimates on the cylinder, in metres
// from the port and radians from local +X. They carry no equipment IDs.
import {box,group,rod,surface} from './kit.js'

export const mengtianSkin={bands:[3.44,5.82],upperLayout:true}
export const circularSites=[[2.14,1.79,.985],[4.63,2.608,.84]]

export function mengtianPlates(g,m){
 // Narrow vertical plate next to a pair of shorter adjoining panels.
 const outline=(z,a,w,h,colour)=>{
  const frame=surface(g,z,2.1,a)
  box(frame,m.edge,0,.006,0,w,.084,h)
  box(frame,colour,0,.057,0,w-.048,.024,h-.051)
  for(const s of [-1,1])box(frame,m.silver,(w-.055)*.5*s,.064,0,.021,.03,h-.042)
  return frame
 }
 const tab=outline(6.43,.97,.63,.753,m.lacquer)
 box(tab,m.gray,.217,.084,0,.057,.018,.657)
 box(tab,m.foil,.048,.078,.219,.161,.019,.194)
 for(const s of [-1,1]){
  const panel=outline(5.56,1.674+s*.104,.432,.483,m.foil)
  box(panel,m.silver,0,.092,.159,.392,.058,.063)
  box(panel,m.lacquer,0,.102,-.107,.341,.034,.115)
 }
 const bar=outline(5.65,2.045,.234,.789,m.gray)
 box(bar,m.silver,0,.101,0,.097,.065,.733)
 for(const [z,a] of [[4.12,1.8],[6.62,2.34]]){
  const mount=outline(z,a,.248,.265,m.silver)
  box(mount,m.gray,0,.088,.013,.143,.044,.131)
 }
}

// Two fine bent projections at the rear of Tianhe. In the 1778 px
// overhead image the elbows are close to (907,589) and (908,697).
// Only their silhouettes are legible. Height and brackets are inferred.
export function aftRods(g,m){
 for(const s of [-1,1]){
  const a=group(g,0,-.46,13.407)
  box(a,m.edge,2.017*s,0,0,.169,.26,.235)
  box(a,m.lacquer,2.109*s,0,0,.09,.157,.166)
  rod(a,m.silver,[2.116*s,0,0],[2.379*s,0,0],.056,10)
  rod(a,m.lacquer,[2.346*s,0,0],[2.946*s,0,0],.029,10)
  box(a,m.silver,2.946*s,0,0,.079,.075,.076)
  rod(a,m.lacquer,[2.946*s,0,0],[2.946*s,0,.291],.035,10)
 }
}
