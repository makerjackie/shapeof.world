// Cargo airlock, local +Z along Mengtian away from the node, -Y to Earth.
// Only the end of a transfer is modelled. The inner door is closed and
// chamber pressure reduced before the curved outer hatch may move.
// https://www.cmse.gov.cn/xwzx/202211/t20221107_51364.html
// https://www.cmse.gov.cn/hdjl/bszjhd/bjzl/202211/t20221107_51360.html
import * as T from 'three'
import {box,cyl,group,metal,pi,rod,torus,weld,cable,sin,cos,map,clamp,mesh} from './kit.js'

export function transfer(t){
 const innerOpen=1-map(t,.018,.225)
 const equalized=map(t,.25,.434)
 const outerOpen=innerOpen===0&&equalized===1?map(t,.462,.692):0
 const extend=outerOpen===1?map(t,.707,.977):0
 return {innerOpen,outerOpen,extend,stage:t<.25?0:t<.462?1:t<.707?2:3}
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
export function freight(pivot,m){
 const shell=group(pivot),near=group(shell),far=group(shell)
 const r=1.966,width=1.2,alpha=Math.asin(width/2/r)
 const door=group(shell),inward=group(shell,-.72,0,-1.478),car=group(shell),rail=group(shell)
 const honey=metal(0xd3a052,.53,.36),velvet=metal(0x242c36,.15,.82,{side:T.DoubleSide})
 const multi=m.sheet.clone();multi.side=T.DoubleSide
 for(const s of [-1,1]){
  const g=s>0?near:far
  sector(g,multi,r,s>0?alpha:-pi,s>0?pi:-alpha,-1.42,1.42)
  sector(g,velvet,r-.058,s>0?alpha:-pi,s>0?pi:-alpha,-1.42,1.42)
  for(const e of [-1,1]){
   sector(g,multi,r,s>0?0:-pi,s>0?pi:0,1.032*e-.408,1.032*e+.408)
   sector(g,m.gray,r+.008,s>0?0:-1.25,s>0?.49:0,.76*e-.071,.76*e+.071)
   sector(g,m.silver,r+.015,s>0?0:-1.25,s>0?.49:0,.76*e-.022,.76*e+.022)
   sector(g,honey,r+.005,s>0?0:-pi,s>0?pi:0,1.34*e-.021,1.34*e+.021)
  }
  // Structural frame with an open, Earth-facing port. No cylinder
  // crosses over the aperture or the telescoping carriage.
  box(g,m.foil,s*.694,-1.682,0,.171,.337,1.43,.05)
  for(const z of [-1,1])box(g,m.rim||m.edge,s*.325,-1.71,z*.701,.65,.26,.123)
  const side=group(g,1.979*s,.261,.1)
  box(side,m.gray,0,0,0,.21,1.14,2.47)
  for(let i=-1;i<=1;i++)for(let j of [-1,1]){
   box(side,m.lacquer,.136*s,j*.27,i*.781,.11,.515,.756)
   box(side,i?m.silver:m.foil,.209*s,j*.27,i*.781,.065,.368,.568)
   box(side,m.black,.244*s,j*.27,i*.781,.027,.102,.331)
  }
  for(let i=-1;i<=1;i++){
   const e=group(g,s*.475,1.892,i*.737)
   e.rotation.z=-s*.236
   box(e,m.lacquer,0,0,0,.872,.183,.667)
   box(e,m.gray,0,.1,0,.67,.064,.49)
   box(e,m.silver,0,.16,0,.48,.059,.344)
   for(let n of [-1,1])box(e,m.rail,.331*n,.103,0,.037,.086,.558)
  }
  // Inner bulkhead right beside the working compartment.
  box(far,m.gray,s*1.271,0,-1.508,1.104,1.73,.074)
  box(far,m.gray,0,s*1.173,-1.508,1.69,.932,.073)
  box(far,honey,s*.712,0,-1.453,.06,1.562,.061)
  box(far,honey,0,s*.758,-1.453,1.42,.068,.061)
  for(let n of [-1,1])box(far,m.rail,s*.45,.733,n*.364,.056,1.86,.064)
 }
 box(inward,m.silver,.699,0,0,1.394,1.483,.102,.044)
 box(inward,m.lacquer,.699,0,.047,1.29,1.35,.078,.032)
 cyl(inward,m.gray,.099,.148,.032,.148,.703,0,24)
 cyl(inward,m.glass,.122,.114,.023,.114,.703,0,24)
 for(let s of [-1,1])rod(inward,m.rail,[.005,.482*s,0],[.005,.694*s,0],.05,12)
 // Radius and direction of slide are illustrative.
 sector(door,multi,2.035,-.359,.359,-.716,.716)
 sector(door,velvet,1.991,-.358,.358,-.712,.712)
 for(let s of [-1,1]){
  sector(door,m.edge,2.041,-.358,.358,.691*s-.025,.691*s+.025)
  const g=group(door);g.rotation.z=.343*s
  box(g,m.edge,0,-2.013,0,.058,.084,1.421)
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
  box(rail,m.silver,s*.311,.0,0,.126,2.7,.186)
  box(rail,m.edge,s*.311,.0,.106,.092,2.699,.05)
 }
 const end=group(car,0,-.239,0);end.rotation.x=pi/2
 cyl(end,m.gray,0,.212,.087);torus(end,m.rail,.042,.178,.016)
 cyl(end,m.silver,.083,.061,.143);cyl(end,m.gray,.166,.091,.043)
 for(const obj of [car,door,inward,near,far,rail])weld(obj)
 return (off,t=.25,cut=false)=>{
  shell.position.z=off+10.271
  near.visible=!cut
  const {innerOpen,outerOpen,extend}=transfer(t)
  inward.rotation.y=-1.495*innerOpen
  door.rotation.z=-.849*outerOpen
  car.position.y=-.619-extend*2.079
  rail.scale.y=.552+.431*extend
  rail.position.y=car.position.y+.349+1.35*rail.scale.y
 }
}
