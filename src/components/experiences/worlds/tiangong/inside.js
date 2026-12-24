import * as T from 'three'
import {detail} from './surface-detail.js'
import {trimBay} from './cabin-detail.js'
import {bedding,restraint} from './soft-goods.js'
import {baked,lightRoom} from './irradiance.js'
import {box,cyl,plane,ball,rod,metal,glow,group,pi,random,weld,banner,canvasTex,fineGrain,labelTex,torus,cable,v,tau,cos,sin,map} from './kit.js'
import {deckStudy} from './technology-rack.js'
import {scienceRack} from './racks.js'
import {fittings,tag,pack,drawer,shutBunk,ergometer,resistance,wentianLining} from './fittings.js'
import {innerDoor} from './pressure-door.js'
import {doorDetails,overheadTies,tiedParcel,deckTray} from './restraints.js'
import {arrival} from './arrival.js'
import {junction,poseRoom} from './junction.js'
import {pointInStation,hub,doors} from './transit.js'
import {conduits} from './conduits.js'
import {flightMaterials,portal,rail} from './in-flight.js'
import {labRack,overhead,mDeck,mEntry,openFreight,platformPanels} from './mengtian-lab.js'
import {airlockView,wentianBerth,wentianWork,centrifugeDoors,wtStowage,galley,tianheSide,tianheRoom} from './workplace.js'
import {roomLength,wallX,bayZ,rackAt,findEquipment} from './equipment.js'
function panelSurface(){
 return canvasTex(512,512,(a,w,h)=>{
  a.fillStyle='#f4f3f0';a.fillRect(0,0,w,h)
  for(let j=0;j<4;j++){
   a.translate(512,0);a.rotate(pi/2)
   const grad=a.createLinearGradient(0,0,0,58)
   grad.addColorStop(0,'#38414e88');grad.addColorStop(.15,'#474c5824');grad.addColorStop(1,'#595a6800')
   a.fillStyle=grad;a.fillRect(0,0,w,58);a.fillStyle='#7c7c79'
   for(let k=0;k<4;k++){a.beginPath();a.arc(15+k*128,16,3,0,tau);a.fill()}
  }
 },true)
}
export function cabinMaterials(){
 let gr=fineGrain(2)
 return {front:metal(0xfaf8f5,.045,.8,{map:panelSurface()}),shell:metal(0xe0e0d8,.17,.62),light:glow(0xfefeff),
  frame:metal(0xc2c6c7,.35,.52),rim:metal(0x8c9699,.44,.48),blue:metal(0x284493,.23,.49),sleeve:metal(0x365c8f,.05,.9,{bumpMap:gr,bumpScale:.024}),
  orange:metal(0xe05a22,.04,.87,{bumpMap:gr,bumpScale:.013}),line:metal(0xaab1bd,.41,.65),strap:metal(0x172638,.06,.78),bag:metal(0xe1ded4,.05,.82,{bumpMap:gr,bumpScale:.013}),green:glow(0x63ffb5),amber:glow(0xff9a35),
  mat:metal(0x25303a,.2,.83),handle:metal(0xf4f4ef,.36,.43),ink:metal(0x435066,.35,.58),flag:banner(),brass:metal(0xc6a65a,.47,.36),
  plate:['天和','问天','梦天','气闸舱','货物气闸','睡眠区','工作区','实验机柜','供电','温控','紧急出口','前向','储藏','载荷','流体物理','冷原子','燃烧科学','实验单元','太空跑台'].map(x=>labelTex(x,'#143869','#efeee7',85))}
}
function grip(g,m,x,y,z,w,vertical=false){
 const a=group(g,x,y,z);if(vertical)a.rotation.z=pi/2
 box(a,m.ink,0,0,.05,w,.032,.038,.009)
 for(const s of [-1,1]){box(a,m.rim,s*w*.47,0,.027,.029,.04,.066);box(a,m.handle,s*w*.468,0,0,.052,.062,.013)}
}
function enclosure(g,m,z,open,idx,cap,archive){
 const f=group(g,0,0,z)
 if(z>0)f.rotation.y=pi
 if(!open&&idx===2){
  if(!archive){openFreight(f,m);return}
  // The cargo chamber has a rectangular inner pressure door with
  // a round observation window. The circular entrance is at the other end.
  box(f,m.shell,0,0,-.047,3.28,2.72,.088)
  innerDoor(f,m)
  doorDetails(f,m)
  cyl(f,m.mat,.209,.148,.04,.148,0,0,32)
  torus(f,m.rim,.224,.139,.015,0,0,32)
  cyl(f,0x390c08,.231,.114,.011,.114,0,0)
  for(let j=0;j<12;j++)cyl(f,m.silver,.239,.007,.014,.007,.132*cos(j*pi/6),.132*sin(j*pi/6),7)
  for(let s of [-1,1]){
   grip(f,m,.632,.324*s,.192,.129,true)
   for(let k=-2;k<=2;k++){
    const u=k*.204
    box(f,m.handle,u,.747*s,.151,.092,.064,.034)
    cyl(f,m.rim,.174,.013,.021,.016,u,.746*s,10)
    box(f,m.brass,u+.014,.761*s,.166,.031,.015,.013)
   }
   for(let n=0;n<3;n++){
    const u=(.118+n*.17)*s
    box(f,m.silver,.716,u,.169,.048,.083,.047)
    cyl(f,m.rim,.2,.016,.024,.014,.719,u,9)
   }
   box(f,m.sand,.564,.523*s,.201,.053,.026,.014)
   box(f,m.rim,-.738,.429*s,.157,.184,.212,.096)
   rod(f,m.ink,[-.73,.319*s,.211],[-.73,.537*s,.211],.031,16)
   for(let n=0;n<10;n++)cyl(f,m.ink,.146,.012,.013,.012,s*.763,n*.133-.5985,8)
  }
  plane(f,m.plate[4],0,.956,.057,.562,.146)
  return
 }
 const surround=new T.Shape()
 surround.moveTo(-1.65,-1.45);surround.lineTo(1.65,-1.45);surround.lineTo(1.65,1.45);surround.lineTo(-1.65,1.45);surround.closePath()
 const path=new T.Path();path.absarc(0,0,.56,0,tau,false);surround.holes.push(path)
 const o=new T.Mesh(new T.ShapeGeometry(surround,36),m.shell);f.add(o)
 if(cap){
  // The older overview photos show the entrances before the two
  // laboratory hatches were opened. The playable version stays connected.
  portal(f,m,idx,archive&&idx!==0)
  if(idx===2&&!archive)mEntry(f,m)
  if(idx===1&&!archive){
   box(f,m.safety,-.533,-.832,.093,.397,.251,.188,.029)
   rail(f,m,.716,.042,.017,.357,true)
  }
  const plugs=group(cap,0,0,z)
  plugs.rotation.copy(f.rotation)
  cyl(plugs,m.mat,-.337,.542,.077)
  torus(plugs,m.rim,-.282,.31,.014)
  cyl(plugs,m.mat,-.346,.45,.644,.442,0,0,40,true);m.mat.side=T.DoubleSide
  return
 }
 if(!open&&idx===1&&!archive){airlockView(f,m);return}
 for(let i=0;i<12;i++){
  const a=i*tau/12
  box(f,m.ink,.67*cos(a),.67*sin(a),.054,.075,.035,.07).rotation.z=a
  cyl(f,m.rim,.095,.015,.027,.015,.67*cos(a),.67*sin(a),10)
 }
 cyl(f,m.frame,-.14,.551,.38,.551,0,0,64,true).material=m.frame;m.frame.side=T.DoubleSide
 torus(f,m.ink,.027,.596,.064);torus(f,m.handle,.072,.612,.036);torus(f,m.brass,.068,.551,.017)
 if(!open){
  if(idx===1){
   box(f,m.rim,0,0,-.151,1.677,1.728,.368,.128)
   box(f,m.ivory[0],0,0,.038,1.542,1.546,.131,.064)
   for(let j=0;j<12;j++){
    let a=j*pi/6
    cyl(f,m.ink,.136,.014,.048,.013,.486*cos(a),.486*sin(a),9)
   }
   torus(f,m.silver,.152,.411,.061)
   cyl(f,m.ink,.159,.341,.027);cyl(f,m.black,.172,.304,.02)
   cyl(f,m.ink,.186,.212,.015,.212,-.026,.025)
   torus(f,m.rim,.178,.321,.019)
   for(let s of [-1,1])grip(f,m,s*.598,0,.102,.246,true)
   plane(f,m.plate[3],0,.623,.114,.393,.094)
   return
  }
  const shutter=f
  cyl(shutter,m.front,-.027,.55,.052)
  cyl(shutter,m.rim,.023,.168,.042);cyl(shutter,m.mat,.057,.136,.047)
  for(let j=0;j<3;j++){
   const b=group(shutter);b.rotation.z=j*tau/3
   box(b,m.rim,0,.223,.099,.036,.208,.04);box(b,m.handle,0,.28,.137,.055,.18,.069,.015)
  }
  cyl(shutter,m.frame,.088,.095,.044)
  plane(f,m.plate[[11,3,4][idx]],0,.83,.009,.53,.141)
 }else{
  cyl(f,m.mat,-.61,.565,.83,.565,0,0,40,true);m.mat.side=T.DoubleSide
  cyl(f,m.shell,-1.31,.57,.12)
  cyl(f,m.rim,-1.2,.39,.11)
  torus(f,m.light,-.328,.536,.013)
  plane(f,m.plate[idx],0,.82,.011,.46,.12)
 }
 for(let s of [-1,1])grip(f,m,s*.835,0,.045,.45,true)
}
function sleepBag(b,m){
 // A zippered fabric envelope. Slightly pinched where the restraints pull.
 const geo=new T.SphereGeometry(1,34,76)
 const p=geo.attributes.position
 const shape=(x,f)=>Math.sign(x)*Math.abs(x)**f
 for(let i=0;i<p.count;i++){
  const u=shape(p.getY(i),.81),a=-p.getX(i),v=p.getZ(i)
  const x=u*.835+.09,y=shape(a,.66),z=shape(v,.66)
  let pressure=0
  for(let j=0;j<3;j++)pressure+=.018*Math.exp(-((x+.44-j*.55)**2)/.004)
  const w=.93-.099*u+.044*sin(x*9)+.021*cos(x*26+y)
  const wrinkle=.0065*sin(49*x+y*2+sin(22*z))+.005*sin(91*x+z*4+cos(x*17))
  p.setXYZ(i,x,-.161+y*(.132*w+wrinkle-pressure)+.011*sin(6*x),.248+z*(.187*w+wrinkle-pressure))
 }
 p.needsUpdate=true;geo.computeVertexNormals()
 const obj=new T.Mesh(geo,m.sleeve);b.add(obj)
 const zipper=[]
 for(let j=0;j<14;j++){
  const x=-.612+j*.105
  const z=.248+.187*(.93-.099*x+.04*sin(x*9))*Math.pow(1.-Math.pow(Math.abs((x-.09)/.835),2/.81),.33)+.005
  zipper.push([x,-.144+.013*sin(x*11),z])
 }
 cable(b,m.blue,zipper,.009,42)
 box(b,m.brass,-.59,-.155,.394,.06,.013,.012)
 for(let j=0;j<3;j++){
  const x=-.44+j*.55
  cable(b,m.strap,[[x,-.302,.05],[x,-.305,.355],[x,-.261,.403],[x,-.164,.415],[x,-.047,.397],[x,-.011,.29],[x,-.016,.058]],.015,20)
  box(b,m.rim,x,-.16,.421,.045,.052,.018)
  box(b,m.ink,x,-.16,.434,.031,.023,.013)
 }
}
function berth(a,m,upright){
 // One horizontal bay, or three upright bays in Wentian. Sleep bags are restrained.
 const b=group(a);if(upright)b.rotation.z=-pi/2
 box(b,m.ink,0,0,-.142,2.08,.946,.38)
 box(b,m.front,0,0,.025,2.033,.905,.115)
 box(b,m.bag,0,-.274,.208,1.989,.15,.456,.065)
 if(detail)bedding(b,m,upright)
 else{
  sleepBag(b,m)
  box(b,m.bag,-.791,-.132,.229,.291,.143,.334,.056)
 }
 box(b,m.ink,0,-.284,.46,1.926,.031,.035)

 // A round window is visible in the third class as well as in the
 // museum's Tianhe compartment. Both use reconstructed window frames.
 if(upright)wentianBerth(b,m)
 else{
  cyl(b,m.rim,.098,.124,.045,.124,.428,.123)
  cyl(b,m.mat,.124,.106,.031,.106,.428,.123)
  cyl(b,m.ink,.142,.09,.011,.09,.428,.123)
  torus(b,m.handle,.119,.117,.015,.428,.123,32)
  for(let i=0;i<8;i++){
   const a=i*pi/4
   cyl(b,m.silver,.138,.005,.01,.005,.428+.116*cos(a),.123+.116*sin(a),8)
  }
  plane(b,m.flag,.34,.309,.168,.153,.102)
  if(!detail)plane(b,m.flag,.636,-.151,.392,.094,.063).rotation.z=-.06
 }
 if(!upright)grip(b,m,-.142,.226,.087,.173,true)
 plane(b,m.plate[5],-.749,.315,.168,.288,.074).rotation.z=upright?pi/2:0
 box(b,m.shell,0,.425,.24,2.04,.056,.34)
 box(b,m.light,0,.396,.278,1.3,.014,.046)
}
function treadmill(b,m){
 // Local Z is the runner's vertical. Handrails, bungee sleeves, belt and
 // the bright locker at the end of the deck follow the archival photograph.
 const g=group(b,0,0,.096)
 const nylon=metal(0x11284c,.018,.78),handle=metal(0xcbcac2,.43,.45)
 const rubber=metal(0x1a1615,.04,.86),bag=metal(0xf05b26,.033,.84)
 box(g,m.front,0,0,0,1.94,.948,.13,.021)
 box(g,rubber,0,0,.057,1.53,.532,.029,.012)
 for(let j=-28;j<=28;j++)box(g,0x262424,j*.026,0,.072,.0033,.517,.001)
 for(let s of [-1,1]){
  const y=s*.421
  box(g,m.shell,0,y*.84,.046,1.57,.14,.042,.015)
  for(let k of [-1,1]){
   box(g,rubber,.725*k,y,.072,.125,.091,.016)
   box(g,m.rim,.725*k,y,.083,.08,.056,.018)
   cyl(g,m.rim,.127,.029,.087,.027,.725*k,y,16)
   for(let j of [0,1,2,3,4,5])cyl(g,m.rim,.076,.009,.021,.009,(j-2.5)*.231,y,12)
  }
  // Low return rails are narrow enough to leave a clear central aisle.
  cable(g,handle,[[-.725,y,.108],[-.725,y,.545],[-.725,y,.753],[-.701,y,.822],[-.64,y,.861],[-.54,y,.871],[.48,y,.871],[.606,y,.854],[.68,y,.805],[.725,y,.696],[.725,y,.108]],.019,39)
  for(let z of [.235,.586,.655])cyl(g,nylon,z,.022,.026,.022,-.725,y,14)
  rod(g,rubber,[-.49,y,.871],[-.046,y,.871],.023,12)
  // Each elastic tether passes through a pleated cover and clips to the waist.
  const x=.012,b=s*.327
  box(g,m.rim,x,b,.089,.154,.103,.042,.014)
  cyl(g,rubber,.294,.033,.416,.031,x,b,16)
  for(let k=0;k<19;k++){
   const r=.041+.005*sin(1.57*k)+.003*cos(2.98*k)
   cyl(g,nylon,.137+k*.018,r,.024,r-.008,x+.005*cos(k),b,12)
  }
  cyl(g,m.ink,.488,.026,.055,.016,x,b,12)
  torus(g,handle,.534,.022,.005,x,b,17).rotation.y=pi/2
  cable(g,m.strap,[[x,b,.535],[x-.04,b*.876,.68],[x-.114,b*.79,.819],[x-.155,b*.79,.857]],.009)
  box(g,m.brass,-.155,b*.79,.865,.055,.055,.041,.007)
 }
 const belt=group(g,-.152,0,.868)
 if(detail)restraint(belt,m)
 else{
  const waist=torus(belt,rubber,0,.24,.035,0,0,48)
  waist.scale.set(.787,1.073,1.52)
  box(belt,m.ink,-.187,0,0,.042,.115,.083,.011)
  box(belt,0xee4330,-.212,0,0,.018,.063,.044)
 }
 box(g,bag,-.612,.734,.142,.393,.34,.187,.052)
 for(let s of [-1,1])box(g,0xcf421b,-.613,.734+.103*s,.144,.396,.03,.189,.012)
 plane(g,m.plate[18],-.613,.734,.241,.263,.067)
}
function deck(root,m,idx,i,z,wall,archive){
 const lesson=idx===2&&!archive
 const living=idx===0&&i<5
 const width=living?1.899:2.363
 const xRail=living?.774:1.024
 // The mounting strips, tie-down loops and split deck panels are visible
 // in the entry photos. Tangled harnesses are concentrated on the sides.
 for(let s of [-1,1]){
  box(root,m.ivory[(i+idx)%3===0?1:0],s*width*.25,-1.127,z,width*.5-.011,.091,1.063)
  box(root,m.silver,s*xRail,-1.078,z,.122,.034,1.079)
  box(root,m.blue,s*xRail,-1.059,z,.092,.018,1.076)
  if(!lesson&&(idx!==0||living&&(i===0||i===4))){
   for(let j of i%3===1?[-1,1]:[0]){
    const x=s*(i%2===1?.299:.221),a=z+j*.282+(idx===2&&i===6?.449:0)
    box(root,m.ink,x,-1.074,a,.124,.014,.026)
    cable(root,m.black,[[x-.047,-1.066,a],[x-.039,-1.009,a],[x+.041,-1.009,a],[x+.047,-1.066,a]],.009,10)
   }
  }
  for(let k=0;k<2;k++){
   box(root,m.ink,s*(xRail-.145),-1.075,z+(k-1)*.318,.032,.019,.071)
   box(root,m.rim,s*(xRail-.149),-1.059,z+(k-1)*.318,.021,.013,.026)
  }
  // Tall side housings. Make the ceiling read as a single cabin rib.
  box(root,m.silver,s*(wall-.046),1.012,z,.274,.143,1.078).rotation.z=-s*.676
  box(root,m.ivory[1],s*(wall-.094),.968,z,.259,.072,1.054).rotation.z=-s*.676
  if(!living&&(idx!==1||i<3)||i===1||i===4||idx===1&&i>=5){
   box(root,m.ink,s*(wall-.142),.922,z,.194,.068,.52).rotation.z=-s*.676
   const long=lesson||idx===1&&i<3
   box(root,m.light,s*(wall-.172),.89,z,.136,.021,long?.569:.433).rotation.z=-s*.676
   if(long)for(const sign of [-1,1])box(root,m.sand,s*(wall-.162),.906,z+.393*sign,.139,.015,.193).rotation.z=-s*.676
  }
  if(!lesson&&(idx===2||!living)){
   box(root,m.frame,s*(wall-.063),-.976,z,.264,.084,1.069).rotation.z=s*.733
   if(idx===2||i===7||idx===1&&i<3)for(let l=0;l<4;l++){
    const x=s*(wall-.103-l*.033),y=-.851-l*.026
    cable(root,[m.black,m.silver,m.sand,m.handle][(l+i%2)%4],
    [[x,y,z-.55],[x-.014*s,y+.079,z-.376],[x+.023*s,y+.026,z+.02],[x,y,z+.55]],.009+.003*(l%2),13)
   }
  }
  box(root,m.rim,s*(wall-.27),1.063,z,.049,.036,1.073)
  for(let j of [-1,1])box(root,m.silver,s*(wall-.27),1.04,z+.29*j,.071,.044,.033)
  if(!living)rod(root,m.blue,[s*(wall-.272),1.001,z-.54],[s*(wall-.272),1.001,z+.54],.019)
 }
 if(lesson){overhead(root,m,i,z);mDeck(root,m,i,z);return}
 if(!living){
  for(const s of [-1,1]){
   if(idx===1)box(root,m.blue,.447*s,-1.068,z-.508,.573,.022,.031)
   if(idx===0){
    box(root,m.rim,.456*s,1.048,z,.554,.038,.029)
    box(root,m.blue,.474*s,1.021,z,.444,.028,.025)
    for(let j=0;j<2;j++){
     const x=s*(.372+j*.229)
     cable(root,m.strap,[[x,1.06,z-.361],[x,.971,z-.345],[x,.951,z-.231],[x,1.06,z-.187]],.011,13)
    }
   }
  }
  // Fabric pulls and small labels on the tray lids. Some bays are bare.
  if((i+idx)%3!==0)for(let j=-2;j<=2;j++)
   box(root,j%2?m.rim:m.black,-.023,-1.078,z+.118*j,.044,.008,.006)
 }
 box(root,m.ivory[0],0,1.119,z,width,.091,1.074)
 if(i%3===0&&!living){
  box(root,m.frame,0,1.067,z,.571,.058,.404)
  for(let j=0;j<9;j++)box(root,m.ink,0,1.032,z-.142+.035*j,.435,.021,.015)
 }else{
  box(root,m.silver,0,1.071,z,.231,.046,living?.254:.68)
  box(root,m.light,0,1.041,z,.166,.028,living?.183:.587)
 }
 if(idx===1&&i===6){
  const b=group(root,0,1.018,z-.54);b.rotation.x=pi/2
  shutBunk(b,m)
 }else if(idx===2&&(i===0||i===2||i===6)){
  const b=group(root,i===0?-.497:.377,1.024,z);b.rotation.x=pi/2
  pack(b,m,0,0,.138,.529,.807,.266,i===0?3:0).rotation.z=.057
  for(let s of [-1,1])box(b,m.blue,0,s*.276,.293,.538,.039,.024)
  overheadTies(b,m)
 }else if(!living){
  for(let j of [-1,1]){
   box(root,m.ivory[3],j*.546,1.07,z,.371,.048,.784)
   if((i+idx)%3)for(let k=0;k<3;k++)box(root,m.ink,j*.52,1.037,z-.217+k*.038,.113,.016,.015)
   if(idx===2||i===7)cable(root,m.black,[[j*.639,1.022,z-.339],[j*.513,.934,z-.189],[j*.48,.912,z+.136],[j*.613,1.031,z+.254]],.009,14)
  }
 }
}
function cabin(idx,m,archive=false){
 const root=group(),L=roomLength[idx],n=idx===0?10:8
 for(let s of [-1,1]){
  box(root,m.mat,s*1.373,0,0,.19,2.69,L)
  box(root,m.mat,0,s*1.242,0,3.1,.148,L)
 }
 for(let i=0;i<n;i++){
  const z=bayZ(idx,i),wall=wallX(idx,i),living=idx===0&&i<5
  deck(root,m,idx,i,z,wall,archive)
  if(detail)trimBay(root,m,idx,i,z,wall)
  if(idx===2&&archive)conduits(root,m,i,z,wall)
  for(let s of [-1,1]){
   const b=group(root,s*wall,0,z);b.rotation.y=-s*pi/2
   const item=rackAt(idx,s,i)
   const bunks=idx===0&&(i===1||i===2)||idx===1&&i>5
   if(bunks){
    if(i===(idx===0?1:6)){
     const d=group(b,(idx===0?s:-s)*.54,0,-.004)
     box(d,m.ivory[0],0,0,-.131,2.136,1.992,.223)
     if(idx===0&&s===1){
      const open=group(d,0,.478,-.155)
      berth(open,m,false)
      shutBunk(group(d,0,-.489,.018),m)
     }else if(idx===0){
      shutBunk(group(d,0,.126,.011),m)
      for(let j=0;j<2;j++){
       box(d,m.ivory[j],j*1.039-.52,-.687,.017,1.027,.536,.087)
       grip(d,m,j*1.039-.52,-.567,.051,.17)
      }
     }else if(s===1){
      const bay=group(d,0,0,-.119)
      bay.scale.set(.958,.978,.953);berth(bay,m,true)
     }else shutBunk(group(d,0,0,.009),m,true)
    }
   }else{
    if(idx===2&&!archive){
     if(!labRack(b,m,item,i))platformPanels(b,m,s,i)
    }else if(idx===1&&item?.type==='centrifuge')centrifugeDoors(b,m)
    else if(living&&i===3&&s===-1)galley(b,m)
    else drawer(b,m,item,i+(s>0?2:0),idx)
    if(idx===1){
     wentianLining(b,m,s,i)
     wentianWork(b,m,s,i,archive)
    }
    if(!archive&&item?.type==='bike')ergometer(b,m)
    if(item?.type==='resist')resistance(b,m)
   }
   if(idx===0)tianheSide(b,m,s,i,archive)
   if(!bunks||i===2||i===7)box(root,m.handle,s*(wall-.014),0,z+(idx===0?.534:-.534),.134,2.113,.039)
   if(archive&&idx===1&&i===5&&s===1){
    const caseBox=pack(b,m,.039,-.548,.253,.769,.611,.304,2)
    caseBox.rotation.z=.012
    const pad=group(b,.097,-.135,.286)
    pad.rotation.z=-.115
    box(pad,m.orange,0,0,.04,.22,.187,.172,.031)
    for(let h of [-1,1])box(pad,m.rust,0,.053*h,.129,.206,.011,.009)
   }
   if(living&&i===4){
    box(root,m.ivory[0],s*1.037,0,z+.54,.381,2.195,.087)
    rod(root,m.blue,[s*.881,-.48,z+.53],[s*.881,.548,z+.53],.022)
   }
   if(living&&i<4)rod(root,m.rim,[s*.836,-.967,z-.539],[s*.836,-.967,z+.539],.021)
  }
 }
 if(idx===0){
  const cradle=group(root,0,-1.081,findEquipment(0,'run').pin[2])
  cradle.rotation.y=-pi/2
  const deck=group(cradle);deck.rotation.x=-pi/2
  treadmill(deck,m)
 }
 if(idx===0)tianheRoom(root,m,archive)
 if(idx===1)wtStowage(root,m,archive)
 if(idx===2&&archive){
  // Closed-end entry picture (CNS). The long blue strip runs along
  // the upper right of the image, on the -X side while looking to +Z.
  for(const side of [-1,1]){
   const post=group(root,side*.886,-.126,3.187)
   post.rotation.y=-side*pi/2
   for(let k=0;k<3;k++){
    const p=pack(post,m,.003,-.616+k*.48,.015,.832,.432,.329,side>0?2:3)
    box(p,m.blue,0,0,.216,.821,.039,.014)
   }
   pack(root,m,side*.306,-.763,3.715,.564,.531,.576,2)
   pack(root,m,side*.318,-.886,3.029,.558,.331,.491,3)
  }
  const cradle=group(root,-.647,.89,2.641)
  cradle.rotation.x=pi/2
  pack(cradle,m,0,0,.035,.579,.943,.278,0)
  box(root,m.blue,-.391,.712,3.075,.054,.045,1.61)
  // Launch-day news footage shows groups of bags and two flat cases.
  for(let k=0;k<3;k++){
   const p=group(root,-1.146,.558-.496*k,-3.75)
   p.rotation.y=pi/2
   pack(p,m,.005,0,.224,.708,.444,.334,k).rotation.z=.014*k
  }
  for(let j=0;j<3;j++){
   const unit=group(root,.85,.393-j*.516,-3.817+.094*j)
   unit.rotation.y=-.19
   const w=.302+.013*(j%2)
   pack(unit,m,0,0,0,w,.456,.377,2).rotation.z=j?-.027:.054
   for(let s of [-1,1])box(unit,m.blue,0,s*.135,.212,w+.002,.036,.016)
  }
  for(let i=0;i<3;i++){
   const b=group(root,.033+.241*i,-.829,-3.542+i*.021)
   pack(b,m,0,0,0,.236,.488,.419,i===1?2:3)
   tiedParcel(b,m,i)
  }
  for(let i of [0,1]){
   const b=group(root,i===0?-.465:.465,-.978,-2.707)
   deckTray(root,m,b.position.x,b.position.z)
   b.rotation.x=-pi/2
   pack(b,m,0,0,.041,.77,.493,.179,2)
  }
 }
 if(archive)arrival(root,m,idx)
 const cap=group()
 enclosure(root,m,-L/2+.034,false,idx,idx===0?cap:null,archive)
 enclosure(root,m,L/2-.034,true,idx,idx!==0?cap:null,archive)
 weld(root);root.userData.cover=weld(cap);root.add(cap)
 if(baked)lightRoom(root,idx+(archive?4:0))
 return root
}
// A compact diffuse cabin mirror for brushed metal. The bright longitudinal
// strips, corner lamps and two darker rack rows are in the room frame.
function cabinLight(){
 const n=64,data=new Uint16Array(8*n*n)
 for(let y=0;y<n;y++)for(let x=0;x<2*n;x++){
  const v=Math.sin((y/n-.5)*pi),a=(x/n-1)*pi
  const rail=Math.abs(cos(a))*Math.sqrt(1-v*v)
  const strip=2.4*Math.exp(-86*rail*rail)*Math.max(0,v)**3
  const lamps=1.36*Math.exp(-((v-.697)**2)*96)*Math.pow(Math.abs(cos(a)),4)
  const diffuse=.21+.12*(.5+.5*v)+.069*sin(7*a)*cos(8*v)
  const l=diffuse+strip+lamps,k=(y*n*2+x)*4
  data[k]=T.DataUtils.toHalfFloat(l*1.02)
  data[k+1]=T.DataUtils.toHalfFloat(l)
  data[k+2]=T.DataUtils.toHalfFloat(l*.973)
  data[k+3]=T.DataUtils.toHalfFloat(1)
 }
 const map=new T.DataTexture(data,2*n,n,T.RGBAFormat,T.HalfFloatType)
 map.mapping=T.EquirectangularReflectionMapping
 map.minFilter=map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}
export function interiors(reflections=false){
 const scene=new T.Scene(),m=cabinMaterials(),rooms=[]
 if(baked)m.light.color.setRGB(6.48,7.26,8.18)
 fittings(m);flightMaterials(m)
 if(reflections){scene.environment=cabinLight();scene.environmentIntensity=.301}
 scene.background=new T.Color(0x050d16)
 scene.add(new T.HemisphereLight(0xf7f7ff,0xfff4dd,.692))
 const lights=[],reference=[]
 const lamp=(x,y,z,color,power,d)=>{
  let l=new T.PointLight(color,power,d,1.72);l.position.set(x,y,z);scene.add(l)
  lights.push(l);reference.push({position:[x,y,z],color,power,d})
 }
 for(let j=-2;j<=2;j++)lamp(j%2?.167:-.095,.769,j*2.12,j%2?0xf5f8ff:0xfff8e9,1.84,4.18)
 lamp(.136,-.214,-3.21,0xe3cbab,.863,3.5);lamp(.31,.34,3.74,0xffe8c8,.633,2.77)
 const sources=[{position:[0,.394,0],color:0xfff4dd,power:1.102,d:3.65}]
 for(let i=0;i<3;i++){
  for(let l of reference){
   const p=[...l.position];p[2]*=i===0?1:.815
   sources.push({...l,position:pointInStation(i,p)})
  }
  sources.push({position:pointInStation(i,[0,.16,(i===0?-5.69:4.92)]),color:0xf5f9ff,power:.351,d:2.382})
 }
 let chamber,deckPanel,arrivals
 const mouth=new T.Sphere(new T.Vector3(),.826)
 const frustum=new T.Frustum(),projection=new T.Matrix4()
 function lighting(eye,linked){
  let order=reference,range=100
  if(linked){
   for(let s of sources)s.delta=Math.hypot(s.position[0]-eye.x,s.position[1]-eye.y,s.position[2]-eye.z)
   order=sources.sort((a,b)=>a.delta-b.delta)
   range=order[lights.length].delta
  }
  for(let i=0;i<lights.length;i++){
   const a=order[i],l=lights[i]
   l.position.set(...a.position);l.color.set(a.color);l.distance=a.d
   l.intensity=a.power*(linked?map(range-a.delta,0,.84):1)
  }
 }
 // Reuse the same material set and rack meshes for the close inspection.
 // Only the selected model is attached to the light rig.
 const studies=new Map()
 let studio,active
 function inspect({type,name,fraction,outer},env){
  if(!studio){
   studio=new T.Scene()
   studio.background=new T.Color(0x455265)
   studio.environment=env;studio.environmentIntensity=.93
   studio.add(new T.HemisphereLight(0xdceaff,0xbacce5,1.11))
   for(const [color,power,x,y,z] of [[0xfff4dd,2.83,-1.9,3,2.7],[0xddefff,1.04,3,-.8,.9],[0x92bcff,2.17,1.4,2,-2.1]]){
    const source=new T.DirectionalLight(color,power)
    source.position.set(x,y,z);studio.add(source)
    if(power>2.5){
     source.castShadow=true;source.shadow.mapSize.set(1024,1024)
     Object.assign(source.shadow.camera,{left:-1.9,right:1.9,top:1.9,bottom:-1.9,near:.15,far:9})
     source.shadow.camera.updateProjectionMatrix()
     source.shadow.bias=-.00007;source.shadow.normalBias=.004
    }
   }
  }
  if(!studies.has(type))studies.set(type,scienceRack(studio,m,type,tag,name,true))
  const fixture=studies.get(type)
  if(active!==fixture){
   if(active)studio.remove(active.rack)
   if(!fixture.rack.parent)studio.add(fixture.rack)
   active=fixture
  }
  fixture.stage(fraction,outer)
  return studio
 }
 return {scene,inspect,select(idx,linked=false,eye,reveal=false,archive=false,cam=null){
  if(linked&&!chamber){
   chamber=junction(m);scene.add(chamber)
  }
  if(chamber)chamber.visible=!!linked
  if(linked&&baked&&!chamber.userData.baked)lightRoom(chamber,3)
  lighting(eye,linked)
  // Keep at most one additional arrival model alive. The welded buffers
  // are unique to this model. Surface maps are shared with the live cabins.
  if(arrivals&&(!archive||arrivals.userData.source!==idx)){
   scene.remove(arrivals)
   const shared=new Set(Object.values(m).flat())
   const textures=new Set(Array.from(shared,o=>o?.map))
   arrivals.traverse(o=>{
    if(!o.isMesh)return
    o.geometry.dispose()
    const mat=o.material
    if(!shared.has(mat))mat.dispose()
    // Label maps can be shared with future cabin builds by the tag cache.
    if(mat.map&&!mat.alphaTest&&!textures.has(mat.map))mat.map.dispose()
   })
   arrivals=null
  }
  if(archive){
   if(!arrivals){
    arrivals=cabin(idx,m,true);arrivals.userData.source=idx;scene.add(arrivals)
   }
   if(baked&&!arrivals.userData.baked)lightRoom(arrivals,idx+4)
   for(const o of rooms)if(o)o.visible=false
   return
  }
  const nearNode=linked&&(idx===hub||Math.hypot(eye.z,eye.x)<3.74)
  // Wentian and Mengtian share a sight line across both open ports.
  // Culling by distance alone turned the far end of the tunnel black.
  let through=false
  if(linked&&!nearNode&&idx!==0){
   mouth.center.x=idx===1?-doors[2]:doors[1]
   through=!cam||frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)).intersectsSphere(mouth)
  }
  for(let i=0;i<3;i++){
   const visible=idx===i||nearNode||through&&i!==0
   if(visible&&!rooms[i]){rooms[i]=cabin(i,m);scene.add(rooms[i])}
   const g=rooms[i]
   if(!g)continue
   // The inspection surface is dynamic and deliberately added after the
   // static meshes have received their baked UVs. Normal roaming and the
   // panorama both show the covered deck.
   if(i===2){
    const show=reveal&&idx===i
    if(show&&!deckPanel)deckPanel=deckStudy(g,m,tag,findEquipment(2,'technology'))
    if(deckPanel)deckPanel.visible=show
   }
   g.visible=visible
   if(visible){
    if(baked&&!g.userData.baked)lightRoom(g,i)
    g.userData.cover.visible=!linked
    poseRoom(g,i,linked)
   }
  }
 }}
}
