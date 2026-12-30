import * as T from 'three'
import { build, glow, group, PI, TAU, type Workshop } from './workshop'
import {
  cars, deck, fitFrame, ink, line, nickel, orange, Panels, portals,
  railY, ruby, steel, warm, white, windowFrame, type Finishes, type Mark,
} from './metro-kit'
import { trainElevation } from './metro-elevation'
import { Riders } from './metro-people'

const bays=[-4,0,4], bogies=[-6.17,6.17], wheelR=.396
const axleSites=bogies.flatMap(x=>[x-.994,x+.994])

function trucks(c:Workshop,mobile:boolean) {
  c.box(0,.878,0,16.87,.246,2.723,0x233342,'black')
  for(const x of [-3.34,0,3.34]){
    c.box(x,.55,0,3.081,.544,2.216,0x374c59,'wall')
    c.box(x,.51,1.148,2.882,.389,.109,steel,'steel')
    for (let k=0;k<4;k++) {
      const u=x-1.048+k*.704
      c.box(u,.512,1.219,.648,.354,.04,k%2?0x495a62:0x657783,'paint')
      c.box(u-.19,.511,1.244,.036,.073,.036,ink)
      if(!mobile)for(let j=0;j<5;j++)c.box(u+.065,.411+j*.051,1.244,.327,.023,.013,0x27343a,'black')
    }
    for(const sign of [-1,1])c.box(x+sign*1.394,.745,1.16,.128,.202,.173,0x25313e)
  }
  for(const x of bogies) {
    c.box(x,.572,0,2.879,.231,1.256,0x213240,'black')
    c.box(x,.668,.964,2.778,.147,.221,0x303e48)
    c.box(x,.432,.941,1.682,.127,.165,0x425361)
    for(const side of [-1,1]) {
      const ax=x+side*.994, spring=x+side*.438
      c.box(ax,.416,1.037,.361,.256,.171,0x64707b,'paint')
      c.rod([ax,.396,1.087],[ax,.396,1.186],.112,0x303f47,'steel',12)
      c.rod([ax,.396,1.16],[ax,.396,1.207],.057,0x9ea19d,'paint',8)
      c.rod([ax,.409,1.094],[spring,.641,1.094],.048,0x273641,'paint',6)
      c.rod([spring,.476,.956],[spring,.875,.956],.149,0x17212b,'black',9)
      if(!mobile)for(let j=0;j<4;j++)
        c.rod([spring,.514+j*.073,.956],[spring,.548+j*.073,.956],.165,0x566977,'paint',9)
      c.box(ax-side*.313,.478,.868,.107,.211,.199,0x97654a,'wall')
    }
    c.rod([x-1.401,.773,1.159],[x+1.401,.773,1.159],.028,0x927554,'paint',7)
  }
  for(const k of [-1,1]) {
    c.rod([-8.369,.945,k*1.348],[8.369,.945,k*1.348],.051,0x71848f,'steel',8)
    c.box(k*8.552,1.053,0,.354,.231,.768,0x364552,'steel')
  }
}

/** Two wheels and their axle use one baked mesh instanced under every bogie.
 * All contact radii are measured from the top face of the rails. */
function wheelsets(parent:T.Group,mobile:boolean) {
  const profile=build(new T.Group(),'Wheel profile',c=>{
    c.rod([0,0,-.947],[0,0,.947],.106,0x63737c,'paint',10)
    for(const s of [-1,1]){
      const disk=(a:number,b:number,r:number,tint:number,n=mobile?16:24)=>{
        c.rod([0,0,a*s],[0,0,b*s],r,tint,'paint',n)
      }
      disk(.63,.657,.417,0x687278)
      disk(.651,.787,wheelR,0x96a4a8)
      disk(.781,.805,.351,0x33434d)
      disk(.803,.827,.253,0x68747b,16)
      disk(.822,.87,.136,0x39444d,12)
      if(!mobile&&s>0)for(let j=0;j<7;j++){
        const u=Math.sin(j*TAU/7)*.199,v=Math.cos(j*TAU/7)*.199
        c.rod([u,v,.822],[u,v,.845],.025,j===0?0xcfaa63:0x33434e,'paint',5)
      }
    }
  })
  const source=profile.children[0] as T.Mesh
  const wheels=new T.InstancedMesh(source.geometry,source.material,cars.length*axleSites.length)
  wheels.name='Axles, treads, wheel flanges and brake discs'
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(wheels)
  const m=new T.Matrix4()
  return (x:number)=>{
    let count=0
    m.makeRotationZ(-x/wheelR)
    for(const offset of cars)for(const axle of axleSites)
      wheels.setMatrixAt(count++,m.setPosition(offset+axle,wheelR,0))
    wheels.instanceMatrix.needsUpdate=true
  }
}

function equipment(c:Workshop,mobile:boolean) {
  for(const k of [-1,1]){
    const x=k*4.97
    c.box(x,4.025,0,3.716,.229,2.179,0x9faeb1,'paint')
    for(let j=0;j<2;j++){
      const u=x-.824+j*1.649
      c.rod([u,4.132,0],[u,4.18,0],.646,0x3a505a,'wall',18)
      const n=mobile?4:7
      for(let i=-n;i<=n;i++){
        const dz=i*.6/n, w=2*Math.sqrt(.404-dz*dz)
        c.box(u,4.192,dz,w,.024,.028,steel,'steel')
      }
    }
    c.box(0,3.921,k*1.197,16.723,.084,.085,0x596f78,'steel')
  }
  for(const x of [-1.24,1.24])for(const z of [-.413,.413]){
    c.rod([x,3.921,z],[x,4.087,z],.079,0x674c41,'paint',7)
    c.box(x,4.103,z,.214,.053,.144,steel)
  }
}

/** Low-profile articulated collector. Its top carbon strip meets the fixed
 * overhead contact wire above the centre car. */
function collector(parent:T.Group) {
  build(parent,'Pantograph and insulators',c=>{
    for(const z of [-.398,.398]){
      c.rod([-1.341,4.112,z],[1.344,4.112,z],.042,0x435561,'paint',7)
      c.rod([-.787,4.109,z],[.793,4.457,z],.047,0x273b4b,'paint',7)
      c.rod([.793,4.457,z],[-.188,4.756,z],.041,0x46515b,'paint',7)
      c.rod([.147,4.211,z],[.731,4.422,z],.026,0x9ba5a6,'paint',7)
    }
    for(const dx of [-.086,.086]){
      const x=-.188+dx
      c.box(x,4.79,.091,.053,.052,1.858,0x3c3941)
      for(const side of [-1,1])c.rod([x,4.792,.091+side*.9],[x,4.646,.091+side*1.174],.024,0x866d55,'paint',7)
    }
    c.rod([.794,4.457,-.453],[.794,4.457,.453],.079,0x48545d,'paint',9)
  })
}

function bench(c:Workshop,x:number,s:number,shade:Mark,mobile:boolean) {
  const z=s*1.047
  shade(x,z,1.456,.807,.93)
  c.box(x,1.409,s*1.151,2.03,.381,.389,0x455663,'wall')
  c.box(x,1.616,z,2.134,.109,.557,0x82959e,'paint')
  for(let j=0;j<4;j++) {
    const u=x+(j-1.5)*.518
    const color=x===4&&j>1?0xba735b:j%2?0x46828b:0x338091
    c.box(u,1.662,z,.503,.095,.496,color)
    c.box(u,1.882,s*1.273,.501,.445,.081,color,'paint',0,s*.137)
    c.rod([u-.25,1.657,s*.804],[u+.25,1.657,s*.804],.054,color,'paint',7)
  }
  c.rod([x-1.049,2.091,s*1.298],[x+1.049,2.091,s*1.298],.031,nickel,'steel',7)
  for(const dir of [-1,1]){
    const a=x+dir*1.084
    c.rod([a,1.222,s*.766],[a,3.293,s*.766],.027,nickel,'steel',8)
    c.rod([a,1.614,s*.766],[a,1.614,s*1.301],.026,nickel,'steel',7)
    c.rod([a,2.146,s*.766],[a,2.146,s*1.329],.031,nickel,'steel',7)
    c.box(a,1.874,z,.034,.463,.482,0x98afb8)
    if(!mobile)for(const h of [1.273,2.144,3.131]) c.rod([a,h,s*.766],[a,h+.071,s*.766],.039,0x739ca6,'paint',7)
  }
}

function surround(c:Workshop,x:number,s:number,frames:T.BufferGeometry[]) {
  fitFrame(c,frames[0],x,2.289,s*1.48,white,s)
  fitFrame(c,frames[1],x,2.289,s*1.462,ink,s)
  fitFrame(c,frames[2],x,2.289,s*1.369,0xd3d5ca,-s)
  c.box(x,1.427,s*1.49,2.348,.184,.027,ruby)
  c.box(x,1.294,s*1.49,2.348,.033,.027,orange)
  c.box(x,1.872,s*1.414,1.969,.037,.137,ink)
  c.box(x,3.058,s*1.414,1.959,.039,.137,0x273640)
}

function cabin(c:Workshop,p:Panels,shade:Mark,mobile:boolean,frames:T.BufferGeometry[]) {
  c.box(0,1.092,0,16.893,.222,2.949,0x839aa3,'paint')
  c.box(0,3.664,0,16.896,.513,2.664,white)
  c.box(0,3.942,0,16.858,.109,2.483,0x8b9fa5,'paint')
  for(const s of [-1,1]){
    c.box(0,3.832,s*1.316,16.858,.259,.266,0xa8b7bd,'paint',0,-s*.747)
    c.box(0,3.578,s*1.39,16.893,.438,.173,white)
    c.box(0,3.486,s*1.481,16.871,.121,.03,ruby)
    c.box(0,3.399,s*1.484,16.855,.021,.025,0xffa358,'light')
    c.box(0,1.058,s*1.475,16.851,.068,.036,0x43515c)
    c.box(0,1.151,s*1.48,16.868,.097,.033,white)
    c.box(0,3.337,s*.941,16.377,.089,.171,warm,'light')
    c.box(0,3.363,s*.554,16.409,.101,.133,0xacc2c4)
    c.rod([-7.802,3.237,s*.427],[7.802,3.237,s*.427],.029,nickel,'steel',9)
    for(const x of bays){
      if(s<0)surround(c,x,s,frames)
      p.glass(x,2.468,s*1.429,2.043,1.192)
      bench(c,x,s,shade,mobile)
      if(s===-1)p.label('route',x,3.18,-1.355,2.052,.211)
      for(let i=-1;i<=1;i++) {
        const u=x+i*.671, a=s*.427
        c.box(u,3.175,a,.045,.144,.024,0x34444b)
        c.box(u,3.244,a,.083,.069,.078,0x30454e)
        const col=i===1?0x46b5ba:0xe0ae58
        for(const k of [-1,1])c.rod([u,3.114,a],[u+k*.087,2.977,a],.015,col,'paint',6)
        c.rod([u-.088,2.977,a],[u+.088,2.977,a],.019,col,'paint',7)
      }
    }
    for(const x of portals) {
      // Only jambs and thresholds cross the door plane. Both sides open to real platforms.
      for(const k of [-1,1]){
        c.box(x+k*.844,2.283,s*1.406,.068,2.157,.168,0x243742)
        c.box(x+k*.891,2.286,s*1.323,.061,2.157,.094,0x9daea9)
        c.box(x+k*.865,2.017,s*1.267,.041,.644,.035,orange)
      }
      c.box(x,1.203,s*1.467,1.663,.031,.176,nickel,'steel')
      c.box(x,1.224,s*1.485,1.578,.014,.081,orange)
      c.box(x,3.362,s*1.496,1.769,.078,.114,0x263745)
      c.box(x,3.336,s*1.372,1.644,.046,.073,0xffeec9,'light')
      if(s===-1){
        c.box(x,3.288,-1.28,.693,.192,.067,ink)
        p.label('gap',x,3.288,-1.239,.643,.156)
      }
    }
    for(const k of [-1,1]){
      const x=k*7.633
      c.box(x,2.309,s*1.422,1.624,2.196,.131,white)
      c.box(x,2.517,s*1.491,1.023,1.157,.039,0x1b323e)
      c.box(x,2.53,s*1.516,.913,1.038,.019,0x315365,'glass')
      c.box(x,1.426,s*1.499,1.626,.184,.029,ruby)
      c.box(x,1.297,s*1.499,1.626,.031,.027,orange)
      c.box(x,2.372,s*1.336,1.431,1.469,.079,0x283b41)
      if(s===-1)p.label(k===1?'map':'poster',x,2.38,-1.291,.932,1.323)
    }
  }
  c.box(0,3.649,1.513,2.459,.347,.056,ink)
  p.label('led',0,3.65,1.548,2.371,.307)
  p.label('fleet',0,1.674,1.501,1.084,.269)
  p.label('access',4,1.662,1.5,.394,.277)
  for(const s of [-1,1]){
    c.box(s*8.351,2.286,0,.189,2.214,2.872,0xb0c0c4)
    c.box(s*8.214,2.258,0,.083,2.037,1.105,0x425660)
    c.box(s*8.168,2.47,0,.029,.969,.875,0x263d46,'glass')
  }
}

function doors(parent:T.Group,side:number,m:Finishes) {
  const wing=group(parent,side<0?'Left door leaves':'Right door leaves')
  const p=new Panels()
  const face=windowFrame(.812,2.132,.612,1.094,.101,.213)
  const seal=windowFrame(.804,2.114,.546,1.021,.074,.213)
  build(wing,'Pocket door panels',c=>{
    for(const origin of cars)for(const x of portals)for(const s of [-1,1]){
      const u=origin+x+side*.411
      fitFrame(c,face,u,2.284,s*1.554,0xb7c6ca,s)
      fitFrame(c,seal,u,2.284,s*1.547,0x101e29,s)
      fitFrame(c,face,u,2.284,s*1.521,0x9caeb2,-s)
      p.glass(u,2.497,s*1.537,.605,1.076)
      c.box(u-side*.395,2.286,s*1.542,.033,2.134,.08,ink)
      c.box(u+side*.396,2.284,s*1.542,.026,2.132,.064,0x879ba2)
      c.box(u,1.43,s*1.561,.798,.182,.023,ruby)
      c.box(u,1.298,s*1.56,.796,.029,.022,orange)
      c.box(u,1.238,s*1.553,.791,.039,.031,0x4a5659)
      if(s===1)p.label('door',u,1.816,1.563,.288,.094)
    }
  })
  p.finish(wing,m,true)
  return wing
}

function couplings(parent:T.Group,mobile:boolean) {
  build(parent,'Gangway bellows and driving cabs',c=>{
    for(const s of [-1,1]){
      const mid=s*8.815, nose=s*26.062
      c.box(mid,2.338,0,.822,2.468,2.421,ink)
      for(let i=-3;i<=3;i++){
        c.box(mid+i*.102,2.341,0,.046,2.531,2.576,0x394650)
      }
      // Only the ends of the consist have a windscreen and headlights.
      c.box(nose,2.331,0,.268,2.445,2.83,0xa5b9c0)
      c.box(nose+s*.166,2.681,0,.119,1.451,2.702,0x193140,'glass',-s*.157)
      c.box(nose+s*.19,1.864,0,.093,.124,2.719,ruby)
      c.box(nose+s*.192,1.382,0,.183,.26,2.622,0x47565d)
      for(const dir of [-1,1]){
        c.box(nose+s*.236,1.691,dir*.982,.117,.143,.453,s>0?0xe6fbff:0xff3123,'light')
        if(!mobile)c.rod([nose+s*.297,2.054,dir*.871],[nose+s*.184,2.64,dir*.421],.018,0x17262e,'paint',6)
      }
    }
  })
}

function load(riders:Riders,offset:number,style:number,mobile:boolean,shade:Mark) {
  riders.offset=offset
  const seats=(style===1?[-4.74,-3.75,-.76,.742,3.266,4.224]:style===0?[-4.26,-3.73,-.258,3.727]:[-3.776,.265,3.251,4.235])
  const local:Mark=style===1?shade:()=>{}
  for(const [i,x] of seats.entries()) {
    if(mobile&&i%3===1)continue
    riders.person(x,-1.043,0,i%3?'seated':'reading',i+style*4,local)
  }
  riders.person(.45,.209,0,'riding',style*2+2,local)
  if(!mobile || style===1){
    riders.person(-3.531,.209,0,'riding',style*2+1,local)
    riders.person(4.716,-.023,-.538,'phone',style+3,local)
  }
  if(!mobile){
    riders.person(-4.738,1.052,PI,'reading',style+5,local)
    riders.person(-7.49,-.355,1.284,'waiting',style+1,local)
    riders.person(7.485,-.189,-1.663,'phone',style+8,local)
  }
}

/** The three bodies share windows, signs, floor and running gear. Cull the
 * individual carriages before filling their five shared instance buffers. */
function consist(set:T.Group,prototype:T.Group) {
  prototype.updateMatrixWorld(true)
  const batches:{mesh:T.InstancedMesh; poses:T.Matrix4[]}[]=[]
  prototype.traverse(part=>{
    if(!(part instanceof T.Mesh)) return
    const mesh=new T.InstancedMesh(part.geometry,part.material,cars.length)
    mesh.name=part.name
    mesh.renderOrder=part.renderOrder
    mesh.frustumCulled=false
    const poses=cars.map(x=>new T.Matrix4().makeTranslation(x,0,0).multiply(part.matrixWorld))
    set.add(mesh)
    batches.push({mesh,poses})
  })
  const clip=new T.Frustum(),vp=new T.Matrix4()
  const box=new T.Box3()
  let previous=-1
  return (camera:T.PerspectiveCamera,x:number)=>{
    clip.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let visible=0
    for(let i=0;i<cars.length;i++){
      const mid=x+cars[i]
      if(mid< -48.6 || mid>89)continue
      box.min.set(mid-8.53,railY,line-1.63)
      box.max.set(mid+8.53,railY+4.25,line+1.63)
      if(clip.intersectsBox(box))visible|=1<<i
    }
    if(previous===visible)return
    previous=visible
    for(const {mesh,poses} of batches){
      mesh.count=0
      for(let i=0;i<cars.length;i++)if(visible&(1<<i))mesh.setMatrixAt(mesh.count++,poses[i])
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      mesh.boundingSphere=null
    }
  }
}

export function rollingStock(parent:T.Group,map:T.Texture,mobile:boolean,m:Finishes) {
  const set=group(parent,'Electric multiple unit')
  const prototype=new T.Group()
  prototype.name='Line 2 passenger car'
  const p=new Panels()
  const frames=[
    windowFrame(2.366,2.211,2.071,1.228,.127,.179),
    windowFrame(2.32,2.18,1.973,1.136,.077,.179),
    windowFrame(2.365,2.214,1.99,1.155,.099,.179),
  ]
  const rims=build(set,'Near-side window surrounds',c=>{
    for(const offset of cars)for(const x of bays)surround(c,offset+x,1,frames)
  })
  const shade=deck(prototype,0,0,16.885,2.945,false,mobile)
  build(prototype,'Aluminium body, seating and running gear',c=>{
    trucks(c,mobile)
    equipment(c,mobile)
    cabin(c,p,shade,mobile,frames)
  })
  p.finish(prototype,m)
  const bodies=consist(set,prototype)
  const travellers=new Riders(mobile)
  cars.forEach((offset,i)=>load(travellers,offset,i,mobile,shade))
  travellers.finish(set)
  couplings(set,mobile)
  collector(set)
  const roll=wheelsets(set,mobile)
  const left=doors(set,-1,m), right=doors(set,1,m)
  const status=new T.InstancedMesh(new T.BoxGeometry(.205,.052,.052),
    new T.MeshBasicMaterial({color:0x61372d,toneMapped:false}),cars.length*portals.length)
  const placement=new T.Matrix4()
  let board=0
  for(const offset of cars)for(const gate of portals)
    status.setMatrixAt(board++,placement.makeTranslation(offset+gate,3.613,1.496))
  status.name='Door interlocks'
  set.add(status)
  const lamps=[-1,1].map(s=>glow(set,map,[26.348,1.693,s*.981],1.3,1,0xfff6de,.3))
  const elevation=trainElevation(set,left,right,rims)
  return (x:number,open:number,camera:T.PerspectiveCamera,height:number)=>{
    set.position.set(x,railY,line)
    left.position.x=-.817*open
    right.position.x=.817*open
    elevation(camera,height)
    status.material.color.setHex(open>=.99?0x60efb9:open>.001?0xffba42:0x56352b)
    roll(x)
    bodies(camera,x)
    for(const h of lamps)h.visible=x+26.3>-39&&x+26.3<79
    set.visible=x>-66.2&&x<106.6
  }
}
