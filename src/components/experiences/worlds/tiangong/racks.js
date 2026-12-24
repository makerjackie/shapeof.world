// Original illustrative geometry. For structural groupings see rack-guide.js.
// Coordinates are normalized to the visual envelope, not engineering data.
import {box,cyl,plane,rod,group,pi,random,torus,cable,cos,sin,tau,weld,map} from './kit.js'
import {technologyRack} from './technology-rack.js'
import {fascia,glovebox} from './casings.js'
import {guide,photographed} from './rack-guide.js'

// All components face local +Z. Width 0.98, height 1.91. Slots are shifted
// apart for viewing, independent of any actual access or maintenance path.
function drawer(b,m,x,y,z,w,h,handles=1){
 box(b,m.ivory[1],x,y,z-.061,w,h,.12,.008)
 for(let sign of [-1,1]){
  const a=x+sign*(w*.5-.036)
  for(let s of [-1,1])cyl(b,m.rim,z+.004,.008,.011,.008,a,y+s*(h*.5-.025),6)
  if(handles===2||handles&&sign===-1){
   const len=Math.min(h*.53,.135)
   box(b,m.silver,a,y,z+.039,.018,len,.017,.005)
   for(let s of [-1,1])box(b,m.rim,a,y+s*len*.43,z+.019,.023,.02,.04)
  }
 }
 if(w>.25&&h>.144)plane(b,m.paper,x+.026,y+h*.272,z+.0008,Math.min(.144,w*.42),.044)
}
function face(b,m,x,y,z,w,h){
 box(b,m.rim,x,y,z-.03,w,h,.054,.009)
 box(b,m.black,x,y,z,w-.024,h-.024,.029,.006)
}
function moduleBody(b,m,y,h){
 box(b,m.ink,0,y,-.387,.871,h-.02,.694,.014)
 box(b,m.frame,0,y,-.123,.882,h-.022,.253,.007)
 for(let s of [-1,1]){
  for(let i=0;i<3;i++)box(b,m.rim,s*.439,y,-.56+i*.219,.008,h-.05,.026)
  box(b,m.line,s*.448,y-h*.5+.057,-.381,.017,.038,.716)
 }
}
function handle(b,m,x,y,z,w){
 box(b,m.handle,x,y,z+.045,w,.024,.031,.006)
 for(let s of [-1,1])box(b,m.ink,x+s*(w*.5-.015),y,z+.023,.026,.031,.047)
}
function rib(b,m,x,y,z,r,h){
 cyl(b,m.rim,z,r,h,r,x,y,32)
 torus(b,m.silver,z+h*.5,r*.927,r*.084,x,y,32)
 cyl(b,m.ink,z+h*.5+.003,r*.742,.017,r*.75,x,y,32)
}
function screwBank(b,m,x,y,z,w,count){
 for(let j=0;j<count;j++){
  const t=x-w*.5+(j+.5)*w/count
  cyl(b,m.silver,z,.023,.028,.021,t,y,9)
  cyl(b,j%4?m.black:m.brass,z+.019,.015,.011,.015,t,y,10)
 }
}
function support(b,m){
 moduleBody(b,m,-.728,.354)
 box(b,m.frame,0,-.607,.023,.876,.098,.057)
 drawer(b,m,0,-.729,.085,.871,.195,0)
 for(let s of [-1,1]){
  const x=.397*s
  for(let i=0;i<3;i++)box(b,m.silver,x,-.664-.055*i,.087,.082,.02,.017)
  box(b,m.ink,x,-.862,.019,.079,.065,.111)
 }
 for(let i=0;i<2;i++)screwBank(b,m,.198,-.71-i*.07,.088,.249,4)
 for(let i=0;i<6;i++)box(b,i===1?m.green:i===3?m.amber:m.ink,-.296+i*.034,-.726,.091,.017,.026,.017)
 box(b,m.black,-.153,-.764,.09,.111,.025,.01)
 box(b,m.ivory[0],0,-.873,.036,.561,.075,.061)
 for(let j=-3;j<=3;j++)box(b,m.rim,.068*j,-.891,.067,.019,.009,.007)
}
function housing(b,m,labelled){
 box(b,m.mat,0,0,-.814,.961,1.885,.093)
 for(let s of [-1,1]){
  box(b,m.strap,s*.459,.0,-.436,.031,1.864,.788)
  box(b,m.rim,s*.476,.004,-.027,.032,1.882,.109)
  box(b,m.blue,s*.473,.004,.043,.031,1.839,.044)
  for(let k=0;k<13;k++){
   box(b,m.silver,s*.427,.853-k*.141,-.731,.058,.019,.209)
   cyl(b,m.silver,.064,.007,.004,.007,s*.473,.856-k*.141,7)
  }
  for(let y of [-.893,.89]){
   box(b,m.silver,s*.438,y,-.427,.079,.033,.772)
   box(b,m.frame,s*.423,y,-.792,.089,.111,.144)
   box(b,m.rim,s*.425,y,-.133,.087,.11,.105)
  }
  for(let i=0;i<4;i++){
   box(b,m.frame,s*.477,.617-i*.393,-.446,.016,.052,.706)
   box(b,m.ink,s*.47,.619-i*.393,-.558,.024,.065,.065)
  }
 }
 box(b,m.frame,0,.814,.013,.909,.104,.048)
 if(labelled){
  // Short top bank on both sides of the central name strip, following
  // the museum front. Keep the inscription below the overhead light.
  screwBank(b,m,-.334,.808,.054,.168,4)
  for(let side of [-1,1])for(let k=0;k<5;k++){
   box(b,m.rim,.242+.041*k,.809+side*.018,.056,.026,.025,.018)
   cyl(b,k===2?m.green:k===3?m.rust:m.black,.072,.007,.015,.008,.242+.041*k,.809+side*.018,9)
  }
 }else{
  screwBank(b,m,.245,.797,.054,.318,5)
  for(let k=0;k<8;k++)box(b,k===2?m.green:m.silver,-.384+.041*k,.812,.055,.022,.026,.019)
 }
 for(let j of [-1,1])box(b,m.silver,0,.921*j,-.35,.907,.058,.804)
}
function sleeve(b,m,x,y,z,r,h){
 const a=group(b,x,y,z);a.rotation.x=-pi/2
 cyl(a,m.silver,0,r,h,r,0,0,22)
 for(let s of [-1,1]){
  cyl(a,m.rim,h*.432*s,r+.006,h*.078,r+.006,0,0,18)
  cyl(a,m.ink,h*.537*s,r*.537,h*.107,r*.53,0,0,12)
 }
}
function workbox(b,m){
 box(b,m.frame,0,.317,.039,.881,.791,.161,.034)
 box(b,m.ivory[0],0,.314,.128,.859,.769,.096,.034)
 face(b,m,0,.328,.182,.776,.688)
 box(b,m.rim,0,.342,.2,.697,.536,.016)
 box(b,m.ink,0,.427,.21,.645,.33,.011)
 box(b,m.handle,.024,.549,.222,.436,.022,.029)
 for(let s of [-1,1]){
  const a=group(b,s*.186,.271,.215),r=.162
  cyl(a,m.black,.03,r,.047,r,0,0,38)
  torus(a,m.sand,.061,r*.917,.016,0,0,34)
  cyl(a,m.ivory[0],.057,r*.817,.027,r*.81,0,0,36)
  box(a,m.rim,0,0,.081,.182,.013,.02)
  box(b,m.silver,s*.341,-.064,.169,.109,.033,.259)
 }
 box(b,m.light,0,.638,.202,.47,.012,.014)
}
function special(b,m,type){
 if(type==='flame'||type==='levitate'){
  box(b,m.ink,0,.286,.058,.867,.833,.105)
  const flame=type==='flame'
  const base=flame?m.sand:m.silver
  box(b,base,0,.259,.104,.744,.636,.071,.015)
  const center=group(b,flame?-.052:0,.236,.16)
  cyl(center,m.ink,.021,.285,.085,.29)
  cyl(center,base,.078,.271,.051)
  torus(center,m.brass,.118,.242,.017)
  cyl(center,flame?m.brass:m.line,.11,.186,.037)
  torus(center,m.rim,.142,.166,.014)
  for(let j=0;j<15;j++){
   const a=j*tau/15
   cyl(center,m.rim,.114,.009,.021,.009,.256*cos(a),.256*sin(a),8)
  }
  if(!flame){
   for(let i=0;i<6;i++)cyl(center,m.ink,.118,.034,.026,.035,.202*cos(i*pi/3),.202*sin(i*pi/3),20)
   cyl(center,m.handle,.147,.106,.014)
  }else{
   for(let j of [-1,1]){
    const p=group(b,j*.184,.62,.163)
    p.rotation.y=pi/2
    cyl(p,m.black,.01,.056,.329,.055)
    for(let s of [-1,1])cyl(p,m.rim,.124*s,.058,.017,.058)
   }
   box(b,m.ink,-.343,.202,.281,.076,.238,.182)
   box(b,m.brass,-.343,.223,.392,.085,.152,.054)
  }
 }else if(type==='plant'){
  drawer(b,m,0,.382,.09,.87,.688,2)
  for(let side of [-1,1]){
   const x=.123*side
   face(b,m,x,.34,.121,.226,.446)
   box(b,m.rim,x,.188,.142,.164,.131,.042)
   for(let i=0;i<4;i++){
    const at=x-.051+i*.034
    cable(b,0x79a13f,[[at,.25,.173],[at+.011,.304,.178],[at-.016,.349+.027*(i%2),.181]],.006,9)
    box(b,i%2?0x81a754:0x537d33,at,.301+i*.009,.172,.019,.051,.015,.006).rotation.z=i%2?-.61:.63
   }
  }
 }else if(type==='bio'){
  face(b,m,0,.374,.04,.861,.686)
  for(let k=0;k<4;k++){
   const x=(k-1.5)*.201
   drawer(b,m,x,.231,.189,.19,.36,0)
   sleeve(b,m,x,.559,.132,.066,.219)
   for(let j=0;j<2;j++)rib(b,m,x,.208+j*.11,.199,.032,.017)
  }
  box(b,m.silver,0,.466,.141,.834,.033,.124)
 }else if(type==='sample'){
  drawer(b,m,-.222,.374,.119,.429,.676,2)
  drawer(b,m,.216,.584,.128,.422,.249,1)
  face(b,m,.216,.271,.078,.414,.356)
  const d=group(b,.19,.269,.13)
  cyl(d,m.ivory[1],.016,.142,.092)
  box(d,m.ink,0,0,.072,.151,.018,.021)
  for(let i=-1;i<=1;i++)box(d,i===0?m.rust:m.green,.165,.066*i,.067,.038,.018,.019)
 }
}
function lattice(b,m,type){
 const atom=type==='cold',two=type==='phases'
 const x=two?.127:0,w=two?.597:.84
 face(b,m,x,.367,.035,w,.65)
 if(two)drawer(b,m,-.298,.365,.13,.247,.666,1)
 for(let j=0;j<3;j++){
  const y=.124+j*.196
  box(b,m.silver,x,y,.111,w-.025,.033,.124)
  for(let s of [-1,1]){
   const t=x+s*w*.413
   box(b,m.handle,t,y+.098,.123,.026,.181,.051)
   cyl(b,m.ink,.13,.026,.032,.024,t,y+.05,12)
  }
  for(let k=0;k<(two?2:4);k++){
   const t=x+(k-(two?.5:1.5))*.162
   if(j===2&&two)box(b,m.frame,t,y+.09,.146,.124,.123,.084)
   else if((k+2*j)%3===0)rib(b,m,t,y+.077,.147,.05,.041)
   else sleeve(b,m,t,y+.079,.111,.045,.105)
  }
 }
 if(atom){
  for(let j=0;j<2;j++){
   const a=group(b,0,.247+.193*j,.184)
   a.rotation.z=.109
   for(let k=-3;k<=3;k++)box(a,m.ivory[1],.099*k,.015,0,.067,.034,.072).rotation.z=.52
   box(a,m.silver,0,0,.041,.747,.029,.022)
  }
 }
 if(two)for(let x of [.257,.331,.396])rib(b,m,x,.245,.187,.02,.014)
}
function lowerFace(b,m,type){
 if(type==='phases'){
  drawer(b,m,-.219,-.311,.094,.426,.457,0)
  drawer(b,m,.217,-.179,.102,.426,.193,0)
  box(b,m.ink,.217,-.418,.041,.439,.23,.039)
  for(let i=0;i<4;i++){
   sleeve(b,m,-.383+i*.102,-.317+(i===1?.059:0),.119,.019,.146)
   sleeve(b,m,.059+i*.101,-.411,.116,.031,.209)
  }
  screwBank(b,m,.213,-.201,.11,.251,3)
 }else if(type==='fluid'){
  // Ground image from IMECH. Two horizontal handles, cable loops
  // below the cover. This cover moves away in the explanatory view.
  drawer(b,m,0,-.329,.133,.858,.425,0)
  for(let s of [-1,1])handle(b,m,s*.237,-.343,.139,.172)
 }else if(type==='sample'){
  face(b,m,0,-.303,.086,.875,.49)
  drawer(b,m,0,-.303,.142,.688,.459,0)
  for(let s of [-1,1])box(b,m.rim,.189*s,-.263,.144,.033,.104,.011)
 }else if(type==='service'){
  box(b,m.sand,0,-.166,.09,.714,.022,.16)
  box(b,m.ivory[1],0,-.172,.199,.717,.034,.088)
  drawer(b,m,0,-.369,.075,.858,.314,2)
 }else if(type==='hot'){
  box(b,m.black,0,-.312,.031,.87,.492,.038)
  sleeve(b,m,-.194,-.29,.159,.161,.338)
  for(let i of [-1,1])box(b,m.rim,.183,-.267+i*.136,.135,.35,.042,.178)
  for(let k=0;k<4;k++)box(b,m.sand,.189,-.399+.064*k,.18,.239,.021,.031)
 }else if(type==='centrifuge'){
  drawer(b,m,0,-.41,.071,.857,.219,2)
  for(let s of [-1,1])box(b,m.rim,.334*s,-.181,.058,.042,.238,.112)
 }else if(type==='flame'){
  drawer(b,m,0,-.372,.123,.84,.311,2)
  box(b,m.sand,0,-.17,.168,.621,.031,.233)
 }else if(type==='cold'){
  for(let i=0;i<3;i++){
   drawer(b,m,0,-.144-.159*i,.113,.871,.15,2)
   for(let j of [0,1])box(b,m.ink,-.192+.321*j,-.138-.161*i,.116,.178,.017,.012)
  }
 }else{
  for(let s of [-1,1])for(let k=0;k<2;k++){
   drawer(b,m,s*.217,-.187-.236*k,.112,.426,.227,1)
   if(k===0&&type==='bio'&&s<0)screwBank(b,m,s*.217,-.227,.128,.224,4)
  }
 }
}
function pipes(b,m,housing){
 for(let s of [-1,1]){
  cable(housing,m.silver,[[s*.39,.793,.072],[s*.361,.911,.18],[s*.183,.964,.164],[s*.068,.92,.153],[s*.047,.817,.072]],.012,19)
  for(const x of [.39,.047])cyl(housing,m.rim,.065,.021,.064,.019,s*x,.804,9)
  for(let i=0;i<3;i++){
   const x=s*(.317-i*.078)
   cyl(b,i===2?m.rust:m.ink,.128,.029,.078,.024,x,-.803,10)
   cable(b,i%2?m.rim:m.line,[[x,-.799,.16],[x-.059,-.926,.246],[x*.525,-.891,.293],[s*.107+.024*i,-.702,.204],[s*.03+.036*i,-.629,.082]],.009,23)
  }
 }
}
function human(b,m,first,n){
 let y=first?.746:-.068
 for(let s of [-1,1]){
  const x=.219*s
  y=first?.739:-.061
  const h=first?(s<0?.396:.264):.242
  for(let j=0;j<(first?s<0?2:3:n);j++){
   drawer(b,m,x,y-h*.5,.084,.426,h-.008,2)
   if(first&&j===0&&s<0)plane(b,m.flag,x,y-.147,.088,.219,.146)
   if(first&&j===1&&s<0){
    box(b,m.silver,x,y-.199,.091,.126,.081,.016,.004)
    box(b,m.black,x,y-.199,.101,.106,.061,.011,.004)
    box(b,m.handle,x,y-.199,.108,.091,.037,.012,.006)
   }
   y-=h
  }
 }
}
function rotor(b,m){
 box(b,m.mat,0,.226,.017,.884,1.038,.058)
 for(let s of [-1,1]){
  const rot=group(b,s*.207,.211,.093)
  // Paired opposed centrifuges. The cut exposes the rotor body.
  rot.rotation.y=Math.PI/2-s*.101
  cyl(rot,m.frame,0,.283,.344,.281,0,0,24)
  for(let k=0;k<8;k++){
   const p=group(rot);p.rotation.z=k*pi/4
   box(p,m.bag,0,.315,0,.157,.099,.289,.016)
   box(p,m.rim,0,.366,0,.059,.014,.244)
  }
  torus(rot,m.brass,.169,.25,.016)
  box(b,m.rim,s*.347,.557,.278,.094,.188,.096)
 }
}
// Room and detail engines call the same geometry constructor. The
// isolation view keeps groups independent and adds the removable shell.
export function scienceRack(parent,m,type,tag,label,study=false,partner=false){
 if(type==='technology')return technologyRack(parent,m,tag,label,study)
 if(!guide[type])throw Error('Unknown fixture '+type)
 const rack=group(parent),frame=group(rack),top=group(rack),low=group(rack),base=group(rack)
 housing(frame,m,type==='human')
 if(type==='human'){
  box(frame,m.ivory[1],0,.803,.084,.418,.077,.081,.006)
  tag(frame,label,0,.803,.126,.402,.069)
 }else tag(frame,label,0,.909,.057,Math.min(.551,.068*label.length),.054)
 const front=photographed[type]?.alternate?fascia(rack,m,type,tag):null
 if(front&&!study)return rack
 moduleBody(top,m,.349,.818)
 moduleBody(low,m,-.308,.493)
 support(base,m)
 if(type==='service')workbox(top,m)
 if(type==='glove')glovebox(top,low,m,tag)
 if(type==='human'){human(top,m,true,0);human(low,m,false,2)}
 else if(type!=='glove')lowerFace(low,m,type)
 if(type==='phases'||type==='cold')lattice(top,m,type)
 if(type==='centrifuge')rotor(top,m)
 if(type==='hot'){
  drawer(top,m,-.227,.342,.174,.417,.637,2)
  face(top,m,.196,.363,.12,.378,.671)
  for(let i=-1;i<=1;i++)sleeve(top,m,.205+i*.097,.361,.144,.036,.491)
  box(top,m.handle,.004,.305,.168,.029,.814,.07)
 }
 if(type==='time'){
  if(partner){
   face(top,m,0,.338,.067,.841,.757)
   for(let k=-1;k<2;k++){
    box(top,m.silver,k*.336,.336,.09,.032,.707,.059)
    box(top,m.frame,0,.379+k*.243,.094,.7,.054,.094)
   }
   sleeve(top,m,0,.351,.109,.083,.435)
  }else{
   lattice(top,m,type)
   box(top,m.rim,0,.268,.204,.853,.197,.051)
   drawer(top,m,0,.301,.255,.811,.149,2)
  }
 }
 let cover=null
 if(type==='fluid'){
  if(study)lattice(top,m,type)
  cover=group(rack)
  drawer(cover,m,0,.315,.274,.863,.823,0)
  for(let i=0;i<4;i++)box(cover,m.blue,-.116+.069*i,.363,.275,.016,.115,.007).rotation.z=.381
  pipes(base,m,frame)
 }
 special(top,m,type)
 if(study){
  for(let o of [frame,top,low,base,cover,front])if(o)weld(o)
  const pieces=[frame,top,low,base]
  function stage(t,outer=false){
   const covered=Boolean(outer&&front)
   if(front)front.visible=covered
   top.visible=low.visible=base.visible=!covered
   const u=covered?0:map(t,0,1)
   frame.position.z=-.539*u
   top.position.set(0,.285*u,.722*u)
   low.position.set(0,.024*u,.917*u)
   base.position.set(0,-.209*u,1.038*u)
   if(type==='centrifuge')low.position.y=-.062*u
   if(type==='fluid'){
    cover.position.set(-.51*u,.481*u,1.328*u)
    cover.visible=!covered&&u<.86
   }
  }
  return {rack,pieces,stage}
 }
 return rack
}
