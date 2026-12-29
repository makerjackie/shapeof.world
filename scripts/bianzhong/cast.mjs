// Generate the shell, studs, handle, animal suspension and mallet.
// node scripts/bianzhong/cast.mjs [--draft]
import { CatmullRomCurve3, Vector3 } from 'three'
import { BELL, bosses, profile } from '../../src/components/experiences/worlds/bianzhong/model.ts'
import { bake, pack } from './bake.mjs'

const pi=Math.PI, tau=pi*2, {cos,sin}=Math
const vec=(...args)=>new Vector3(...args)
const up=vec(0,1,0), forward=vec(0,0,1)
const part=()=>({vertices:[],indices:[]})
const wall=[], interior=part(), studs=part(), fitting=part(), mallet=part()
const surface=(p, kind=4, wear=0, u=0,v=0,angle=0,h=1) => ({p,kind,wear,u,v,angle,h})
const draft=process.argv.includes('--draft')

// Order is increasing azimuth, then increasing height. Share normals across
// the texture seam but keep the two copies of its texture coordinates.
function grid(part,cols,rows,closed,make) {
  const {indices,vertices}=part, offset=vertices.length
  const id=(i,j)=>offset+j*(cols+1)+i
  const p=(i,j)=>vertices[id(i,j)].p
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    vertices.push(make(i/cols,j/rows,i,j))
    if(i*j){
      const a=id(i-1,j-1), b=a+1, c=id(i,j),d=c-1
      indices.push(a,b,d,d,b,c)
    }
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const left=i>0?i-1:closed?cols-1:0, right=i<cols?i+1:closed?1:cols
    const a=p(i,j)
    const du=p(right,j).clone().sub(a).normalize().add(a.clone().sub(p(left,j)).normalize())
    const dv=p(i,Math.min(rows,j+1)).clone().sub(a).normalize().add(a.clone().sub(p(i,Math.max(0,j-1))).normalize())
    const v=vertices[id(i,j)]
    v.normal=du.cross(dv).normalize()
    if(v.normal.lengthSq()<.01) v.normal=up.clone()
  }
}

// Wall thickness and the flare of the two xian are part of the solid. The
// outer and inner lips share the exact boundary and normal at the join.
function shellPoint(angle,t,offset,drop=0){
  const {x,y,z}=profile(angle,t,offset)
  return vec(x,y+drop,z)
}
const segments=156
for(let face=0;face<2;face++) {
  const az=u=>(u-.5)*pi+face*pi
  // Rounded arch into a recessed interior. No face covers the mouth.
  const thick=BELL.thickness
  const path=Array.from({length:53},(_,i)=>[.983*(1-i/53),-thick,0,.025])
  path.push([.013,-thick,0,.05],[0,-thick,.0038,.12],[0,-thick+.0008,.0018,.35],
    [0,-thick+.003,.00015,.8],[0,-.012,0,.39],[0,-.006,0,.55],
    [0,-.003,0,.81],[0,-.001,.00075,.94],[0,-.00025,.0018,.83],[0,0,.0032,.51])
  const innerStart=interior.vertices.length
  grid(interior,segments,path.length-1,false,(u,v,i,j)=>{
    const angle=az(u),[t,offset,drop,wear]=path[j]
    const ribs=.003*Math.pow(Math.abs(cos(4*angle)),16)*Math.max(0,Math.min(1,(t-.04)*10,(.59-t)*8))
    const pos=shellPoint(angle,t,offset-ribs,drop)
    return surface(pos,1,wear,u,1-pos.y,angle,t)
  })

  const outer=[[0,0,.0032,.51],[0,0,.0040,.40]]
  for(let i=1;i<=144;i++){
    const t=.008+i*(.985/144)
    outer.push([t,0,0,.027])
  }
  outer.push([.995,-.0003,0,.34],[.998,-.0013,0,.70],[.9995,-.003,0,.76],[1,-.0052,0,.58])
  const outside=part()
  grid(outside,segments,outer.length-1,false,(u,v,i,j)=>{
    const angle=az(u),[t,offset,drop,wear]=outer[j]
    const pos=shellPoint(angle,t,offset,drop)
    return surface(pos,0,wear,u,1-pos.y,angle,t)
  })
  // The two faces are cast from matching halves. Their joins lie along
  // the two narrow ridges, away from the point of either strike.
  for(let j=0;j<outer.length;j++) for(const i of [0,segments]) {
    const point=outside.vertices[j*(segments+1)+i]
    point.normal.z=0
    point.normal.normalize()
  }
  for(let i=0;i<=segments;i++){
    const v=interior.vertices[innerStart+(path.length-1)*(segments+1)+i]
    const other=outside.vertices[i]
    v.normal.add(other.normal).normalize()
    other.normal.copy(v.normal)
  }
  for(let j=0;j<path.length;j++)for(const i of [0,segments]){
    const v=interior.vertices[innerStart+j*(segments+1)+i]
    v.normal.z=0
    v.normal.normalize()
  }
  wall[face]=outside
  // Top and the underside of the crown.
  for(const sign of [1,-1]) {
    grid(interior,segments,11,false,(u,v,i,j)=>{
      const k=sign===1 ? v:1-v, angle=az(u)
      const p=shellPoint(angle,sign===1?1:.983,sign===1?-.0052:-thick)
      p.x*=1-k; p.z*=1-k
      p.y+=(sign===1?.002:0)+.003*sin(pi*k)
      if(sign===1 && j===0)p.y=1
      return surface(p,sign===1?2:1,j===0?.38:0,p.x*1.7+.5,p.z*1.7+.5)
    })
  }
}

// Turned parts. In a profile each row gives radius, axial position, edge
// wear and (optionally) a separate decorative treatment.
function turn(part,base,axis,path,segments=32,kind=4,anchor=null,flute=0) {
  const a=axis.clone().normalize()
  const ex=(Math.abs(a.y)>.96 ? forward : up).clone().cross(a).normalize()
  const ez=a.clone().cross(ex)
  grid(part,segments,path.length-1,true,(u,v,i,j)=>{
    const [r,t,wear=0,style=kind]=path[j], angle=tau*u
    const radius=r*(1+flute*cos(8*angle))
    const p=base.clone().addScaledVector(a,t)
      .addScaledVector(ex,radius*cos(angle)).addScaledVector(ez,radius*sin(angle))
    return surface(p,style,wear,u,v,anchor?.angle,anchor?.height)
  })
}

const mei=[
  [.043,-.006,.02],[.043,.001,.12],[.041,.003,.36],
  [.040,.007,.06],[.039,.013,.15],[.0365,.015,.51],
  [.032,.0155,.18],[.031,.017,.27],[.029,.019,.17],
  [.0268,.025,.04],[.025,.045,.08],[.0254,.056,.16],
  [.0288,.061,.36],[.029,.064,.73],[.0278,.066,.48],
  [.021,.068,.23],[.013,.071,.30],[.008,.076,.59],
  [.004,.082,.89],[.001,.083,.94],[.0002,.083,.94],
]
for(const anchor of bosses()) {
  const {x,y,z,nx,nz}=profile(anchor.angle,anchor.height)
  const axis=vec(nx,.107,nz).normalize()
  turn(studs,vec(x,y,z),axis,mei,32,5,anchor,.005)
}

const top=BELL.totalMm/BELL.bodyMm
const yong=[
  [.1,.997,.16],[.101,1.006,.29],[.099,1.011,.48],[.092,1.015,.08],
  [.089,1.03,.12],[.086,1.090,.0],[.089,1.104,.32],
  [.099,1.107,.15],[.106,1.112,.52],[.108,1.116,.32],
  [.108,1.122,.05],[.107,1.165,.13],[.106,1.17,.62],[.102,1.172,.47],
  [.083,1.173,.22],[.079,1.178,.15],[.078,1.19,.09],
  ...Array.from({length:24},(_,i)=>[.0778-i*.00072,1.197+i*(top-1.211)/23,.07,3]),
  [.0615,top-.008,.4],[.061,top-.002,.59],[.0585,top,.64],[.050,top,.39],
  [.048,top-.002,.32],[.047,top-.006,.18],[.046,1.115,.02],[.0002,1.11,.01],
]
turn(fitting,vec(),up,yong,72,6,null,.011)

// Vary the section along a tube, transporting the local basis with the curve.
function castTube(part,path,kind=4,segments=12,steps=28,wear=.19){
  const spline=new CatmullRomCurve3(path.map(([x,y,z])=>vec(x,y,z)))
  const frames=spline.computeFrenetFrames(steps,false)
  grid(part,segments,steps,true,(u,v,i,j)=>{
    const k=v*(path.length-1), k0=Math.min(path.length-2,Math.floor(k))
    const radius=path[k0][3]+(path[k0+1][3]-path[k0][3])*(k-k0)
    const p=spline.getPointAt(v).addScaledVector(frames.normals[j],radius*cos(u*tau))
      .addScaledVector(frames.binormals[j],radius*sin(u*tau))
    return surface(p,kind,wear,u,v)
  })
}
function bead(part,x,y,z,rx,ry,rz,kind=4,wear=.28,n=18){
  grid(part,n,12,true,(u,v)=>{
    const a=tau*u,b=(v-.5)*(pi-.004)
    const p=vec(x+rx*cos(a)*cos(b),y+ry*sin(b),z-rz*sin(a)*cos(b))
    return surface(p,kind,wear,u,v)
  })
}

// Loop modelled as the curved neck of a beast. The eye and mouth are
// separate rounded beads/ridges. A hook goes through the open loop.
castTube(fitting,[[0,1.142,.094,.033],[0,1.15,.135,.032],[0,1.149,.183,.034],
  [0,1.124,.214,.033],[0,1.084,.215,.027],[0,1.05,.198,.027],
  [0,1.037,.141,.026],[0,1.041,.079,.032]],6,28,54,.12)
for(const [y,z] of [[1.142,.111],[1.041,.105]])bead(fitting,0,y,z,.048,.039,.034,6,.12)
bead(fitting,0,1.126,.213,.041,.041,.036,6,.18,32)
bead(fitting,0,1.112,.235,.027,.017,.018,4,.30)
bead(fitting,0,1.102,.251,.011,.006,.006,4,.37)
for(const s of [-1,1]){
  bead(fitting,s*.037,1.126,.218,.009,.014,.009,4,.41)
  bead(fitting,s*.016,1.126,.245,.008,.0048,.004,4,.57)
  bead(fitting,s*.011,1.109,.247,.008,.005,.0065,4,.28)
  castTube(fitting,[[0,1.127,.25,.003],[s*.015,1.136,.246,.0032],
    [s*.032,1.137,.234,.0033],[s*.034,1.13,.224,.0016]],4,9,18,.71)
  castTube(fitting,[[s*.016,1.119,.244,.0018],[s*.018,1.108,.244,.0025],
    [s*.027,1.10,.232,.002],[s*.026,1.093,.213,.0024],
    [s*.023,1.062,.196,.002],[s*.024,1.05,.153,.0016]],4,9,23,.53)
  for(let i=0;i<3;i++){
    castTube(fitting,[[s*(.021-.006*i),1.135,.244,.001],[s*(.015-.005*i),1.148,.241,.0015],
      [s*(.014-.005*i),1.157,.236,.001]],4,7,10,.51)
  }
}
for (let j=0;j<8;j++){
  const a=tau*j/8
  if(j!==0)bead(fitting,.104*sin(a),1.143,.104*cos(a),.017,.02,.017,6,.26)
}
// Forged bronze hook. It turns toward the beam above the picture.
const hook=[
  [-.062,1.121,.158,.011],[-.049,1.097,.158,.014],[0,1.096,.158,.016],
  [.057,1.103,.158,.017],[.073,1.152,.169,.017],[.052,1.215,.181,.019],
  [.005,1.247,.195,.019],[0,1.275,.202,.018],[0,1.32,.219,.018],
]
castTube(fitting,hook,7,20,52,.26)
const sling=vec(0,.96,.28).normalize(), end=vec(0,1.290,.210)
turn(fitting,end,sling,[
  [.001,-.009,.32],[.021,-.009,.41],[.023,.001,.47],[.019,.008,.27],
  [.018,.019,.05],[.024,.025,.56],[.024,.033,.51],[.018,.04,.17],
  [.015,.053,.17],[.015,.497,.18],[.021,.50,.48],[.021,.51,.22],
  [.017,.515,.16],[.017,.817,.15],[.016,2.566,.35]],32,7)
for(let i=0;i<4;i++){
  const a=i*tau/4, x=.012*sin(a), z=.012*cos(a)
  castTube(fitting,[[x,1.339,.225+z,.004],[x,1.59,.299+z,.004],
    [x,1.764,.348+z,.004]],7,7,12,.42)
}

// Rounded, lacquered wooden mallet head, turned about its direction of travel.
// z=0 is the point of contact, and the handle extends out of the picture.
turn(mallet,vec(),forward,[[.0001,0,.06],[.024,.001,.23],[.031,.003,.42],[.033,.006,.4],
  [.033,.021,.25],[.0335,.026,.57],[.0335,.032,.51],[.0315,.034,.13],
  [.029,.09,.11],[.028,.119,.16],[.028,.133,.43],[.026,.137,.30],[.001,.138,.21]],48,8)
turn(mallet,vec(0,0,.081),up,[[.012,-1.05,.15],[.0128,-.963,.18],[.011,-.14,.14],
  [.014,-.07,.31],[.014,-.059,.35],[.016,-.043,.22],[.016,-.031,.39],[.013,-.008,.08]],24,9)

bake([wall[0],wall[1],interior,studs,fitting],draft)
for(const [name,p] of Object.entries({front:wall[0],back:wall[1],inside:interior,studs,handle:fitting,mallet}))await pack(name,p)

