// Cargo airlock, local +Z along Mengtian away from the node, -Y to Earth.
// The transfer arm reaches the working cabin and turns 90 degrees
// to face the outer door. Wang et al. fig. 12 shows the endpoints.
// Pivot location, travel, drive and hinge geometry are illustrative.
// https://www.cmse.gov.cn/xwzx/202211/t20221107_51364.html
// https://www.cmse.gov.cn/hdjl/bszjhd/bjzl/202211/t20221107_51360.html
import * as T from 'three'
import {box,cyl,group,metal,pi,rod,torus,weld,sin,cos,map,mesh} from './kit.js'
import {innerDoor,outline} from './pressure-door.js'

// A view of a loaded carrier. Normalised times are for the illustration,
// including the timing of rotation relative to depressurisation.
export const phases=[0,.217,.368,.604,.771,1]
export const stowed=phases[3]
export function transfer(t){
 const home=1-map(t,.018,.209)
 const innerOpen=home===0?1-map(t,.226,.357):1
 const turn=innerOpen===0?map(t,.384,.579):0
 const equalized=map(t,.372,.59)
 const outerOpen=innerOpen===0&&turn===1&&equalized===1?map(t,.616,.76):0
 const extend=outerOpen===1?map(t,.787,.984):0
 let stage=0
 while(stage<phases.length-2&&t>=phases[stage+1])stage++
 return {innerOpen,outerOpen,turn,home,extend,stage}
}
function sector(g,m,r,a,b,z0,z1){
 const verts=[],uv=[],indices=[],segments=Math.max(3,Math.ceil((b-a)*25))
 for(let i=0;i<=segments;i++){
  const t=a+(b-a)*i/segments,u=(t+Math.PI)/6.283
  for(const z of [z0,z1]){
   verts.push(r*sin(t),-r*cos(t),z);uv.push(u,(z+1.85)/3.7)
  }
  if(i<segments){let k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3)}
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
 mesh(g,geo,m,0,0,0)
}
// Mengtian's payload bay, distinct from the airlock and its moving door.
// 2019 handbook fig. 6.2 places a fixed + a deployable deck on the
// zenith face and a second deployable deck beside the nadir hatch.
// The 3/2/3 pattern illustrates adapter sites, not installed experiments.
export const bayCentre=10.271
function exposureDeck(g,m,x,y,z){
 const deck=group(g,x,y,z)
 if(y<0)deck.rotation.z=pi
 box(deck,m.edge,0,0,0,1.96,.154,2.48)
 box(deck,m.lacquer,0,.085,0,1.91,.047,2.44)
 for(const s of [-1,1]){
  box(deck,m.silver,s*.917,-.071,0,.084,.183,2.5)
  box(deck,m.foil,0,-.101,s*1.19,1.93,.109,.088)
  rod(deck,m.silver,[-.89,-.139,s*1.14],[.86,-.139,0],.032)
 }
 for(let row=-1;row<=1;row++){
  const n=row===0?2:3
  for(let k=0;k<n;k++){
   const x=row*.614,z=(k-(n-1)*.5)*.787
   box(deck,m.gray,x,.117,z,.502,.051,.605)
   box(deck,m.foil,x,.156,z,.468,.039,.562)
   const seat=group(deck,x,.184,z);seat.rotation.x=-pi/2
   cyl(seat,m.silver,0,.178,.055,.178,0,0,12)
   torus(seat,m.edge,.032,.114,.014,0,0,16)
   for(const s of [-1,1])box(deck,m.white,x+.18*s,.196,z+.217,.066,.052,.082)
  }
 }
}
export function externalPlatforms(parent,m){
 const g=group(parent)
 // Both leaves extend away from Tianhe's arrays. Keep the underside
 // clear of the central cargo hatch and its sliding cover.
 for(const side of [1,-1]){
  const y=side*1.96
  exposureDeck(g,m,-2.59,y,bayCentre)
  // The sliding door sweeps past the middle of the nadir flank.
  // Attach the lower braces to the two end frames only.
  for(const offset of side>0?[-1.09,0,1.09]:[-1.09,1.09]){
   const z=bayCentre+offset
   cyl(g,m.silver,z,.117,.34,.117,-1.59,y)
   rod(g,m.edge,[-1.68,side*1.08,z],[-1.59,y,z],.078)
   rod(g,m.lacquer,[-1.68,side*1.11,z],[-2.54,side*1.84,z],.056)
  }
 }
 return weld(g)
}
// Keep the passage open into the adjoining work section. The near half
// of that section and the airlock skin are removed together in cutaway.
function workingSection(g,m,honey,liner){
 const edge=-4.6
 cyl(g,m.sheet,(1.265-bayCentre+edge)/2,2.1,edge+bayCentre-1.265,2.1,0,0,48)
 cyl(g,m.edge,1.04-bayCentre,1.22,.45,2.1)
 cyl(g,m.gray,.62-bayCentre,1.05,.46,1.22)
 sector(g,m.sheet,2.1,0,pi,edge,-1.51)
 sector(g,liner,2.033,0,pi,edge,-1.51)
 for(const y of [-1,1]){
  box(g,honey,0,2.07*y,-3.055,.045,.074,3.09)
  box(g,m.lacquer,.673,1.155*y,-3.09,1.32,.077,3.06)
  box(g,m.edge,.032,1.108*y,-3.09,.061,.087,3.06)
  for(let i=0;i<3;i++)box(g,m.silver,.689,1.096*y,-2.061-i*1.018,1.31,.034,.027)
 }
 for(let i=0;i<3;i++){
  const z=-2.055-i*1.023
  box(g,m.gray,1.343,0,z,.276,2.214,.995)
  for(const s of [-1,1]){
   box(g,m.white,1.193,.526*s,z,.055,1.016,.948)
   box(g,m.edge,1.144,.777*s,z-.246,.036,.058,.282)
  }
 }
}

function bulkhead(far,inward,m,honey){
 // A genuine opening in the partition, with the same curved corners as
 // in the walkable cabin. Keep the turntable clear of the door sweep.
 const opening=()=>outline(new T.Path(),1.269,1.331,.224)
 const wall=new T.Shape()
 wall.absarc(0,0,1.982,0,pi*2,false);wall.holes.push(opening())
 mesh(far,new T.ExtrudeGeometry(wall,{depth:.088,curveSegments:16,bevelEnabled:false}),m.gray,0,0,-1.557)
 const rim=outline(new T.Shape(),1.665,1.726,.391)
 rim.holes.push(opening())
 mesh(far,new T.ExtrudeGeometry(rim,{depth:.128,curveSegments:7,bevelEnabled:false}),honey,0,0,-1.578)
 const leaf=group(inward,-.74,0,0);leaf.rotation.y=pi
 innerDoor(leaf,{frame:m.silver,shell:m.lacquer},false)
 const seal=outline(new T.Shape(),1.367,1.438,.261)
 seal.holes.push(opening())
 mesh(leaf,new T.ExtrudeGeometry(seal,{depth:.053,curveSegments:7,bevelEnabled:false}),m.edge,0,0,-.048)
 for(const s of [-1,1]){
  rod(inward,m.rail,[0,.319*s,0],[0,.537*s,0],.047,12)
  box(leaf,m.gray,-.718,.423*s,.072,.109,.173,.089)
  for(let j=-2;j<=2;j++)box(leaf,m.edge,j*.204,.741*s,.128,.094,.074,.029)
 }
 for(const side of [leaf,group(inward,-.74,0,.018)]){
  const d=side===leaf?.197:0
  cyl(side,m.gray,d,.148,.032,.148,0,0,32)
  torus(side,m.silver,d+.012,.14,.012)
  cyl(side,side===leaf?0x390c08:m.glass,d+.022,.114,.019,.114,0,0,32)
 }
}

export function freight(pivot,m,cover){
 const shell=group(pivot),near=group(shell),far=group(shell)
 const r=1.966,width=1.2,alpha=Math.asin(width/2/r)
 const door=group(shell),inward=group(shell,.74,0,-1.627)
 const cradle=group(shell),car=group(cradle),rail=group(cradle),yoke=group(cradle)
 const work=cover?group(shell):null
 const honey=metal(0xd3a052,.53,.36),velvet=metal(0x242c36,.15,.82,{side:T.DoubleSide})
 const multi=m.sheet.clone();multi.side=T.DoubleSide
 for(const s of [-1,1]){
  const g=s<0?near:far
  sector(g,multi,r,s>0?alpha:-pi,s>0?pi:-alpha,-1.42,1.42)
  sector(g,velvet,r-.058,s>0?alpha:-pi,s>0?pi:-alpha,-1.42,1.42)
  for(const e of [-1,1]){
   sector(g,multi,r,s>0?0:-pi,s>0?pi:0,1.032*e-.408,1.032*e+.408)
   sector(g,m.gray,r+.008,s>0?0:-.49,s>0?1.25:0,.76*e-.071,.76*e+.071)
   sector(g,m.silver,r+.015,s>0?0:-.49,s>0?1.25:0,.76*e-.022,.76*e+.022)
   sector(g,honey,r+.005,s>0?0:-pi,s>0?pi:0,1.34*e-.021,1.34*e+.021)
  }
  // Structural frame with an open, Earth-facing port. No cylinder
  // crosses over the aperture or the telescoping carriage.
  box(g,m.foil,s*.694,-1.651,0,.171,.302,1.43,.05)
  for(const z of [-1,1])box(g,m.rim||m.edge,s*.325,-1.71,z*.701,.65,.26,.123)
  const side=group(g,1.979*s,.261,.1)
  box(side,m.gray,0,0,0,.21,1.14,2.47)
  for(let i=-1;i<=1;i++)for(let j of [-1,1]){
   box(side,m.lacquer,.136*s,j*.27,i*.781,.11,.515,.756)
   box(side,i?m.silver:m.foil,.209*s,j*.27,i*.781,.065,.368,.568)
   box(side,m.black,.244*s,j*.27,i*.781,.027,.102,.331)
  }
 }
 bulkhead(far,inward,m,honey)
 if(work){
  workingSection(work,m,honey,velvet)
  weld(work)
  work.visible=false
 }
 // Radius and direction of slide are illustrative.
 sector(door,multi,2.035,-.359,.359,-.716,.716)
 sector(door,velvet,1.991,-.358,.358,-.712,.712)
 for(let s of [-1,1]){
  sector(door,m.edge,2.041,-.358,.358,.691*s-.025,.691*s+.025)
  const g=group(door);g.rotation.z=.343*s
  box(g,m.edge,0,-2.022,0,.058,.076,1.421)
  for(let j=-2;j<=2;j++)box(g,m.lacquer,0,-2.063,j*.292,.123,.046,.117)
 }
 box(door,m.silver,0,-2.041,0,.464,.044,.224)
 box(door,m.ink||m.gray,0,-2.068,0,.258,.019,.054)
 // Instrument on a slide with a grapple fixture. It remains on the slide.
 box(car,m.silver,0,.354,0,.999,.143,1.072,.039)
 box(car,m.socket,0,.262,0,.876,.071,.98)
 box(car,honey,0,.022,0,.847,.42,.943,.031)
 box(car,m.lacquer,0,-.173,0,.841,.047,.937)
 for(let s of [-1,1]){
  box(car,m.white,s*.42,.035,0,.075,.541,1.011)
  box(car,m.foil,s*.28,-.223,0,.058,.076,.973)
  for(let j=-2;j<=2;j++)box(car,m.gray,s*.464,.03,j*.172,.027,.255,.099)
  // Twin telescoping members and transverse bracing, after fig. 12.
  for(const z of [-.124,.124])box(rail,m.silver,s*.344,.5,z,.066,1,.044)
  for(let k=0;k<4;k++){
   const y=k/4
   const z=(k%2?1:-1)*.124
   rod(rail,m.edge,[.344*s,y,z],[.344*s,y+.25,-z],.021)
   rod(rail,m.gray,[.344*s,y,z],[-.344*s,y+.25,z],.015)
   box(rail,m.lacquer,.344*s,y+.016,0,.089,.032,.289)
  }
 }
 // Transverse shaft ends on side brackets. No shaft crosses the load.
 for(const s of [-1,1]){
  const axle=group(s<0?near:far);axle.rotation.y=s*pi/2
  cyl(axle,m.edge,1.392,.096,1.136)
  const bearing=group(yoke);bearing.rotation.y=s*pi/2
  cyl(bearing,m.silver,.791,.204,.128)
  torus(bearing,m.rail,.849,.179,.019)
  cyl(bearing,honey,.822,.122,.102)
  cyl(bearing,m.edge,.866,.077,.038)
  for(let j=0;j<6;j++)cyl(bearing,m.gray,.864,.016,.032,.016,.147*sin(j*pi/3),.147*cos(j*pi/3),8)
  box(yoke,m.edge,.683*s,.29,0,.104,.739,.214)
  for(const z of [-.124,.124])rod(yoke,m.rail,[.687*s,.628,z],[.357*s,.628,z],.054)
 }
 // The fixed deck remains with the load compartment in a cutaway.
 exposureDeck(far,m,-.56,1.96,0)
 const end=group(car,0,-.239,0);end.rotation.x=pi/2
 cyl(end,m.gray,0,.212,.087);torus(end,m.rail,.042,.178,.016)
 cyl(end,m.silver,.083,.061,.143);cyl(end,m.gray,.166,.091,.043)
 for(const obj of [car,door,inward,near,far,rail,yoke])weld(obj)
 return (off,t=stowed,cut=false)=>{
  shell.position.z=off+bayCentre
  near.visible=!cut
  if(cover){cover.visible=!cut;work.visible=cut}
  const {innerOpen,outerOpen,turn,home,extend}=transfer(t)
  inward.rotation.y=-pi/2*innerOpen
  door.rotation.z=.849*outerOpen
  cradle.rotation.x=(1-turn)*pi/2
  car.position.y=-.619-2.12*home-2.079*extend
  rail.position.y=car.position.y+.42
  rail.scale.y=.652-rail.position.y
 }
}
