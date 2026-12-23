import * as T from 'three'
import {box, cable, cyl, rod, mesh, torus, v, group, surface, random, tau, pi, sin, cos} from './kit.js'

// Enabled by the separate lighting build. The shapes below are cues for
// material scale. No fastener count, service route, hinge or joint detail
// is a record of a specific orbital configuration.
export const detail=true

export function jacket(g,m,from,to,r,seed,trays=[2,6,10]){
 const length=to-from,mid=(from+to)*.5,rng=random(783*seed)
 // The circular envelope is the published limit, not the height of each
 // fold. Sink the textile between the rigid rims instead of enlarging it.
 const body=new T.CylinderGeometry(r,r,length,120,24)
 const {position:p,uv}=body.attributes
 for(let i=0;i<121*25;i++){
  const u=uv.getX(i),w=uv.getY(i),t=tau*u
  const long=sin(t*12-.11*sin(11*w+seed)),narrow=sin(4*pi*w+.087*cos(t*11))
  const tension=Math.pow(Math.abs(long*narrow),.37)
  const crease=.0027*cos(19*t+33*w+seed)*sin(12*t-51*w)+.0017*cos(52*t+17*w+seed)
  const d=Math.min(0,(-.012+.011*tension+crease)*Math.min(1,w*17,(1-w)*17))
  p.setX(i,(r+d)*sin(t));p.setZ(i,(r+d)*cos(t))
 }
 body.computeVertexNormals()
 mesh(g,body,m.sheet,0,0,mid).rotation.x=pi/2
 // Occasional dark and silver catches down alternating axial seams.
 for(let j=0;j<12;j++){
  const a=tau*j/12
  if(j%2===seed%2||j===3){
   const lane=surface(g,from,r+.001,a)
   const n=Math.ceil(length/.293)
   for(let k=0;k<n;k++){
    const z=length*(k+.54)/n
    if((k+seed+j)%6===0)continue
    box(lane,m.gray,0,0,z,.034,.011,.056)
    box(lane,m.silver,.003,.006,z,.019,.005,.033)
   }
  }
  if((j+seed)%3===1&&length>1.2){
   // Layered hems and folded retention tabs, closely following the cylinder.
   let z=mid+(.5-rng())*(length-.62)
   const t=surface(g,z,r+.002,a+.153)
   box(t,m.gray,0,-.001,0,.231,.016,.198)
   box(t,m.foil,0,.009,0,.211,.009,.179)
   box(t,m.lacquer,.011,.015,0,.163,.008,.143)
   for(const s of [-1,1]){
    box(t,m.socket,-.089,.022,s*.054,.027,.026,.021)
    rod(t,m.silver,[.085,.012,s*.071],[.085,.032,s*.071],.009)
   }
  }
 }
 if(length<1.8)return
 // Looped supports around service runs alongside the wide longitudinal tray.
 for(const j of trays){
  const b=surface(g,from,r+.022,tau*(j+.5)/12)
  const handedness=j===6?-1:1
  for(let k=0;k<2;k++){
   const x=handedness*(.184+k*.039)
   const z0=.204+.03*k,z1=length-.225-.047*k
   const mat=k?m.foil:m.gray
   cable(b,mat,[[x*.71,.043,z0],[x,.095,z0+.055],[x*1.23,.092,z0+.155],
    [x,.062,z0+.328],[x,.052,length*.5],[x,.055,z1-.31],[x*1.19,.094,z1-.15],
    [x,.088,z1-.052],[x*.71,.044,z1]],k?.012:.016,19)
   for(const z of [z0,z1]){
    box(b,m.gray,x*.698,.063,z,.047,.037,.069)
    box(b,m.silver,x*.7,.084,z,.028,.022,.04)
   }
  }
  for(let k=.58;k<length-.38;k+=.471){
   box(b,m.silver,handedness*.026,.089,k,.438,.015,.038)
   box(b,m.gray,handedness*.203,.038,k,.085,.095,.033)
   box(b,m.lacquer,handedness*.203,.075,k,.068,.026,.057)
  }
 }
}

// On the visiting ships the photo shows restrained silver and white
// surfaces. Don't repeat the station's crew rails and service boxes here.
export function vehicleSkin(g,m,from,to,r,seed,blanket){
 jacket(g,blanket?{...m,sheet:blanket}:m,from,to,r,seed,[])
 for(const z of [from+.024,to-.024]){
  cyl(g,m.silver,z,r+.011,.048,r+.011,0,0,64)
  torus(g,m.gray,z,r+.011,.007,0,0,64)
 }
 if(!blanket)torus(g,m.foil,(from+to)/2,r,.011,0,0,64)
}

export function sleeve(g,m,points,r){
 // Folded sleeves over the existing two links. All points stay in
 // the original arm envelope. No extra joints or degrees of freedom.
 for(let i=1;i<points.length;i++){
  const start=v(...points[i-1]),end=v(...points[i]),axis=end.clone().sub(start)
  const L=axis.length()
  if(L<r*4.5)continue
  const origin=start.clone().lerp(end,.5)
  const b=group(g,...origin.toArray())
  b.quaternion.setFromUnitVectors(v(0,0,1),axis.normalize())
  const rad=r*1.255,len=L*.823
  const tube=new T.CylinderGeometry(rad,rad,len,32,36, true)
  const p=tube.attributes.position
  for(let j=0;j<p.count;j++){
   const a=tube.attributes.uv.getX(j)*tau,t=tube.attributes.uv.getY(j)
   const wave=sin(44*t+1.55*cos(2*a+6*t))+sin(a*8+18*t+i)
   const radius=rad+.005+.0037*wave
   p.setXYZ(j,sin(a)*radius,p.getY(j),cos(a)*radius)
  }
  tube.computeVertexNormals()
  mesh(b,tube,m.sheet).rotation.x=pi*.5
  for(const s of [-1,1]){
   const z=len*.5*s
   cyl(b,m.silver,z,rad+.019,.078,rad+.019,0,0,32)
   torus(b,m.socket,z-s*.053,rad+.004,.008,0,0,26)
   for(let j=0;j<10;j++){
    const clip=surface(b,z,rad+.024,j*tau/10)
    box(clip,m.gray,0,0,0,.021,.015,.057)
   }
  }
  for(let j=1;j<=4;j++){
   const z=len*(j/5-.5)
   cyl(b,m.foil,z,rad+.014,.024,rad+.014,0,0,32)
   torus(b,m.gray,z,rad+.014,.0028,0,0,28)
  }
  for(const s of [-1,1]){
   const x=s*.034
   cable(b,s<0?m.foil:m.gray,[[x,rad+.011,-len*.493],[x,rad+.033,-len*.46],
    [x,rad+.018,-len*.24],[x,rad+.026,.062],[x,rad+.018,len*.248],
    [x,rad+.031,len*.46],[x,rad+.011,len*.493]],.011,22)
  }
 }
 for(const [x,y,z] of points){
  const a=group(g,x,y,z)
  for(const s of [-1,1]){
   const w=s*r*1.49
   torus(a,m.silver,w,r*1.253,.016,0,0,32)
   cyl(a,m.foil,w+s*.008,r*1.19,.018,r*1.19,0,0,36)
   torus(a,m.gray,w+s*.019,r*.978,.009,0,0,32)
   for(let k=0;k<12;k++){
    const t=tau*k/12
    cyl(a,m.socket,w+s*.022,.011,.016,.011,r*1.115*cos(t),r*1.115*sin(t),6)
   }
  }
 }
}

export function lensRim(b,m,r){
 // Recesses around an already modelled window, plus a glass retainer.
 torus(b,m.socket,.126,r*.766,.009,0,0,48)
 torus(b,m.silver,.123,r*.951,.008,0,0,48)
 for(let i=0;i<16;i++){
  const t=(i+.5)*pi/8
  cyl(b,m.gray,.125,.007,.012,.007,r*.974*cos(t),r*.974*sin(t),6)
 }
}

export function coupling(g,m,active,count){
 for(const side of [-1,1]){
  const b=surface(g,-.053,.921,.12+side*pi*.5)
  for(const k of [-1,1]){
   const x=.161*k
   box(b,m.socket,x,0,.021,.135,.092,.121)
   box(b,m.silver,x,.053,.022,.111,.06,.103)
   cyl(b,m.gray,-.049,.047,.048,.047,x,.061,10)
   cyl(b,m.rail,-.076,.032,.021,.032,x,.061,12)
   cyl(b,m.socket,-.087,.023,.008,.023,x,.061,12)
   cable(b,m.foil,[[x,.053,.084],[x,.08,.118],[x*1.26,.104,.151],[x*1.625,.071,.185],[x*1.68,.045,.211]],.019,11)
  }
 }
 for(let i=0;i<count;i++){
  const t=tau*(i+.5)/count
  const a=surface(g,-.196,.604,t)
  box(a,m.gray,0,0,.007,.124,.097,.041)
  box(a,active?m.silver:m.socket,0,.012,-.013,.096,.045,.022)
  if(active)for(const s of [-1,1])cyl(a,m.socket,-.03,.008,.014,.008,s*.034,.012,7)
 }
}
