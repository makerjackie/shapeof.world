// Mengtian. The relative faces here follow the tour at 50–59 minutes
// in the 21 September 2023 broadcast. Distances, wiring and materials
// are inferred. Keep the handbook cutaways in racks.js separate.
import * as T from 'three'
import {box,cable,cyl,mesh,rod,plane,torus,group,metal,canvasTex,random,pi,tau,sin,cos} from './kit.js'
import {rail,orangeCase,webLoop,terminal} from './in-flight.js'
import {innerDoor,outline} from './pressure-door.js'
import {findEquipment} from './equipment.js'
import {tag} from './fittings.js'

function skin(g,m,x,y,w,h,z,tone=m.ivory[0]){
 box(g,m.rim,x,y,z-.018,w+.004,h+.003,.034)
 box(g,tone,x,y,z,w,h,.014,.006)
 for(const s of [-1,1])for(const t of [-1,1]){
  cyl(g,m.bezel,z+.008,.007,.005,.007,x+s*(w*.5-.021),y+t*(h*.5-.02),7)
 }
}
function fitting(g,m,x,y,z,colour=m.gasket,r=.021){
 cyl(g,m.rim,z+.008,r*1.55,.016,r*1.53,x,y,8)
 cyl(g,colour,z+.029,r,.034,r,x,y,11)
 cyl(g,m.bezel,z+.047,r*.93,.008,r*.98,x,y,9)
}
function loom(g,m,seed,top=-.349,count=7){
 const rand=random(497+seed)
 for(let i=0;i<count;i++){
  const x=-.35+.687*i/(count-1),y=top+.038*(i%2)+.023*rand()
  const x2=(rand()-.5)*.764,y2=-.823+rand()*.093
  const mat=[m.webbing,m.rim,m.gasket,m.handle,m.line][(i+seed)%5]
  fitting(g,m,x,y,.076,i%3?m.gasket:m.brass,.016)
  fitting(g,m,x2,y2,.055,i%2?m.silver:m.gasket,.013)
  const d=.133+.092*rand()
  cable(g,mat,[[x,y,.124],[x,y-.006,d],[x*.984,y-.047,d+.018],
   [x*.88+x2*.21,(y+y2)*.5,d+.038],[x2,y2-.038,d+.019],[x2,y2-.02,.139],[x2,y2,.105]],i%3?.007:.011,18)
 }
}
// A pair of different padded covers, including short side tabs, seen
// beside the two-phase systems rack. Concealed equipment is omitted.
function wrap(g,m,y,h,tall){
 const geo=new T.BoxGeometry(.889,h,.091,22,12,4),p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),v=p.getY(i),z=p.getZ(i)
  const ripple=.0024*sin(45*x+v*5)+.0012*sin(x*73)*cos(v*27)
  p.setXYZ(i,x*(1-.023*(z/.0455)**4),v*(1-.017*(z/.0455)**4),z+.036-.194*x*x+ripple)
 }
 geo.computeVertexNormals();mesh(g,geo,m.blanket,0,y,.141)
 for(const s of [-1,1])for(const j of [-.32,.17,.36]){
  box(g,m.tape,.394*s,y+j*h,.199,.083,.024,.007).rotation.y=s*.15
 }
 for(const k of tall?[-.267,.267]:[0])plane(g,m.warn,0,y+k,.225,.11,.044)
}
function collar(g,m,x,y,r){
 cyl(g,m.gasket,.124,r+.008,.01,r+.008,x,y,36)
 cyl(g,m.ivory[1],.134,r,.011,r,x,y,36)
 torus(g,m.bezel,.144,r,.005,x,y,38)
 rod(g,m.brass,[x-r*.71,y,.165],[x+r*.71,y,.165],.013,8)
 for(const s of [-1,1])box(g,m.rim,x+r*.68*s,y,.154,.021,.043,.031)
 for(let i=0;i<8;i++)cyl(g,m.rim,.146,.006,.005,.006,x+r*.91*cos(i*pi/4),y+r*.91*sin(i*pi/4),6)
}
function exchanger(b,m){
 // Visible white and yellow couplings and slack hose runs, not a pipe diagram.
 skin(b,m,0,.374,.873,.757,.062)
 skin(b,m,0,-.093,.873,.164,.059,m.ivory[1])
 for(const s of [-1,1])skin(b,m,s*.219,-.343,.431,.319,.061,m.ivory[3])
 const plugs=[[-.288,.53],[-.169,.352],[.249,.512],[.172,.263],[.061,.476],[.329,.337],[-.252,.163],[.29,.09]]
 for(const [j,[x,y]] of plugs.entries()){
  const p=group(b,x,y,.073)
  fitting(p,m,0,0,0,j>1&&j<6?m.brass:m.gasket,.027)
  rod(p,j===4?m.sand:m.frame,[0,0,.035],[0,0,.106],.017,12)
  const u=.041*sin(2.24*j),dx=x+u,r=.11+.032*(j%3)
  cable(p,[m.line,m.gasket,m.tape,m.handle][j%4],[[0,0,.106],[u,-.021,.157],[u-.017,-.143,r+.078],
   [-x*.68,.076-y,.14+j*.009],[.054-dx,-.112-y,.139],[.054-dx,-.086-y,.067]],j===3?.013:.007,23)
  fitting(p,m,.054-dx,-.086-y,.005,m.gasket,.015)
 }
 const pipe=group(b,.138,.447,.209)
 pipe.rotation.z=-.471
 for(let i=0;i<4;i++)box(pipe,i%2?m.brass:m.sand,0,i*.021,0,.056,.02,.05,.005)
 loom(b,m,4,-.343,9)
}
function clock(b,m,other){
 if(other){
  skin(b,m,0,.157,.89,1.191,.055)
  wrap(b,m,.16,1.229,true)
  plane(b,m.paper,.22,-.173,.218,.113,.069)
  cable(b,m.bezel,[[-.322,.644,.05],[-.288,.828,.156],[-.102,.891,.158],[.261,.846,.102],[.246,.651,.058]],.008,19)
 }else{
  wrap(b,m,.547,.421,false)
  for(const s of [-1,1]){
   const x=s*.223
   skin(b,m,x,.105,.425,.437,.064)
   skin(b,m,x,-.242,.429,.244,.062,m.ivory[1])
   box(b,m.rust,x-.17,.161,.079,.043,.077,.01)
   if(s<0){
    rail(b,m,x+.166,.112,.079,.182,true,m.bezel)
    cable(b,m.line,[[-.391,-.303,.115],[-.389,-.023,.168],[-.208,.074,.17],[.061,-.225,.178],
     [.178,-.415,.169],[.387,-.3,.095]],.013,24)
   }else{
    cable(b,m.ink,[[.089,-.028,.088],[.066,.156,.087],[.137,.251,.083],[.291,.251,.086],
     [.374,.143,.086],[.363,-.059,.086]],.005,23)
    plane(b,m.paper,.227,.128,.077,.131,.082)
   }
  }
  for(const x of [-.25,.238])plane(b,m.paper,x,.594,.215,.124,.032)
 }
 loom(b,m,other?5:3,other?-.528:-.371,8)
}

function burner(b,m){
 skin(b,m,0,.416,.878,.665,.069)
 // A simplified flame motif identifies the closed front in the broadcast.
 const badge=metal(0xffffff,0,.73,{map:canvasTex(256,256,(p,w,h)=>{
  p.fillStyle='#f1f0eb';p.fillRect(0,0,w,h)
  for(const [tone,x,y,k] of [['#173c79',116,10,0],['#204f95',70,66,1],['#da5829',204,97,2]]){
   p.fillStyle=tone;p.beginPath();p.moveTo(x,y)
   p.bezierCurveTo(x-52,126,186,103,130+22*k,211)
   p.bezierCurveTo(44+14*k,241,35+48*k,131,x,y)
   p.fill()
  }
  p.fillStyle='#f6f4ef';p.beginPath();p.ellipse(104,174,26,41,-.38,0,tau);p.fill()
 })})
 plane(b,badge,.024,.394,.077,.285,.323)
 skin(b,m,0,-.127,.873,.407,.069)
 for(const s of [-1,1]){
  rail(b,m,s*.204,-.206,.079,.17,false,m.gasket)
  rod(b,m.ink,[s*.381,-.278,.082],[s*.381,.038,.082],.009)
  cyl(b,m.brass,.092,.024,.019,.024,s*.381,.033,10)
 }
 plane(b,m.warn,.328,-.129,.079,.064,.026)
 loom(b,m,9,-.416,7)
}
function repair(b,m){
 // A dark, bevel-cornered window with the two capped openings. Preserve
 // the visible depth behind the frame even on devices without transmission.
 function polygon(p,w,h){
  const outline=[[-.425,.57],[-.301,.724],[.312,.724],[.425,.594],[.425,-.045],[.344,-.136],[-.336,-.136],[-.425,-.059]]
  outline.forEach(([x,y],i)=>p[i?'lineTo':'moveTo'](x*w,(y-.294)*h+.294))
  p.closePath()
  return p
 }
 const border=polygon(new T.Shape(),1,1)
 border.holes.push(polygon(new T.Path(),.906,.906))
 mesh(b,new T.ExtrudeGeometry(border,{depth:.093,bevelSegments:2,bevelSize:.006,bevelThickness:.005}),m.bezel,0,0,.024)
 // Warm reflections, a shallow lining and a light strip are visible when
 // the operator opens the front. Do not place speculative tools inside.
 const backing=metal(0x736453,.41,.49)
 const glass=metal(0x322719,.21,.17,{opacity:.26,transparent:true,depthWrite:false})
 const cut=polygon(new T.Shape(),.936,.936)
 mesh(b,new T.ShapeGeometry(cut),backing,0,0,.022)
 mesh(b,new T.ShapeGeometry(cut),glass,0,0,.119)
 for(const s of [-1,1]){
  box(b,backing,.174*s,.516,.027,.318,.228,.021,.014)
  box(b,m.gasket,.176*s,.424,.045,.189,.021,.028)
  box(b,m.brass,.232*s,.516,.041,.072,.086,.011)
  box(b,m.bezel,.171*s,.321,.046,.262,.107,.027,.008)
  for(let i=0;i<4;i++)cyl(b,m.gasket,.069,.013,.018,.013,s*(.055+i*.041),.321,12)
  rod(b,m.bezel,[s*.323,.419,.083],[s*.321,.576,.083],.009)
 }
 box(b,m.ink,0,.601,.056,.243,.063,.05)
 box(b,metal(0xfff7bc,.03,.49,{emissive:0xffdc82,emissiveIntensity:3}),0,.599,.085,.186,.023,.01)
 box(b,m.brass,0,.387,.065,.736,.026,.082)
 box(b,m.ink,0,.491,.056,.03,.173,.061)
 box(b,m.frame,0,.246,.059,.703,.035,.084)
 for(const s of [-1,1]){
  const x=s*.184
  box(b,m.bezel,s*.297,.121,.129,.222,.034,.018)
  collar(group(b,0,0,.012),m,x,.138,.142)
  skin(b,m,s*.222,-.325,.433,.266,.059)
  plane(b,m.paper,s*.25,-.324,.069,.098,.065)
  for(let j=0;j<4;j++)cyl(b,m.gasket,.108,.007,.011,.008,s*.402,.07+j*.145,8)
 }
 loom(b,m,11,-.485,6)
}
function sill(b,m,name){
 box(b,m.mat,0,0,-.054,1.027,2.01,.086)
 skin(b,m,0,0,.967,1.945,.011)
 for(const s of [-1,1]){
  const x=.477*s
  box(b,m.rim,x,0,.026,.033,1.927,.044)
  rail(b,m,x,.347,.055,.506,true)
  for(let j=0;j<11;j++)cyl(b,m.bezel,.052,.008,.009,.008,x,-.883+.174*j,6)
  for(let j=0;j<4;j++)fitting(b,m,s*(.223+.061*j),.856,.04,j%2?m.sand:m.bezel,.012)
 }
 tag(b,name,0,.859,.049,.313,.041)
 for(const s of [-1,1]){
  for(const y of [.662,.477,-.223,-.608]){
   const x=s*.447
   box(b,m.gasket,x,y,.059,.032,.058,.044)
   cyl(b,m.bezel,.087,.009,.014,.009,x,y,8)
  }
  box(b,m.silver,s*.222,.797,.039,.466,.033,.024)
  for(let q=0;q<9;q++)cyl(b,q%3?m.bezel:m.gasket,.054,.006,.017,.006,s*(.032+.045*q),.798,7)
 }
}
export function labRack(b,m,item,bay){
 const type=item?.type
 if(!['phases','time','flame','service'].includes(type))return false
 sill(b,m,item.label)
 if(type==='phases')exchanger(b,m)
 if(type==='time')clock(b,m,bay===2)
 if(type==='flame')burner(b,m)
 if(type==='service')repair(b,m)
 return true
}
export function overhead(g,m,bay,z){
 const item=['hot','cold','fluid'].map(t=>findEquipment(2,t)).find(r=>r.bay===bay)
 const b=group(g,0,1.078,z)
 b.rotation.x=pi/2;b.rotateZ(pi/2)
 if(!item){
  for(const s of [-1,1])skin(b,m,s*.268,0,.527,1.798,.004,m.ivory[0])
 }else{
  sill(b,m,item.label)
  const hot=item.type==='hot'
  if(hot){
   skin(b,m,0,-.394,.879,.778,.039,m.ink)
   for(let i=-1;i<2;i++){
    skin(b,m,.254*i,.281,.238,.839,.069,m.ivory[i+2])
    const x=i*.251
    rod(b,m.rim,[x,.016,.091],[x,.619,.091],.054,12)
    for(let k=0;k<6;k++)rod(b,k%2?m.bezel:m.sand,[x,.114*k,.097],[x,.114*k+.021,.097],.058,12)
   }
   loom(b,m,7,-.034,10)
   // A loose return bundle runs underneath the furnace assembly.
   for(let j=0;j<5;j++){
    const x=-.336+j*.113
    fitting(b,m,x,-.495,.06,j%3?m.rim:m.ink,.019)
    fitting(b,m,.372,-.624+j*.109,.054,m.gasket,.017)
    cable(b,[m.handle,m.line,m.rim,m.tape,m.gasket][j],
     [[x,-.495,.102],[x,-.538,.181],[x+.031,-.536+.025*j,.264],
      [.091+.044*j,-.604+j*.06,.27-.018*j],[.332,-.647+j*.109,.233],[.372,-.624+j*.109,.101]],.009,22)
   }
  }else{
   skin(b,m,0,.472,.878,.591,.048)
   skin(b,m,0,-.085,.878,.513,.048)
   tag(b,item.label,0,.503,.061,.284,.047)
   if(item.type==='fluid'){
    const swirl=metal(0xffffff,.04,.71,{map:canvasTex(256,256,(c,w,h)=>{
     c.fillStyle='#f6f4ed';c.fillRect(0,0,w,h);c.translate(128,128)
     c.strokeStyle='#285191';c.lineWidth=6;c.beginPath();c.arc(0,0,105,0,tau);c.stroke()
     for(let k=0;k<4;k++){
      c.lineWidth=11+k*2;c.beginPath();c.arc(13*k,0,38+9*k,.48,5.41);c.stroke()
     }
    })})
    plane(b,swirl,.114,-.075,.06,.224,.224)
   }
   for(const k of [-1,1])rail(b,m,k*.305,.344,.064,.121,true,m.bezel)
   loom(b,m,bay*3,-.431,7)
  }
 }
 for(const s of [-1,1]){
  rail(b,m,-.511,s*.456,.051,.631,true)
  box(b,m.bezel,-.518,s*.456,.027,.033,.79,.053)
 }
}
// Viewed looking towards +Z. Four blue footholds lie in a line alongside
// the cover in the first bay, not evenly distributed across every hatch.
export function mDeck(root,m,i,z){
 if(i<3){
  for(let k=0;k<4;k++)webLoop(root,m,.266,-1.073,z-.374+k*.251,.124,.087).rotation.y=pi/2
  if(i===0){
   const label=group(root,-.093,-1.079,z)
   label.rotation.x=-pi/2;label.rotateZ(pi/2)
   tag(label,'航天基础试验机柜',0,0,.004,.395,.038)
  }
 }else{
  for(const s of [-1,1]){
   const x=.249*s
   webLoop(root,m,x,-1.074,z+.286,.161,.088,i%2?m.cobalt:m.strap)
   if((i+s)%3===0)webLoop(root,m,x,-1.074,z-.183,.155,.082,m.cobalt)
  }
 }
 const b=group(root,0,-1.078,z-.527)
 b.rotation.x=-pi/2
 rail(b,m,0,0,0,1.581)
 for(const s of [-1,1]){
  const x=s*.641
  box(b,m.bezel,x,.066,.005,.355,.023,.012)
  for(let n=0;n<6;n++)cyl(b,m.ink,.013,.005,.004,.005,x+.049*(n-2.5),.066,7)
 }
}

// The three rectangular packages and the small bright recess are visible
// either side of the hatch. No contents or optical function are inferred.
export function mEntry(b,m){
 orangeCase(b,m,-.794,.27,.116,.438,.329,.176,-.052)
 orangeCase(b,m,.798,.016,.126,.392,.33,.216,-.148)
 orangeCase(b,m,.332,-.759,.137,.418,.302,.238,.041)
 box(b,m.safety,.827,.49,.074,.277,.374,.141,.069)
 for(const y of [.404,.561])box(b,m.tape,.827,y,.15,.272,.031,.013)
 for(const [x,y,n] of [[0,-.928,0],[-1.018,.334,1],[-.316,.938,2],[.599,.307,3]]){
  plane(b,m.digits[n],x,y,.044,.081,.079)
  if(n!==2)box(b,m.rust,x,y+.12,.022,.057,.084,.009)
 }
 for(const s of [-1,1])rail(b,m,1.042*s,-.012,.017,.511,true)
 rail(b,m,0,-.573,.011,.226)
 for(const [x,y] of [[-.794,.27],[.798,.016],[.332,-.759]]){
  for(const s of [-1,1]){
   box(b,m.tape,x+.124*s,y,.03,.024,.232,.101)
   box(b,m.rim,x+.124*s,y,.022,.036,.253,.043)
  }
 }
 const disk=group(b,-.796,-.158,.031)
 cyl(disk,m.bezel,0,.206,.031,.203)
 cyl(disk,m.pouch,.017,.176,.006)
 cyl(disk,m.light,.025,.126,.005)
 torus(disk,m.frame,.033,.127,.008)
 cyl(disk,m.ink,.03,.075,.01,.076,-.046,-.021,36)
 torus(disk,m.sand,.039,.076,.009,-.046,-.021,29)
 cyl(disk,m.shell,.039,.197,.081,.192,-.057,-.382)
 torus(disk,m.ivory[1],.082,.179,.009,-.057,-.382,36)
}
export function platformPanels(b,m,s,i){
 // The low-contrast paired doors are conspicuous from the operational end.
 skin(b,m,0,0,.998,1.923,-.011,m.ivory[1])
 const pair=i<5||s<0&&i===5
 for(let k=0;k<(pair?2:3);k++){
  const h=pair?.866:.568,y=.875-h*(k+.5)
  skin(b,m,0,y,.968,h-.012,.026,m.ivory[(k+i)%2])
  if(!k)plane(b,m.paper,-.271,y+h*.392,.036,.162,.034)
  if(!pair)for(const r of [-1,1])box(b,m.olive,r*.243,y,.044,.255,.031,.02)
 }
 if(i===5&&s<0)plane(b,m.flag,-.151,.714,.041,.196,.131)
 for(const k of [-1,1])rail(b,m,k*.478,.124,.041,.514,true)
 if(i===6&&s>0){
  box(b,m.ink,.2,.093,.052,.182,.271,.029,.009)
  box(b,m.gasket,.2,.113,.069,.139,.176,.023)
  for(let n=0;n<4;n++)box(b,n===1?m.green:m.black,.169+n*.022,.168,.082,.014,.027,.009)
  for(const k of [-1,1])for(let j=0;j<7;j++)box(b,m.ink,k*.293,.558+j*.012,.04,.117,.005,.005)
 }
 if(i===5&&s===1){
  const desktop=group(b,-.031,.407,.303)
  desktop.rotation.y=-.196
  terminal(desktop,m,2)
  rod(b,m.gasket,[.212,.363,.047],[-.015,.476,.302],.024)
  cable(b,m.gasket,[[.103,.476,.067],[.2,.186,.181],[.108,.106,.258],[-.083,.285,.33]],.009,22)
 }
}
// Inner door parked against the left wall when looking towards -Z.
// The equipment beyond is a shallow interpretation of the visible recess.
// The walker never enters that volume.
export function openFreight(b,m){
 const wall=new T.Shape()
 wall.moveTo(-1.59,-1.275);wall.lineTo(1.59,-1.275);wall.lineTo(1.59,1.275);wall.lineTo(-1.59,1.275);wall.closePath()
 wall.holes.push(outline(new T.Path(),1.351,1.412,.277))
 mesh(b,new T.ShapeGeometry(wall),m.ivory[0])
 const ring=(at,w,h,r,width,depth,material)=>{
  const shape=outline(new T.Shape(),w,h,r)
  shape.holes.push(outline(new T.Path(),w-width*2,h-width*2,r-width))
  mesh(b,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:7}),material,0,0,at)
 }
 ring(-.035,1.671,1.726,.391,.153,.116,m.bezel)
 ring(.081,1.543,1.611,.344,.032,.019,m.gasket)
 ring(.103,1.463,1.526,.326,.063,.027,m.frame)
 ring(-.479,1.411,1.479,.311,.039,.61,m.bezel)
 for(const s of [-1,1]){
  for(let i=0;i<7;i++){
   const a=.139*(i-3)
   for(const [x,y] of [[a,.816*s],[.786*s,a]]){
    cyl(b,m.ink,.089,.013,.024,.013,x,y,8)
    cyl(b,m.bezel,.105,.009,.012,.009,x,y,6)
   }
  }
  box(b,m.shell,s*.775,0,-.831,.214,1.52,.723)
  box(b,m.ivory[1],0,s*.731,-.844,1.442,.052,.792)
  rod(b,m.frame,[s*.443,-.609,-.161],[s*.443,-.609,-1.23],.036)
  box(b,m.bezel,.824*s,0,.091,.077,.225,.082,.017)
 }
 box(b,m.ivory[3],0,0,-1.211,1.625,1.52,.072)
 torus(b,m.rim,-1.115,.631,.023,0,0,60)
 torus(b,m.bezel,-1.102,.665,.018,0,0,60)
 for(let n=0;n<8;n++){
  const e=group(b,0,0,-1.164)
  e.rotation.z=tau*n/8
  box(e,m.frame,0,.418,0,.024,.427,.037)
  box(e,m.bezel,0,.617,.017,.113,.062,.029)
 }
 box(b,m.mat,-.136,0,-1.138,.198,.061,.031)
 box(b,m.bezel,-.031,0,-1.125,.154,.116,.032)
 box(b,m.light,0,.642,-.716,.431,.019,.115)
 for(let k=0;k<3;k++){
  const y=.258-k*.264
  box(b,m.gasket,-.607,y,-.656,.191,.236,.299)
  for(const r of [-1,1])cyl(b,m.bezel,-.482,.037,.055,.037,-.589,y+r*.047,10)
 }
 for(const k of [-1,1]){
  box(b,m.frame,-.754,k*.454,.201,.153,.116,.325,.013)
  box(b,m.bezel,.604*k,.024,-.115,.103,1.053,.162,.016)
  for(let j=-3;j<=3;j++)cyl(b,k<0?m.gasket:m.rim,-.023,.017,.047,.017,.602*k,.022+.133*j,10)
 }
 const door=group(b,-.906,0,.85)
 door.rotation.y=1.458
 innerDoor(door,m,false)
 const brushed=metal(0xacaeb0,.81,.267,{bumpMap:m.sleeve.bumpMap,bumpScale:.00011})
 const sheet=outline(new T.Shape(),1.357,1.417,.268)
 mesh(door,new T.ShapeGeometry(sheet),brushed,0,0,.202)
 const edge=outline(new T.Shape(),1.415,1.48,.278)
 edge.holes.push(outline(new T.Path(),1.383,1.448,.262))
 mesh(door,new T.ShapeGeometry(edge),m.gasket,0,0,.199)
 cyl(door,m.bezel,.231,.15,.065,.149,0,0,40)
 cyl(door,m.mat,.268,.108,.009,.106)
 torus(door,m.frame,.264,.117,.014,0,0,38)
 for(let k=0;k<12;k++)cyl(door,m.ink,.267,.007,.014,.007,.137*cos(k*pi/6),.137*sin(k*pi/6),7)
 for(const k of [-1,1]){
  box(door,m.rim,k*.673,0,.151,.038,.162,.071)
  for(const s of [-1,1]){
   box(b,m.bezel,s*.599,k*.572,.076,.12,.056,.055).rotation.z=-s*k*pi/4
   cyl(b,m.rim,.101,.016,.044,.016,s*.59,k*.58,10)
  }
  for(let j=-2;j<=2;j++){
   const x=j*.177
   box(b,m.frame,x,k*.734,.132,.098,.064,.069)
   cyl(b,m.bezel,.166,.016,.031,.016,x,k*.735,9)
  }
 }
 rail(b,m,.873,.286,.042,.312,true)
 box(b,m.pouch,-.914,-.748,.911,.231,.263,.802,.057)
 for(const s of [-1,1])box(b,m.tape,-.789,-.752,.911+.245*s,.022,.271,.054)
 box(b,m.rim,0,-.829,.218,.722,.079,.513,.018)
 for(let k=-1;k<2;k++){
  box(b,m.bezel,k*.251,-.719,.306,.056,.217,.34)
  box(b,m.rim,k*.251,-.652,.506,.115,.08,.124)
  box(b,m.ink,k*.251,-.617,.509,.095,.025,.041)
 }
 rail(b,m,0,-.801,.526,.592)
 const handle=group(b,.124,-.015,-1.124)
 for(const s of [-1,1])box(handle,m.rim,.211*s,0,.006,.167,.047,.04)
 box(handle,m.ink,-.225,.003,.027,.069,.031,.039)
}
