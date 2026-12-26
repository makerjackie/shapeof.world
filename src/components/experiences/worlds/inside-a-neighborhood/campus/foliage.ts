import * as T from 'three'
import { mat } from '../kit'
import type { P } from '../plan'
import { random, type Holder } from './drawing'

const turn=Math.PI*2
const grey=(value:number)=>{
  const v=Math.round(Math.min(255,value))
  return 'rgb('+v+','+v+','+v+')'
}

// Linear greys carry the sunlit and shaded halves of each leaf. Species and
// autumn colour are applied per instance. The foliage map is shared across the site.
function leafSpray(){
  const c=document.createElement('canvas')
  c.width=c.height=384
  const ctx=c.getContext('2d')!,rnd=random(734)
  ctx.translate(192,192)
  ctx.scale(181,181)
  function leaf(x:number,y:number,angle:number,length:number,light:number){
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.scale(length,length*(.61+rnd()*.58))
    for(const side of [-1,1]){
      ctx.fillStyle=grey(light+side*21)
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.bezierCurveTo(.18,.28*side,.72,.19*side,1,-.034)
      ctx.quadraticCurveTo(.42,.031-.01*side,0,0)
      ctx.fill()
    }
    ctx.restore()
  }
  for(let i=0;i<58;i++){
    const a=i*2.4+rnd()*.45,d=.18+Math.sqrt(rnd())*.625
    const x=Math.sin(a)*d,y=Math.cos(a)*d
    const light=127+58*rnd()+i*1.02
    ctx.strokeStyle=grey(light*.57)
    ctx.lineWidth=.009
    ctx.beginPath()
    ctx.moveTo(x*.18,y*.18)
    ctx.lineTo(x,y)
    ctx.stroke()
    for(let j=0;j<13;j++){
      const k=.41+.59*j/13
      leaf(x*k,y*k,Math.PI*.5-a+(j%2?1:-1)*(.52+rnd()*.97),
        .086+rnd()*.129,light-46+rnd()*53)
    }
    leaf(x,y,Math.PI*.5-a,.144+rnd()*.089,light+13)
  }
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return map
}
function bark(){
  const c=document.createElement('canvas')
  c.width=96;c.height=192
  const ctx=c.getContext('2d')!,rnd=random(213)
  ctx.fillStyle=grey(201);ctx.fillRect(0,0,96,192)
  for(let i=0;i<1320;i++){
    ctx.fillStyle=grey(122+rnd()*130)
    ctx.fillRect(rnd()*96,rnd()*208-16,.35+rnd()*1.96,1+rnd()*(i%3?5:29))
  }
  return new T.CanvasTexture(c)
}

// A spray is seen from all sides and from above as the district lifts.
// The first four sprays form the distant silhouette. Only the close-up adds
// the shorter, tilted ones. This changes the draw range without reallocating.
function foliage(){
  const pos:number[]=[],normals:number[]=[],tint:number[]=[],uv:number[]=[],idx:number[]=[]
  const rnd=random(331),n=new T.Vector3()
  for(let i=0;i<7;i++){
    const angle=2.4*i,dx=Math.sin(angle),dz=Math.cos(angle)
    const lean=[.17,1.08,.2,.86,.49,1.41,.34][i]
    const w=.8+rnd()*.163,h=.87+rnd()*.117
    for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const r=.156-t*Math.sin(lean)*h*.5
      const x=dx*r+dz*s*w*.5,z=dz*r-dx*s*w*.5
      const y=t*Math.cos(lean)*h*.5+(i%2?.101:-.092)
      pos.push(x,y,z)
      n.set(x+.13*dx,y+.254,z+.13*dz).normalize()
      normals.push(n.x,n.y,n.z)
      const light=.994+y*.872+rnd()*.187
      tint.push(light+.12*y,light,light-.073*y)
      uv.push((s+1)/2,(t+1)/2)
    }
    const j=4*i
    idx.push(j,j+1,j+2,j,j+2,j+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  return g
}

// Three leaning stems of flowers per clump. Use a distinct, upright habit
// so the rain garden and the entry pots read differently from the hedge.
function flowerBed(){
  const c=document.createElement('canvas')
  c.width=c.height=192
  const ctx=c.getContext('2d')!,rnd=random(871)
  ctx.lineWidth=2
  for(let i=0;i<37;i++){
    const x=6+rnd()*180,y=49+rnd()*104,start=63+rnd()*61
    ctx.fillStyle=i%3===0?'#3a6419':i%3===1?'#163316':'#2a5421'
    ctx.beginPath()
    ctx.moveTo(start,192)
    ctx.quadraticCurveTo(x,111,x,y)
    ctx.quadraticCurveTo(x+9,124,start+4,192)
    ctx.fill()
  }
  for(let i=0;i<13;i++){
    const x=17+rnd()*158,y=15+rnd()*60,r=5+rnd()*6
    ctx.strokeStyle='#486129'
    ctx.beginPath()
    ctx.moveTo(69+rnd()*55,192)
    ctx.quadraticCurveTo(x-6,105,x,y)
    ctx.stroke()
    for(let j=0;j<5;j++){
      const a=j*turn/5+i
      ctx.fillStyle=j%2?'#fff9ee':'#ddd7c9'
      ctx.beginPath()
      ctx.ellipse(x+r*.48*Math.cos(a),y+r*.48*Math.sin(a),r*.55,r*.33,a,0,turn)
      ctx.fill()
    }
    ctx.fillStyle='#ff8317'
    ctx.beginPath();ctx.arc(x,y,r*.285,0,turn);ctx.fill()
  }
  const paint=mat(0xffffff,.929,0,{map:new T.CanvasTexture(c),alphaTest:.33,side:T.DoubleSide})
  const p:number[]=[],uv:number[]=[],idx:number[]=[]
  for(let i=0;i<3;i++){
    const a=i*turn/3,dx=Math.sin(a),dz=Math.cos(a)
    for(const [s,t] of [[-.5,0],[.5,0],[.5,1],[-.5,1]]){
      p.push(dz*s+dx*t*.257,t,-dx*s+dz*t*.257)
      uv.push(s+.5,t)
    }
    const j=4*i
    idx.push(j,j+1,j+2,j,j+2,j+3)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(p,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setIndex(idx)
  shape.computeVertexNormals()
  return {paint,shape}
}

type Plant={at:P;size:P;rotation:T.Quaternion;tint:T.Color}
function batch(parent:Holder,shape:T.BufferGeometry,paint:T.Material,plants:Plant[]){
  const mesh=new T.InstancedMesh(shape,paint,plants.length)
  const tr=new T.Object3D()
  for(const [i,p] of plants.entries()){
    tr.position.fromArray(p.at)
    tr.scale.fromArray(p.size)
    tr.quaternion.copy(p.rotation)
    tr.updateMatrix()
    mesh.setMatrixAt(i,tr.matrix)
    mesh.setColorAt(i,p.tint)
  }
  mesh.castShadow=mesh.receiveShadow=true
  mesh.computeBoundingSphere()
  mesh.userData.pick='garden'
  parent.add(mesh)
  return mesh
}

export function nursery(parent:Holder){
  const branches:Plant[]=[],crowns:Plant[]=[],twigs:Plant[]=[],flowers:Plant[]=[]
  const up=new T.Vector3(0,1,0),rnd=random(642)
  const branch=(a:P,b:P,r:number,small=false)=>{
    const A=new T.Vector3(...a),vec=new T.Vector3(...b).sub(A)
    const at=A.addScaledVector(vec,.5).toArray(),length=vec.length()
    const rotation=new T.Quaternion().setFromUnitVectors(up,vec.normalize())
    const tint=new T.Color(small?0x745039:0x86654c).multiplyScalar(.91+rnd()*.28)
    const list=small?twigs:branches
    list.push({at,size:[r,length+.014,r],rotation,tint})
  }
  const tuft=(at:P,size:P,colour:number,gain=1)=>{
    const tilt=new T.Euler((rnd()-.5)*.29,rnd()*turn,(rnd()-.5)*.31,'YXZ')
    crowns.push({at,size,rotation:new T.Quaternion().setFromEuler(tilt),tint:new T.Color(colour).multiplyScalar(gain)})
  }
  function tree(x:number,z:number,h:number,r:number,colour:number) {
    const width=.84+rnd()*.38,spin=rnd()*turn,dx=(rnd()-.5)*.37,dz=(rnd()-.5)*.3
    const base:P=[x+dx*.48,h*.343,z+dz*.48],top:P=[x+dx,h*.81,z+dz]
    const heel:P=[x,.172,z]
    branch([x,0,z],heel,r*.095)
    branch(heel,base,r*.069)
    branch(base,top,r*.047)
    tuft([x+dx,h*.712,z+dz],[r*1.62,h*.483,r*1.59],colour,.88)
    for(let j=0;j<6;j++){
      const side=spin+j*2.4,reach=r*(.465+rnd()*.31)*width
      const u=Math.sin(side)*reach,v=Math.cos(side)*reach
      const y=h*(.565+rnd()*.205),tx=x+u,tz=z+v
      const k=j*.052
      const start:P=[base[0]+dx*k*.52,base[1]+h*k*.467,base[2]+dz*k*.52]
      const elbow:P=[x+u*.63+v*.11,y*.814,z+v*.63-u*.11]
      branch(start,elbow,r*.029)
      branch(elbow,[tx,y,tz],r*.017,true)
      branch(elbow,[x+u*.56-v*.36,y+h*.121,z+v*.56+u*.36],r*.013,true)
      tuft([tx,y,tz],[r*1.112*width,h*(.295+rnd()*.132),r*1.154],colour,.87+rnd()*.37)
      tuft([x+u*.78-v*.263,y+h*.123,z+v*.78+u*.263],
        [r*.921,h*.291,r*.962],colour,1.08+rnd()*.31)
    }
    tuft([x+dx,h*.87,z+dz],[r*1.313,h*.337,r*1.32],colour,1.29)
  }
  const bloom=(x:number,y:number,z:number,h:number,w:number,colour:number)=>{
    const rotation=new T.Quaternion().setFromAxisAngle(up,rnd()*turn)
    flowers.push({at:[x,y,z],size:[w,h,w],rotation,tint:new T.Color(colour)})
  }
  return {tree,tuft,bloom,finish(){
    const wood=mat(0xffffff,.976,0,{map:bark()})
    const leaves=mat(0xffffff,.922,0,{map:leafSpray(),alphaTest:.389,side:T.DoubleSide,vertexColors:true})
    // These normals describe a leafy volume, so the two sides of each
    // cutout must share its illumination when viewed edge-on.
    leaves.onBeforeCompile=shader=>{
      const begin='#include <normal_fragment_begin>'
      shader.fragmentShader=shader.fragmentShader.replace(begin,begin+'\n normal=normalize(vNormal);')
    }
    const sprays=foliage()
    batch(parent,new T.CylinderGeometry(.618,1,1,7,1,true),wood,branches)
    const forks=batch(parent,new T.CylinderGeometry(.24,1,1,4,1,true),wood,twigs)
    batch(parent,sprays,leaves,crowns)
    const bed=flowerBed()
    const stems=batch(parent,bed.shape,bed.paint,flowers)
    return (cards:number)=>{
      sprays.setDrawRange(0,cards*6)
      stems.visible=forks.visible=cards>4
    }
  }}
}
