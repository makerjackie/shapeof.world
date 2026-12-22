import {cable,box,rod,cyl,group,random,pi,cos,sin,plane} from './kit.js'

// Representative trim along the equipment bays. Fasteners, harnesses,
// swatches and index strips are illustrative. No invented flight data.
export function trimBay(root,m,room,bay,z,wall){
 const rng=random(8347+bay*713+room*7391)
 const narrow=room===0&&bay<5
 for(const side of [-1,1]){
  const frame=group(root,side*(wall-.086),0,z)
  frame.rotation.y=-side*pi/2
  // Each tray has its own short tie-down, with folded webbing on one side.
  const a=group(frame,side*.497,0,.014)
  for(let j=0;j<5;j++){
   const y=-.804+j*.396
   box(a,m.silver,0,y,-.018,.031,.061,.035)
   cyl(a,m.black,.003,.007,.012,.007,0,y,7)
   if(j===(side===1?1:3)){
    box(a,m.ivory[3],.013,y+.057,-.014,.044,.042,.018)
    box(a,m.blue,.014,y+.056,-.004,.026,.018,.003)
   }
  }
  if(!narrow&&room!==2){
   // Paired ceiling harnesses. They return into the service raceways
   // without crossing the portals or protruding into the free-flight path.
   const run=group(root,side*(wall-.353),1.003,z)
   const n=(bay+room+(side+1)/2)%3===0?4:2
   for(let k=0;k<n;k++){
    const x=side*(.018-k*.021),y=-.02-.011*(k%2)
    const sag=.006+.053*rng()
    cable(run,[m.handle,m.silver,m.strap,m.webbing][k],
     [[x,y,-.54],[x-.014*side,y+.003,-.411],[x,y-.012,-.241],
      [x+.023*side,y-sag,.095],[x,y-.013,.24],[x+.006,y,.42],[x,y,.54]],.008+(k%2)*.0027,14)
   }
   for(const j of [-.28,.286]){
    box(run,m.rim,-.006*side,.04,j,.114,.049,.053)
    box(run,m.handle,-.012*side,-.057,j,.124,.018,.033)
    for(let e of [-1,1])box(run,m.silver,(e*.056-.008)*side,-.007,j,.013,.09,.014)
   }
  }
  const t=group(root,side*(wall-.226),-.994,z)
  const x=side*.045
  if(!narrow&&room===0){
   for(let j=0;j<3;j++){
    const h=.014*j
    cable(t,[m.silver,m.webbing,m.rim][j],
     [[x+h,-.012,-.538],[x+h,.024,-.353],[x+h-.038,.021*j,.015],[x+h,.023,.316],[x+h,-.012,.538]],.009,13)
   }
   for(const j of [-1,1]){
    box(t,m.rim,x+.011,-.046,j*.283,.126,.021,.071)
    box(t,m.webbing,x+.011,.041,j*.283,.122,.023,.037)
   }
  }
  if(narrow)continue
  const p=group(frame,side*.338,.823,.009)
  const color=(room+bay+(side>0?1:0))%3===0?m.sand:m.blue
  box(p,m.silver,0,0,-.042,.242,.054,.091)
  box(p,color,side*.088,0,.007,.038,.031,.009)
  plane(p,m.paper,-side*.029,.001,.005,.131,.041)
  if(bay%3===0||room===2){
   const link=group(frame,side*.408,0,.026)
   const ys=side===-1?-.66:.222
   const sy=bay%2?1:-1
   for(let j=0;j<2;j++){
    const x=side*(j*.034-.022),y=ys+j*.054
    for(const h of [y,y+.294*sy]){
     box(link,m.rim,x,h,-.04,.048,.049,.086)
     cyl(link,m.black,.013,.021,.038,.021,x,h,10)
     cyl(link,m.brass,.033,.016,.027,.016,x,h,9)
    }
    const dx=side*(.061+.027*j)
    const d=.108+.022*j
    cable(link,j?m.handle:m.strap,[[x,y,.046],[x-.013,y,.086],[x-dx,y+.028*sy,d],
     [x-dx*1.17,y+.172*sy,d+.008],[x-dx*.86,y+.269*sy,d],[x,y+.294*sy,.082],[x,y+.294*sy,.045]],.0067,19)
    box(link,m.webbing,x-dx*1.14,y+.17*sy,d+.008,.02,.027,.018)
   }
  }
 }
 // Hinge leaves on the narrow ceiling lid and fitted screw caps along
 // the deck. No protrusion into the aisle.
 for(const side of [-1,1]){
  const x=side*(narrow?.744:1.027)
  for(const k of [-1,1]){
   const a=z+k*.42
   rod(root,m.silver,[x,-1.054,a],[x,-1.044,a],.012,8)
   rod(root,m.ink,[x,-1.043,a],[x,-1.042,a],.005,6)
   const hinge=group(root,.282*side,1.065,z+k*.214)
   box(hinge,m.rim,0,0,0,.059,.016,.103)
   rod(hinge,m.silver,[0,-.011,-.046],[0,-.011,.046],.012)
  }
 }
}

// A sewn loop and a double runner give the closest bags a fabric silhouette.
export function seams(g,m,w,h,d,v,seed){
 if(w<.23||h<.2)return
 const tone=v===4?m.rust:m.webbing
 const c=d*.531
 for(const s of [-1,1]){
  const offset=.006*sin(seed+s)
  cable(g,tone,[[s*w*.34,h*.449,c-.012],[s*w*.416,h*.393,c-.004],
   [s*w*.449+offset,h*.101,c+.004],[s*w*.434+offset,-h*.253,c+.005],
   [s*w*.396,-h*.401,c-.007],[s*w*.216,-h*.434,c-.006]],.0049,19)
  const y=h*.183
  for(const e of [-1,1]){
   box(g,m.silver,w*.32*s,y+e*.017,d*.576,.039,.004,.006)
   box(g,m.silver,w*.32*s+e*.021,y,d*.576,.004,.041,.006)
  }
  const x=s*w*.34
  cable(g,tone,[[x,-h*.377,c+.008],[x+.011,-h*.435,c+.024],[x-.009,-h*.483,c+.013],
   [x-.027,-h*.439,c+.014],[x-.018,-h*.403,c+.007]],.0038,10)
 }
 if(w>.35){
  const a=group(g,w*.084,-h*.214,d*.554)
  a.rotation.z=-.101+.068*cos(seed)
  box(a,m.ivory[1],0,0,0,w*.236,.05,.004)
  box(a,m.blue,-.089*w,0,.004,.012,.042,.002)
  plane(a,m.paper,.014,.003,.003,w*.153,.032)
 }
}
