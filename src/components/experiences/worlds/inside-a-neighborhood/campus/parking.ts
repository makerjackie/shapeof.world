import * as T from 'three'
import { bake,box,group,mat,pipe,rod,shade,tubeGeometry,roundPath } from '../kit'
import { B1,type Frame,type P } from '../plan'
import { arrow,aura,boltPath,chalk,concrete,deck,glow,honey,ink,jade,limit,plate,steel,stencil,surface,type Holder } from './drawing'
import { bays,parkedByBay,pillars,pit,plugs,slab,slot } from './layout'
import { parkedCars, type Parked } from './vehicle'

const asphalt=0x5c6c74,paint=0x879896,ochre=0xe29d42
const floor=B1+.006
const zones=[
  {begin:-49.75,end:-6.12,z:-8,accent:jade},
  {begin:18.12,end:50.7,z:-8,accent:ochre},
  {begin:-49.75,end:-34,z:-24,accent:jade},
  {begin:-1.75,end:50.7,z:-24,accent:ochre},
  ...[8,24,40].map(z=>({begin:z===8?-33.5:-36.74,end:61.74,z,accent:z===8?jade:ochre})),
]

function asphaltStrip(g:Holder,x0:number,x1:number,z0:number,z1:number,axis:boolean) {
  surface(g,[(x0+x1)/2,floor-(axis?.002:0),(z0+z1)/2],x1-x0,z1-z0,asphalt,'parking')
}
function carriageways(g:Holder) {
  const lanes=group(g,undefined,'parking')
  for(const {begin,end,z,accent} of zones){
    asphaltStrip(lanes,begin,end,z-2.8,z+2.8,false)
    for(let x=begin+3;x<end-1.5;x+=3.1){
      if(Math.abs(x-26)<4.24||Math.abs(x+30)<4.24)continue
      surface(lanes,[x,floor+.008,z],1.45,.08,0xf1ca78)
    }
    for(let x=begin+7;x<end-2;x+=16){
      if(Math.abs(x-26)<4||Math.abs(x+30)<4)continue
      arrow(lanes,[x,floor+.011,z+1.37],-Math.PI/2,1.82,chalk)
      arrow(lanes,[x-2.3,floor+.011,z-1.37],Math.PI/2,1.82,chalk)
    }
    for(const dir of [-1,1]){
      surface(lanes,[(begin+end)*.5,floor+.004,z+dir*2.765],end-begin,.07,accent)
    }
  }
  asphaltStrip(lanes,23.2,28.8,-35.7,43.7,true)
  asphaltStrip(lanes,-32.8,-27.2,5.2,43.7,true)
  asphaltStrip(lanes,-41.17,-37,-29.7,5.42,true)
  asphaltStrip(lanes,51.1,58.27,2.61,10.71,true)
  for(const z of [-16,.8,16.6,32.4]){
    arrow(lanes,[27.32,floor+.009,z],0,1.8)
    arrow(lanes,[24.68,floor+.009,z],Math.PI,1.8)
    if(z>15)arrow(lanes,[-30,floor+.008,z],0,1.8)
  }
  // Continuous painted walk from the demonstration bay to the B1 vestibule.
  const walk=0xbb8441
  // Follow the gap between the pump room and stair enclosure before
  // joining the wider crosswalk outside the B1 entrance.
  surface(lanes,[-8.22,floor+.006,-2.86],1.83,16.76,walk)
  for(const side of [-1,1])surface(lanes,[-8.22+side*.913,floor+.008,-2.86],.065,16.76,chalk)
  surface(lanes,[-6.94,floor+.009,-11.31],4.39,.82,walk)
  surface(lanes,[-5.42,floor+.009,-12.72],1.35,3.44,walk)
  surface(lanes,[-2.31,floor+.010,-13.55],7.56,1.72,walk)
  surface(lanes,[.32,floor+.012,-11.85],2.3,1.7,walk)
  for(let i=0;i<7;i++)surface(lanes,[-8.2,floor+.014,-10.38+i*.76],1.69,.34,chalk)
  for(const z of [-1,2.6])arrow(lanes,[-8.2,floor+.014,z],0,1.13)
  arrow(lanes,[-3.1,floor+.017,-13.55],-Math.PI/2,1.22)
  arrow(lanes,[-6.98,floor+.017,-11.31],-Math.PI/2,.84)
  for(let i=0;i<14;i++){
    const x=-32.8+i*1.48
    const line=surface(lanes,[x,floor+.009,-2.92],.11,3.52,0xdfb563)
    line.rotation.order='YXZ';line.rotation.y=.42
  }
}

function spaces(g:Holder) {
  const parked:Parked[]=[]
  for(const b of bays){
    const {x,z,width:w,depth:d,sign:s,ev,index}=b
    const k=ev?'ev':'parking'
    const {visible,car}=parkedByBay[index-1]
    const base=group(g,[x,B1+.014,z],k)
    base.rotation.y=s<0?Math.PI:0
    surface(base,[0,0,0],w-.085,d-.07,ev?0x367d72:index%5===0?0x81959a:paint)
    for(const dir of [-1,1]){
      surface(base,[dir*(w/2-.039),.004,0],.073,d,chalk)
      surface(base,[0,.005,dir*(d*.5-.051)],w-.04,.091,chalk)
      if(!visible||ev){
        box(base,[dir*.692,.062,d*.5-.78],[.49,.11,.126],ink,.019)
        box(base,[dir*.692,.122,d*.5-.78],[.255,.017,.115],honey)
      }
    }
    if(ev) {
      const m=plate(base,boltPath,chalk)
      m.rotation.x=-Math.PI/2;m.position.set(0,.015,-.73)
      stencil(base,'E'+String(ev).padStart(2,'0'),[0,.008,-d/2+.311],.296,chalk,Math.PI,k,true)
      for(const side of [-1,1])surface(base,[side*.91,.008,-d/2+.32],.24,.38,0xe1c580)
    } else if(!visible||index%4===1){
      stencil(base,String(index).padStart(3,'0'),[0,.008,-d/2+.364],.314,chalk,Math.PI,k,true)
    }
    if(car)parked.push({x,z,sign:s,kind:k,...car})
  }
  return parked
}

function columns(g:Holder) {
  for(const {x,z} of pillars) {
    const col=group(g,[x,B1,z],'garage')
    const color=x<13&&(z<17||z>32)?jade:ochre
    box(col,[0,1.95,0],[.61,3.9,.61],concrete)
    box(col,[0,.09,0],[.672,.18,.672],ink)
    box(col,[0,1.76,0],[.619,1.5,.619],color)
    box(col,[0,.986,0],[.64,.052,.64],chalk)
    box(col,[0,2.58,0],[.635,.061,.635],color)
    box(col,[0,3.66,0],[.866,.48,.866],0xb9c2bf)
    for(const side of [-1,1]) {
      stencil(col,'B1',[0,1.845,.317*side],.34,chalk,side<0?Math.PI:0)
      stencil(col,x<5?'A':'C',[.318*side,1.80,0],.44,chalk,side*Math.PI/2)
      for(const edge of [-1,1]) {
        box(col,[side*.305,.585,edge*.305],[.102,.82,.102],ink)
        for(let j=0;j<3;j++)box(col,[side*.305,.317+.237*j,edge*.305],[.109,.119,.109],honey)
      }
    }
    shade(col,[0,.026,0],2.25,2.28,.41)
  }
}

/** High-side charging circuit terminates at each pedestal. 24 independent status lights. */
function chargers(g:Holder,base:Holder){
  for(const {x,z,sign:s,depth,ev} of plugs){
    const p=group(base,[x,B1,z+s*(depth/2-.04)],'ev')
    p.rotation.y=s<0?Math.PI:0
    box(p,[0,.056,0],[.716,.102,.365],steel,.018)
    box(p,[0,.794,0],[.31,1.46,.215],0x264951,.025)
    box(p,[0,1.14,-.012],[.513,.792,.275],0xe1e9e5,.058)
    box(p,[0,1.184,.117],[.411,.582,.046],0x203b42,.021)
    box(p,[0,1.167,.145],[.324,.371,.016],0x27575d,.007)
    const logo=plate(p,boltPath,0xffd889,'ev')
    logo.position.set(0,1.195,.155)
    logo.scale.setScalar(.268)
    stencil(p,'E'+String(ev).padStart(2,'0'),[0,.941,.15],.083,chalk,0,'ev')
    box(p,[0,1.548,-.01],[.461,.044,.25],ink,.013)
    for(const side of [-1,1]){
      box(p,[side*.241,1.114,.011],[.052,.549,.086],0x36767d,.018)
      for(let k=0;k<4;k++)box(p,[side*.158,.366+k*.052,0],[.02,.021,.112],ink)
    }
    box(p,[0,.536,.107],[.196,.334,.016],0x486570)
    for(let k=0;k<5;k++)box(p,[0,.428+.044*k,.122],[.155,.017,.013],ink)
    box(p,[0,1.244,-.147],[.407,.452,.039],ink,.018)
    box(p,[0,1.264,-.168],[.287,.156,.011],0x48707a)
    const bolt=plate(p,boltPath,chalk,'ev')
    bolt.position.set(0,1.257,-.176);bolt.rotation.y=Math.PI;bolt.scale.setScalar(.13)
    box(p,[0,.949,-.157],[.301,.034,.02],0x24484f)
    pipe(p,[[.17,.85,-.078],[.304,.78,-.089],[.319,.48,-.106],[.244,.36,-.113],[.173,.44,-.113],[.184,.89,-.159]],.022,ink,'ev',.068,6)
    for(const dx of [-.69,.69]){
      rod(p,[dx,.037,.034],[dx,.695,.034],.048,honey,'ev',7)
      rod(p,[dx,.47,.034],[dx,.562,.034],.05,ink,'ev',7)
    }
    shade(p,[0,.036,0],1.7,1.33,.41)
  }
  const electric=glow(0x00ffad,2.7)
  const shells=[
    new T.InstancedMesh(new T.BoxGeometry(.305,.037,.016),electric,24),
    new T.InstancedMesh(tubeGeometry(roundPath([[-.226,.93,-.045],[-.416,.673,-.094],[-.791,.311,-.156],[-1.101,.259,-.514],[-1.162,.42,-.963],[-1.133,.683,-1.363],[-.93,.723,-1.37]],.225),.035,8),mat(0x14262b),24),
    new T.InstancedMesh(new T.CylinderGeometry(.069,.047,.243,10).rotateZ(Math.PI*.5),mat(0xc0cfd4),24),
    new T.InstancedMesh(new T.BoxGeometry(.423,.042,.011),electric,24),
    new T.InstancedMesh(new T.BoxGeometry(.482,.036,.256),electric,24),
    new T.InstancedMesh(new T.CylinderGeometry(.036,.036,.176,8).rotateX(.478),electric,24),
    new T.InstancedMesh(new T.PlaneGeometry(2.246,1.832).rotateX(-Math.PI*.5),aura(0x22ffbf,.362),24),
  ]
  const offsets:P[]=[[0,.954,-.175],[0,0,0],[-.974,.717,-1.366],[0,1.437,.148],[0,1.524,-.009],[-1.133,.618,-1.321],[0,.058,-.091]]
  const m=new T.Object3D()
  for(let j=0;j<shells.length;j++){
    const seats=shells[j]
    seats.userData.pick='ev'
    plugs.forEach(({x,z,sign:s,depth},i)=>{
      const [dx,dy,dz]=offsets[j]
      m.position.set(x+s*dx,B1+dy,z+s*(depth/2-.04+dz))
      m.rotation.y=s<0?Math.PI:0
      m.updateMatrix()
      seats.setMatrixAt(i,m.matrix)
    })
    seats.computeBoundingSphere()
    g.add(seats)
  }
  // Keep E01 unplugged until the driver has finished parking. E02–24 stay live.
  const first=shells.map(m=>{const at=new T.Matrix4();m.getMatrixAt(0,at);return at})
  const hidden=new T.Matrix4().makeScale(0,0,0)
  let docked=true
  return (v:Frame)=>{
    const parked=v.drive>=.9999
    if(parked!==docked) {
      docked=parked
      shells.forEach((m,i)=>{m.setMatrixAt(0,docked?first[i]:hidden);m.instanceMatrix.needsUpdate=true})
    }
    const count=Math.round(limit(v.evs,0,24))
    for(const m of shells)m.count=count
    electric.emissiveIntensity=v.grid?2.15+.84*Math.sin(v.time*2.65):0
  }
}

function walls(g:Holder) {
  for(const [x,z,w,d] of [[-50,4,.31,80],[62,4,.31,80],[6,-36,112,.31],[6,44,112,.31]]) {
    const alongX=w>d
    const gap=alongX ? z<0 ? [50.81,58.69]:[-44.69,-36.81] : null
    const spans=gap?[[-50,gap[0]],[gap[1],62]]:[[-36,44]]
    for(const [a,b] of spans){
      const xx=alongX?(a+b)/2:x,zz=alongX?z:(a+b)/2
      const ww=alongX?b-a:w,dd=alongX?d:b-a
      box(g,[xx,B1+1.95,zz],[ww,3.9,dd],0xbcc6c6,0,'garage')
      box(g,[xx,B1+.57,zz],[ww+.022,1.14,dd+.022],0x39585c,0,'garage')
      box(g,[xx,B1+1.32,zz],[ww+.024,.185,dd+.024],xx<0?jade:honey,0,'garage')
    }
  }
}

export function parking(g:Holder) {
  const main=group(g,undefined,'garage')
  const shell=group(g,undefined,'garage')
  const floorInk=mat(0x839395,.305,.095)
  deck(main,slab,[slot,pit],B1-.45,B1-.05,0x9ca6aa,'baseSlab')
  deck(main,slab,[slot,pit],B1-.05,B1,floorInk,'wearing')
  carriageways(main)
  const cars=spaces(main)
  columns(main)
  parkedCars(g,main,cars)
  walls(shell)
  const update=chargers(g,main)
  bake(main);bake(shell)
  return (v:Frame)=>{
    shell.visible=v.camera[1]<-1.26||v.place==='site'||v.rise>.01
    update(v)
  }
}
