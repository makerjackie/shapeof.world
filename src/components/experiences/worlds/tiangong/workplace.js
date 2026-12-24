import {DoubleSide} from 'three'
import {box,cable,cyl,group,plane,rod,torus,metal,canvasTex,pi,tau,cos,sin,face,random} from './kit.js'
import {pack,tag} from './fittings.js'
import {orangeCase,rail,terminal,webLoop} from './in-flight.js'

// First class, 9 Dec 2021. A shelf beside the medical drawers, the slim
// arm opposite it, and discrete connections set this aisle apart from the
// two laboratories. Neither screen graphics nor observers' data are real.
function labMonitor(m){
 const tex=canvasTex(704,420,(c,w,h)=>{
  c.fillStyle='#0a1427';c.fillRect(0,0,w,h)
  c.fillStyle='#2a476b';c.fillRect(0,0,w,39)
  c.fillStyle='#e2ebfb';c.font='19px '+face
  c.fillText('显微观察    /    模拟',21,27)
  c.fillText('SIM',627,27)
  const rng=random(1785)
  c.save()
  c.beginPath();c.rect(23,58,405,247);c.clip()
  c.fillStyle='#354b65';c.fillRect(23,58,405,247)
  for(let j=0;j<59;j++){
   const x=23+rng()*405,y=58+rng()*246,r=7+rng()*18
   const grad=c.createRadialGradient(x,y,r*.12,x,y,r)
   for(const [t,col] of [[0,'#b0c4d6'],[.68,'#55769b'],[.91,'#a2b8d8'],[1,'#485c77']])grad.addColorStop(t,col)
   c.fillStyle=grad;c.beginPath();c.ellipse(x,y,r,r*.78,rng()*pi,0,tau);c.fill()
  }
  c.restore()
  c.fillStyle='#f3f7fd';c.fillRect(39,285,54,3)
  for(let j=0;j<12;j++){
   const y=58+j*20
   c.fillStyle=j%2?'#253654':'#1b2a42';c.fillRect(444,y,241,19)
   c.fillStyle=j%4?'#5884ab':'#8aceec';c.fillRect(453,y+7,27+59*rng(),4)
   for(let i=0;i<7;i++)c.fillRect(568+16*i,y+7,rng()*10,6)
  }
  for(let j=0;j<7;j++){
   c.fillStyle=j===2?'#497eb1':'#233b5b';c.fillRect(21+96*j,328,89,72)
   for(let k=0;k<4;k++){
    c.fillStyle='#87a9c6';c.fillRect(32+96*j,344+k*11,41+rng()*25,4)
   }
  }
 })
 const display=m.screens[0].clone()
 display.map=tex
 return display
}
function office(g,m){
 const p=group(g,1.208,-.207,3.667);p.rotation.y=-pi/2
 box(p,m.frame,0,-.037,.33,.871,.047,.61,.021)
 box(p,m.ivory[0],0,-.008,.332,.862,.018,.607,.009)
 for(const s of [-1,1]){
  rod(p,m.rim,[s*.378,-.339,.085],[s*.378,-.062,.529],.012,10)
  box(p,m.bezel,.378*s,-.096,.443,.06,.071,.105,.01)
 }
 const pc=terminal(p,m,0,false,labMonitor(m))
 pc.position.set(.123,.029,.212);pc.rotation.y=-.134
 box(p,m.silver,.373,.278,.109,.058,.099,.055,.006)
 for(const i of [0,1]){
  const y=.258+i*.04
  cyl(p,m.ink,.151,.017,.031,.017,.373,y,9)
  cyl(p,m.gasket,.173,.013,.033,.013,.373,y,11)
  cable(p,i?m.gasket:m.strap,[[.305,.024,.287+i*.058],[.351,.028,.312+i*.058],
   [.375,.026,.294],[.41,.114,.212+i*.021],[.373,y,.189]],.005,22)
 }
 // Small rectangular monitor and cable at the right of the sample drawers.
 box(p,m.bezel,.329,.672,.106,.293,.189,.051,.015)
 box(p,m.gasket,.329,.672,.137,.268,.157,.021,.008)
 box(p,m.ink,.329,.672,.149,.248,.142,.006)
 tag(p,'医学样本制备装置',-.106,.467,.092,.258,.032)
 for(let n=0;n<5;n++){
  const x=.139+n*.066
  cyl(p,m.rim,.098,.019,.024,.02,x,.889,8)
  cyl(p,n===3?m.sand:m.gasket,.118,.014,.032,.013,x,.889,11)
 }
 cable(p,m.gasket,[[.139,.889,.129],[.11,.859,.165],[.111,.531,.163],[.111,.367,.174],[.13,.264,.195]],.004,21)
 for(const y of [.494,.791])box(p,m.tape,.112,y,.149,.03,.012,.039)
 // A pair of underside battens follows the folding shelf.
 for(const s of [-1,1])box(p,m.rim,.36*s,-.056,.356,.021,.03,.568)
 for(const x of [-.35,-.11,.11,.35])cyl(p,m.silver,.638,.005,.01,.005,x,-.028,9)
 const arm=group(g,-1.208,.31,3.521);arm.rotation.y=pi/2
 const points=[[.352,.064,.081],[.174,.021,.32],[-.072,.048,.417]]
 for(let i=0;i<2;i++){
  rod(arm,m.bezel,points[i],points[i+1],.013,10)
  box(arm,m.rim,...points[i],.045,.079,.044,.011)
 }
 const screen=terminal(arm,m,2)
 screen.position.set(-.084,.047,.398);screen.rotation.y=.195
 box(arm,m.silver,-.097,.008,.464,.415,.016,.236)
 box(arm,m.bezel,.355,.113,.116,.085,.157,.039,.007)
 for(let i=0;i<3;i++){
  const y=.169-i*.039
  cyl(arm,m.ink,.165,.013,.086,.011,.355,y,8)
  cable(arm,i===1?m.line:m.gasket,[[.355,y,.196],[.336,y-.021,.286],[.286,-.049-.018*i,.294],
   [.034,-.061-.017*i,.374],[-.218,-.027,.461],[-.254,.048,.46+.037*i]],.0052,23)
 }
 for(const x of [.266,.173]){
  box(arm,m.bezel,x,.056,.217,.113,.036,.017)
  box(arm,m.ink,x,.056,.233,.051,.02,.017)
 }
}
// The large high-contrast dot target alongside the monitors is visible in
// both the on-orbit entry clip and the NMC mock-up.
function target(b,m){
 const card=metal(0xffffff,.06,.74,{map:canvasTex(420,376,(p,w,h)=>{
  p.fillStyle='#181821';p.fillRect(0,0,w,h)
  p.fillStyle='#f6f5eb';p.fillRect(9,9,w-18,h-18)
  for(let y=0;y<6;y++)for(let x=0;x<7;x++){
   const u=44+55*x,v=46+56*y
   for(const [tone,r] of [['#171821',16],['#f2efe4',(x%3+y)%2?8:0]]){
    p.fillStyle=tone;p.beginPath();p.arc(u,v,r,0,tau);p.fill()
   }
  }
 })})
 box(b,m.ivory[0],0,-.249,.188,.901,.517,.064)
 plane(b,card,.051,-.253,.222,.495,.449)
 tag(b,'无源靶标',.052,.001,.224,.124,.026)
}
// Opposite sides at the transition to the narrow part of Tianhe.
export function galley(b,m){
 box(b,m.rim,0,0,-.04,.956,1.924,.089)
 box(b,m.ivory[1],0,-.651,.06,.936,.521,.17)
 box(b,m.frame,.018,-.146,.1,.702,.408,.204,.016)
 box(b,m.ivory[0],0,-.147,.221,.691,.377,.051)
 box(b,m.ink,.073,-.147,.254,.441,.255,.023,.022)
 box(b,m.mat,.073,-.146,.266,.411,.223,.01)
 for(let k=0;k<4;k++)cyl(b,m.gasket,.252,.015,.019,.016,-.235,-.218+k*.053,9)
 pack(b,m,-.239,.408,.148,.386,.614,.268,2)
 box(b,m.ivory[0],.17,.392,.128,.389,.593,.213,.019)
 tag(b,'食品加热',.182,.437,.24,.177,.036)
 box(b,m.gasket,.198,.225,.249,.107,.043,.022)
 for(let j=0;j<4;j++)box(b,j?m.frame:m.green,.23-j*.023,.225,.263,.009,.017,.009)
 rail(b,m,-.413,.258,.054,.58,true)
}
export function tianheSide(b,m,s,i,archive){
 if(s===-1&&i===8)target(b,m)
 if(s===-1&&i===2){
  orangeCase(b,m,-.384,.006,.233,.311,.267,.204,-.041)
  orangeCase(b,m,-.368,-.307,.221,.256,.263,.203,.289)
 }
 if(s===1&&i===3){
  for(let k=0;k<3;k++){
   const x=-.52+k*.032
   cable(b,k===2?m.handle:m.gasket,[[x,.614,.134],[x,.303,.282],[x-.034,.132,.349],
    [x+.052,-.196,.36],[x-.031,-.419,.274],[x-.038,-.52,.115]],.006+k*.001,22)
  }
 }
 if(!archive&&s===1&&i===6){
  for(let k=0;k<2;k++){
   const pc=terminal(b,m,1+k,true)
   pc.position.set(-.224+k*.448,.334,.132)
   pc.rotation.z=.015*(k?1:-1)
  }
 }
}
export function tianheRoom(root,m,archive){
 if(!archive)office(root,m)
 // Intermittent transverse rails and folded foot loops, rather than a
 // centreline of identical rigid black hoops.
 for(let i=0;i<5;i++){
  const z=.54+i*1.08
  const tray=group(root,0,-1.074,z+.457);tray.rotation.x=-pi/2
  for(const s of [-1,1]){
   rail(tray,m,.453*s,0,0,.634)
   for(let j=0;j<(i===4?3:2);j++){
    const x=s*(i===4?.361:.265)
    webLoop(root,m,x,-1.078,z-.327+j*(i===4?.3:.514),.158,i%2?.083:.069,i===4?m.cobalt:m.olive)
   }
  }
 }
 if(!archive)return
 const central=group(root,.021,-.797,1.507)
 central.rotation.y=.036
 pack(central,m,0,0,0,.713,.523,.568,1)
 for(const x of [-.207,0,.207]){
  box(central,m.olive,x,.002,.336,.036,.521,.012)
  box(central,m.olive,x,.276,0,.038,.013,.644)
 }
 const tied=group(root,.553,-.722,2.278)
 tied.rotation.y=.12
 pack(tied,m,0,0,0,.608,.682,.527,2)
 for(const k of [0,1])box(tied,m.cobalt,0,.191+k*.064,.311,.587,.024,.008)
 pack(root,m,-.378,-.952,2.642,.409,.251,.351,2)
 for(const s of [-1,1]){
  const b=group(root,s*.47,1.024,1.254+.216*s)
  b.rotation.x=pi/2
  pack(b,m,0,0,.186,.529,.588,.319,2)
 }
}

export function wentianBerth(b,m){
 // In the open cabin seen at 01:03:30, the window is beside the
 // sleeping bag. The roll of the entire bay has already been applied.
 const p=group(b,.132,.177,.093)
 cyl(p,m.bezel,.01,.143,.058,.146,0,0,38)
 cyl(p,m.ink,.047,.112,.028,.112)
 torus(p,m.silver,.061,.116,.008,0,0,38)
 for(let j=0;j<12;j++)cyl(p,m.gasket,.043,.006,.008,.006,.131*cos(j*pi/6),.131*sin(j*pi/6),7)
 // A solar blanket seen through a small aperture. This is an indication
 // of the view, not an optical projection of the external array.
 const glimpse=metal(0xffffff,.22,.22,{map:canvasTex(184,184,(c,w,h)=>{
  c.fillStyle='#071326';c.fillRect(0,0,w,h)
  c.translate(w*.5,h*.5);c.rotate(pi-.12);c.translate(-w*.5,0);c.fillStyle='#ac5229';c.fillRect(-10,4,208,128)
  for(let j=0;j<9;j++)for(let k=0;k<4;k++){
   c.fillStyle=j%2?'#6b2816':'#86351d';c.fillRect(j*23-8,k*32+6,20,29)
  }
  c.fillStyle='#d2b396';c.fillRect(-8,56,204,8)
 })})
 cyl(p,glimpse,.063,.106,.009,.106,0,0,38)
 plane(b,m.flag,-.231,.202,.112,.143,.094).rotation.z=pi/2
 // The published view contains private snapshots. Only the pale mounts
 // are modelled. The people and personal imagery are deliberately omitted.
 for(let i=0;i<2;i++){
  const a=group(b,-.036-.119*i,.311,.102)
  a.rotation.z=.023+.031*i
  box(a,m.bag,0,0,0,.102,.14,.008)
  box(a,m.frame,0,0,.005,.085,.123,.005)
 }
 box(b,m.blue,.498,.216,.101,.198,.139,.029,.008)
 plane(b,m.paper,.506,.216,.122,.136,.077).rotation.z=pi/2
 for(const s of [-1,1])box(b,m.tape,.496+s*.079,.214,.125,.012,.163,.008)
}

// View from the work compartment. This is the connecting port in class
// three. The diameter of the exterior EVA hatch does not apply to it.
export function airlockView(g,m){
 torus(g,m.bezel,.022,.523,.041,0,0,56)
 torus(g,m.gasket,.035,.485,.011,0,0,56)
 for(let i=0;i<28;i++){
  const a=tau*i/28
  cyl(g,m.ink,.059,.007,.011,.007,.533*cos(a),.533*sin(a),9)
 }
 for(let k=0;k<4;k++){
  const x=cos(k*pi/2)*.671,y=sin(k*pi/2)*.671
  plane(g,m.digits[(k+1)%4],x,y,.022,.101,.097)
  if(k%2===0){
   const h=group(g,x*1.241,0,.021)
   cable(h,m.olive,[[0,-.104,0],[-.085,-.047,.073],[-.098,.045,.077],[0,.125,0]],.014)
   for(const at of [-.102,.124])box(h,m.rim,0,at,0,.051,.037,.064)
  }
 }
 tag(g,'气闸舱',0,.592,.028,.167,.028)
 cyl(g,m.shell,-1.43,.851,.058,.831,0,0,48)
 const lining=m.ivory[1].clone()
 lining.side=DoubleSide
 cyl(g,lining,-.799,.766,1.382,.52,0,0,56,true)
 // Only the occluded volume immediately inside the aperture is modelled.
 for(let k=0;k<8;k++){
  const sling=group(g)
  sling.rotation.z=pi*.25*k+.12
  const b=group(sling,0,.598,-.639+.161*cos(3*k))
  b.rotation.x=pi/2
  pack(b,m,0,0,.067,.424+(k%3)*.021,.683,.289,k%4).rotation.z=.031*k
  box(b,k%3?m.webbing:m.cobalt,0,.082,.243,.464,.036,.018)
 }
 box(g,m.light,-.326,.385,-.83,.18,.17,.094)
 for(const s of [-1,1]){
  pack(g,m,.145*s,.119,-1.222,.386,.552,.279,2)
  box(g,m.olive,.179*s,.119,-1.036,.031,.537,.016)
 }
 const lid=group(g,0,-.743,.35)
 lid.rotation.x=-.978
 cyl(lid,m.cobalt,0,.439,.121,.436,0,0,42)
 torus(lid,m.pouch,.041,.415,.029,0,0,42)
 for(const k of [-1,1])box(lid,m.frame,.088*k,.406,.08,.044,.148,.079)
}
// The panels opposite the sleeping area are much flatter than the science
// racks. The open centrifuges belong in the exploded view only.
export function centrifugeDoors(b,m){
 box(b,m.mat,0,0,-.041,.998,1.887,.112)
 for(const s of [-1,1]){
  const x=s*.236
  box(b,m.ivory[0],x,.021,.084,.463,1.772,.103,.015)
  box(b,0x3b337f,x,.431,.146,.471,.057,.018)
  box(b,0x3b337f,x,.431,.147,.362,.268,.025,.016)
  box(b,m.gasket,x,.431,.161,.289,.182,.012,.007)
  box(b,m.ink,x,.431,.168,.257,.151,.009)
  rail(b,m,.063*s,-.024,.136,.168,true,m.bezel)
  box(b,m.blue,x,-.476,.14,.455,.043,.015)
  for(let k=0;k<4;k++)box(b,m.frame,.481*s,.598-.386*k,.053,.029,.092,.085)
 }
 tag(b,'变重力实验柜',0,.946,.036,.281,.04)
}
export function wentianWork(b,m,s,i,archive){
 if(!archive&&i===1&&s<0){
  // A gold-edged shield and a soft white cuff at the working-day angle.
  // The exploded study separately illustrates the four documented ports.
  const hood=group(b,.291,.331,.271)
  hood.rotation.y=.371
  box(hood,m.sand,0,0,.067,.237,.518,.011,.009)
  box(hood,m.bezel,0,0,.074,.204,.481,.009,.009)
  for(const k of [-1,1])box(hood,m.black,.081*k,-.233,.083,.026,.024,.017)
  for(const k of [-1,1]){
   const x=.141+k*.163
   box(b,m.ink,x,-.353,.173,.022,.024,.039)
   rod(b,m.silver,[x,-.353,.18],[x,-.174,.18],.009)
  }
  for(let k=0;k<8;k++){
   const a=tau*k/8
   cyl(b,m.pouch,.322,.019,.071,.013,-.29+.069*cos(a),.342+.068*sin(a),8)
  }
  box(b,m.light,0,.646,.236,.593,.017,.041)
 }
 if(i===0&&s<0){
  const hinged=group(b,-.28,.362,.268)
  hinged.rotation.y=.379;hinged.rotation.x=-.103
  box(hinged,m.gasket,0,0,0,.337,.235,.021,.008)
  box(hinged,m.mat,0,0,.013,.303,.188,.01)
  rod(b,m.line,[-.436,.264,.062],[-.276,.359,.268],.018)
  cable(b,m.tape,[[-.408,.595,.074],[-.367,.544,.209],[-.233,.457,.189],[-.236,.386,.268]],.007,13)
 }
 if(s>0&&i===3){
  box(b,m.ivory[0],0,.002,.081,.912,1.817,.073)
  box(b,m.gasket,.066,.469,.141,.509,.332,.058,.011)
  plane(b,m.screens[1],.066,.469,.171,.465,.281)
  for(let k=0;k<3;k++){
   const x=-.237+.223*k
   box(b,m.ink,x,.202,.139,.208,.133,.04,.007)
   box(b,m.gasket,x,.202,.161,.187,.111,.009)
  }
  for(const x of [-.17,.19]){
   box(b,m.frame,x*1.65,-.806,.1,.174,.095,.073)
   cyl(b,m.gasket,.137,.042,.021,.042,x*1.65,-.783,10)
   box(b,m.frame,x,-.134,.149,.307,.393,.09,.021)
   box(b,m.gasket,x-.031,-.133,.193,.102,.332,.023)
   cyl(b,m.green,.2,.012,.015,.013,x+.082,-.043,10)
   for(const j of [0,1,2]){
    const y=-.4-.048*j
    cyl(b,m.rim,.146,.02,.056,.02,x,y,10)
    cable(b,[m.frame,m.gasket,m.tape][j],[[x,y,.16],[x,y,.228],[x*1.38,y-.072,.258],[x*1.66,-.733,.194],[x*1.65,-.78,.137]],.006,14)
   }
  }
 }
 if(s>0&&i===4&&!archive){
  const pc=terminal(b,m,2,true)
  pc.position.set(.159,.463,.279)
  pc.rotation.y=-.181
  rod(b,m.frame,[.024,.213,.045],[.211,.437,.256],.018)
  box(b,m.rim,.236,-.132,.053,.073,.069,.049)
  cyl(b,m.strap,.089,.023,.033,.024,.236,-.132,8)
  cable(b,m.strap,[[.328,.313,.215],[.391,.221,.233],[.412,.083,.218],[.236,-.132,.06]],.007,18)
 }
 if(s<0&&i===5){
  plane(b,m.flag,.178,.682,.066,.213,.142)
  orangeCase(b,m,.163,-.692,.184,.452,.336,.243,.026)
  for(const s of [-1,1])rail(b,m,s*.256,.226,.055,.154,false,m.olive)
 }
}
export function wtStowage(root,m,archive){
 // Sling above the open passage, plus soft items each side in the
 // earlier, closed-door arrival view.
 const b=group(root,-.613,1.042,-2.05)
 b.rotation.x=pi/2
 pack(b,m,0,0,.132,.493,.537,.235,1).rotation.z=.065
 for(const s of [-1,1])box(b,m.strap,s*.162,0,.269,.047,.521,.019)
 if(!archive)return
 for(const side of [-1,1]){
  const a=group(root,.976*side,-.807,.924+.797*side)
  a.rotation.y=-pi/2*side
  pack(a,m,0,0,.062,.721,.438,.354,2)
  pack(a,m,0,.364,.043,.646,.257,.393,2).rotation.z=side*.032
 }
 const crate=group(root,.861,-.672,-.983);crate.rotation.y=-pi/2
 pack(crate,m,0,0,0,.579,.729,.467,2)
 pack(crate,m,-.04,.535,0,.556,.317,.473,2)
 pack(root,m,-.771,-.777,-1.644,.492,.518,.486,3)
 pack(root,m,-.826,-.683,-.723,.453,.566,.566,2)
 pack(root,m,.715,-.836,.618,.442,.447,.521,2)
 orangeCase(root,m,.232,-.865,2.76,.262,.235,.411)
 for(const s of [-1,1])pack(root,m,s*.536,-.977,3.814,.449,.17,.419,3)
}
