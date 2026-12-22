import * as T from 'three'
import {detail} from './surface-detail.js'
import {seams} from './cabin-detail.js'
import {flywheel} from './soft-goods.js'
import {fabrics,fabricShell} from './textiles.js'
import {scienceRack} from './racks.js'
import {guide} from './rack-guide.js'
import {box,cyl,plane,rod,metal,group,pi,random,canvasTex,labelTex,torus,cable,tau,cos,sin,face} from './kit.js'

// Paint recessed fasteners, QR-sized inventory strips, anchoring points
// and wear into materials. No coordinates, serials or telemetry are real.
function enamel(colour,style){
 return metal(0xffffff,.116,.54,{map:canvasTex(512,512,(a,w,h)=>{
  a.fillStyle=colour;a.fillRect(0,0,w,h)
  const rng=random(39+style)
  for(let i=0;i<4;i++){
   a.translate(w,0);a.rotate(pi/2)
   const grad=a.createLinearGradient(0,0,0,38)
   grad.addColorStop(0,'#232838ba');grad.addColorStop(.18,'#2e38412c');grad.addColorStop(1,'#88888600')
   a.fillStyle=grad;a.fillRect(0,0,w,38)
   for(let k=0;k<4;k++){
    const x=15+k*127,y=15
    for(const [r,c] of [[6.5,'#73726c'],[5,'#c3bfb8'],[3,'#393c3c']]){
     a.fillStyle=c;a.beginPath();a.arc(x,y,r,0,tau);a.fill()
    }
    a.fillStyle='#eeeeec';a.fillRect(x-2,y-4,5,2)
   }
  }
  if(!style)return
  for(let j=0;j<2;j++){
   const x=32+j*383
   a.fillStyle='#fbfbf5';a.fillRect(x,24,60,19)
   a.fillStyle='#3a3b39'
   for(let i=0;i<25;i++)a.fillRect(x+4+i*2,25,rng()*2,12)
   a.fillStyle=['#df4914','#35416b','#8b979c'][style%3];a.fillRect(x,45,22,4)
  }
  if(style===2||style===4){
   const x=358,y=345
   a.fillStyle='#697078';a.fillRect(x-6,y-8,124,105)
   a.fillStyle=colour;a.fillRect(x-3,y-4,119,96)
   a.fillStyle='#2e3235'
   for(let k=0;k<11;k++)for(let l=0;l<7;l++){
    a.beginPath();a.arc(x+5+k*10,y+4+l*13,3.5,0,tau);a.fill()
   }
  }
 },false)})
}
function monitors(n){
 const map=canvasTex(640,386,(a,w,h)=>{
  a.fillStyle='#0d2338';a.fillRect(0,0,w,h)
  a.lineWidth=1;a.strokeStyle='#55718d'
  for(let j=0;j<16;j++)a.strokeRect(0,j*24,w,h)
  for(let j=0;j<24;j++)a.strokeRect(j*28,0,w,h)
  a.fillStyle='#1a405f';a.fillRect(0,0,w,58);a.fillStyle='#e2f3ff'
  a.font='600 24px '+face;a.fillText(['环境控制','姿态显示','系统状态','机械臂'][n]+'     /     模拟',24,38)
  a.fillStyle='#8fd3f3';a.font='17px '+face;a.fillText('TIANHE      '+('0'+(1+n))+'   •   SIM',451,35)
  if(n===0||n===2){
   for(let j=0;j<4;j++){
    a.fillStyle=['#a8ddf5','#78f0bd','#f2be60','#d6eeff'][j]
    a.fillText((n?['推进','供电','热控','照明']:['温度','湿度','循环','压力'])[j],23,111+75*j)
    a.strokeStyle=a.fillStyle;a.lineWidth=2;a.beginPath()
    for(let x=0;x<490;x++)a.lineTo(101+x,105+75*j+11*sin(x*.044+.31*j+n)+6*cos(x*.017*j)+2*sin(x*1.174))
    a.stroke()
    a.fillRect(22,124+75*j,17,4)
   }
  }else{
   const u=303,v=211
   if(n===1){
    a.save();a.translate(u,v);a.rotate(.19)
    a.fillStyle='#167bbf';a.beginPath();a.arc(0,0,125,pi,2*pi);a.fill()
    a.fillStyle='#b5662a';a.beginPath();a.arc(0,0,125,0,pi);a.fill()
    a.strokeStyle='#f9fafc'
    for(let j=-5;j<=5;j++)a.strokeRect(-45,j*19,90,1)
    a.restore()
   }else{
    a.lineWidth=10;a.strokeStyle='#acdcff';a.beginPath();a.moveTo(166,321);a.lineTo(259,162);a.lineTo(445,234);a.lineTo(482,134);a.stroke()
    for(const [x,y] of [[166,321],[259,162],[445,234],[482,134]]){
     a.strokeStyle='#dde6f3';a.beginPath();a.arc(x,y,12,0,tau);a.stroke()
    }
   }
   for(const x of [24,505])for(let i=0;i<8;i++){
    a.fillStyle='#36496a';a.fillRect(x,80+35*i,95,24);a.fillStyle=i%4?'#77f6e0':'#dcd6be';a.fillRect(x+5,86+i*35,7,10);a.fillRect(x+21,88+i*35,38+20*sin(i*7),4)
   }
  }
 })
 return new T.MeshBasicMaterial({map,toneMapped:false})
}
const cache=new Map()
export function tag(g,name,x,y,z,w=.235,h=.049){
 if(!cache.has(name))cache.set(name,labelTex(name,'#25334c','#edece5',84))
 plane(g,cache.get(name),x,y,z,w,h)
}
export function fittings(m){
 m.ivory=[enamel('#f5f4f1',0),enamel('#faf9f6',1),enamel('#eeefed',2),enamel('#e4e3e2',3),enamel('#f3f1ea',4)]
 m.rust=metal(0xbd3f1d,.28,.5);m.sand=metal(0xe4c774,.52,.39)
 m.black=metal(0x14191f,.36,.54);m.silver=metal(0x969aa1,.54,.42)
 fabrics(m)
 m.screens=[0,1,2,3].map(monitors)
 m.paper=metal(0xfdf8ec,.05,.78,{map:canvasTex(256,130,(a,w,h)=>{
  const rng=random(55);a.fillStyle='#fcfaf6';a.fillRect(0,0,w,h);a.fillStyle='#1d2538'
  for(let i=0;i<59;i++)a.fillRect(21+2.3*i,16,1.7*rng()+.5,31)
  for(let i=0;i<6;i++)a.fillRect(18,63+i*8,78+72*rng(),3)
  for(let i=0;i<15;i++)for(let j=0;j<15;j++)if(rng()<.52)a.fillRect(174+j*4,55+i*4,4,4)
  a.fillStyle='#31509a';a.fillRect(177,19,56,20)
 })})
}
// Rounded sewn packs with a webbing harness, loose pulls, inventory slip
// and overprinted strap buckles. All return the local frame for tilting.
export function pack(g,m,x,y,z,w,h,d,variant=0){
 const b=group(g,x,y,z)
 const seed=x*7+y*15+w*12+h*11+variant*3.5
 fabricShell(b,m,w,h,d,variant,seed)
 if(detail)seams(b,m,w,h,d,variant,seed)
 const tie=[m.blue,m.strap,m.webbing,m.webbing,m.rust][variant%5]
 for(const s of [-1,1]){
  const at=w*.32*s
  cable(b,tie,[[at,-h*.506,-d*.14],[at,-h*.51,d*.41],[at,-h*.43,d*.547],[at+.008,-h*.19,d*.568],[at,h*.32,d*.565],[at,h*.477,d*.504],[at,h*.49,-d*.17]],.014,15)
  box(b,tie,at,0,d*.558,.042,h*.829,.011)
  box(b,m.rim,at,h*.18,d*.566,.057,.045,.017)
  box(b,m.black,at,h*.18,d*.574,.034,.023,.014)
 }
 if(w>.26)plane(b,m.paper,.047*w*cos(seed),.105*h,d*.546+.01,.283*w,.137*w).rotation.z=.051*sin(seed)
 if(h>.388){
  const c=h*.36
  cable(b,tie,[[-w*.166,c,d*.543],[-w*.10,c+.028,d*.677],[w*.096,c+.03,d*.677],[w*.173,c,d*.543]],.014,12)
 }
 return b
}
export function latch(b,m,x,y,z,w=.102,tone=m.silver){
 const k=group(b,x,y,z)
 for(const s of [-1,1]){
  box(k,m.rim,0,s*w*.5,0,.032,.028,.037)
  box(k,m.black,0,s*w*.438,.016,.014,.018,.035)
 }
 box(k,tone,0,0,.037,.018,w+.012,.019,.005)
}
function water(b,m){
 box(b,m.silver,0,0,-.01,.964,1.881,.092)
 box(b,m.ink,0,0,.034,.881,1.754,.025)
 tag(b,'太空厨房',0,.91,.055)
 pack(b,m,-.021,.62,.147,.751,.404,.317,2)
 pack(b,m,-.269,.044,.179,.279,.66,.306,0)
 pack(b,m,.008,.044,.166,.248,.657,.304,2)
 pack(b,m,-.303,-.56,.152,.214,.493,.332,0)
 box(b,m.ivory[0],.284,.02,.173,.267,.602,.268,.027)
 box(b,m.ink,.286,.005,.302,.106,.431,.036,.017)
 box(b,m.silver,.285,.011,.324,.068,.256,.018)
 tag(b,'软式水箱',.287,.269,.32,.194,.05)
 box(b,m.frame,.098,-.568,.149,.561,.529,.301,.021)
 box(b,m.ivory[3],.099,-.606,.314,.552,.377,.035,.015)
 box(b,m.black,.209,-.365,.301,.158,.053,.028)
 for(let j=0;j<4;j++)box(b,m.amber,.165+.027*j,-.365,.317,.012,.019,.006)
 tag(b,'食品冷藏箱',.096,-.598,.337,.264,.061)
 for(let s of [-1,1])cyl(b,m.brass,.306,.016,.038,.017,-.078+s*.044,-.363,12)
}
function display(b,m){
 box(b,m.frame,0,0,-.016,.993,1.856,.101)
 for(let i=0;i<4;i++){
  const x=i%2?.24:-.24,y=i<2?.432:.061
  box(b,m.black,x,y,.071,.473,.352,.092,.013)
  plane(b,m.screens[i],x,y+.017,.118,.425,.262)
  for(let j=0;j<8;j++)box(b,j===0?m.green:m.rim,x-.158+j*.042,y-.141,.12,.027,.016,.01)
 }
 const k=group(b,0,-.248,.169);k.rotation.x=-.1
 box(k,m.ink,0,0,0,.81,.061,.349,.014)
 for(let y=0;y<5;y++)for(let x=0;x<16;x++)box(k,x>12?m.rim:m.handle,(x-7.5)*.046,.029,(y-2)*.048,.037,.021,.034)
 box(b,m.ivory[2],0,-.604,.06,.904,.485,.042)
 tag(b,'监控',-.288,.702,.039,.155,.048)
 for(let j=0;j<6;j++){
  const x=(j-2.5)*.052
  cyl(b,m.black,-.138,.018,.047,.016,.348,.431+x,10)
  box(b,j===0?m.green:m.silver,x+.189,.734,.041,.026,.025,.018)
 }
 cable(b,m.black,[[.347,-.248,.239],[.449,-.305,.234],[.386,-.41,.207],[.335,-.45,.073]],.009,14)
}
function loom(b,m,j,strands=5){
 const s=j%2?1:-1
 for(let i=0;i<strands;i++){
  const x=(.306-i*.038)*s,base=(i%2?.3:.56),y=-.714+.044*i
  cyl(b,m.silver,.076,.019,.042,.017,x,base,12)
  cyl(b,m.silver,.076,.018,.057,.02,x*.77,y,12)
  const c=[m.black,m.handle,m.line,m.sand,m.blue,m.rim][(i+j)%6]
  cable(b,c,[[x,base,.093],[x-.015,base-.016,.192],[.419*s-.016*i,.351,.196+i*.004],[.405*s-.014*i,.07,.155+i*.011],[.425*s-.016*i,-.384,.179],[x*.77,y+.029,.197],[x*.77,y,.094]],i===0?.013:.008,23)
 }
 for(let t of [-1,1])box(b,m.silver,s*.392,t*.187,.183,.088,.028,.063)
}
function panel(b,m,type,j,idx){
 const rng=random(6402*idx+68*j+type.charCodeAt(0))
 box(b,m.frame,0,0,-.055,1,1.922,.141)
 const n=3+Math.round(rng()*2)
 let y=.926
 for(let k=0;k<n;k++){
  let h=(k===n-1?y+.925:1.85/n*(.81+.33*rng()))
  const half=(k+j)%4===0&&(n>4||k%2===0)
  for(let s of half?[-1,1]:[0]){
   const width=half?.467:.952
   box(b,m.ivory[(k+j+idx)%5],s*.24,y-h*.5,.017,width,h-.025,.061)
   {
    if(k%2===1)for(let l of [-1,1])latch(b,m,s*.24+l*(width*.5-.052),y-h*.48,.054,Math.min(.135,h*.47),k%3?m.silver:m.black)
    else{
     box(b,m.black,s*.24,y-h*.54,.06,.16,.028,.023)
     for(let l of [-1,1])box(b,m.black,s*.24+.066*l,y-h*.532,.072,.025,.062,.026)
    }
    if(k%3===1)plane(b,m.paper,s*.24-.01,y-.06,.051,.137,.042)
   }
  }
  if((j+k)%4===2)for(let i=0;i<4;i++){
   const x=-.156+.039*i
   cyl(b,i===1?m.rust:m.black,.058,.012,.02,.012,x,y-.117,8)
  }
  y-=h
 }
 if(j===0)loom(b,m,j,3)
 if(type==='bundles'){
  for(let k=0;k<3;k++){
   const unit=pack(b,m,.021-.007*k,.543-.52*k,.24-.011*k,k===1?.836:.756,.431+.016*k,.363,k===0?2:k===2?0:3)
   unit.rotation.set(-.032*k,.04*(k-1),(rng()-.5)*.171)
   if(k===1){
    const chart=group(unit,.054,-.009,.223)
    chart.rotation.z=-.061
    box(chart,m.ink,0,0,-.008,.277,.205,.019,.006)
    plane(chart,m.patch,0,0,.005,.271,.199)
   }
  }
 }else if(type!=='bike'){
  if(idx===1&&j===5)return // Dedicated restraint bag or a cable panel.
  if(j%3===1)pack(b,m,.033,-.428,.211,.821,.504,.313,(j+idx)%4).rotation.z=(rng()-.5)*.09
  else if(j%3===0)pack(b,m,.048,.374,.21,.694,.392,.307,2)
  if(j===6&&idx===1)plane(b,m.flag,0,.662,.061,.277,.186)
 }
}
export function drawer(b,m,item,j,idx){
 const type=item?.type??'locker'
 if(type==='kitchen')water(b,m)
 else if(type==='screens')display(b,m)
 else if(guide[type]){
  scienceRack(b,m,type,tag,item.label,false,type==='time'&&j===3)
  if(idx===2&&type!=='fluid')umbilicals(b,m,j)
  if(type==='plant'||type==='sample'||type==='time')loom(b,m,j,4)
  return
 }else panel(b,m,type,j,idx)
 if(item&&!['human','screens','kitchen','bike'].includes(type))tag(b,item.label,0,.846,.061,Math.min(.57,.076*item.label.length),.061)
 for(let side of [-1,1])for(let i=0;i<2;i++){
  box(b,m.silver,side*.491,.602-1.213*i,.052,.028,.413,.054)
  box(b,m.blue,side*.491,.602-1.213*i,.087,.022,.359,.041)
 }
}

// Viewed from the aisle. The large white flywheel cover and blue frame
// are visible on the right of the Wentian archive. Location approximated.
export function ergometer(b,m){
 const a=group(b,0,-1.045,.535);a.rotation.y=pi/2-.058
 box(a,m.blue,0,.158,0,.751,.284,.189,.036)
 for(let s of [-1,1]){
  box(a,m.blue,0,.041,s*.066,.79,.076,.076,.016)
  box(a,m.black,s*.32,.03,0,.073,.062,.493,.011)
  box(a,m.blue,s*.313,.175,0,.084,.311,.136,.016)
  rod(a,m.blue,[s*.334,.21,.001],[s*.21,.557,.001],.05,12)
 }
 cyl(a,m.blue,0,.341,.194,.338,0,.337,56)
 for(let s of [-1,1]){
  cyl(a,m.ivory[0],s*.105,.291,.025,.294,0,.337,56)
  torus(a,m.silver,s*.111,.29,.009,0,.337)
  cyl(a,m.black,s*.134,.064,.042,.061,0,.337,24)
  if(detail)flywheel(a,m,s)
  const x=.136*s,y=.337+.114*s,z=.172*s
  rod(a,m.silver,[0,.337,z],[x,y,z],.019,12)
  box(a,m.black,x,y,z+s*.05,.133,.029,.107,.008)
  cable(a,m.strap,[[x-.042,y,z+.044*s],[x-.036,y+.065,z+.044*s],[x+.023,y+.079,z+.044*s],[x+.052,y,z+.044*s]],.012,12)
 }
 // Space-station ergometer, not the earlier Tiangong-1. The 2023
 // descriptions explicitly rule out a saddle. The rail and belt are
 // supported at the wall, with the strap drawn unoccupied.
 box(b,m.frame,.011,.046,.135,.813,.147,.113,.014)
 for(let s of [-1,1]){
  const x=s*.327
  box(b,m.rim,x,.047,.244,.134,.087,.255,.017)
  box(b,m.black,x,.046,.367,.084,.045,.037)
  cable(b,m.strap,[[x,.041,.35],[x*.978,.029,.445],[x*.756,-.01,.612],[x*.476,-.034,.733],[x*.05,-.038,.751]],.018,19)
  cable(b,m.handle,[[x,.031,.396],[x*.927,.027,.496],[x*.875,.014,.561]],.011,13)
  for(let j=-1;j<2;j++)box(b,m.rim,x+j*.029,.043,.187,.012,.033,.025)
 }
 box(b,m.silver,0,-.034,.753,.113,.048,.041,.008)
 box(b,m.ink,0,-.036,.781,.066,.027,.016)
}
export function resistance(b,m){
 // Concept view; shape not authenticated by the general cabin photo.
 const f=group(b,0,-.58,.192)
 box(f,m.silver,0,0,0,.753,.531,.197,.039)
 cyl(f,m.ink,.116,.22,.044,.219,0,0)
 cyl(f,m.rim,.143,.187,.031,.187,0,0)
 cyl(f,m.black,.179,.071,.051,.071,0,0)
 for(let s of [-1,1]){
  cable(f,m.black,[[0,.024,.197],[s*.226,.137,.188],[s*.289,.581,.178],[s*.25,.708,.151]],.014,19)
  torus(f,m.strap,.152,.087,.017,s*.249,.751)
  rod(f,m.black,[s*.249-.09,.755,.152],[s*.249+.09,.755,.152],.015)
 }
}
export function shutBunk(b,m,vertical=false){
 if(vertical)b.rotation.z=-pi/2
 box(b,m.frame,0,0,0,2.099,.997,.079,.032)
 box(b,m.ivory[0],0,0,.052,2.038,.934,.058,.027)
 for(let x of [-.856,.856]){
  latch(b,m,x,0,.092,.191,m.black)
  for(let i=0;i<2;i++)box(b,m.ink,x,i===0?.362:-.362,.091,.146,.023,.052)
 }
 for(let k=0;k<7;k++)box(b,m.ink,.537,.21-.023*k,.083,.295,.006,.007)
 plane(b,m.plate[5],-.437,.053,.087,.277,.066).rotation.z=vertical?pi/2:0
}

function umbilicals(b,m,j){
 const s=j%2?-1:1
 // Smaller groups run away from the camera, along the rack jambs.
 for(let i=0;i<6;i++){
  const x=s*(.382+i*.021),h=.783-i*.042,y=-.752-i*.021
  const t=-.449+.05*(i%3),z=.113+i*.017
  const a=(i%3)*.036
  if(i<3)cable(b,[m.strap,m.bag,m.sand][i],
   [[x*.32,h,.079],[x*.49,h-.015,.191],[x*.84,h+.052,.171+a],[x,h+.017,z],[x*1.02,t,z],[x-.016,t-.131,.174],[x*.746,y,.211],[x*.79,y,.062]],.0085,26)
  else cable(b,[m.line,m.blue,m.silver][i-3],
   [[x*.151,y,.067],[x*.223,y+.042,.167],[x*.371,y-.018,.279],[x*.54,y+.125,.223],[x*.81,y+.029,.194],[x*.763,y+.178,.091]],.008,17)
  if(i===0||i===3)box(b,m.handle,x,.501-i*.356,.182,.081,.028,.051)
 }
 for(let k=0;k<6;k++){
  const x=s*(-.331+.088*k)
  cyl(b,m.silver,.071,.023,.049,.021,x,-.671,14)
  cyl(b,k%2?m.black:m.brass,.104,.014,.036,.013,x,-.671,12)
 }
}

// Local surface observations only. In the two Wentian records there are
// fabric pouches on the lower panels, flexible runs linking the computer
// and repeated dark handles and coloured pads. Mounting positions vary.
export function wentianLining(b,m,side,i){
 const dark=m.black, trim=m.blue
 if(side===-1&&i===2){
  const arm=group(b,-.082,.449,.126)
  arm.rotation.set(.096,-.205,.012)
  box(arm,dark,0,0,.044,.544,.379,.091,.014)
  box(arm,m.mat,0,.007,.095,.499,.317,.012,.003)
  for(let n=0;n<7;n++)box(arm,n===1?m.silver:m.ink,-.155+.044*n,-.17,.093,.021,.01,.011)
  const cluster=group(b,.219,.301,.085)
  for(let n=0;n<3;n++){
   const x=.073*n,y=-.026*n
   cyl(cluster,m.rim,.032,.03,.076,.031,x,y,12)
   cyl(cluster,dark,.088,.024,.049,.024,x,y,9)
   for(let k=0;k<3;k++)torus(cluster,m.rim,.097+k*.009,.023,.003,x,y,15)
   cable(cluster,[m.handle,dark,m.line][n],[[x,y,.106],[x+.02,y-.04,.212],[x-.051,-.166,.211],[x-.173,-.202,.198],[x-.327,-.182,.138],[x-.336,-.049,.102]],.008+n*.001,23)
  }
  box(cluster,m.webbing,-.048,-.199,.207,.031,.088,.035)
  pack(b,m,.108,-.294,.217,.556,.392,.295,0).rotation.z=.038
  pack(b,m,.127,-.678,.252,.596,.319,.328,2).rotation.z=-.023
 }
 if(side===1&&i===3){
  pack(b,m,.051,-.442,.24,.705,.698,.342,3).rotation.z=.018
  const latch=group(b,.182,.11,.156)
  cyl(latch,m.rim,0,.085,.111,.084)
  cyl(latch,m.orange,.102,.076,.11,.078)
  torus(latch,m.rust,.158,.071,.006)
  box(latch,m.orange,.001,.004,.164,.038,.12,.026,.012)
  for(let k=0;k<7;k++)box(b,dark,.311-.078*k,.53,.063,.032,.045,.024)
  plane(b,m.flag,-.201,.715,.064,.212,.142)
 }
 if(side===1&&i===4){
  // An unoccupied strap, connector panel and slack coiled leads near the
  // ergometer. No rider or fake flight data on the reconstructed device.
  for(let k=0;k<3;k++){
   const x=-.363+k*.057
   cyl(b,m.rim,.086,.023,.05,.024,x,.344,10)
   cyl(b,dark,.121,.019,.036,.015,x,.344,12)
   cable(b,k===1?m.webbing:dark,[[x,.344,.135],[x-.034,.268,.171],[x-.061,.157,.175],[-.43,.032,.182+k*.01],[-.44,-.272,.205],[-.397,-.377-.039*k,.257],[-.212,-.38-.056*k,.215],[-.192,-.276-k*.049,.196],[-.292,-.245-k*.032,.139],[-.355,-.177,.102]],.0073,27)
  }
  for(let k=0;k<3;k++){
   box(b,m.silver,.366,.32+k*.142,.09,.096,.067,.059)
   box(b,k%2?trim:m.ink,.366,.321+k*.142,.128,.061,.059,.04)
  }
 }
 if(side===-1&&i===5){
  const x=.284
  for(let k=0;k<3;k++){
   const y=.294-k*.069
   cyl(b,dark,.099,.021,.095,.02,x,y,12)
   cable(b,k===0?trim:m.handle,[[x,y,.138],[x+.043,y,.204],[x+.111,y,.218],[x+.132,y+.156,.173],[x+.12,.49,.136],[x-.061,.68,.166],[.115,.811,.115]],.009,18)
  }
  box(b,m.frame,.386,.461,.143,.12,.022,.097)
 }
}
