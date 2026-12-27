import * as T from 'three'
import { build, group, PI, seeded, sign, type Workshop } from './workshop'
import { smooth } from './model'
import { amber, blue, chevrons, chute, enamel, ink, iron, ivory, ladder, loads, shadows, Sheet, silver, yellow, zinc } from './east-tools'

function chassis(c:Workshop,small:boolean) {
  const rear = small ? -2.07 : -6.067, r = small ? .377 : .523
  const front = small ? 2.183 : 1.82
  const side = small ? .88 : 1.184
  const deck = r*2+.074
  const colour = small ? 0xf6c049 : 0x40888e
  const mid=(rear+front)/2
  c.box(mid,deck-.127,0,front-rear,.254,side*1.482,0x233749)
  c.box(mid,deck+.044,0,front-rear,.129,side*1.866,iron)
  const axles = small ? [-1.171,1.312] : [-4.852,-3.602,.772]
  for(const x of axles){
    c.rod([x,r,-side],[x,r,side],.112,0x455666,'steel')
    for(const s of [-1,1]) {
      c.rod([x,r,s*(side-.293)],[x,r,s*(side+.027)],r,0x19242e,'black',21)
      c.rod([x,r,s*(side+.026)],[x,r,s*(side+.055)],r*.633,zinc,'steel',16)
      c.rod([x,r,s*(side+.057)],[x,r,s*(side+.086)],r*.375,0x374752,'steel',12)
      for(let i=0;i<6;i++){
        const a=i*PI/3, px = x+Math.sin(a)*r*.232, py=r+Math.cos(a)*r*.232
        c.rod([px,py,s*(side+.081)],[px,py,s*(side+.105)],r*.043,silver,'steel',6)
      }
      c.box(x,r*2.06,s*(side-.094),r*2.3,.079,.28,0x73838a,'steel')
    }
  }
  const cab = small ? 1.367 : .763
  const w = small ? 1.375 : 1.937, h = small ? 1.692 : 2.309
  const high=deck+h
  c.box(cab,deck+h*.292,0,w,h*.562,side*2,colour)
  c.box(cab,high-.159,0,w,.22,side*2,ivory)
  c.box(cab-.073,deck+h*.747,0,w*.91,h*.425,side*1.916,0x152939,'glass')
  c.box(cab+w*.422,deck+h*.731,0,.087,h*.392,side*1.9,0x30455b,'glass',.163)
  c.box(cab+w*.501,deck+.18,0,.036,.352,side*1.43,ink)
  for(let j=0;j<4;j++)c.box(cab+w*.515,deck+.057+.078*j,0,.029,.036,side*1.348,zinc,'steel')
  c.box(front-.061,deck-.159,0,.246,.263,side*2.05,zinc,'steel')
  c.box(front+.076,deck-.166,0,.042,.144,.463,yellow)
  c.box(rear-.036,deck-.184,0,.173,.215,side*2.024,0x526372)
  for(const s of [-1,1]) {
    c.box(cab-w*.455,deck+h*.703,s*side,.134,h*.55,.067,colour)
    c.box(cab+w*.418,deck+h*.752,s*side,.07,h*.541,.07,colour,'paint',.149)
    c.box(cab,deck+h*.542,s*side,w,.064,.063,zinc,'steel')
    c.box(cab-w*.236,deck+h*.43,s*(side+.036),.215,.05,.038,ink)
    c.box(cab-w*.197,deck+h*.741,s*(side-.013),.042,h*.371,.047,ink)
    c.box(cab-w*.336,deck+h*.74,s*(side-.018),w*.188,h*.316,.039,0x2f4656,'paint')
    c.box(cab-w*.399,deck+h*.28,s*(side+.007),.015,h*.461,.021,0x293a41)
    c.box(cab+w*.293,deck+h*.33,s*(side+.008),.015,h*.376,.021,0x4d5155)
    c.box(cab+w*.319,deck+h*.231,s*(side+.024),.129,.055,.046,0xffaf46,'light')
    c.box(cab-.132,deck+.038,s*(side+.038),.795,.083,.192,0x34404b,'steel')
    c.box(cab-.126,deck+.087,s*(side+.079),.749,.023,.113,zinc,'steel')
    for (const x of axles){
      for(let i=0;i<5;i++){
        const angle=-1.146+i*.573
        c.box(x+(r+.052)*Math.sin(angle),r+(r+.052)*Math.cos(angle),s*side,
          (r+.05)*.61,.067,.157,0x26323e,'black',-angle)
      }
    }
    c.box(cab,deck+h*.209,s*(side+.027),w*.916,.095,.013,ivory)
    c.box(cab+w*.506,deck+.176,s*side*.852,.062,.151,side*.232,0xfff0b8,'light')
    c.box(rear-.115,deck-.143,s*side*.837,.045,.11,.218,0xff3832,'light')
    c.box(cab+w*.391,deck+.741*h,s*side*1.166,.126,.335,.092,0x182e3c)
    c.rod([cab+.36*w,deck+.82*h,s*side],[cab+w*.39,deck+.75*h,s*side*1.166],.027,iron,'steel')
    if(!small) {
      c.box(-1.69,.78,s*1.002,1.192,.615,.324,zinc,'steel')
      c.box(-1.711,.778,s*1.174,.944,.347,.037,ink)
      for(let k=0;k<2;k++)c.box(-1.683,.697+k*.182,s*1.207,.948,.049,.029,0x677e84,'steel')
      c.box(cab-.38,high+.017,s*.692,.265,.137,.246,0xff9b33,'light')
    }
  }
  // Each cutaway is approached from the service aisle. Model the sliding
  // window, the reflection across it and the rubber door seal on that side.
  const sign=small?-1:1, zz=sign*(side-.007)
  const glass=(u:number,v:number):[number,number,number]=>
    [cab+(u-.17)*w,deck+h*(.575+.335*v),zz]
  const glassPanel=new Sheet()
  glassPanel.quad(glass(0,0),glass(.535,0),glass(.461,.563),glass(0,.276),sign<0)
  glassPanel.add(c,0x243746)
  const reflection=new Sheet()
  reflection.quad(glass(0,.276),glass(.461,.563),glass(.421,1),glass(0,1),sign<0)
  reflection.add(c,0x486477)
  c.box(cab-.278*w,deck+.895*h,(side+.036)*sign,w*.156,.045,.102,0x27333e)
  c.box(cab+w*.407,deck+.498*h,(side+.031)*sign,.092,.162,.07,iron)
  c.box(cab+.062,high-.068,sign*side,w*.921,.047,.086,0xcad3d2,'steel')
  c.box(cab+.038,deck+.408*h,sign*(side+.014),w*.481,.032,.055,0x283c49)
  c.box(cab-.113,deck+.303*h,sign*(side+.018),w*.208,.084,.043,0xe8ddd0)
  c.box(cab+.114,deck+.303*h,sign*(side+.018),w*.107,.084,.043,0xe8ddd0)
  if(!small){
    // The camera-facing wall has been cut away to show dense cargo sliding in.
    c.box(-3.213,1.331,0,5.698,.148,2.363,enamel)
    c.box(-3.213,2.419,-1.096,5.688,2.189,.172,0x334d58)
    c.box(-.433,2.483,0,.158,2.326,2.358,blue)
    c.box(-3.214,3.619,0,5.742,.158,2.405,0x708e98)
    for (const x of [-6.014,-.431]) c.box(x,2.47,1.133,.146,2.311,.137,enamel)
    c.box(-3.212,3.557,1.168,5.731,.155,.056,0x69bac2)
    c.box(-3.2,1.458,1.161,5.677,.291,.087,0x43858a)
    for(let j=0;j<15;j++){
      const x=-5.9+j*.388
      c.box(x,1.475,1.209,.183,.062,.024,j%2?0xf3bf69:0xe6eff4,'light')
      c.box(x,2.416,-.986,.069,2.048,.067,iron)
    }
    c.box(-3.21,3.479,.785,5.265,.046,.098,0xffd895,'light')
    for(const z of [-.951,-.507,0,.507,.951]) {
      c.box(-3.214,3.702,z,5.55,.056,.072,0xa3b8bc,'steel')
      c.box(-3.199,1.413,z,5.627,.035,.109,0x607a84,'steel')
    }
    for (const x of [-5.886,-.617]){
      c.box(x,3.586,1.207,.193,.173,.079,zinc,'steel')
      c.box(x,1.569,1.213,.192,.336,.097,iron,'steel')
      for(const y of [1.984,3.054]){
        c.box(x, y,1.147,.116,.262,.128,0x578fa2)
        c.rod([x,y-.14,1.231],[x,y+.14,1.231],.039,zinc,'steel',7)
      }
    }
    c.box(-3.209,3.698,1.209,5.711,.048,.094,zinc,'steel')
    c.box(-3.21,1.196,1.028,5.521,.074,.228,0x324755)
    c.box(-2.661,.878,1.042,.527,.489,.309,0x274653)
    c.box(-2.661,.908,1.211,.426,.292,.045,iron,'steel')
    c.box(-4.227,1.142,1.102,2.203,.083,.151,0x9ba9ad,'steel')
  }
}

function contact(vehicle:T.Group,small:boolean) {
  const areas:Parameters<typeof shadows>[1] = small ? [[0,0,4.78,2.33]] :
    [[-2.147,0,8.92,2.93],[-3.215,-.677,6.253,1.272,1.407,.52],[-3.215,0,5.752,2.426,1.407,.248]]
  const side=small ? .758 : 1.066
  for(const x of (small?[-1.171,1.312]:[-4.852,-3.602,.772])) {
    for (const s of [-1,1]) areas.push([x,side*s,small ? .897 : 1.178,.739])
  }
  shadows(vehicle,areas,.002)
}

function platform(c:Workshop,mobile:boolean) {
  const turningOil=0xa96934
  // Raised tipping bay, canopy, back wall, two docking guides and service access.
  c.box(-.385,3.788,-3.636,18.1,7.577,.35,0x435767,'wall')
  for(let i=0;i<24;i++){
    const x=-9.108+i*.761
    c.box(x,3.659,-3.418,.047,7.091,.142,0x758894,'steel')
    c.box(x,5.873,-3.37,.677,1.121,.038,i%4?0x243b4e:0x65717a,'glass')
  }
  for(const x of [-9.16,-3.34,1.673,8.184]) {
    c.box(x,3.711,-2.764,.316,7.386,.391,ink)
    c.box(x,7.116,-1.67,.227,.343,3.721,zinc,'steel')
    c.rod([x,5.961,-2.735],[x,7.128,-.844],.092,zinc,'steel')
  }
  c.box(-.531,7.379,-1.953,18.35,.235,3.716,blue)
  c.box(-.531,7.416,-.113,18.38,.16,.161,silver,'steel')
  for(const x of [-6.977,-2.094,3.288,6.163]) c.box(x,7.162,-.42,2.277,.102,.145,0xffe1ac,'light')
  c.box(-3.976,6.58,-1.368,6.594,.844,.16,iron,'steel')
  for(const x of [-6.266,-1.686]) c.box(x,7.114,-1.367,.092,.434,.082,zinc,'steel')
  c.box(-6.016,2.391,0,6.084,.318,4.004,0x727f85,'wall')
  c.box(-6.016,2.586,0,6.076,.089,4.056,0xafb3ad,'wall')
  for(const x of [-8.715,-6.427,-3.392]){
    for(const s of [-1,1])c.box(x,1.191,1.683*s,.315,2.378,.333,0x4c636e)
    c.box(x,.157,1.678,.562,.294,.592,0x808e94,'wall')
    c.box(x,.346,1.678,.489,.089,.512,0x314c59,'steel')
    c.box(x,2.155,1.676,.624,.216,.528,0x365269)
    c.box(x,1.153,1.862,.272,1.551,.052,iron,'steel')
  }
  c.box(-7.547,.118,1.615,2.283,.217,.434,0x71808a,'wall')
  c.box(-7.573,.866,1.524,1.921,1.284,.367,0x2b4556)
  c.box(-7.573,1.057,1.729,1.791,.637,.067,0x152a38)
  c.rod([-8.477,1.71,1.599],[-6.549,1.71,1.599],.203,0x385569,'paint',10)
  for(const x of [-8.212,-6.879]){
    c.rod([x,1.71,1.599],[x+.123,1.71,1.599],.237,zinc,'steel',10)
    c.rod([x,1.243,1.791],[x,1.707,1.791],.066,turningOil,'paint',6)
  }
  for(const y of [.86,1.131]) c.rod([-8.502,y,1.839],[-6.619,y,1.839],.047,turningOil,'paint',6)
  c.box(-5.925,1.168,-1.71,5.586,2.187,.296,0x243b49)
  c.box(-6.218,1.207,-1.51,3.809,1.814,.137,0x526875)
  c.box(-5.984,.177,-1.337,4.543,.244,.326,0x9da7ae)
  chevrons(c,-5.977,2.378,2.041,5.936)
  c.rail(-8.975,-3.276,2.622,-1.945,yellow)
  ladder(c,-8.246,.066,2.594,2.173)
  for (let i=0;i<5;i++) {
    c.box(-5.921+i*.376,.929,1.575,.213,1.767,.112,0x778c98,'steel')
  }
  c.box(-5.244,1.127,1.441,2.372,1.585,.572,blue)
  c.box(-5.247,1.798,1.741,1.767,.081,.059,amber,'light')
  c.box(-5.244,1.384,1.749,1.928,.531,.059,iron,'steel')
  c.box(-5.244,.789,1.745,2.106,.597,.051,ink)
  c.box(-5.244,.312,1.431,2.419,.174,.756,0x2c434e)
  c.box(-5.244,.118,1.431,2.499,.226,.811,0x778994,'wall')
  c.box(-3.256,1.164,1.906,.644,2.298,.536,0xc88627)
  c.box(-3.257,1.657,2.187,.514,.615,.042,ink)
  c.box(-3.257,1.757,2.215,.442,.234,.026,0x6dbeaf,'light')
  c.box(-3.254,1.75,2.233,.361,.092,.018,0x24494c)
  c.box(-3.257,.884,2.196,.44,.439,.038,ink)
  c.box(-3.253,.071,1.906,.733,.133,.651,ink)
  c.box(-3.254,2.315,1.906,.736,.065,.65,iron,'steel')
  for(const y of [.389,1.264]) c.box(-3.52,y,2.211,.056,.142,.061,silver,'steel')
  for(let k=0;k<3;k++) c.rod([-3.436+k*.185,1.502,2.216],[-3.436+k*.185,1.502,2.273],.044,k?yellow:0xf4482e,'light')
  // Hydraulic cylinder and compression channel. Its roof becomes the hopper.
  c.box(-1.174,.696,-.016,3.898,1.285,2.59,0x3f5b68)
  c.box(-1.167,1.315,0,3.945,.114,2.626,silver,'steel')
  c.box(-1.172,2.243,-1.174,3.902,1.937,.178,0x223440)
  // The hopper throat is clear. Two side rails retain the top of the load.
  for(const z of [-1.029,.942]) c.box(-1.139,3.199,z,3.788,.144,.427,iron)
  for(const x of [-2.85,.571]){
    c.box(x,2.338,1.254,.156,2.256,.181,yellow)
    c.box(x,3.517,.046,.209,.18,2.694,0xb9d1d9,'steel')
  }
  for(let i=0;i<6;i++) c.box(-2.746+i*.585,.626,1.308,.426,.91,.127,ink)
  chevrons(c,-1.079,1.372,1.372,3.618)
  chute(c,-1.204,-.203,3.208,3.542,2.184,1.376,3.502,2.531,0xb17132)
  for(const s of [-1,1]){
    c.box(.709,2.881,1.399*s,.115,5.572,.121,ivory)
    c.box(.774,5.533,s*.898,.152,.423,.365,enamel)
    c.box(5.134,.034,s*1.567,8.518,.054,.104,0xffc15d)
    c.rod([1.104,.182,s*1.454],[5.984,.182,s*1.454],.114,iron,'steel')
  }
  c.box(.728,5.548,0,.174,.231,3.02,yellow)
  c.box(.715,4.641,1.469,.426,.441,.09,ink)
  c.box(.741,1.156,1.407,.25,2.28,.211,0x5b7786)
  c.box(.741,.086,1.411,.416,.149,.426,iron,'steel')
  c.box(.706,3.857,1.437,.146,.539,.104,zinc,'steel')
  for(const x of [-2.823,.569]){
    for (const y of [1.652,3.079]){
      c.box(x,y,1.353,.227,.152,.067,iron,'steel')
      c.rod([x,y,1.385],[x,y,1.43],.047,silver,'steel',6)
    }
  }
  for(const z of [-.867,-.356,.256,.841]) c.box(-1.167,1.38,z,3.845,.033,.114,0x648392,'steel')
  for(const x of [1.406,3.56,5.72]){
    c.box(x,.083,1.454,.217,.151,.358,0x50616d,'steel')
    c.rod([x,.182,1.454],[x+.148,.182,1.454],.128,yellow,'paint',8)
  }
  if(!mobile){
    for(let j=0;j<7;j++){
      c.box(-2.681+j*.447,.624,1.392,.038,.713,.064,zinc,'steel')
      c.box(-7.825+j*.304,1.997,-1.369,.153,.046,.109,0xb9c4c1,'steel')
    }
  }
}

export function buildTransfer(parent:T.Group,mobile:boolean) {
  const station=group(parent,'Transfer station',[116,1.45,6])
  build(station,'Tipping platform and ram housing',c=>platform(c,mobile))
  sign(station,[-3.976,6.58,-1.277],6.472,.732,'其他垃圾   RESIDUAL WASTE','#263d49','#ffcd72')
  shadows(station,[
    [-5.98,0,6.399,4.789],[-.585,-.017,3.214,3.176],
    [-8.715,1.683,1.21,1.145],[-6.427,1.683,1.21,1.145],[-3.266,1.92,1.317,1.178],
    [-5.244,1.431,3.271,1.806],[.741,1.411,.969,.864],[-1.228,0,4.873,3.729],
    [-1.113,-.687,4.126,1.196,1.373,.436],[3.615,1.45,6.041,.69,.016,.531],
  ],.007)
  const small=build(station,'Collection vehicle',c=>chassis(c,true),[-5.189,2.631,0])
  small.rotation.y=PI
  contact(small,true)
  const bed=build(station,'Tipping body',c=>{
    c.box(-1.074,.022,0,2.326,.154,1.696,0xd8a950)
    c.box(-2.141,.644,0,.112,1.274,1.775,yellow)
    for(const s of [-1,1]){
      c.box(-1.115,.542,s*.869,2.215,.974,.088,0xd09933)
      c.box(-1.103,1.043,s*.87,2.262,.11,.119,ivory)
      for(let j=0;j<5;j++) {
        const x=-1.999+j*.427
        c.box(x,.523,s*.927,.044,.93,.083,0x8b6723)
        c.box(x,.952,s*.976,.075,.084,.033,zinc,'steel')
        c.box(x+.207,.141,s*.933,.238,.052,.025,j%2?0xed5c36:ivory)
      }
      c.rod([-.081,.063,s*.814],[-.081,.063,s*.991],.107,iron,'steel')
    }
  },[-3.024,3.628,0])
  const jack=build(station,'Tipping cylinder',c=>{
    for(const s of [-1,1]) {
      c.rod([0,0,.518*s],[.716,0,.518*s],.086,blue)
      c.rod([.678,0,.518*s],[.736,0,.518*s],.101,iron)
    }
  },[-3.859,3.461,0])
  const plungers=build(jack,'Chromed piston rods',c=>{
    for(const s of [-1,1]) c.rod([0,0,.518*s],[1,0,.518*s],.047,silver,'steel')
  })
  const sacks=seeded(3971)
  const loose=Array.from({length:4},(_,i)=>build(station,'Collection load '+i,
    c=>loads(c,sacks,[0,-.472,0],1,3,3,.47,.383,.471)))
  const truck=build(station,'Long haul vehicle',c=>chassis(c,false),[7.047,0,0])
  contact(truck,false)
  const ram=build(station,'Ram plate',c=>{
    c.box(-.126,0,0,.246,1.733,2.216,0xd78a2e)
    c.box(-.247,0,1.147,.301,1.751,.098,0xf8b93d)
    for(const side of [-1,1]) {
      c.rod([-.273,.368*side,1.19],[-.273,.368*side,1.246],.066,zinc,'steel',6)
    }
  },[-2.394,2.257,0])
  const piston=build(station,'Piston rods',c=>{
    for(const s of [-1,1])c.rod([0,s*.281,0],[1,s*.281,0],.117,zinc,'steel')
  },[-6.34,2.145,0])
  const gate=build(station,'Hydraulic sliding gate',c=>{
    c.box(0,0,0,.146,1.826,2.453,zinc)
    c.box(0,0,1.246,.227,1.864,.129,0xf7ac38)
  },[.817,2.289,0])
  const load=build(station,'Same load before and after compaction',c=>loads(c,seeded(916),
    [0,-.722,0],7,4,4,.422,.419,.522))
  const indicator=build(station,'Dock interlock',c=>{
    c.box(0,0,0,.207,.207,.121,0x73ffba,'light')
  },[.734,5.552,1.519])
  return (action:number,elapsed:number)=>{
    const time = action>0 ? elapsed : 0
    const tip=smooth(.0,.65,time)*(1-smooth(.86,1.678,time))
    const squeeze=smooth(.664,1.734,time)
    const release=smooth(1.695,2.102,time)
    const push=smooth(2.12,2.936,time)
    const retract=smooth(2.942,3.499,time)
    const departure=smooth(3.721,4.115,time)
    bed.rotation.z=-.814*tip
    const dx=.835-1.752*Math.cos(bed.rotation.z), dy=.147-1.752*Math.sin(bed.rotation.z)
    jack.rotation.z=Math.atan2(dy,dx)
    plungers.scale.x=Math.hypot(dx,dy)
    const face=-2.394+1.647*squeeze+4.274*push
    ram.position.x=face+(-2.394-face)*retract
    piston.scale.x=ram.position.x + 6.151
    load.scale.x=1-.537*squeeze
    load.scale.y=.714
    load.position.set(face+1.546*load.scale.x+.704*departure,1.995,0)
    // The tipped sacks move into the top of the same charge and stay there
    // throughout the stroke. Nothing is deleted when the volume decreases.
    for(let i=0;i<loose.length;i++) {
      const pause=(3-i)*.059
      const slide=smooth(.267+pause*.636,.578+pause,time)
      const fed=smooth(.51+pause,.892+pause,time)
      const column=i-1.5, fromX=-1.103+.47*column
      const dxBed=fromX+(.631-fromX)*slide, dyBed=.659-.098*slide
      const bx=-3.024+dxBed*Math.cos(bed.rotation.z)-dyBed*Math.sin(bed.rotation.z)
      const by=3.628+dxBed*Math.sin(bed.rotation.z)+dyBed*Math.cos(bed.rotation.z)
      const tx=load.position.x+column*.706*load.scale.x
      const bundles=loose[i]
      bundles.rotation.z=bed.rotation.z*(1-fed)+.31*Math.sin(PI*fed)
      bundles.scale.set(1+(1.51*load.scale.x-1)*fed,1-.651*smooth(.405+pause,.843+pause,time),1+.391*fed)
      bundles.position.set(bx+(tx-bx)*fed,by+(2.897-by)*fed*fed,0)
    }
    gate.position.y=2.289+1.948*(release-smooth(3.42,3.727,time))
    truck.position.x=7.047+.704*departure
    indicator.visible=time<.149 || time>3.724 || Math.sin(time*12)>0
  }
}
