// Hardware facade studies. Sources and conflicts are in rack-guide.js.
// Dimensions, hardware counts, connectors and cable paths are illustrative.
// Material patches and fasteners are made here; reference images are never
// projected onto the meshes or included as texture maps.
import {box,group,plane,rod,cable,cyl,torus,ball,pi,tau,cos,sin,random,metal,canvasTex} from './kit.js'

const signs=[-1,1]
function style(m){
 if(m.hose)return
 m.hose=metal(0xd9d8cc,.22,.72,{map:canvasTex(96,48,(g,w,h)=>{
  g.fillStyle='#f4f4f2';g.fillRect(0,0,w,h)
  g.strokeStyle='#c5c8c9';g.lineWidth=1.25
  for(let i=-8;i<19;i++)for(let s of signs){g.beginPath();g.moveTo(i*7,0);g.lineTo(i*7+h*s,h);g.stroke()}
 },true)})
 m.coax=metal(0x929aa4,.55,.48,{map:m.hose.map})
 m.slug=metal(0x3f4549,.46,.52)
 m.champagne=metal(0xd2b681,.68,.34)
 m.shield=metal(0xf4f2ec,.24,.54)
 m.darkGlass=metal(0x344342,.52,.24)
 m.amberTape=metal(0xce9329,.45,.43)
 m.caution=metal(0xffffff,.14,.62,{map:canvasTex(128,40,(g,w,h)=>{
  g.fillStyle='#f2c531';g.fillRect(0,0,w,h);g.fillStyle='#222832'
  for(let i=0;i<7;i++){g.beginPath();g.moveTo(i*27,0);g.lineTo(i*27+12,0);g.lineTo(i*27-10,h);g.lineTo(i*27-22,h);g.fill()}
 })})
}
function pad(g,m,x,y,z,w,h,color=m.shield){
 box(g,m.mat,x,y,z-.039,w+.004,h+.005,.051)
 box(g,color,x,y,z-.019,w,h,.038,.006)
 for(let a of signs)for(let b of signs){
  cyl(g,m.rim,z+.001,.006,.004,.006,x+a*(w*.5-.014),y+b*(h*.5-.014),7)
 }
}
function pull(g,m,x,y,z,len,vertical=false){
 const a=group(g,x,y,z)
 if(vertical)a.rotation.z=pi/2
 box(a,m.silver,0,0,.036,len,.015,.016,.004)
 for(let i of signs){
  const dx=(len/2-.006)*i
  cyl(a,m.rim,.018,.009,.036,.01,dx,0,7)
  cyl(a,m.ink,.003,.014,.007,.014,dx,0,8)
 }
}
function socket(g,m,x,y,z,r=.017,shade=m.slug){
 cyl(g,m.rim,z+.005,r*1.29,.014,r*1.25,x,y,7)
 cyl(g,shade,z+.022,r*.92,.027,r,x,y,12)
 cyl(g,m.strap,z+.036,r*.571,.006,r*.61,x,y,10)
}
function harness(g,m,points,r=.007,tone=m.hose){
 const from=points[0],to=points.at(-1)
 for(const [x,y,z] of [from,to]){
  socket(g,m,x,y,z,r*1.97)
  cyl(g,m.silver,z+.04,r*1.26,.025,r*1.44,x,y,8)
 }
 cable(g,tone,points.map(([x,y,z],i)=>[x,y,z+(i===0||i===points.length-1?.046:0)]),r,17)
}
function tray(g,m,x,y,z,w,h){
 pad(g,m,x,y,z,w,h,m.ivory[0])
 plane(g,m.paper,x+w*.24,y+h*.266,z+.001,.084,.031)
 for(let sign of signs)pull(g,m,x+(w*.5-.064)*sign,y,z,.108,true)
}
function cloth(g,m){
 for(let s of signs)for(let i=0;i<4;i++){
  const y=.727-i*.404
  box(g,m.silver,.433*s,y,.057,.024,.093,.019)
  for(let dy of [-.028,.028])cyl(g,m.mat,.071,.006,.009,.006,.434*s,y+dy,8)
 }
 for(let j=0;j<11;j++){
  cyl(g,j%3?m.champagne:m.silver,.072,.013,.013,.015,-.386+j*.076,.798,8)
  box(g,m.rim,-.39+j*.074,-.628,.045,.048,.019,.009)
 }
}
function panel(g,m){
 tray(g,m,-.226,-.727,.122,.396,.203)
 pad(g,m,.204,-.728,.122,.44,.203)
 box(g,m.rim,-.084,-.719,.129,.084,.085,.012)
 for(let j=0;j<4;j++)box(g,[m.green,m.rust,m.ink,m.silver][j],-.107+.015*j,-.72,.14,.01,.025,.012)
 for(let i=0;i<5;i++)socket(g,m,.095+.057*i,-.714+.037*(i%2),.118,.018,i===2?m.rust:m.slug)
 for(let s of signs)harness(g,m,[[s*.39,-.797,.119],[s*.381,-.864,.19],[s*.191,-.942,.251],[.016+s*.066,-.873,.219],[.206+.092*s,-.769,.122]],.008,m.coax)
}
function cultivation(g,m,life,tag){
 const z=.129
 tray(g,m,0,.338,z,.848,.775)
 if(life){
  for(let s of signs){
   const x=s*.116
   pad(g,m,x,.288,z+.041,.226,.527)
   box(g,m.champagne,x,.285,z+.044,.151,.193,.012,.006)
   box(g,m.darkGlass,x,.285,z+.052,.115,.163,.011)
   box(g,m.rim,x-.045,.302,z+.059,.007,.104,.003).rotation.z=-.071
   for(let t of signs)pull(g,m,x+t*.094,.284,z+.054,.172,true)
  }
  tag(g,'通用生物培养模块',-.079,.609,.143,.246,.03)
  for(let s of signs)for(let y of [.127,.419,.577])socket(g,m,.366*s,y,z)
  harness(g,m,[[-.314,.548,.137],[-.277,.715,.224],[.127,.803,.26],[.357,.49,.24],[.409,.108,.205],[.291,-.119,.136]],.006,m.coax)
 }else{
  tag(g,'细胞组织实验模块',-.175,.656,.14,.227,.028)
  for(let i=0;i<4;i++){
   const x=-.315+.21*i
   pad(g,m,x,.164,z+.041,.197,.35)
   for(let dy of [.081,.174,.267])socket(g,m,x+.029,dy,z+.042,.019)
   for(let s of signs)box(g,m.handle,x+s*.071,.172,z+.06,.015,.251,.017)
   harness(g,m,[[x+.021,.501,z],[x+.052,.387,.214],[x-.05,.34,.247],[x,.269,z+.047]],.007)
  }
  harness(g,m,[[-.395,.156,z],[-.327,.489,.259],[-.201,.672,.256],[.029,.453,.28],[.13,-.124,z]],.007,m.coax)
  harness(g,m,[[.391,.432,z],[.412,.68,.187],[.059,.759,.265],[-.208,.632,.24],[-.156,.273,z+.048]],.006)
 }
 for(let j of signs)for(let i of [0,1]){
  const x=.216*j,y=-.185-i*.278
  tray(g,m,x,y,.132,.416,.262)
  if(i===1&&j===1&&!life)continue
  socket(g,m,x-.094,y+.08,.136)
  socket(g,m,x+.125,y-.071,.136)
 }
 for(let s of signs){
  const x=.235*s
  harness(g,m,[[x+.121,-.084,.136],[x+.114,-.269,.22],[x-.127,-.304,.222],[x-.113,-.364,.136]],.006)
  harness(g,m,[[x-.083,-.249,.136],[x-.128,-.456,.239],[x+.026,-.566,.192],[x+.114,-.49,.136]],.006,m.coax)
 }
}
function materials(g,m,tag){
 tray(g,m,0,.359,.125,.845,.72)
 cyl(g,m.ivory[1],.13,.273,.015,.272,0,.352,44)
 torus(g,m.line,.141,.268,.004,0,.352,38)
 tag(g,'无容器实验平台',0,.352,.141,.207,.028)
 tray(g,m,-.224,-.29,.114,.396,.554)
 tray(g,m,.212,-.381,.114,.423,.375)
 pad(g,m,.218,-.099,.132,.412,.163,m.silver)
 for(let s of signs)for(let k=0;k<6;k++)socket(g,m,.373*s,.562-k*.09,.125,.017,k%2?m.champagne:m.rim)
 for(let j=0;j<4;j++){
  const x=.093+.075*j
  const line=[m.hose,m.coax,m.blue,m.amberTape][j]
  harness(g,m,[[x,-.07,.132],[x-.029,.041,.221],[.294,.132+.045*j,.207],[.372,.118+.086*j,.125]],.007,line)
 }
 harness(g,m,[[-.373,.384,.129],[-.161,.227,.22],[-.15,.118,.215],[-.329,.01,.214],[-.386,-.244,.117]],.006,m.coax)
 harness(g,m,[[-.174,.807,.067],[-.036,.761,.138],[.264,.718,.208],[.303,.323,.229],[.373,.314,.128]],.007,m.amberTape)
}
function coldOrFlow(g,m,cold,tag){
 const h=cold?.361:.519
 pad(g,m,0,.552,.099,.85,.387)
 pad(g,m,0,.355-h*.5,.1,.85,h)
 tag(g,cold?'超冷原子物理实验柜':'流体物理实验柜',-.224,.675,.112,.254,.032)
 for(const s of signs){
  const a=group(g,s*.388,.807,.085)
  box(a,m.slug,0,-.037,.017,.051,.025,.031)
  if(!cold)cable(g,m.coax,[[s*.385,.745,.102],[s*.342,.877,.199],[s*.201,.921,.24],[s*.081,.877,.191],[s*.041,.786,.085]],.011,15)
 }
 if(cold)pull(g,m,0,.069,.103,.194)
 else for(let s of signs)pull(g,m,s*.23,.019,.105,.177)
 const y=cold?-.297:-.373,depth=cold?.53:.345
 for(let s of signs){
  tray(g,m,.216*s,y,.079,.42,depth)
  for(let i=0;i<4;i++){
   const x=s*.212+(i%2-.5)*.202
   socket(g,m,x,y+(i>1?.081:-.077),.084,.021,i===2?m.amberTape:m.rim)
  }
 }
 const rand=random(cold?32:119)
 for(let k=0;k<(cold?10:5);k++){
  const a=(rand()-.5)*.74,b=(rand()-.5)*.71
  const high=y+depth*(.18+rand()*.28),low=y-depth*(.14+rand()*.29)
  harness(g,m,[[a,high,.098],[a-.031*rand(),y+.07,.152+rand()*.065],[b*.5,y-.007,.212+rand()*.049],[b,low-.019,.192],[b,low,.09]],k%2?.009:.006,k%3?m.hose:m.coax)
 }
}
function burner(g,m){
 // Visible round chamber and the upper pair of transverse cylinders.
 const body=group(g,0,-.077,.108)
 box(g,m.mat,0,.086,.057,.855,1.269,.104)
 cyl(body,m.slug,.045,.315,.098,.311,0,0,48)
 cyl(body,m.champagne,.082,.241,.084,.237,0,0,48)
 ball(body,m.champagne,0,0,.111,.213,1,.384,28)
 torus(body,m.silver,.132,.276,.014)
 for(let i=0;i<12;i++){
  const b=group(body);b.rotation.z=i*tau/12
  box(b,m.slug,0,.26,.149,.066,.055,.034)
  for(let sign of signs)cyl(b,m.silver,.166,.006,.006,.006,sign*.018,.267,7)
 }
 box(body,m.slug,.114,0,.211,.276,.059,.021)
 cyl(body,m.black,.197,.05,.066,.048,0,0,24)
 cyl(body,m.champagne,.232,.024,.007,.024,0,0,24)
 for(let s of signs){
  const b=group(g,.239*s,.581,.192);b.rotation.y=pi/2
  cyl(b,m.slug,0,.064,.284,.066,0,0,22)
  for(let j of signs){
   cyl(b,m.champagne,.091*j,.065,.039,.065,0,0,22)
   cyl(b,m.silver,.154*j,.032,.045,.031,0,0,12)
  }
  const at=.341*s
  for(let i=0;i<5;i++)socket(g,m,at,.361-i*.16,.138,.026,i===3?m.rust:m.silver)
  harness(g,m,[[at,.214,.145],[.342*s,.351,.272],[.111*s,.353,.28],[.036*s,.412,.152]],.007,m.coax)
  harness(g,m,[[at,.019,.133],[.397*s,-.088,.24],[.241*s,-.361,.268],[.079*s,-.436,.153]],.007,m.hose)
 }
 plane(g,m.caution,.229,.571,.259,.097,.064)
}
export function fascia(parent,m,type,tag){
 style(m)
 const front=group(parent)
 box(front,m.ink,0,-.069,-.384,.856,1.655,.698)
 cloth(front,m);panel(front,m)
 if(type==='bio'||type==='plant')cultivation(front,m,type==='plant',tag)
 if(type==='levitate')materials(front,m,tag)
 if(type==='fluid'||type==='cold')coldOrFlow(front,m,type==='cold',tag)
 if(type==='flame')burner(front,m)
 return front
}

// Reference: Shenyang Institute of Automation, CAS, July 2022.
// Four ports. Two on the front window, one on each side.
function glovePort(g,m,x,y,z,front){
 const b=group(g,x,y,z)
 if(!front)b.rotation.y=Math.sign(x)*pi/2
 const r=front?.103:.099
 cyl(b,m.rim,.002,r+.016,.022,r+.016,0,0,32)
 torus(b,m.champagne,.019,r,.011,0,0,38)
 cyl(b,m.darkGlass,.018,r-.012,.022,r-.012,0,0,32)
 torus(b,m.strap,.034,r-.023,.008)
 cyl(b,m.mat,.027,r-.031,.012,r-.028,0,0,28)
 for(let i=0;i<9;i++){
  const a=i*tau/9
  cyl(b,m.rim,.027,.006,.01,.006,.11*cos(a),.11*sin(a),8)
 }
}
export function glovebox(g,l,m,tag){
 style(m)
 const body=group(g,0,.34,.018)
 box(body,m.ink,0,0,-.211,.867,.729,.389)
 for(let y of [-.341,.328]){
  box(body,m.champagne,0,y,.105,.866,.037,.328)
  box(body,m.champagne,0,y,.257,.442,.037,.141)
 }
 for(let s of signs){
  box(body,m.champagne,s*.426,0,.122,.026,.661,.283)
  box(body,m.slug,s*.405,0,.124,.013,.576,.213)
  glovePort(body,m,s*.444,-.037,.129,false)
  for(let j of signs)box(body,m.silver,s*.433,j*.226,.13,.029,.072,.251)
  // Front glazing is angled just enough to follow the photographed outline.
  const a=group(body,s*.289,-.019,.253)
  a.rotation.y=.371*s
  box(a,m.champagne,0,0,0,.278,.601,.035,.014)
  box(a,m.shield,0,0,.021,.243,.568,.018,.011)
  glovePort(a,m,0,.012,.036,true)
  for(let j of signs){
   for(let v of signs){
    box(a,m.amberTape,v*.086,j*.128,.04,.024,.097,.006).rotation.z=-v*j*.566
    box(a,m.ink,v*.067,j*.295,.041,.042,.021,.026)
   }
  }
 }
 box(body,m.champagne,0,-.019,.197,.374,.569,.224,.024)
 box(body,m.frame,0,-.024,.306,.28,.545,.041,.017)
 tag(body,'科学手套箱',0,-.105,.331,.141,.028)
 for(let s of signs){
  box(body,m.ink,.099*s,-.296,.325,.049,.025,.034)
  for(let j=0;j<3;j++)cyl(body,m.silver,.332,.008,.01,.008,s*.124,.184+j*.033,8)
 }
 // The flanking side ports are clearer when the upper module is extended.
 box(g,m.rim,0,.697,.217,.866,.079,.071)
 for(let i=0;i<2;i++){
  box(g,m.mat,-.311+.401*i,.697,.255,.09,.04,.014)
  for(let j=0;j<3;j++)box(g,m.green,-.333+j*.023+.401*i,.701,.264,.012,.011,.006)
  for(let j=0;j<4;j++)socket(g,m,-.229+i*.407+j*.061,.702,.254,.011,m.silver)
 }
 tray(l,m,-.204,-.188,.143,.444,.284)
 pad(l,m,-.204,-.438,.136,.444,.196)
 for(let j=0;j<2;j++){
  pad(l,m,.224,-.165-.249*j,.142,.392,.24)
  pull(l,m,.148,-.166-.249*j,.143,.126)
 }
 plane(l,m.caution,-.192,-.197,.145,.081,.026)
 plane(l,m.paper,-.16,-.266,.145,.094,.029)
 for(let i=0;i<2;i++){
  const t=-.09+i*.073
  harness(l,m,[[t,-.454,.137],[t,-.517,.206],[t+.049,-.563,.225],[t+.109,-.507,.205],[t+.128,-.468,.14]],.007,m.coax)
 }
}
