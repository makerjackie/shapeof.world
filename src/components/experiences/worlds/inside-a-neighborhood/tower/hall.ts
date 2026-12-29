import * as T from 'three'
import { ball, bake, box, group, mat, rod, shade } from '../kit'
import { B1, floorY, hub, LEVELS, type Frame } from '../plan'
import { floorStair } from './stairs'
import { front, lift2X, liftX, machineSlab, motion, rear, stairX } from './mechanics'
import { brass, chalk, concrete, dark, glow, gold, graphite, ink, lamp, ledDigits, numberMark, oak, pale, Panels, steel, stone, teal, zinc } from './palette'

const powder=0xdfd9cc, smoke=0x35444b, cove=0xffdb9c

/** The street-level vestibule has two independently framed leaves and a central intercom post. */
export function porch(parent:T.Group){
  const g=group(parent,undefined,'hall')
  const glass=mat(0x49656c,.16,.54)
  const under=lamp(0xffe5bd,0xffda96,.78)
  const receipt=lamp(0x317282,0x72efcf,.3)
  box(g,[0,.223,-11.67],[4.02,.45,1.76],pale)
  for(let i=0;i<2;i++){
    box(g,[0,.075*(2-i),-12.75-i*.396],[4.021,.15*(2-i),.402],i?stone:pale)
    box(g,[0,.15*(2-i),-12.901-i*.396],[3.974,.009,.043],brass)
  }
  for(const sx of [-1,1]){
    box(g,[sx*1.603,1.917,-11.109],[.689,2.938,.653],powder,.024)
    for(let i=0;i<6;i++){
      box(g,[sx*(1.349+i*.095),1.917,-11.473],[.041,2.842,.085],brass)
    }
    box(g,[sx*.67,1.743,-10.865],[1.132,2.571,.061],glass,.009)
    for(const d of [-1,1])box(g,[sx*.67+d*.546,1.73,-10.919],[.041,2.559,.063],dark)
    box(g,[sx*.67,1.393,-10.921],[1.11,.051,.065],brass)
    rod(g,[sx*.284,1.064,-11.02],[sx*.284,1.756,-11.02],.027,brass)
    for(const y of [1.12,1.694])rod(g,[sx*.284,y,-11.017],[sx*.284,y,-10.88],.017,brass)
    box(g,[sx*.788,3.091,-10.891],[1.369,.116,.092],dark)
  }
  box(g,[0,1.774,-10.874],[.213,2.68,.098],graphite)
  box(g,[0,1.45,-10.935],[.19,.328,.079],brass,.009,'bell')
  box(g,[0,1.493,-10.982],[.148,.156,.024],ink,.009,'bell')
  ball(g,[0,1.355,-10.981],[.063,.063,.018],under,'bell')
  const badge=group(g,hub.access,'access')
  box(badge,[0,0,-.016],[.183,.233,.034],brass,.008)
  box(badge,[0,0,-.036],[.164,.211,.012],ink,.006)
  rod(badge,[0,.014,-.042],[0,.014,-.046],.047,receipt,'access',24)
  box(g,[0,3.371,-11.877],[4.642,.224,2.377],pale,.032)
  box(g,[0,3.248,-11.877],[4.476,.049,2.291],dark)
  for(let i=0;i<15;i++)box(g,[-1.967+i*.28,3.211,-11.904],[.129,.059,2.118],oak)
  for(const x of [-1.422,1.422])box(g,[x,3.172,-11.909],[.069,.024,1.679],under)
  // 6 m of run takes the 450 mm level change, with level turning platforms.
  const slope=box(g,[5,.169,-11.702],[Math.hypot(6,.45),.115,1.728],stone)
  slope.rotation.z=-Math.atan(.45/6)
  for(const z of [-12.525,-10.876]){
    for(let i=0;i<8;i++){
      const x=2+6*i/7,y=.45*(1-i/7)
      rod(g,[x,y-.03,z],[x,y+.94,z],.023,graphite)
    }
    for(const height of [.68,.935])rod(g,[2,height+.45,z],[8,height,z],.029,brass)
  }
  bake(g)
  return (v:Frame)=>{
    under.emissiveIntensity=v.grid?.5+v.night*.93:0
    receipt.emissiveIntensity=v.entryReply?1.4:v.emergency?.21:0
  }
}

function doorFrame(base:T.Group,x:number,isFireLift:boolean,led:T.Material){
  const g=group(base,[x,0,front+.059],isFireLift?'fireLift':'lift')
  const metal=mat(0xb3ada0,.283,.51)
  box(g,[0,1.191,-.06],[2.528,2.388,.116],graphite,.014)
  for(const sign of [-1,1]){
    box(g,[sign*.842,1.182,.045],[.617,2.378,.18],metal,.016)
    box(g,[sign*.528,1.124,.108],[.039,2.254,.174],brass,.007)
    box(g,[sign*1.192,1.408,.117],[.056,2.783,.14],smoke)
  }
  box(g,[0,2.524,.053],[2.348,.572,.184],metal,.012)
  box(g,[0,2.214,.138],[1.135,.074,.141],brass,.008)
  box(g,[0,2.535,.154],[.499,.184,.032],ink,.013)
  for(const sign of [-1,1]){
    box(g,[sign*.109,2.54,.178],[.092,.013,.011],led).rotation.z=-.76*sign
    box(g,[sign*.109,2.486,.178],[.092,.013,.011],led).rotation.z=.76*sign
  }
  box(g,[0,.01,.168],[1.224,.016,.179],graphite)
  for(let i=0;i<5;i++)box(g,[0,.022,.095+i*.033],[1.175,.008,.013],steel)
  box(g,[1.394,1.231,.112],[.159,.449,.072],metal,.012)
  for(let i=0;i<2;i++){
    rod(g,[1.394,1.145+i*.153,.151],[1.394,1.145+i*.153,.167],.044,ink,undefined,18)
    rod(g,[1.394,1.145+i*.153,.167],[1.394,1.145+i*.153,.172],.031,i===0?led:steel,undefined,18)
  }
}

function landingDoors(parent:T.Group,x:number,second=false){
  const leaves=[-1,1].map(sign=>{
    const g=group(parent,[x+sign*.246,0,front+.112],second?'fireLift':'lift')
    box(g,[0,1.091,0],[.491,2.152,.037],mat(0xb9b5a9,.25,.41),.007)
    box(g,[sign*.221,1.091,.019],[.025,2.144,.011],0x5c5650)
    box(g,[0,.077,.02],[.49,.111,.014],graphite)
    return bake(g)
  })
  return (opening:number)=>{
    leaves[0].position.x=x-(.246+opening*.494)
    leaves[1].position.x=x+.246+opening*.494
  }
}

function exitDoor(base:T.Group,x:number,height:number,light:T.Material){
  // Independent smoke lobbies at the ends of the corridor.
  const d=x<0?1:-1
  const outer=group(base,[x+d*1.55,0,-5.575],'stairs')
  const exit=group(base,[x+d*3.54,0,-5.975],'stairs')
  for(const g of [outer,exit]){
    g.rotation.y=d*Math.PI/2
    for(const sx of [-1,1])box(g,[sx*.57,1.119,0],[.081,2.236,.146],dark)
    box(g,[0,2.229,0],[1.211,.116,.146],dark)
    box(g,[0,1.095,0],[1.049,2.162,.066],0x527278,.014)
    for(const m of [-1,1]){
      box(g,[0,1.56,.038*m],[.41,.409,.018],0x293f48)
      box(g,[0,1.56,.045*m],[.36,.358,.016],0x829fa2)
      rod(g,[-.405,1.053,.063*m],[-.24,1.053,.063*m],.014,steel)
    }
    box(g,[0,2.414,0],[.699,.211,.081],0x116d57,.025)
    for(const side of [-1,1]){
      box(g,[0,2.411,.046*side],[.36,.022,.012],light)
      for(const v of [-1,1])box(g,[-.143*side,2.411+.033*v,.048*side],[.116,.021,.011],light).rotation.z=side*v*.69
    }
  }
  box(base,[x+d*2.54,height/2,-7.427],[1.951,height,.179],stone,0,'stairs')
  for(const [z,dz] of [[-6.476,1.786],[-4.751,.445]]){
    // Wall segments stop at the clear opening on either side.
    if(dz>1)box(base,[x+d*1.55,height*.5,z-.264],[.19,height,1.112],stone,0,'stairs')
    else box(base,[x+d*1.55,height*.5,z],[.19,height,dz],stone,0,'stairs')
  }
  box(base,[x+d*3.54,height*.5,-7.031],[.19,height,.73],stone,0,'stairs')
  box(base,[x+d*3.54,height*.5,-4.971],[.19,height,.768],stone,0,'stairs')
}

export function makeHall(parent:T.Group, basement:boolean) {
  const base=group(parent,undefined,'hall')
  const fixed=group(base), roof=group(base), back=group(base), lockers=group(base), lockersLow=group(base)
  const landing=basement?B1:0
  const high=basement?3.85:2.92, tone=basement?0x407e87:0x796451
  const lamps=lamp(glow,cove,.71), safe=lamp(0xcdf7d1,0x8ae993,.82)

  // Exact opening of the two wells. No slabs inside the lift path.
  const rectangles=[
    [-2.79,14.79,front+.035,-4.50],[-2.79,1.63,rear,front+.035],[8.39,14.79,rear,front+.035],
  ]
  for(const [x1,x2,z1,z2] of rectangles){
    const x=(x1+x2)/2, z=(z1+z2)/2, w=x2-x1, d=z2-z1
    box(fixed,[x,-.109,z],[w,.142,d],concrete)
    box(fixed,[x,-.02,z],[w,.04,d],0x716f65)
    const nx=Math.round(w/.824), nz=Math.round(d/.81)
    for(let j=0;j<nx;j++)for(let i=0;i<nz;i++){
      const c=(13*j+7*i)%9===0?0xd7cec0:0xe2d9cb
      box(fixed,[x1+(j+.5)*w/nx,-.012,z1+(i+.5)*d/nz],[w/nx-.006,.033,d/nz-.006],basement?0x9b9b91:c)
    }
    box(roof,[x,high+.083,z],[w,.167,d],chalk)
  }
  for(const z of [-7.194,-4.952])box(fixed,[5.988,.008,z],[13.407,.008,.044],tone)
  for(const x of [-.721,12.71])box(fixed,[x,.007,-6.071],[.044,.008,2.281],tone)

  box(fixed,[5.027,1.448,front-.083],[6.768,2.897,.14],stone)
  for(let i=0;i<24;i++){
    const x=i<8?1.707+i*.046:i<16?4.733+(i-8)*.075:8.123+(i-16)*.035
    box(fixed,[x,1.419,front+.028],[.029,2.83,.049],i%3===0?brass:oak)
  }
  for(const x of [liftX,lift2X])doorFrame(fixed,x,x===lift2X,lamps)
  const sliders=landingDoors(base,liftX)
  landingDoors(base,lift2X,true)
  const led=ledDigits(group(base,[5.027,1.776,front+.113]),lamps)
  box(fixed,[5.027,1.765,front+.087],[.336,.404,.034],ink,.026)
  const badge=group(base,[1.83,1.579,front+.178],'hall')
  box(fixed,[1.83,1.581,front+.085],[.469,.786,.16],tone,.017)
  if(basement)numberMark(fixed,'B1',[1.83,1.58,front+.175],.288,stone)
  const badgeNumber=basement?null:ledDigits(badge,lamps)
  badge.scale.setScalar(2.38)

  // Lofted fire lobbies, emergency markers, service cupboards and stair edges.
  for(const x of stairX){
    const side=x<0?-1:1
    const h=basement?high:1.15
    box(fixed,[x+side*1.51,h/2,-7.611],[.204,h,6.12],stone,0,'stairs')
    box(fixed,[x,h*.5,-10.593],[3.029,h,.179],stone,0,'stairs')
    box(fixed,[x,h*.5,-4.645],[3.054,h,.176],stone,0,'stairs')
    box(fixed,[x-side*1.55,h*.5,-8.968],[.185,h,3.078],tone,0,'stairs')
    exitDoor(fixed,x,basement?high:1.074,safe)
    box(fixed,[x-side*2.425,.618,-7.231],[.729,1.236,.232],0x964337,.023,'fire')
    box(fixed,[x-side*2.425,.636,-7.102],[.619,.938,.046],0xb4513e,.01,'fire')
    rod(fixed,[x-side*2.425,.362,-7.074],[x-side*2.425,.782,-7.074],.017,steel,'fire')
  }
  for(const [x,w] of [[1.46,.561],[2.173,.651],[-1.343,.662]]){
    const g=group(lockers,[x,0,-4.739],x<0?'fibre':x<1.8?'wiring':'meter')
    box(lockersLow,[x,.328,-4.739],[w,.656,.35],powder,.004,x<0?'fibre':x<1.8?'wiring':'meter')
    box(lockersLow,[x,.647,-4.739],[w-.08,.022,.278],smoke)
    for(let i=-1;i<=1;i++)rod(lockersLow,[x+i*.105,.657,-4.76],[x+i*.105,.733,-4.76],.034,x===2.173?0x4e909e:brass,x<0?'fibre':x<1.8?'wiring':'meter')
    box(g,[0,1.263,0],[w,2.526,.35],0xc0b29e,.009)
    box(g,[0,1.278,-.181],[w-.053,2.39,.034],stone)
    for(const side of [-1,1]){
      for(let j=0;j<4;j++)box(g,[0,1.271+side*(.936+j*.041),-.204],[w*.77,.019,.015],zinc)
    }
    box(g,[w*.313,1.262,-.212],[.025,.125,.021],dark)
  }
  // A dry riser and dedicated service wall at the east end.
  box(fixed,[10.636,1.443,-7.58],[3.93,2.886,.169],tone)
  for(let i=0;i<19;i++)box(fixed,[9.049+i*.17,1.453,-7.47],[.048,2.84,.094],i%3===0?gold:oak)
  box(fixed,[11.996,1.089,-4.562],[1.169,2.178,.089],smoke)
  box(fixed,[11.996,1.071,-4.621],[1.046,2.099,.042],oak)
  rod(fixed,[12.429,1.057,-4.659],[12.262,1.057,-4.659],.019,dark)
  if(basement){
    // Preserve a clear opening opposite the parking aisle and one on the south wall.
    for(const z of [-10.722,-4.596]){
      for(const [a,b] of [[-2.73,-1.09],[1.09,14.729]]){
        box(fixed,[(a+b)*.5,high*.5,z],[b-a,high,.143],powder)
        for(const d of [-1,1])box(fixed,[(a+b)*.5,.691,z+d*.077],[b-a,1.377,.032],tone)
      }
      box(fixed,[0,3.127,z],[2.18,1.446,.137],powder)
      box(fixed,[0,2.856,z],[2.69,.761,.27],tone,.055)
      numberMark(fixed,'B1',[0,2.812,z+(z<-8?-.15:.15)],.44,lamps,z<-8?Math.PI:0)
    }
  }
  for(const x of [-.132,4.973,10.195]){
    box(roof,[x,high-.029,-6.127],[2.039,.083,.326],lamps,.027)
    ball(roof,[x+.38,high-.089,-5.482],[.147,.074,.147],stone,'fire')
    for(const z of [-7.241,-4.882])box(fixed,[x,.012,z],[.823,.012,.042],safe,.003)
  }
  // The cut wall behind the jambs exposes the rail brackets and the shaft mouths.
  for(const x of [liftX,lift2X]){
    for(const d of [-1,1]){
      box(fixed,[x+d*1.158,1.39,-7.8],[.075,2.78,.216],graphite,0,'guideRail')
      box(fixed,[x+d*1.183,1.38,-7.959],[.052,2.76,.06],brass,0,'guideRail')
      for(let i=0;i<3;i++)box(fixed,[x+d*1.149,.387+i*.944,-7.978],[.19,.098,.151],steel,0,'guideRail')
    }
    box(fixed,[x,2.783,-7.748],[2.367,.147,.251],smoke,0,'shaft')
    box(fixed,[x,2.4,-7.719],[1.589,.234,.137],zinc,0,'lift')
    for(const d of [-1,1])rod(fixed,[x+d*.576,2.412,-7.808],[x+d*.576,2.412,-7.889],.089,graphite,'lift')
    for(const s of [-1,1])box(fixed,[x+s*.261,1.188,-7.784],[.51,2.156,.106],s<0?0x5b6d70:0x697779,0,'lift')
  }
  const stairEdge=group(base,undefined,'stairs')
  for(const x of stairX){
    const d=x<0?-1:1
    box(stairEdge,[x+d*1.546,1.468,-7.59],[.167,2.936,5.874],0xb7ada1)
    box(stairEdge,[x,1.216,-10.558],[3.08,2.43,.153],pale)
    box(stairEdge,[x,2.702,-10.558],[3.08,.41,.153],dark)
    for(let i=-1;i<=1;i++)box(stairEdge,[x+i*.871,2.68,-10.459],[.819,.314,.052],0x8ba2a4)
    for(const z of [-10.406,-9.264,-8.824]){
      box(stairEdge,[x-d*1.459,.75,z],[.085,1.5,.1],smoke)
    }
    box(stairEdge,[x,1.443,-10.305],[2.943,.212,.215],stone)
    box(stairEdge,[x,1.414,-9.6],[2.947,.136,1.874],stone)
    box(stairEdge,[x,2.977,-5.538],[2.947,.12,1.816],pale)
    box(stairEdge,[x,2.888,-6.389],[2.95,.184,.097],graphite)
    box(stairEdge,[x,1.214,-10.449],[2.638,.609,.076],tone)
    if(!basement)numberMark(stairEdge,'1',[x,1.215,-10.395],.408,lamps,0,'stairs')
  }
  // Rear enclosure is cut on the side closest to the viewer.
  box(back,[5.026,1.472,-10.513],[6.78,2.944,.25],tone)
  for(const x of [1.615,5.229,8.388])box(back,[x,1.463,-9.097],[.19,2.926,2.9],concrete)
  for(const x of [liftX,lift2X])box(back,[x,1.353,-9.07],[1.965,2.706,2.401],smoke)
  shade(fixed,[5.03,.012,-7.352],9.2,1.309,.29)
  shade(fixed,[-1.454,.015,-6.495],1.546,3.086,.21)
  floorStair(base,basement)
  for(const g of [roof,back,fixed,lockers,lockersLow,stairEdge])bake(g)
  return (v:Frame)=>{
    const y=basement?landing:v.y, m=motion(v.liftY,v.doors)
    base.position.y=y
    const aligned=Math.abs(y-m.cabin)<.012
    sliders(aligned?m.opening:0); led(m.floor); badgeNumber?.(v.floor)
    roof.visible=basement?v.camera[1]<-1.3:v.focus==='hall'||v.focus==='door'
    back.visible=basement||v.camera[2]>front
    stairEdge.visible=!basement
    lockersLow.visible=!basement&&v.camera[2]>-4.46&&v.focus!=='meter'&&v.focus!=='fibre'&&v.focus!=='wiring'
    lockers.visible=!lockersLow.visible
    lamps.emissiveIntensity=v.grid?.67+v.night*.7:0
    lamps.color.setHex(v.grid?glow:smoke)
    safe.emissiveIntensity=v.emergency||v.grid?.89:0
    safe.color.setHex(v.emergency||v.grid?0xcdf7d1:graphite)
  }
}

/** Open front of the shaft. The inside face of each sill is retained at the true storey elevation. */
export function cutShaft(parent:T.Group){
  const shaft=group(parent,undefined,'shaft'), deck=group(shaft,undefined,'hall')
  const shell=new Panels(), detail=group(shaft)
  const center=(B1-1.493+machineSlab)*.5, h=machineSlab-B1+1.493
  shell.add(3.455,center,-10.479,3.415,h,.189,0x354850,'shaft')
  for(const x of [1.659,5.201]){
    shell.add(x,center,-9.476,.201,h,2.204,0x53646a,'shaft')
    shell.add(x,center,-8.322,.145,h,.139,stone,'shaft')
    shell.add(x,center,-8.231,.051,h,.047,brass,'shaft')
  }
  shell.add(6.892,center,-8.424,3.172,h,1.219,0x686159,'fireLift')
  for(let i=0;i<=LEVELS;i++){
    const y=floorY(i), y1=floorY(i+1), level=y1-y
    shell.add(3.441,y-.072,-10.352,3.324,.137,.149,0x718287,'shaft')
    shell.add(.715,y+level*.49,-9.697,1.784,level-.19,.203,0x84796b,'hall')
    shell.add(.71,y-.091,-8.631,1.815,.18,2.609,concrete,'floor')
    shell.add(6.915,y-.091,-8.128,3.439,.18,1.873,concrete,'floor')
    shell.add(6.841,y+1.054,-7.771,1.663,2.112,.184,graphite,'fireLift')
    shell.add(6.841,y+.017,-7.501,1.377,.036,.363,steel,'fireLift')
    for(const dx of [-.257,.257])shell.add(6.841+dx,y+1.081,-7.657,.505,2.12,.085,zinc,'fireLift')
    shell.add(6.841,y+2.332,-7.79,1.755,.4,.28,stone,'fireLift')
    shell.add(.55,y+1.424,-7.811,1.588,2.847,.131,0x52605e,'hall')
    shell.add(.554,y+1.365,-7.633,1.407,.916,.194,i%5===0?teal:ink,'hall')
    shell.add(.554,y+1.891,-7.69,1.441,.063,.204,brass,'hall')
    for(const x of [-.136,1.245])shell.add(x,y+1.444,-7.686,.069,2.872,.118,0x7c877d,'hall')
    shell.add(3.441,y-.103,-7.597,3.525,.181,.293,concrete,'hall')
    shell.add(3.441,y-.01,-7.576,3.494,.034,.279,0x918978,'hall')
    shell.add(3.25,y-.104,-7.392,1.536,.123,.138,graphite,'hall')
    shell.add(3.25,y-.017,-7.412,1.536,.056,.138,brass,'hall')
    numberMark(detail,i===0?'B1':String(i),[.554,y+1.366,-7.513],.554,0xffdf9b)
    shell.add(1.581,y-.106,-8.233,.418,.169,.213,brass,'hall')
    shell.add(5.228,y-.106,-8.233,.418,.169,.213,brass,'hall')
    for(const x of stairX){
      shell.add(x,y+level*.5,-10.694,3.172,level,.22,stone,'stairs')
      const line=x<0?-2.204:11.4
      shell.add(line,y-.097,-7.168,x<0?3.65:6.652,.188,.857,concrete,'hall')
    }
  }
  shell.build(shaft); bake(detail)
  box(deck,[2.361,-.101,-6.017],[5.906,.191,2.899],concrete,.031,'hall')
  box(deck,[2.361,-.015,-6.017],[5.915,.032,2.927],pale,.009,'hall')
  box(deck,[liftX,.006,-7.616],[1.114,.022,.282],brass,.008,'hall')
  for(let i=0;i<10;i++)box(deck,[-.318+.585*i,.002,-6.024],[.009,.006,2.865],steel)
  for(const z of [-6.96,-6.11,-5.49,-4.76])box(deck,[2.361,.003,z],[5.821,.008,.008],steel)
  bake(deck)
  const lower=deck.clone()
  lower.position.y=B1
  shaft.add(lower)
  return (v:Frame)=>{
    deck.position.y=v.y
    deck.visible=v.focus!=='machine'
  }
}
