import * as T from 'three'
import { bake,box,group,mat,mesh } from '../kit'
import type { Frame } from '../plan'
import { arrow, chalk, deck, ink, random, steel, surface, type Holder } from './drawing'
import { ground, holes } from './layout'
import { gardenRing } from './gardenLoop'
import { parkedCars,type Parked } from './vehicle'
import { neighbours } from '../plan'

export type Point=[x:number,z:number]
export type Reserve=(x:number,z:number,r:number)=>boolean
const paving=0xd1b99a,walk=0xe9ddc6
function speckle() {
  const n=192,a=new Uint8Array(n*n*4),r=random(661)
  for(let i=0;i<n*n;i++){
    const f=Math.floor(209+r()*45)
    a[4*i]=a[4*i+1]=a[4*i+2]=f;a[4*i+3]=255
  }
  const tex=new T.DataTexture(a,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}
// The lawn is built from many rectangular cut-outs around buildings and
// ramps. Project one continuous, tiled turf texture across their shared edges.
function lawn(root:T.Group){
  const n=256,grain=random(675),pixels=new Uint8Array(n*n*4)
  const noise=Array.from({length:16*16},()=>grain()-.5)
  const value=(x:number,z:number)=>noise[(x&15)+16*(z&15)]
  for(let i=0;i<n*n;i++){
    const x=i%n,z=Math.floor(i/n),u=x/16,v=z/16
    const a=Math.floor(u),b=Math.floor(v),f=u-a,g=v-b
    const w=(value(a,b)*(1-f)+value(a+1,b)*f)*(1-g)+(value(a,b+1)*(1-f)+value(a+1,b+1)*f)*g
    const base=182+grain()*57+w*24
    pixels[i*4]=base+11*w;pixels[i*4+1]=base;pixels[i*4+2]=base-16*w;pixels[i*4+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
  const grass=mat(0x849e62,.971,0,{map})
  const layer=group(root)
  deck(layer,ground,holes,-.02,0,grass,'garden')
  for(const tile of layer.children){
    if(!(tile instanceof T.Mesh))continue
    tile.geometry=tile.geometry.clone()
    const {position,uv}=tile.geometry.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)*tile.scale.x+tile.position.x
      const z=position.getZ(i)*tile.scale.z+tile.position.z
      uv.setXY(i,x/5.9,z/5.9)
    }
  }
}
export function roundLoop(x:number,z:number,rx:number,rz:number,r:number):Point[] {
  const a:Point[]=[]
  for(let corner=0;corner<4;corner++){
    const cx=x+(corner===0||corner===3?1:-1)*(rx-r),cz=z+(corner<=1?1:-1)*(rz-r)
    for(let i=0;i<=7;i++){
      const q=Math.PI*.5*(corner+i/7)
      a.push([cx+Math.cos(q)*r,cz+Math.sin(q)*r])
    }
  }
  return a
}
function curve(data:Point[],closed:boolean) {
  const c=new T.CatmullRomCurve3(data.map(([x,z])=>new T.Vector3(x,0,z)),closed)
  c.arcLengthDivisions=Math.ceil(c.getLength()/1.15)
  return c
}
export function ribbon(g:Holder, pts:T.Vector3[], closed:boolean,w:number,offset:number,h:number,col:T.Material|number,name:string){
  const vertices:number[]=[],uv:number[]=[],idx:number[]=[]
  const n=pts.length-1
  for(let i=0;i<=n;i++) {
    const p=pts[i]
    const prev=pts[i===0?closed?n-1:0:i-1],next=pts[i===n?closed?1:n:i+1]
    const dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1
    for(const a of [offset-w*.5,offset+w*.5]){
      const x=p.x+dz/len*a,z=p.z-dx/len*a
      vertices.push(x,h,z);uv.push(x/5,z/5)
    }
    if(i===n)break
    const j=i*2
    idx.push(j,j+2,j+1,j+1,j+2,j+3)
  }
  const b=new T.BufferGeometry()
  b.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  b.setAttribute('uv',new T.Float32BufferAttribute(uv,2));b.setIndex(idx);b.computeVertexNormals()
  const m=mesh(g,b,col,undefined,name)
  m.castShadow=false
  return m
}

export function paths(g:Holder){
  const root=group(g), surfaceRoot=group(g)
  const map=speckle()
  const asphalt=mat(0x52626a,.785,.057,{map})
  const pavingStone=mat(paving,.736,.026,{map})
  asphalt.userData.live=true
  deck(root,ground,holes,-.95,-.886,0x665f56,'garden')
  deck(root,ground,holes,-.886,-.14,0x806249,'garden')
  deck(root,ground,holes,-.14,-.02,0x777958,'garden')
  lawn(root)
  // Three-dimensional restraint at the cut soil edge.
  for(const x of [-63.96,75.96])box(root,[x,-.043,-12],[.086,.224,132],0x9f947f,0,'garden')
  for(const z of [-77.96,53.96])box(root,[6,-.043,z],[140,.224,.086],0x9f947f,0,'garden')

  const exclusion:{x:number;z:number;r:number}[]=[]
  const path=(line:Point[],width:number,road:boolean,loop=false,y=road?.046:.026)=>{
    const c=curve(line,loop)
    const ps=c.getSpacedPoints(Math.max(10,Math.ceil(c.getLength()/(road?1:.68))))
    const name=road?'road':'garden'
    ribbon(root,ps,loop,width,0,y,road?asphalt:pavingStone,name)
    for(const sign of [-1,1]) {
      ribbon(root,ps,loop,.168,sign*width*.495,y+.008,walk,name)
      if(road)ribbon(root,ps,loop,.088,sign*(width*.5-.352),y+.012,0xefe5d1,name)
    }
    if(road&&c.getLength()>25) {
      for(let i=1;i<ps.length-2;i+=4)ribbon(root,ps.slice(i,i+3),false,.092,0,y+.009,0xf1d092,'road')
    }
    ps.forEach(p=>exclusion.push({x:p.x,z:p.z,r:width*.5+.3}))
  }
  path(roundLoop(6.25,-10.35,61.28,59.8,8.24),7.05,true,true)
  path([[-55,-41.74],[-26,-41.74],[14,-41.74],[67.6,-41.74]],6.05,true,false,.066)
  path([[-54.9,-21.5],[-30,-21.5],[-15.5,-21.5],[11.4,-21.5],[25.3,-21.5],[30.51,-19.93],[32.36,-15.04],[32.36,12.65],[32.36,34.57],[32.36,49.51]],6.38,true,false,.08)
  path([[-15.5,-41.74],[-15.5,-21.46],[-15.5,2.2],[-19.6,17.38],[-15.5,34.58],[-15.5,49.51]],5.76,true,false,.092)
  path([[-32.53,34.6],[-21,34.6],[-1,34.6],[32,34.6],[67.6,34.6]],6.71,true,false,.108)
  path([[-40.75,44.4],[-40.75,49.8]],7.39,true,false,.017)
  path([[54.75,-41.87],[54.75,-36.4]],7.39,true,false,.017)
  // Pedestrian links into entrance porches, then the winding loop through the rain garden.
  for(const [x,z] of [[0,-13.21],[-35,-11.51],[47,-9.7],[-18,-62.5],[28,-62.5]]){
    const end=z<-36?-70: -21.5
    if(x===47)path([[47,z],[45.65,-13.87],[39.65,-17.46],[32.9,-18.58]],2.58,false)
    else path([[x,z],[x-.41,(z+end)/2],[x,end]],2.97,false)
  }
  path([[-43,-39.5],[-42.2,-35.4],[-35.9,-30.7],[-23.8,-31.53],[-14.7,-28.3],[4.03,-35.52],[16.42,-30.42],[30.32,-30.24],[39.87,-27.68],[46.82,-21.65],[47.35,-15.34]],2.014,false)
  path([[-4.6,-40.59],[-6.91,-33.09],[-4.49,-25.21],[0,-21.5]],2.1,false)
  path([[-2.11,-15.1],[-8.93,-13.56],[-10.09,-4.23],[-9.28,6.85],[-4.71,16.06],[1.11,19.439]],2.39,false,false,.031)
  path([[22.1,-19.8],[22.5,-9.04],[22.1,4.491],[23.622,12.158],[19.831,18.28],[16.915,19.94]],2.34,false,false,.03)
  path([[10.54,27.38],[13.964,30.53],[14.216,34.61]],2.33,false,false,.033)
  path([[-33.81,5.047],[-28.88,11.01],[-25.21,20.631],[-29.2,28.603],[-28.45,33.664]],2.44,false)
  path([[35.6,12.8],[46.125,11.532],[59.937,14.827],[59.184,24.126],[43.012,25.1],[34.2,23.187]],2.741,false)
  path([[26.003,-68.345],[14.882,-62.23],[8.282,-53.215],[6.2,-48.095],[1.455,-42.13]],1.947,false)
  const loop=Array.from({length:49},(_,i)=>new T.Vector3(gardenRing.x+Math.cos(i*Math.PI/24)*gardenRing.rx,0,gardenRing.z+Math.sin(i*Math.PI/24)*gardenRing.rz))
  ribbon(root,loop,true,2.013,0,gardenRing.y,walk,'garden')
  for(const s of [-1,1])ribbon(root,loop,true,.058,.822*s,.048,steel,'garden')
  loop.forEach(p=>exclusion.push({x:p.x,z:p.z,r:3.118}))
  for(let i=0;i<8;i++){
    for(const [x,z,axis] of [[0,-21.42,0],[24,-21.42,0],[-15.48,-27.07,1],[32.34,10,1],[14.21,34.57,0]]){
      const offset=(i-3.5)*.642
      surface(root,[x+(axis?offset:0),.141,z+(axis?0:offset)],axis?.31:2.281,axis?2.281:.31,chalk,'road')
    }
  }
  for(const [x,z,dir] of [[-38.99,48.4,0],[53,-40.63,Math.PI],[34.01,18.27,0],[30.76,3.69,Math.PI],[-32.3,-19.97,-Math.PI/2],[59.5,36.14,-Math.PI/2],[-56.65,2.421,Math.PI]])arrow(root,[x,.146,z],dir,2.38,chalk,'road')
  // Grated inlet at the depression along the street.
  box(root,[-21,.115,31.2],[1.187,.11,.744],ink,0,'gully')
  for(let j=0;j<16;j++)box(root,[-21.528+j*.071,.184,31.2],[.028,.034,.684],steel,0,'gully')
  for(const z of [30.85,31.53])box(root,[-21,.174,z],[1.161,.044,.043],0x7c8d91,0,'gully')
  for(const x of [-23.8,-21.575,-19.365]){
    surface(root,[x,.102,28.664],1.98,4.351,0x62737b,'road')
    surface(root,[x+1.049,.124,28.69],.044,4.389,chalk,'road')
  }
  const streetCars:Parked[]=[
    {x:-23.768,z:28.623,estate:true,sign:-1,kind:'car',tint:0},
    {x:-19.317,z:28.707,estate:false,sign:1,kind:'car',tint:1},
  ]
  for(const [i,x,z] of [[2,19,-37.221],[4,22,-37.221],[6,25,-37.221],[5,28,-37.221],[8,-45.3,-25.58],[7,-42.65,-25.58]]){
    streetCars.push({x,z,estate:i%3===0,sign:z<-30?-1:1,kind:'car',tint:i})
    surface(root,[x,.068,z],2.53,5.15,0x90948e,'road')
    exclusion.push({x,z,r:2.66})
  }
  const cars=group(g),shadows=group(cars)
  cars.position.y=5.314
  parkedCars(cars,shadows,streetCars)
  bake(shadows)
  const pond=mat(0x718e94,.113,.195,{transparent:true,depthWrite:false,opacity:.6})
  const puddle=mesh(surfaceRoot,new T.CircleGeometry(.5,36),pond,[-21,.185,33],'road')
  puddle.rotation.x=-Math.PI/2
  const bounded=(x:number,z:number,r:number,a:number,b:number,c:number,d:number)=>x+r>a&&x-r<b&&z+r>c&&z-r<d
  const reserve:Reserve=(x,z,r)=>{
    if(x-r< -63.7||x+r>75.7||z-r< -77.5||z+r>53.7)return false
    if(holes.some(([a,b,c,d])=>bounded(x,z,r+.612,a,b,c,d)))return false
    if(neighbours.some(([u,,v])=>bounded(x,z,r+.355,u-11.56,u+11.56,v-8.1,v+8.3)))return false
    if(bounded(x,z,r,-32.4,-16.31,25.143,31.38)||bounded(x,z,r,-22.9,-21,-13.9,-11.42))return false
    if(Math.hypot((x-9)/1.2,z-21)<6.9+r)return false
    if(exclusion.some(p=>(p.x-x)**2+(p.z-z)**2<(r+p.r)**2))return false
    exclusion.push({x,z,r})
    return true
  }
  bake(root)
  return {reserve,update(v:Frame) {
    asphalt.roughness=.754-.531*v.wet
    pond.opacity=.52+.23*v.wet
    puddle.visible=v.street>.0001
    puddle.position.y=.148+Math.min(v.street,.4)
    const gain=Math.min(1,Math.sqrt(Math.max(0,v.street)/.043))
    puddle.scale.set(20.3*gain,5.796*gain,1)
  }}
}
