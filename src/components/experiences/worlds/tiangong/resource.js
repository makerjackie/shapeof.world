import {box,cable,cyl,group,pi,rod,surface,torus} from './kit.js'
import {resourceSites} from './wentian.js'
import {modules} from './dimensions.js'

// Axial stations were read from Wang et al. figs. 3 and 4. On Mengtian
// the payload compartment includes the flared transition behind the door.
// Keep it with the payload bay on separation, including its aft ring.
export const loadEnd=12.9
export const airlockEnd=11.97

export function loadTransition(g,m){
 cyl(g,m.lacquer,11.871,1.966,.36)
 cyl(g,m.satin,12.475,1.966,.85,1.385)
 for(const [z,r] of [[11.763,1.97],[12.037,1.97],[12.838,1.43]]){
  cyl(g,m.silver,z,r,.038)
  torus(g,m.edge,z,r,.015)
 }
 for(let i=0;i<20;i++){
  const rib=surface(g,12.47,1.68,i*pi/10)
  rod(rib,m.lacquer,[0,.31,-.42],[0,-.27,.414],.023)
 }
}

export function wentianShoulder(g,m){
 // The shoulder rounds off towards the narrower EVA airlock.
 const rings=[[8.43,2.1],[8.84,2.1],[9.06,2.07],[9.31,1.977],[9.54,1.803],[9.694,1.571]]
 for(let k=1;k<rings.length;k++){
  const [z0,r0]=rings[k-1],[z1,r1]=rings[k]
  cyl(g,k<2?m.satin:m.lacquer,(z0+z1)/2,r0,z1-z0,r1,0,0,64)
 }
 torus(g,m.edge,8.48,2.094,.024)
 torus(g,m.silver,9.664,1.616,.021)
 for(let i=0;i<12;i++){
  const mount=surface(g,9.011,2.087,i*pi/6)
  box(mount,m.silver,0,0,0,.114,.068,.201)
  box(mount,m.edge,0,.041,.027,.085,.031,.072)
 }
}

// Both photos and drawings show two sloping side members and broad panels
// beyond the cone. Their attachment details and functions are uncertain.
// Local +Z runs outboard. This section stays with the resource compartment.
function supports(g,m,w){
 const z0=w?12.82:13.12,z1=16.425
 for(const s of [-1,1]){
  const rail=group(g)
  if(s<0)rail.rotation.z=pi
  const point=(z,side)=>{
   const t=(z-z0)/(z1-z0)
   return [1.567-.785*t,side*(.513-.175*t),z]
  }
  for(const side of [-1,1]){
   const start=point(z0,side),end=point(z1,side)
   rod(rail,m.lacquer,start,end,.068,10)
   rod(rail,m.silver,[1.157,.42*side,z0-.094],start,.071,8)
   rod(rail,m.silver,[.69,.27*side,z1+.048],end,.058,8)
   for(const z of [z0,z0+.895,15.63,z1]){
    const [x,y]=point(z,side)
    box(rail,m.silver,x,y,z,.164,.149,.112)
   }
   // Two braced bays around the gap between the cone and the yoke.
   rod(rail,m.edge,point(15.63,side),[.805,0,16.33],.026)
  }
  for(const z of [z0,15.63,z1])rod(rail,m.silver,point(z,-1),point(z,1),.045)
  const from=w?13.27:13.45,to=15.79,mid=(from+to)/2
  const panel=group(rail,point(mid,1)[0]+.081,0,mid)
  panel.rotation.y=-Math.atan(.785/(z1-z0))
  const length=Math.hypot(to-from,(to-from)*.785/(z1-z0))
  box(panel,m.edge,0,0,0,.097,.85,length)
  box(panel,w?m.lacquer:m.satin,.051,0,0,.038,.79,length-.056)
  for(const t of [-1,1]){
   box(panel,m.silver,.06,t*.407,0,.053,.038,length)
   for(const z of [-.39,-.09,.23,.4]){
    box(panel,m.lacquer,.078,t*.369,z*length,.057,.103,.062)
   }
  }
 }
}

export function resource(g,m,w){
 const base=w?12.39:loadEnd,radius=w?1.347:1.385
 if(w)cyl(g,m.satin,(base+airlockEnd)/2,1.571,base-airlockEnd,radius)
 const end=15.39,length=end-base,mid=(base+end)/2,r2=.93
 const taper=Math.atan((radius-r2)/length)
 cyl(g,m.lacquer,mid,radius,length,r2,0,0,56)
 cyl(g,m.silver,base+.029,radius+.011,.06)
 for(let i=0;i<10;i++){
  if(w&&(i===2||i>=6&&i<=8))continue // clear the adapter banks
  const lane=surface(g,mid,(radius+r2)/2,pi*i/5+.14)
  lane.rotation.order='ZXY';lane.rotation.x=taper
  const len=length-.18
  if(i%3===0){
   // Two runs of harnesses clipped to the conical shell.
   for(const side of [-1,1]){
    const u=.055*side
    cable(lane,side===1?m.silver:m.foil,[[u-.13,.013,-len*.5],[u,.069,-len*.39],[u,.081,.06],[u,.072,len*.36],[u+.097,.028,len*.5]],.031,18)
   }
   for(let k=-2;k<=2;k++){
    const p=group(lane,0,.041,len*k*.152)
    box(p,m.edge,0,0,0,.229,.092,.053)
    box(p,m.white,0,.067,0,.241,.032,.065)
   }
  }else{
   box(lane,m.silver,0,.014,0,.324,.045,len)
   box(lane,i%2?m.lacquer:m.white,0,.048,0,.303,.036,len-.086)
   for(let k=-2;k<=2;k++)box(lane,m.edge,0,.068,k*len/6,.311,.012,.013)
  }
 }
 cyl(g,m.edge,15.43,r2,.08,.805)
 cyl(g,m.foil,15.578,.805,.216,.52)
 for(let i=0;i<4;i++){
  const p=surface(g,15.41,.642,i*pi/2+pi/4)
  cyl(p,m.gray,.055,.119,.402,.2)
  cyl(p,m.socket,.258,.173,.027)
 }
 if(w)resourceSites(g,m,mid,(radius+r2)/2,taper)
 supports(g,m,w)
 cyl(g,m.edge,15.97,.479,.634,.397)
 cyl(g,m.lacquer,16.373,.81,.217,.855,0,0,32)
 torus(g,m.edge,16.46,.819,.052)
 cyl(g,m.silver,16.582,.775,.18,.716)
 // Light, stepped rotary housing seen on the centreline between the drives.
 cyl(g,m.lacquer,17.076,.712,.846,.68,0,0,12)
 box(g,m.edge,.191,.65,17.054,.772,.168,.785)
 box(g,m.white,.191,.74,17.054,.732,.039,.736)
 cyl(g,m.silver,17.55,.699,.129,.624)
 const tip=modules[w?1:2].length
 cyl(g,m.white,(tip+17.59)/2,.569,tip-17.59)
}
