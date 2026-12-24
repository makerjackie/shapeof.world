// Repeated cues in the first, third and fourth Tiangong classes. Fittings
// are built in cabin coordinates, not drawn over the view.
import * as T from 'three'
import {box,cyl,group,metal,mesh,plane,cable,rod,torus,canvasTex,labelTex,pi,tau,sin,cos} from './kit.js'

export function flightMaterials(m){
 const woven=c=>metal(c,.018,.841,{map:m.fabric[1].map,bumpMap:m.fabric[1].bumpMap,bumpScale:.003})
 m.tape=metal(0xf3efdb,.02,.83)
 m.cobalt=woven(0x203d98);m.pouch=m.fabric[0]
 m.olive=metal(0x44452c,.01,.89)
 m.gasket=metal(0x24262b,.23,.69)
 m.bezel=metal(0xcac8be,.57,.33)
 m.blanket=woven(0xe9dfc8)
 m.safety=woven(0xf76b20)
 m.warn=metal(0xffffff,.03,.68,{map:canvasTex(192,72,(p,w,h)=>{
  p.fillStyle='#e9c845';p.fillRect(0,0,w,h)
  p.fillStyle='#221e16'
  for(let i=0;i<9;i++){
   p.beginPath();p.moveTo(i*30-43,h);p.lineTo(i*30+7,0);p.lineTo(i*30+20,0);p.lineTo(i*30-30,h);p.fill()
  }
  p.fillStyle='#e9c845';p.fillRect(12,13,w-24,h-26)
  p.fillStyle='#302917';p.fillRect(88,20,12,18);p.fillRect(88,42,12,8)
 })})
 m.digits=['I','II','III','IV'].map(value=>labelTex(value,'#faf8f5','#1e2b59',93))
}
export function rail(g,m,x,y,z,len,vertical=false,tone=m.blue){
 const b=group(g,x,y,z)
 if(vertical)b.rotation.z=pi/2
 rod(b,tone,[-len*.5,0,.04],[len*.5,0,.04],.016,10)
 for(const s of [-1,1]){
  const a=s*len*.5
  box(b,m.bezel,a,0,.017,.024,.031,.064,.004)
  rod(b,m.bezel,[a-s*.009,0,.04],[a+s*.019,0,.04],.018,9)
 }
}
// Sewn loops keep their actual width in silhouette.
export function webLoop(g,m,x,y,z,w,h,material=m.cobalt){
 const b=group(g,x,y,z)
 const geo=new T.BoxGeometry(1,1,1,14,1,1),p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const a=(p.getX(i)+.5)*pi,d=p.getY(i)*.007
  p.setXYZ(i,cos(a)*(w/2+d),sin(a)*(h+d),p.getZ(i)*.045+.003*sin(2*a))
 }
 // U runs from +X to -X, so reverse the profile normal.
 geo.scale(1,1,-1);geo.computeVertexNormals();mesh(b,geo,material)
 for(const s of [-1,1]){
  box(b,m.rim,s*w*.5,0,0,.023,.011,.054)
  box(b,m.bezel,s*w*.5,.009,0,.021,.014,.046)
 }
 return b
}
// Keep the centre of the three passable ports clear. The blue cover is
// pinched at the hinge and tilted out into the cabin.
export function portal(g,m,i,archive){
 const blue=m.cobalt
 for(const [z,r,thick,tone] of [[.021,.484,.081,m.shell],[.032,.436,.038,m.bezel],[.036,.403,.014,m.gasket],[.032,.538,.019,m.frame]]){
  torus(g,tone,z,r,thick,0,0,60)
 }
 for(let k=0;k<16;k++){
  const a=tau*k/16
  cyl(g,k%4?m.rim:m.gasket,.102,.011,.013,.011,.485*cos(a),.485*sin(a),7)
 }
 if(archive){
  cyl(g,m.ivory[0],.002,.417,.064,.417,0,0,48)
  torus(g,m.rim,.047,.349,.017,0,0,40)
  for(const s of [-1,1])rail(g,m,s*.273,0,.048,.157,true,m.bezel)
  return
 }
 const bonnet=group(g,0,.69,.354)
 bonnet.rotation.x=i===1?1.046:.927
 bonnet.rotation.y=.025
 const skin=new T.SphereGeometry(1,42,24)
 const pos=skin.attributes.position
 for(let j=0;j<pos.count;j++){
  const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j)
  const a=Math.atan2(y,x),r=.422+.007*cos(21*a)*Math.hypot(x,y)+.01*sin(7*a)
  pos.setXYZ(j,r*x,r*y,.089*Math.sign(z)*Math.abs(z)**.36+.005*sin(42*x+6*y)+.004*cos(45*y))
 }
 skin.computeVertexNormals();mesh(bonnet,skin,blue)
 torus(bonnet,m.pouch,.056,.386,.028,0,0,56)
 torus(bonnet,blue,.049,.416,.007,0,0,56)
 for(let k=-1;k<=1;k++){
  box(bonnet,m.rim,k*.089,-.373,.064,.051,.078,.068,.009)
  box(g,m.bezel,k*.089,.455,.101,.051,.099,.121,.011)
 }
 plane(bonnet,m.paper,0,-.101,.103,.081,.042).rotation.z=.109
 for(const s of [-1,1]){
  const x=.532*s
  cable(g,m.strap,[[x,-.093,.007],[x+s*.027,-.056,.097],[x+s*.039,.019,.103],[x,.093,.007]],.012,12)
  for(const y of [-.093,.093])cyl(g,m.rim,.018,.015,.023,.018,x,y,9)
 }
}
// Fabric-bound orange packages. Their purpose is deliberately unspecified.
export function orangeCase(parent,m,x,y,z,w,h,d,tilt=0){
 const g=group(parent,x,y,z);g.rotation.z=tilt
 const geo=new T.BoxGeometry(w,h,d,14,12,7)
 const p=geo.attributes.position
 for(let j=0;j<p.count;j++){
  const u=p.getX(j)*2/w,v=p.getY(j)*2/h,t=p.getZ(j)*2/d
  const ridges=.002*sin(7*u+9*v)+.003*cos(16*u-.55*v+3*t)+.0017*sin(v*12+t*7)
  p.setXYZ(j,u*w*.5*(1-.051*t**8-.051*v**8),v*h*.5*(1-.067*t**8-.051*u**8),t*d*.5*(1-.123*u**8-.104*v**8)+ridges)
 }
 geo.computeVertexNormals();mesh(g,geo,m.safety)
 for(const s of [-1,1]){
  const y=h*.298*s
  box(g,m.tape,0,y,d*.513+.006,w,.033,.01)
  for(const k of [-1,1])box(g,m.tape,w*.498*k,y,0,.01,.032,d*1.034)
  box(g,m.bezel,w*.438,y,d*.508+.012,.014,.04,.009)
 }
 plane(g,m.warn,w*.113,-h*.227,d*.53+.014,w*.32,h*.122)
 return g
}
// Work terminal. It uses the same simulated graphics as the fixed displays.
export function terminal(parent,m,k,fold=false,display=m.screens[k]){
 const b=group(parent)
 const p=group(b,0,0,.011)
 p.rotation.x=fold?-.231:-.118
 box(p,m.gasket,0,.119,0,.402,.263,.021,.009)
 plane(p,display,0,.12,.011,.375,.217)
 box(p,m.frame,0,-.001,.009,.321,.013,.012)
 cyl(p,m.black,.015,.003,.008,.003,0,.238,9)
 const keys=group(b,0,-.009,.01)
 if(!fold)keys.rotation.x=-pi*.49
 box(keys,m.black,0,-.118,0,.4,.24,.022,.008)
 box(keys,m.gasket,0,-.083,.011,.376,.14,.006)
 for(let j=0;j<6;j++)for(let i=0;i<14;i++){
  box(keys,m.ink,.026*(i-6.5),-.026-j*.022,.015,.023,.019,.003)
 }
 box(keys,m.mat,0,-.199,.012,.114,.062,.003,.002)
 plane(keys,m.paper,-.139,-.199,.012,.053,.022)
 return b
}
