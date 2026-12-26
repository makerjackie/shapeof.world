import * as T from 'three'
import { bake, ball, box, group, mat, mesh, pipe, rod, shade } from '../kit'
import { port, type P, type Frame } from '../plan'
import { ash, brass, chalk, disc, ink, ivory, oak, plant, profile, random, shell, table, TAU, walnut, type Host, type Palette } from './forms'

function tub(parent:Host,p:Palette){
  const [x,,z]=port.tub
  const g=group(parent,[x,0,z],'tub')
  shade(g,[0,.002,0],1.36,2.08)
  shell(g,[0,0,0],[
    [.642,1.382,.126,.025],[.694,1.415,.135,.034],[.738,1.493,.173,.09],[.797,1.58,.218,.471],
    [.809,1.585,.222,.521],[.805,1.584,.222,.545],[.786,1.565,.211,.551],[.706,1.492,.184,.551],
    [.680,1.465,.176,.541],[.669,1.451,.175,.521],[.594,1.282,.137,.208],[.554,1.241,.119,.151],
    [.516,1.202,.109,.131],[.434,1.123,.092,.125],
  ],p.ceramic,8,true)
  disc(g,[.20,.131,-.47],.032,.012,ink,22)
  disc(g,[.2,.135,-.47],.037,.002,p.chrome,22)
  disc(g,[.2,.137,-.47],.027,.003,ink,22)
  for(let i=0;i<7;i++){
    const a=i*TAU/7
    disc(g,[.20+.016*Math.sin(a),.139,-.47+.016*Math.cos(a)],.003,.002,p.chrome,6)
  }
  const faucet=group(g,[.612,.743,0])
  for(const dz of [-.082,.082]) {
    rod(faucet,[0,0,dz],[-.097,0,dz],.021,p.chrome)
    rod(faucet,[.01,0,dz],[.031,0,dz],.047,p.chrome)
  }
  rod(faucet,[-.103,0,-.147],[-.103,0,.147],.037,p.chrome)
  rod(faucet,[-.103,0,.09],[-.103,0,.149],.039,brass)
  pipe(faucet,[[-.104,0,0],[-.61,0,0],[-.61,-.068,0]],.017,p.chrome,undefined,.047,14)
  disc(faucet,[-.61,-.073,0],.022,.021,p.chrome)
  disc(faucet,[-.61,-.083,0],.017,.003,ink)
}

function shower(parent:Host,p:Palette){
  const g=group(parent,port.shower,'shower')
  rod(g,[.121,-1.17,0],[.121,.162,0],.011,p.chrome)
  for(const v of [-1.14,.143])rod(g,[.14,v,0],[.103,v,0],.021,p.chrome)
  pipe(g,[[.12,.09,0],[.12,.142,0],[-.11,.142,0],[-.11,.013,0]],.012,p.chrome,undefined,.032)
  disc(g,[-.11,.004,0],.123,.029,p.chrome,24)
  disc(g,[-.11,-.014,0],.112,.009,ink,24)
  for(let i=0;i<15;i++){
    const r=i%2===0?.081:.047
    disc(g,[-.11+r*Math.sin(i*2.399),-.019,r*Math.cos(i*2.399)],.005,.007,p.chrome,6)
  }
  rod(g,[.025,-1.01,-.162],[.025,-1.01,.162],.033,p.chrome)
  for(const d of [-.104,.104])rod(g,[.025,-1.01,d],[.13,-1.01,d],.019,p.chrome)
  pipe(g,[[.016,-1.025,-.031],[-.063,-1.343,-.02],[-.11,-1.432,.012],[-.169,-1.278,.211],[-.052,-.586,.216]],.008,p.chrome,undefined,.11)
  rod(g,[-.052,-.587,.216],[-.059,-.378,.216],.015,p.chrome)
  rod(g,[-.021,-.38,.216],[-.078,-.402,.216],.042,p.chrome)
  rod(g,[.126,-.493,.217],[-.058,-.493,.217],.019,p.chrome)
  // Shower partition with an open entry on the west.
  box(g,[-.416,-1.046,-.633],[1.095,1.961,.011],p.glazed,.003)
  for(const dx of [-.956,.126])box(g,[dx,-1.051,-.633],[.022,1.964,.023],ink,.003)
  box(g,[-.414,-.069,-.633],[1.109,.025,.032],ink,.004)
  const drain=group(parent,[5.43,-.012,-1.91],'drain')
  box(drain,[0,-.004,0],[.122,.014,.122],p.chrome,.004)
  box(drain,[0,.003,0],[.105,.002,.105],ink)
  for(let i=-5;i<=5;i++)box(drain,[i*.009,.0045,0],[.0038,.003,.101],p.chrome,.0007)
  disc(drain,[0,.007,0],.018,.002,p.chrome)
}

function toilet(parent:Host,p:Palette) {
  const g=group(parent,[4.14,0,-4.32],'toilet')
  shade(g,[0,.003,.341],.923,1.218)
  shell(g,[0,0,.366],[
    [.276,.442,.113,.012],[.288,.447,.119,.046],[.306,.472,.128,.21],[.396,.587,.164,.31],
    [.397,.604,.172,.373],[.39,.595,.168,.391],[.337,.484,.153,.393],[.303,.438,.145,.353],[.15,.248,.062,.223],
  ],p.ceramic,6,true)
  shell(g,[0,0,.394],[
    [.38,.542,.169,.40],[.39,.564,.18,.412],[.38,.549,.18,.433],[.28,.403,.136,.433],[.278,.391,.131,.403],[.38,.542,.169,.40],
  ],chalk,6)
  box(g,[0,.507,.055],[.398,.588,.173],p.ceramic,.059)
  table(g,[0,.802,.056],.406,.049,.189,p.ceramic,.046)
  disc(g,[0,.831,.056],.036,.008,p.chrome)
  const roll=group(g,[.324,.656,-.023])
  rod(roll,[-.086,.0,.067],[.087,.0,.067],.051,ivory)
  box(roll,[0,-.014,.108],[.138,.066,.014],ivory)
  pipe(roll,[[-.097,.0,-.026],[-.097,.0,.067],[.098,.0,.067]],.006,p.chrome)
}
function basin(parent:Host,p:Palette) {
  const g=group(parent,[2.683,0,-2.214],'basin')
  shade(g,[.312,.003,0],1.038,1.526)
  box(g,[.281,.42,0],[.539,.649,1.079],oak,.018)
  for(const d of [-1,1]){
    box(g,[.556,.433,d*.267],[.029,.601,.521],ash,.008)
    box(g,[.573,.616,d*.267],[.013,.01,.206],brass,.004)
  }
  box(g,[.288,.774,0],[.598,.055,1.112],chalk,.013)
  shell(g,[.322,.799,0],[
    [.323,.58,.098,0],[.412,.623,.123,.041],[.435,.649,.143,.151],[.424,.647,.138,.163],
    [.401,.621,.132,.163],[.383,.594,.123,.144],[.354,.563,.121,.068],[.271,.486,.097,.024],
  ],p.ceramic,5,true)
  disc(g,[.268,.827,0],.025,.014,p.chrome)
  pipe(g,[[.058,.784,0],[.058,1.109,0],[.244,1.109,0],[.244,1.047,0]],.015,p.chrome,undefined,.044)
  rod(g,[.063,.944,0],[.061,.966,.072],.009,p.chrome)
  for(const d of [-1,1]) {
    const bottle=group(g,[.149,.803,d*.447])
    disc(bottle,[0,.055,0],.047,.112,d<0?green:ivory)
    disc(bottle,[0,.122,0],.018,.026,p.bronze)
  }
  // Wall cradle, removable intake filter and a short strain-relieved lead.
  // The nozzle faces away from the mixer on the same service partition.
  const dryer=group(parent,port.dryer,'dryer')
  box(dryer,[-.034,-.062,0],[.044,.165,.106],p.ceramic,.018)
  box(dryer,[-.011,-.068,0],[.009,.113,.072],ivory,.006)
  rod(dryer,[-.011,-.09,-.009],[.073,-.09,-.009],.021,p.chrome)
  rod(dryer,[.09,-.089,-.009],[.09,-.066,-.009],.035,brass,undefined,22)
  rod(dryer,[.09,0,-.073],[.09,0,.057],.044,'#284a4d',undefined,24)
  rod(dryer,[.09,0,-.112],[.09,0,-.068],.033,ink,undefined,22)
  rod(dryer,[.09,0,-.111],[.09,0,-.119],.027,brass,undefined,22)
  rod(dryer,[.09,0,-.119],[.09,0,-.122],.024,ink,undefined,22)
  rod(dryer,[.09,0,.052],[.09,0,.077],.045,brass,undefined,24)
  rod(dryer,[.09,0,.077],[.09,0,.079],.04,ink,undefined,24)
  for(let i=-4;i<=4;i++){
    const b=i*.0075,r=Math.sqrt(.036**2-b*b)
    rod(dryer,[.09-r,b,.08],[.09+r,b,.08],.0014,p.chrome,undefined,6)
  }
  rod(dryer,[.09,0,-.009],[.09,-.144,-.009],.021,'#284a4d',undefined,16)
  rod(dryer,[.09,-.141,-.009],[.09,-.158,-.009],.014,ink)
  box(dryer,[.112,-.057,-.009],[.005,.018,.011],brass,.002)
  box(dryer,[.112,-.117,-.009],[.004,.008,.006],p.pilot.hair,.002)
  pipe(dryer,[[.09,-.15,-.009],[.09,-.208,-.009],[.055,-.236,.002],
    [.007,-.215,.008],[.007,-.119,.005],[-.023,-.119,.005]],.0043,ink,undefined,.027)
  // Mirror is fixed to the low service partition and ends at the model's cut line.
  box(g,[.002,1.214,0],[.029,.314,.982],oak,.006)
  box(g,[.021,1.214,0],[.016,.293,.966],p.mirror,.006)
  box(g,[.031,1.351,0],[.026,.018,.962],p.lamp,.004,'lamp')
}
const green='#42665d'

function heater(parent:Host,p:Palette){
  const g=group(parent,port.heater,'heater')
  rod(g,[-.323,0,.034],[.323,0,.034],.201,p.ceramic,undefined,28)
  for(const d of [-1,1]){
    ball(g,[d*.328,0,.034],[.149,.401,.4],p.ceramic)
    rod(g,[d*.234,-.146,.03],[d*.234,-.229,.03],.015,p.chrome)
    pipe(g,[[d*.236,-.214,.03],[d*.236,-.274,.03],[d*.236,-.274,-.168]],.009,p.chrome)
    rod(g,[d*.236,-.236,.03],[d*.236,-.26,.03],.016,d>0?'#a74936':'#39678e')
    rod(g,[d*.280,.038,-.105],[d*.280,.038,-.182],.027,ink)
  }
  box(g,[.043,-.036,.234],[.202,.075,.015],ink,.006)
  box(g,[.036,-.033,.243],[.061,.024,.005],p.pilot.heater)
}

/** Thin streams run from the modelled outlets and continue to the drain or bath. */
function streams(parent:Host,p:Palette){
  const wet=group(parent)
  const mix=mat('#82cde1',.19,.07,{transparent:true,opacity:.69,depthWrite:false})
  const basin=rod(wet,[0,-1,0],[0,0,0],.01,mix,'basin')
  const tap=rod(wet,[0,-1,0],[0,0,0],.01,mix,'sink')
  const bath=rod(wet,[0,-1,0],[0,0,0],.013,mix,'tub')
  const shower=group(wet,[5.65,2.016,-1.87],'shower')
  const rnd=random(293)
  for(let i=0;i<15;i++){
    const a=i*2.399,r=i%2===0?.081:.047,x=Math.sin(a)*r,z=Math.cos(a)*r
    for(let j=0;j<5;j++) {
      const y=-.002-j*.383-rnd()*.061
      rod(shower,[x*(1-y),y,z*(1-y)],[x*(1-y+.26),y-.275-rnd()*.079,z*(1-y+.26)],.0029,mix,undefined,5)
    }
  }
  bake(shower)
  const tubwater=group(wet,[5.26,0,-3.34],'tub')
  // Surface level derives from the same litre counter as the structural load.
  const surface=table(tubwater,[0,0,0],.611,.008,1.335,p.water,.148)
  surface.castShadow=false
  const plug=group(wet,[5.46,.144,-3.81],'plug')
  disc(plug,[0,.002,0],.029,.006,p.chrome)
  disc(plug,[0,-.003,0],.027,.004,ink)
  bake(plug)
  const bowl=group(wet,[4.14,.228,-3.948],'toilet')
  table(bowl,[0,0,0],.145,.019,.23,p.water,.069)
  const eddies=group(bowl,[0,.014,0],'toilet')
  for(let i=0;i<3;i++){
    const r=.027+i*.012
    const arc=mesh(eddies,new T.TorusGeometry(r,.003,5,16,Math.PI*1.38),mix)
    arc.rotation.x=-Math.PI/2;arc.rotation.z=TAU*i/3
  }
  bake(eddies)
  const spray=group(wet,[5.62,-.005,-1.89])
  for(let i=0;i<70;i++){
    const t=rnd()*TAU,r=.054+rnd()*.192
    ball(spray,[r*Math.cos(t),rnd()*.056,r*Math.sin(t)],[.011,.017,.013],mix,'drain',6)
  }
  bake(spray)
  const swirls=group(tubwater,[.167,.005,-.425],'plug')
  for(let i=0;i<3;i++){
    const m=mesh(swirls,new T.TorusGeometry(.021+i*.014,.0019,4,18,Math.PI*1.6),mix)
    m.rotation.x=-Math.PI/2; m.rotation.z=i*2.615
  }
  bake(swirls)
  function stream(drop:T.Mesh, at:P, length:number, q:number, pulse:number){
    drop.visible=q>.001&&length>.003
    const size=Math.min(1.33,Math.sqrt(Math.max(0,q)/8))*(1+.025*pulse)
    drop.scale.set(.012*size,length,.012*size)
    drop.position.set(at[0],at[1]-length/2,at[2])
  }
  return (v:Frame)=>{
    const jet=Math.min(1,v.flushL/.6)
    const rush=jet*(.62+.29*Math.sin(v.time*8)+.08*Math.cos(v.time*26))
    bowl.position.y=.228+.081*rush
    bowl.scale.set(1+.61*rush,1,1+.42*rush)
    eddies.visible=jet>0
    if(jet)eddies.rotation.y=-v.time*9.24
    const fill=Math.max(0,Math.min(1,v.bathL/180))
    const level=.135+.271*(fill*1.078-.078*fill*fill)
    tubwater.position.y=level
    tubwater.visible=fill>.001
    surface.scale.set(.77+Math.sqrt(fill)*.252,1,.825+Math.sqrt(fill)*.198)
    const drain=v.drainLps>.001&&fill>.001
    plug.position.y=drain?.171:.144
    swirls.visible=drain
    swirls.rotation.y=v.time*5.07
    stream(basin,[2.927,1.047,-2.214],.22,v.flows.basin,Math.sin(v.time*25))
    stream(tap,[-5.44,1.122,-2.57],.374,v.flows.sink,Math.sin(v.time*23))
    stream(bath,[5.26,.662,-3.34],.662-level,v.flows.tub,Math.sin(v.time*19))
    shower.visible=spray.visible=v.flows.shower>.001
    const pressure=Math.max(.32,Math.min(1.15,Math.sqrt(v.flows.shower/7)))
    shower.scale.set(pressure,1+.003*Math.sin(v.time*29),pressure)
    spray.rotation.y=v.time*.87
    spray.scale.set(pressure,pressure*(.83+.28*Math.sin(v.time*33)),pressure)
  }
}

function laundry(parent:Host,p:Palette,dynamic:Host){
  const g=group(parent,[1.94,0,5.25],'washer')
  shade(g,[0,.002,0],1.08,1.046)
  box(g,[.012,.461,0],[.629,.901,.641],p.ceramic,.031)
  box(g,[.013,.923,0],[.67,.043,.677],ash,.011)
  box(g,[-.307,.763,-.009],[.021,.126,.566],chalk,.006)
  box(g,[-.329,.765,.153],[.021,.087,.183],ink,.007)
  box(g,[-.342,.766,.152],[.006,.016,.073],p.pilot.washer)
  rod(g,[-.317,.764,-.035],[-.363,.764,-.035],.048,p.chrome,undefined,18)
  for(const [left,right,r,c] of [[-.301,-.353,.233,ink],[-.35,-.374,.205,p.chrome],[-.362,-.39,.179,'#21414b']] as const)
    rod(g,[left,.416,0],[right,.416,0],r,c,undefined,27)
  const drum=group(dynamic,[1.545,.416,5.25],'washer')
  for(let i=0;i<3;i++){
    const a=TAU*i/3
    ball(drum,[0,Math.cos(a)*.087,Math.sin(a)*.087],[.029,.105,.131],i===0?'#b6bea8':'#748c91').rotation.x=a
  }
  ball(drum,[-.013,0,0],[.041,.35,.35],p.glazed)
  bake(drum)
  for(const sign of [-1,1]){
    box(g,[sign*.27,.021,.284],[.055,.042,.061],ink,.006)
    box(g,[sign*.27,.021,-.284],[.055,.042,.061],ink,.006)
  }
  for(let i=0;i<3;i++)box(g,[-.058,.984+i*.071,-.067],[.324,.069,.357],[ivory,'#9aa899',chalk][i],.03)
  const planter=group(parent,[-1.394,0,5.255],'balcony')
  box(planter,[0,.184,0],[.432,.365,.774],ivory,.026)
  box(planter,[0,.369,0],[.398,.023,.738],walnut,.009)
  for(let i=-1;i<=1;i++)plant(planter,[0,.216,.202*i],.755+i*.104,307+i,walnut,i===0?'stem':'palm')
  const elm=group(parent,[-.601,0,5.116],'balcony')
  disc(elm,[0,.371,0],.218,.049,ash)
  for(let i=0;i<3;i++){
    const a=i*TAU/3
    rod(elm,[Math.cos(a)*.182,0,Math.sin(a)*.182],[Math.cos(a)*.114,.366,Math.sin(a)*.114],.019,walnut)
  }
  plant(elm,[0,.396,0],.489,44,'#a75938','herb')
  return (v:Frame)=>{if(v.powered.washer)drum.rotation.x=v.time*3.4}
}

export function wetRooms(parent:Host,p:Palette,joined?:T.Group,north?:T.Group){
  const amenities=group(joined??parent,undefined,'bath')
  tub(amenities,p); shower(amenities,p); heater(north??amenities,p)
  basin(amenities,p); toilet(amenities,p)
  const washer=laundry(amenities,p,parent)
  if(!joined)bake(amenities)
  const flow=streams(parent,p)
  return (v:Frame)=>{washer(v);flow(v)}
}
