import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, shade } from '../kit'
import { B1, type Frame, type P } from '../plan'
import { Faces, aura, glow, ink, limit, surface, type Holder } from './drawing'
import { carPose } from './drive'
import { cockpit } from './cabin'

const rim=0xc4cfce, tire=0x1d2428, black=0x10202a, wind=0x264454, shell=0xffffff
export const paints=[0xe6e1d7,0x536774,0xd7e4df,0xe5e8e7,0x384456,0x336868,0xc77b59,0xb7c0c0,0xf9f0de,0xa3adba,0x596969,0x9f4342,0x213742]
type Station=[z:number,half:number,sill:number,top:number]

/** Body and trim share sections. The paint can vary at each parking space. */
export function carShapes(estate:boolean,hero=false) {
  const body=new Faces(), trim=new Faces()
  const length=estate?2.29:2.23
  const tail=estate?1.6:1.45
  const m=estate?.915:.89
  const side:Station[]=[
    [-length,.71,.27,.80],[-length+.13,m*.97,.21,.92],
    [-1.36,m,.17,.94],[-.18,m*.996,.16,.91],
    [1.36,m,.16,.84],[length-.18,m*.95,.20,.74],[length,.695,.265,.65],
  ]
  const parts=side.map(([z,w,l,h]):P[]=>[
    [-w*.86,l,z],[w*.86,l,z],[w,.46,z],[w*.99,h-.116,z],
    [w*.89,h,z],[0,h+.032,z],[-w*.89,h,z],[-w*.99,h-.116,z],[-w,.46,z],
  ])
  const outer=(g:Faces,rows:P[][],colors:number[],gain:number[])=>{
    for(let i=0;i<rows.length;i++) {
      const a=rows[i],b=rows[i+1]
      for(let j=0;j<a.length;j++) {
        const k=(j+1)%a.length
        if(b) g.quad(a[j],a[k],b[k],b[j],colors[j],gain[j],gain[j]*(1-(i%2)*.05))
        if(i===0)g.tri([0,(a[0][1]+a[Math.floor(a.length/2)][1])*.5,a[0][2]],a[k],a[j],colors[j])
        if(!b)g.tri([0,(a[0][1]+a[Math.floor(a.length/2)][1])*.5,a[0][2]],a[j],a[k],colors[j])
      }
    }
  }
  outer(body,parts,Array(9).fill(shell),[.18,.58,.96,1.24,1.12,1.12,1.24,.96,.58])
  const glass:Station[]=[
    [estate?-1.98:-1.68,.755,.884,.958], [estate?-1.69:-.952,.788,.87,tail-.065],
    [-.24,.785,.865,tail], [.40,.79,.84,tail-.05], [1.226,.74,.78,.90],
  ]
  const canopy=glass.map(([z,w,h,t]):P[]=>[
    [-w,h,z],[w,h,z],[w*.81,t-.036,z],[0,t,z],[-w*.81,t-.036,z],
  ])
  outer(trim,canopy,[black,wind,0x314958,0x314958,wind],[.6,.86,1.05,1.12,.88])
  for(const s of [-1,1]) {
    for(let i=0;i<canopy.length-1;i++){
      const a=canopy[i], b=canopy[i+1]
      const edge=s===1?2:4
      const apron=s===1?1:0
      const plus=(p:P,x:number,y:number,z=0):P=>[p[0]+s*x,p[1]+y,p[2]+z]
      const a1=a[edge],b1=b[edge]
      if(i===1||i===2) {
        const insideA=plus(a1,-.054,.025),insideB=plus(b1,-.054,.025)
        if(s>0)body.quad(plus(a1,.012,.011),insideA,insideB,plus(b1,.012,.011),shell)
        else body.quad(plus(b1,.012,.011),insideB,insideA,plus(a1,.012,.011),shell)
      }
      const aa=a[apron],bb=b[apron]
      const aL=plus(aa,.012,.04),bL=plus(bb,.012,.04)
      const aH=plus(a1,.012,.015),bH=plus(b1,.012,.015)
      if(s>0) {
        trim.quad(plus(aa,.018,0),aL,bL,plus(bb,.018,0),black)
        body.quad(aH,plus(aH,-.05,.005),plus(bH,-.05,.005),bH,shell)
      } else {
        trim.quad(plus(bb,.018,0),bL,aL,plus(aa,.018,0),black)
        body.quad(bH,plus(bH,-.05,.005),plus(aH,-.05,.005),aH,shell)
      }
      if(i<3) {
        const depth=i===0?.18:.056
        const A=plus(bb,.008,.018,-depth),B=plus(b1,.008,0,-depth)
        const C=plus(b1,.011,.01,depth*.45),D=plus(bb,.011,.02,depth*.45)
        if(i===1) {
          if(s>0)trim.quad(A,B,C,D,black);else trim.quad(D,C,B,A,black)
        } else {
          if(s>0)body.quad(A,B,C,D,shell);else body.quad(D,C,B,A,shell)
        }
      }
    }
    // Lamps sweeping around the corners, and inset wheel faces.
    const panel=(a:P,b:P,h:number,color:number,invert=false)=>{
      const c:P=[b[0],b[1]+h,b[2]],d:P=[a[0],a[1]+h,a[2]]
      if(invert)trim.quad(b,a,d,c,color)
      else trim.quad(a,b,c,d,color)
    }
    panel([s*.38,.52,length+.009],[s*.70,.54,length+.009],.075,0xe3f8ff,s<0)
    panel([s*.70,.54,length+.009],[s*.84,.585,length-.13],.07,0xd3edff,s<0)
    panel([s*.32,.571,-length-.008],[s*.70,.57,-length-.008],.106,0xd53224,s>0)
    panel([s*.70,.57,-length-.008],[s*.85,.61,-length+.105],.10,0xb22e26,s>0)
    panel([s*(m+.006),.17,-1.02],[s*(m+.006),.17,1.02],.056,tire,s>0)
    for(const z of [1.36,-1.36]) {
      const n=hero?24:9, outer=.935, inner=.71
      const point=(x:number,r:number,a:number):P=>[s*x,.328+r*Math.sin(a),z+r*Math.cos(a)]
      for(let j=0;j<n;j++) {
        const a=-s*j*Math.PI*2/n,b=-s*(j+1)*Math.PI*2/n
        const a1=point(outer,.33,a),b1=point(outer,.33,b),p1=point(outer+.002,.214,a),q1=point(outer+.002,.214,b)
        trim.quad(b1,a1,point(inner,.33,a),point(inner,.33,b),tire)
        trim.quad(a1,b1,q1,p1,tire)
        trim.tri([s*(outer+.002),.328,z],p1,q1,rim)
        if(hero||j%2===0) trim.tri(point(outer+.003,.1,a),point(outer+.003,.186,a),point(outer+.003,.186,b),ink)
      }
    }
  }
  const bumper=(z:number,bottom:number,top:number,width:number,col:number)=>{
    const d=Math.sign(z)*width
    trim.quad([-d,bottom,z],[d,bottom,z],[d,top,z],[-d,top,z],col)
  }
  bumper(length+.012,.294,.466,.56,black)
  bumper(length+.018,.32,.432,.21,0x417d92)
  bumper(-length-.009,.286,.38,.61,black)
  bumper(-length-.012,.45,.555,.21,0x3d7e94)
  return { body:body.geometry(),trim:trim.geometry() }
}

export interface Parked { x:number; z:number; sign:number; tint:number; estate:boolean; kind:string }
export function parkedCars(g:Holder,shadeGroup:Holder,cars:Parked[]) {
  for(const estate of [false,true]) {
    const slots=cars.filter(c=>c.estate===estate)
    if(!slots.length)continue
    const shapes=carShapes(estate)
    for(const part of ['body','trim'] as const) {
      const m=new T.InstancedMesh(shapes[part],mat(shell,part==='body'?.3:.225,part==='body'?.19:.26,{vertexColors:true}),slots.length)
      const temp=new T.Object3D()
      m.castShadow=true;m.receiveShadow=true
      m.userData.names=slots.map(s=>s.kind)
      for(let i=0;i<slots.length;i++) {
        const c=slots[i]
        temp.position.set(c.x,B1+.008,c.z)
        temp.rotation.y=c.sign<0?Math.PI:0
        temp.scale.set(1-.023*(c.tint%3),1+.018*((c.tint%5)-2),1-.025*(c.tint%3))
        temp.updateMatrix()
        m.setMatrixAt(i,temp.matrix)
        if(part==='body'){
          m.setColorAt(i,new T.Color(paints[c.tint%paints.length]))
          shade(shadeGroup,[c.x,B1+.023,c.z],3.7,7.1,.58)
        }
      }
      m.computeBoundingSphere()
      g.add(m)
    }
  }
}

export function familyCar(g:Holder) {
  const sedan=group(g,undefined,'car'), detail=group(sedan)
  const shapes=carShapes(false,true), paint=0x198990
  mesh(sedan,shapes.body,mat(paint,.19,.32,{vertexColors:true}))
  mesh(sedan,shapes.trim,mat(shell,.24,.36,{vertexColors:true}))
  const front=glow(0xe3fbff,1.5),back=glow(0xff2d0a,.6)
  for(const s of [-1,1]){
    box(detail,[s*.89,.933,.704],[.21,.092,.119],paint,.044)
    box(detail,[s*.938,.933,.66],[.113,.065,.034],0x80aab9,.013)
    for(const z of [-.84,.24])box(detail,[s*.896,.782,z],[.024,.037,.21],rim,.01)
    for(const z of [-1.36,1.36])rod(detail,[s*.938,.328,z],[s*.951,.328,z],.08,ink)
    for(const x of [-.21,.48]) {
      pipe(detail,[[s*.881,.847,x],[s*.895,.71,x-.02],[s*.892,.441,x-.032],[s*.852,.201,x-.025]],.009,ink,'car',.024,4)
    }
    box(detail,[s*.54,.557,2.247],[.303,.039,.014],front,.005)
    box(detail,[s*.50,.623,-2.246],[.352,.046,.015],back,.005)
  }
  box(detail,[0,.619,-2.243],[.66,.024,.014],back,.004)
  box(detail,[0,.433,-2.245],[.48,.113,.018],0x57857e,.008)
  shade(detail,[0,.027,0],3.65,7.01,.58)
  const beam=aura(0xfff3c6,.31)
  for(const s of [-1,1])surface(detail,[s*.56,.032,3.74],3.2,6.45,beam)
  bake(detail)

  const {dash,update}=cockpit(g,paint)
  return (v:Frame)=>{
    const {x,y,z,pitch,yaw}=carPose(v.drive)
    const close=Math.hypot(x-v.camera[0],y+1.15-v.camera[1],z-v.camera[2])<1.06
    const cabin=close&&v.place==='drive'
    sedan.visible=!cabin
    dash.visible=cabin
    if(cabin)update(v)
    const car=cabin?dash:sedan
    car.position.set(x,y+.018,z)
    car.rotation.set(pitch,yaw,0,'YXZ')
    front.emissiveIntensity=v.drive>.998?.15:2.9
    back.emissiveIntensity=v.drive>.93?1.8:.62
    beam.opacity=.36*limit(1-(v.drive-.91)*12)
  }
}
