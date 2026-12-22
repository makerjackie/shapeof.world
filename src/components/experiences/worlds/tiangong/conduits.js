import {cable,box,cyl,random,group,pi} from './kit.js'

// The Mengtian closeout imagery shows harnesses on the corner trays and
// jumper loops between racks. Cabling density varies with payloads. Keep the
// service runs at the walls and leave every passenger/camera path clear.
export function conduits(g,m,bay,z,wall){
 const rng=random(432+287*bay)
 for(let side of [-1,1]){
  const top=group(g,side*(wall-.361),.989,z)
  const tone=[m.handle,m.silver,m.strap,m.sand,m.line,m.silver]
  const n=side>0?6:4
  for(let k=0;k<n;k++){
   const x=side*(.034-.026*k),y=-.015*(k%2)
   const sag=.016+rng()*.051
   cable(top,tone[(k+(side>0?2:0))%6],
    [[x,y,-.541],[x+side*.009,y-.02,-.358],[x,y-.013,-.222],[x-.006,y-sag,.021],[x,y-.024,.24],[x,y-.018,.43],[x,y,.542]],
    k%2?.0077:.011,14)
  }
  for(let s of [-1,1]){
   const x=side>0?-.026:-.004
   box(top,m.ivory[1],x,.072,s*.262,.158,.042,.084)
   box(top,m.rim,x,-.047,s*.262,.179,.013,.032)
   for(let h of [-1,1])box(top,m.silver,x+.083*h,.005,s*.262,.015,.11,.034)
  }
  const b=group(g,side*wall,0,z)
  b.rotation.y=-side*pi/2
  if((bay+side+1)%3!==0){
   // Recessed couplings and parallel return legs.
   const f=(bay%2===0?1:-1)*side
   const x=f*.456
   box(b,m.rim,x,-.11,.053,.069,1.526,.047)
   for(let j=0;j<4;j++){
    const u=j*.033-.188,y=-.753+(j%2)*.084
    const origin=u*f
    const mat=[m.black,m.handle,m.silver,m.strap][j]
    for(let [a,t] of [[origin,y],[x,.473-.102*j]]){
     cyl(b,m.rim,.1,.032,.04,.032,a,t,10)
     cyl(b,mat,.135,.021,.068,.024,a,t,9)
     cyl(b,m.silver,.152,.023,.015,.024,a,t,12)
    }
    const d=.239+.029*j,run=x-f*.021*j
    cable(b,mat,[[x,.473-.102*j,.164],[x,.459-.098*j,.227],
     [run,.405-.098*j,d],[run,-.152,d],[run-f*.028,y+.155,d-.026],[run*.643,y-.026,d],[origin,y-.035,d],[origin,y,.172]],j===0?.014:.009,25)
    box(b,m.webbing,run,-.145,d,.032,.052,.027)
   }
   if(bay===4||side>0&&bay===2){
    cable(b,m.black,[[x,.8,.151],[x,.82,.3],[.287*f,.644,.35],[.336*f,.309,.331],[.197*f,.248,.382],[.28*f,.384,.277],[x,.405,.167]],.012,22)
   }
  }
  for(let n=0;n<2;n++){
   const x=(.064+n*.29)*(side>0?-1:1)
   box(b,m.handle,x,-.857,.269,.078,.116,.03)
   box(b,n?m.rim:m.sand,x,-.857,.288,.042,.076,.012)
  }
 }
}
