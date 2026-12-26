import * as T from 'three'
import { bake, box, group, mat, mesh, rod } from '../kit'
import { type Frame, type P, port } from '../plan'
import { belowLiftPit, pileRadius, pileX, pileZ, raftTop, raftBase, shaftTop, toe, clamp01 } from './mechanics'
import { bayJoint, spacing, wallOffset } from './joint'
import { tiedCrossing } from './tie'
import { concrete, dark, pale, random } from './palette'

const layers=[-5.65,-10.15,-16.35,-22.65,-25.8,-33.47]
const hues=[0x88644b,0xb59066,0x766760,0xddb06e,0x776b5c]
const level=(i:number,x:number,z:number)=>layers[i]+(i===0||i===5?0:
  .32*Math.sin(x*.41+i*1.7)+.19*Math.cos(z*.71-x*.34)+.24*Math.sin((x+z)*.18+i))

/** All four sides of a stratum use the same height function, including their shared boundaries. */
function section(parent:T.Group,x0:number,x1:number,z0:number,z1:number,first:number,last:number,rand:()=>number,rock:T.Material) {
  const pts:number[]=[],col:number[]=[],idx:number[]=[]
  const hue=new T.Color()
  const u=new T.Color()
  for(let i=first;i<last;i++){
    hue.setHex(hues[i])
    const wall=(x:number,z:number,dx:number,dz:number)=>{
      const n=Math.round(Math.hypot(dx,dz)*1.25), ny=10
      const start=pts.length/3
      for(let row=0;row<=ny;row++)for(let k=0;k<=n;k++){
        const a=x+dx*k/n,b=z+dz*k/n,s=row/ny
        pts.push(a,level(i,a,b)*(1-s)+level(i+1,a,b)*s,b)
        const lightness=.91+rand()*.17+.11*Math.sin(s*17+i)+.045*Math.cos(s*49+i)-(row===0?.16:0)
        u.copy(hue).multiplyScalar(lightness)
        col.push(u.r,u.g,u.b)
        if(k&&row){const j=start+row*(n+1)+k;idx.push(j-n-2,j-1,j,j-n-2,j,j-n-1)}
      }
    }
    wall(x0,z1,x1-x0,0);wall(x1,z0,x0-x1,0)
    wall(x0,z0,0,z1-z0);wall(x1,z1,0,z0-z1)
    if(i===first||i===last-1){
      const j=i===first?i:i+1
      const start=pts.length/3,n=Math.round(1.25*(x1-x0)),m=Math.round(1.25*(z1-z0))
      for(let l=0;l<=m;l++)for(let k=0;k<=n;k++){
        const x=x0+(x1-x0)*k/n,z=z0+(z1-z0)*l/m
        pts.push(x,level(j,x,z),z)
        u.copy(hue).multiplyScalar(.79+.27*rand())
        col.push(u.r,u.g,u.b)
        if(k&&l){const a=start+l*(n+1)+k;idx.push(a-n-2,a-1,a,a-n-2,a,a-n-1)}
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  mesh(parent,geo,rock,undefined,'soil')
}

export function foundation(parent:T.Group) {
  const pile=group(parent,undefined,'pile'), soil=group(parent,undefined,'soil')
  const concreteSkin=mat(0xc3bdb0,.84,.02)
  concreteSkin.userData.live=true
  const rand=random(1024)
  const rock=mat(0xffffff,.96,0,{side:T.DoubleSide,vertexColors:true})
  // The viewer sees a corner excavation. The front and right walls of soil have been removed.
  section(soil,-12,24,-17,-11.36,0,4,rand,rock)
  section(soil,-12,-6.67,-11.36,10,0,4,rand,rock)
  // In the pile view, expose a vertical slice of the lowest stratum
  // along the centreline of the front row. The toe stays at its datum.
  const base=group(parent,undefined,'soil'),cut=group(parent,undefined,'soil')
  section(base,-12,24,-17,10,4,5,rand,rock)
  section(cut,-12,-6.67,-17,10,4,5,random(310),rock)
  section(cut,-6.67,24,-17,2.7,4,5,random(411),rock)
  box(soil,[6,-33.527,-3.5],[36,.119,27],0x49423c)
  for(const [x,z,w,d] of [[6,-14.18,36,5.64],[-9.335,-.68,5.33,21.36]]){
    box(soil,[x,-5.45,z],[w,.4,d],concrete,0,'baseSlab')
    box(soil,[x,-5.224,z],[w,.052,d],0x85847b,0,'garage')
    box(soil,[x,-1.125,z],[w,.35,d],pale,0,'roofSlab')
    box(soil,[x,-.51,z],[w,.88,d],0x8e6b4c)
    box(soil,[x,-.035,z],[w,.07,d],0x759856,0,'garden')
  }
  for(const x of [-10,-2,6,14,22])box(soil,[x,-3.25,-12],[.61,3.9,.61],concrete,0,'column')
  for(const z of [-4,4])box(soil,[-10,-3.25,z],[.61,3.9,.61],concrete,0,'column')
  for(const x of [-10,-2,6,14,22])box(soil,[x,-1.563,-14.18],[.379,.526,5.64],concrete,0,'beam')
  for(const z of [-12.77,-13.09])rod(soil,[-11.92,-2.08,z],[24,-2.08,z],.081,z<-13?0xb36a47:0x60848a,'fire')
  for(let i=0;i<18;i++)box(soil,[-11.31+2*i,-5.187,-14.09],[.087,.014,4.621],0xd6caae,0,'parking')
  // Recessed raft below the bottom of the lift pit. No suspension rope crosses concrete.
  for(const [a,b,c,d] of [[-6.67,18.66,-7.452,5.02],[-6.67,1.5,-11.36,-7.452],[8.539,18.66,-11.36,-7.452]]){
    box(pile,[(a+b)*.5,(raftTop+raftBase)*.5,(c+d)*.5],[b-a,raftTop-raftBase,d-c],concreteSkin,0,'raft')
    box(pile,[(a+b)*.5,raftTop+.024,(c+d)*.5],[b-a,.048,d-c],0x95948a,0,'raft')
  }
  box(pile,[5.0195,-7.562,-9.406],[7.039,1.602,3.908],concreteSkin,0,'raft')
  for(const x of [1.59,8.45])box(pile,[x,-6.005,-9.406],[.187,1.51,3.908],concrete,0,'raft')
  for(const z of [-11.272,-7.54])box(pile,[5.019,-6.005,z],[6.754,1.511,.176],concrete,0,'raft')
  box(pile,[6,-6.724,5.025],[25.22,.052,.041],dark,0,'raft')
  for(let i=0;i<24;i++)box(pile,[-5.955+1.04*i,-6.056,5.023],[.047,1.28,.032],0x998e7b,0,'raft')
  const head=mat(0xbdb5a6,.86,.018),selected=mat(0xbdb5a6,.86,.018)
  selected.userData.live=true
  for(const x of pileX)for(const z of pileZ){
    const top=belowLiftPit(x,z)?-8.256:shaftTop
    rod(pile,[x,toe,z],[x,top,z],pileRadius,x===4.5&&Math.abs(z-2.7)<.01?selected:head,'pile',24)
    rod(pile,[x,top-.32,z],[x,top-.085,z],.458,0x9c998d,'pile',16)
  }
  // A few discontinuous bands in the exposed excavation indicate bedding, not dimension marks.
  for(let i=0;i<155;i++) {
    const x=-11.9+rand()*35.8
    const j=1+Math.floor(rand()*3)
    const y=level(j,x,-11.36)+.084+rand()*.52
    box(soil,[x,y,-11.347],[.026+rand()*.43,.019+rand()*.034,.023],i%2?0x7f6045:0xc1a084)
  }
  bake(pile)
  // Preserve per-vertex colours and reduce all small items to one material batch.
  bake(soil)
  return (v:Frame)=>{
    cut.visible=v.focus==='pile'
    base.visible=!cut.visible
    selected.color.setHex(cut.visible?0xd49051:0xbdb5a6)
    concreteSkin.color.setHex(v.focus==='raft'?0xdba670:0xc3bdb0)
  }
}

type Node=P
/** A labelled force path, not a propagation speed or a structural design analysis. */
export function forces(parent:T.Group) {
  const pool=group(parent,undefined,'load')
  const material=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.94,depthWrite:false,depthTest:false,toneMapped:false})
  const shafts=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),material,48)
  const arrows=new T.InstancedMesh(new T.ConeGeometry(1,1,16),material,88)
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,16,8),material,32)
  for(const item of [shafts,arrows,drops]){
    item.userData.stay=true;item.userData.pick='load'
    item.frustumCulled=false
    item.renderOrder=32
    pool.add(item)
  }
  const o=new T.Object3D(),axis=new T.Vector3(0,1,0),dir=new T.Vector3(),c=new T.Color()
  const water=0xff6f3f, books=0xfba33e, reaction=0x46dfbf
  function place(item:T.InstancedMesh,at:P,r:number,h:number,color:number){
    if(item.count>=item.instanceMatrix.count)return
    o.position.fromArray(at);o.scale.set(r,h,r);o.updateMatrix()
    item.setMatrixAt(item.count,o.matrix)
    item.setColorAt(item.count,c.setHex(color));item.count++
  }
  return (v:Frame)=>{
    shafts.count=arrows.count=drops.count=0
    const width=Math.min(.208,Math.max(.032,v.distance*.0013))*(.75+.23*Math.min(2,v.load))
    const t=v.force
    function send(a:Node,b:Node,start:number,end:number,color:number,scale=1,ends=false) {
      const u=clamp01((t-start)/(end-start))
      if(u<=0)return
      dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
      const length=dir.length()*u
      dir.normalize();o.quaternion.setFromUnitVectors(axis,dir)
      const point=(distance:number):P=>[a[0]+dir.x*distance,a[1]+dir.y*distance,a[2]+dir.z*distance]
      const r=width*scale
      place(shafts,point(length*.5),r,length,color)
      if(ends)place(drops,point(length),r*1.92,r*1.92,color)
      if(length>r*5){
        const n=Math.max(1,Math.ceil(length/9))
        for(let j=0;j<n;j++)place(arrows,point(length*(j+.73)/n),r*2.81,r*5.45,color)
      }
    }
    function trace(source:Node,support:Node,color:number,x:number,z:number){
      const slab:P=[source[0],v.y-.12,source[2]]
      const centre:P=[support[0],-6.05,support[2]]
      send(source,slab,0,.11,color,1.31,true)
      send(slab,support,.11,.2,color,1.31,true)
      send(support,centre,.2,.54,color,1.28,true)
      for(const dx of [0,3])for(const dz of [0,-3]){
        const foot:P=[x+dx,-6.05,z+dz]
        send(centre,foot,.54,.68,color,.78,true)
        send(foot,[foot[0],toe,foot[2]],.68,.96,color,.69)
        if(dx===3)for(const h of [-17.5,-29.3]){
          const q=foot[0]+.86
          send([q,h,foot[2]],[q,h+2.2,foot[2]],.93,1,reaction,.74)
        }
      }
    }
    if(v.bathL>.01)trace([port.tub[0],v.y+.54,port.tub[2]],[6,v.y-.12,-3.34],water,4.5,-.3)
    if(v.furniture>0)trace([3.06,v.y+1.39,3.665],[2.6,v.y-.12,2.039],books,1.5,2.7)
    for(const item of [shafts,arrows,drops]){
      item.visible=item.count>0
      item.instanceMatrix.needsUpdate=true
      if(item.instanceColor)item.instanceColor.needsUpdate=true
    }
  }
}

/** Centred on the party wall. Local concrete is removed to reveal two crossing mats. */
export function reinforcement(parent:T.Group){
  const g=group(parent,undefined,'rebar')
  const bar=mat(0x874b32,.46,.46), tie=mat(0x788689,.34,.58)
  const nx=6, dz=spacing
  for(let s=-nx;s<=nx;s++){
    const z=s*dz
    for(const h of [-.088,-.152]){
      rod(g,[-1.34,h,z],[1.31,h,z],.005,bar)
      rod(g,[z,h+(h<-.12?.011:-.011),-1.14],[z,h+(h<-.12?.011:-.011),1.14],.005,tie)
    }
    for(const side of [-1,1])rod(g,[side*.06,-1.04,z+wallOffset],[side*.06,1.03,z+wallOffset],.008,bar)
  }
  for(let i=-5;i<=5;i++)for(const side of [-1,1]){
    const h=i*spacing+.016
    rod(g,[side*.073,h,-1.15],[side*.073,h,1.15],.005,tie)
  }
  for(const side of [-1,1]){
    box(g,[side*.99,-.12,0],[.699,.12,2.276],concrete,0,'slab')
    box(g,[0,-.12,side*1.006],[1.281,.12,.268],concrete,0,'slab')
    box(g,[0,side*.846,0],[.2,.368,2.276],pale,0,'shear')
    box(g,[0,0,side*1.006],[.2,1.324,.268],pale,0,'shear')
  }
  bake(g)
  let close:T.Group|undefined
  return (v:Frame)=>{
    g.position.set(...bayJoint(v.y))
    const macro=(v.span??3)<.69
    if(macro)close??=tiedCrossing(g)
    if(close)close.visible=macro
  }
}
