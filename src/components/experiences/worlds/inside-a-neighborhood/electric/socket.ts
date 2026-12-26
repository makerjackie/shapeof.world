import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, type Ink } from '../kit'
import type { Assembly } from '../plan'
import type { Journey } from '../journey'
import { smooth } from '../model'
import { brass, bone, carbon, copper, fastener, lead, plate, porcelain, print, slate, steel, type, type Host } from './forms'
import { cable, conductors } from './leads'

// Rectangular twin socket plus earthed socket. The TV uses the two-pole opening.
const holes:[number,number,number,number,number,number][]=[
  [-6.35,21,2.75,8.2,.71,0],[6.35,21,2.75,8.2,.71,0],
  [0,3.6,2.95,9.4,.71,0],[-8.5,-12.7,2.95,8.6,.71,-Math.PI/6],[8.5,-12.7,2.95,8.6,.71,Math.PI/6],
]
const pair=[-1,1]

function back(g:T.Group){
  // A cropped piece of wall with a rebate around the back box and a chase below.
  const sand=mat(0x978a77,.89)
  const clay=mat(0xaf7141,.48)
  const wall=group(g)
  const cut=new T.Shape()
  const outline=[[-58,-104],[-41,-104],[-41,41],[41,41],[41,-104],[58,-104],[58,57],[-58,57]]
  outline.forEach(([x,y],i)=>i?cut.lineTo(x,y):cut.moveTo(x,y))
  cut.closePath()
  const layer=(z:number,d:number,paint:Ink,b=.3)=>{
    const geo=new T.ExtrudeGeometry(cut,{depth:d-2*b,bevelSegments:1,bevelSize:b,bevelThickness:b,bevelEnabled:b>0})
    mesh(wall,geo,paint,[0,0,z+b])
  }
  box(wall,[0,-23.5,-53],[116,161,12],sand,.7)
  layer(-47,41,sand)
  layer(-6,4.5,0xd8cbb0)
  layer(-1.5,5.5,0xc3aa86)
  // Aggregate is visible only on the exposed edge of the model.
  for(let i=0;i<81;i++){
    const side=i%2?1:-1
    const p=group(wall,[side*58.33,-103+(i*59)%159,-45+(i*37)%37.9])
    p.rotation.x=i*.79
    const h=.45+(i*22.8)%2.34
    box(p,[0,0,0],[.12,h,h*1.41],i%3===0?0x716b5f:0xbeb09b)
  }
  for(const s of pair){
    for(const x of [46,53])box(wall,[s*x,-23.5,4.7],[5.9,161,1.5],x===46?0xd5b68b:0xcfa77e,.36)
    box(wall,[s*46.3,-53.5,5.49],[.24,89,.12],0xc69d6c)
  }
  box(wall,[0,49.15,4.7],[84,15.7,1.5],0xd7b38b,.42)
  const boxBody=group(g)
  plate(boxBody,[0,0,-43],[79,79,4],6,.58,0x555f62)
  plate(boxBody,[0,0,-40.5],[73,73,1],4,.33,slate)
  for(const i of pair){
    box(boxBody,[i*38.3,0,-18.5],[3.65,77,47],slate,.86)
    box(boxBody,[i*28,-38.3,-18.5],[20,3.65,47],slate,.64)
    box(boxBody,[i*30,0,-19.2],[12,14,45],0x606769,1.4)
    rod(boxBody,[30*i,0,1.7],[30*i,0,4],4.75,brass)
    rod(boxBody,[30*i,0,3.82],[30*i,0,4.2],2.84,carbon)
    for(const y of [-25,25]){
      rod(boxBody,[i*24,y,-40],[i*24,y,-38.9],9.54,lead,undefined,24)
      rod(boxBody,[i*24,y,-38.8],[i*24,y,-38.42],8.18,slate,undefined,24)
    }
  }
  box(boxBody,[0,38.3,-18.5],[77,3.65,47],slate,.86)
  plate(boxBody,[0,0,3.5],[80,80,3],4,.42,lead,[[0,0,71.3,71.3,2]])
  // Longitudinal cut through the protective conduit. Insulated cables run inside it.
  const lining=group(g,[0,-103,-26])
  lining.rotation.set(-Math.PI/2,0,Math.PI)
  const arc=(z:number,d:number,r:number,s:number,color:Ink)=>{
    const shape=new T.Shape()
    shape.absarc(0,0,r,.31,Math.PI-.31+2*Math.PI,true)
    shape.absarc(0,0,s,Math.PI-.31,.31+2*Math.PI,false)
    shape.closePath()
    const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:13})
    mesh(lining,geo,color,[0,0,z])
  }
  arc(0,66,11.7,9.8,clay)
  for(const z of [1,4,8,36,54,60])arc(z,1.8,12.3,11.6,0xbd7244)
  for(const z of [9,45])arc(z,4,13.55,11.7,lead)
  for(const y of [-92,-56]){
    box(g,[0,y,-42],[38,5,11],lead,.6)
    for(const s of pair)fastener(g,15.8*s,y,-36.43,1.38)
  }
  bake(g)
}

function cradle(parent:Host) {
  const g=group(parent,undefined,'socket')
  const ink=mat(0x273943,.35)
  plate(g,[0,0,-4],[56,62,4],4,.65,ink,[[-21,-22,5.2,5.2,2.55],[0,-22,5.2,5.2,2.55],[21,-22,5.2,5.2,2.55]])
  plate(g,[0,0,-.6],[56.2,62.1,4.7],3.8,.4,slate,[[0,0,52.3,58.8,2.9]])
  for(const s of pair){
    for(let i=0;i<6;i++)box(g,[s*25.03,-12.4+i*7,-1.51],[1.6,4.75,2.52],slate,.31)
    box(g,[s*4.84,2.1,0],[1.25,16.6,4],slate,.45)
    box(g,[s*2.73,-14.76,0],[.84,14.4,4],slate,.38)
    box(g,[s*17.3,27.8,.63],[13.3,1.25,5.1],slate,.42)
    box(g,[s*24.8,-18,3.57],[1.2,19,10.9],slate,.25)
    for(const y of [-24,13])box(g,[s*10.7,y,1],[1.4,7,6],slate,.41)
  }
  box(g,[0,20,1],[1.4,16,6],slate,.39)
  return bake(g)
}

/** A stamped mounting frame stays behind the moulded shutters. */
function trim(parent:Host){
  const g=group(parent,undefined,'socket')
  const cuts:Parameters<typeof plate>[6]=[[0,0,56.6,63,4]]
  for(const i of pair){
    cuts.push([34*i,0,7.3,12,3.6])
    for(const y of [-23,23])cuts.push([34*i,y,4.3,17,1.6])
    for(const x of [-18,18])cuts.push([x,35*i,14,3.6,1.44])
  }
  plate(g,[0,0,7],[81,81,2.8],4.3,.31,steel,cuts)
  plate(g,[0,0,9.3],[84,84,2.2],4,.28,bone,[[0,0,77,77,3]])
  for(const s of pair){
    for(const t of pair)fastener(g,s*35,t*35,8.65,2.2)
    box(g,[s*40.5,0,10.8],[3.4,11,3],bone,.5)
    box(g,[s*40.5,0,12.23],[1.2,7.7,.3],0x8a8981)
    box(g,[0,s*33.68,8.4],[10.6,3.5,4.3],slate,.62)
    box(g,[0,s*33.68,10.53],[7.9,1.4,.3],carbon)
  }
  return bake(g)
}

function socketFace(parent:Host) {
  const g=group(parent,undefined,'socket')
  plate(g,[0,0,13.7],[86,86,5.6],5.4,1.2,porcelain,[[0,0,71,71,3.3]])
  plate(g,[0,0,15],[73.1,73.1,3.8],3,.57,0xa99982,[[0,0,68,68,2]])
  plate(g,[0,0,17],[71.85,71.85,6.7],3.28,.75,porcelain,holes)
  for(const [x,y,w,h,r,a] of holes){
    const surround=group(g,[x,y,19.94])
    surround.rotation.z=a
    plate(surround,[0,0,-2.57],[w+1.02,h+1.02,6.19],r+.51,.085,0x393a38,[[0,0,w-.36,h-.36,r-.11]])
  }
  plate(g,[0,0,14.3],[79.1,79.1,1.57],2.7,.4,bone,[[0,0,64,64,2.4]])
  // The closed shutter is recessed behind the unused openings.
  for(const [x,y,w,h,,a] of holes.slice(2)){
    const hood=group(g,[x,y,13.6])
    hood.rotation.z=a
    box(hood,[0,0,-.73],[w+2.4,h+2,1.55],carbon,.47)
    box(hood,[0,-.2,.08],[w,h*.79,.29],0x535651,.1)
  }
  for(const s of pair){
    box(g,[s*23.5,0,13.2],[1.8,55,4.4],bone,.61)
    for(let i=0;i<4;i++)box(g,[s*27,-25+i*16,13],[7,1.38,4.3],bone,.34)
  }
  print(g,[0,-27.7,20.4],42,6.5,256,c=>{
    type(c,'10 A    250 V ~',21,3.43,3.08,'#938f85',500)
  })
  return bake(g)
}

/** Curved spring jaws and the two branches pressed out of each strip. */
function contacts(parent:Host,wire:typeof conductors[number]) {
  const {side:s,tint,name}=wire
  const g=group(parent,undefined,name)
  const leaf=mat(0xe6a357,.295,.69)
  leaf.userData.live=true
  const cheeks=new T.Shape()
  cheeks.moveTo(3.79,-.7)
  cheeks.lineTo(3.79,3.55)
  cheeks.bezierCurveTo(3.79,6.64,1.11,6.59,1.11,8.52)
  cheeks.quadraticCurveTo(1.11,9.65,2.18,10.55)
  cheeks.lineTo(1.76,11.14)
  cheeks.quadraticCurveTo(.4,10,.4,8.52)
  cheeks.bezierCurveTo(.4,6.15,3.1,6.39,3.1,3.55)
  cheeks.lineTo(3.1,-.7)
  cheeks.closePath()
  const geo=new T.ExtrudeGeometry(cheeks,{depth:6.55,curveSegments:5,bevelSegments:1,bevelThickness:.09,bevelSize:.08})
  geo.translate(0,0,-3.275)
  function pad(i:number) {
    const [x,y,,,,angle]=holes[i]
    const jaws=group(g,[x,y,0])
    jaws.rotation.z=angle
    box(jaws,[0,0,-.6],[7.76,7.99,1.27],leaf,.29)
    for(const dir of pair){
      const jaw=mesh(jaws,geo,leaf)
      jaw.rotation.x=Math.PI/2
      jaw.scale.x=dir
      box(jaws,[dir*3.46,0,2.65],[.79,6.55,1.21],brass,.14)
    }
    rod(jaws,[0,0,-.03],[0,0,.39],1.42,steel)
  }
  const bar=(x:number,y:number,u:number,v:number,w=4.35)=>{
    box(g,[(x+u)/2,(y+v)/2,-.88],[Math.hypot(x-u,y-v)+1.48,w,1.16],leaf,.25).rotation.z=Math.atan2(v-y,u-x)
  }
  if(s) {
    bar(17*s,21,17*s,-20)
    bar(17*s,21,6.35*s,21)
    bar(17*s,-9,8.5*s,-12.7)
    bar(17*s,-20,21*s,-22)
    pad(s<0?0:1)
    pad(s<0?3:4)
    for(const y of [21,-9])rod(g,[17*s,y,-.5],[17*s,y,.3],1.45,copper)
  }else{
    bar(0,3.6,0,-21,4.1)
    pad(2)
  }
  const x=s*21
  rod(g,[x,-22,-8.1],[x,-22,-1],1,copper,name)
  plate(g,[x,-22,2.75],[9.5,9.5,8.31],1.1,.33,leaf)
  fastener(g,x,-22,7.11,2.82,brass)
  // Integral terminal flags are visible even at the scale of a phone screen.
  const flag=group(g,[x,-31,5.4])
  plate(flag,[0,0,0],[s?12.45:17.2,10.5,3.1],1.8,.47,tint)
  box(flag,[0,4,-1.47],[8.8,6,1.67],tint,.43)
  print(flag,[0,-.15,1.6],s?12:15,9,128,c=>{
    type(c,s?s>0?'L':'N':'PE',s?6:7.5,4.89,7.5,'#ffffff',700)
  },name)
  bake(g)
  // Only the two TV contacts carry current; the earthed receptacle is idle.
  const dots=s?new T.InstancedMesh(
    new T.SphereGeometry(1.08,9,6),new T.MeshBasicMaterial({color:s>0?0xfff2a1:0x81f6ff}),6):undefined
  const stamp=new T.Matrix4()
  if(dots){
    dots.frustumCulled=false;dots.raycast=()=>{}
    g.add(dots)
  }
  return (k:number,detail:string,on:boolean,phase:number)=>{
    g.position.z=k
    const selected=detail===name
    leaf.color.set(selected?0xffcf74:detail?0x997954:0xe5a553)
    leaf.emissive.set(tint).multiplyScalar(selected?.58:0)
    if(!dots)return
    dots.visible=on&&k>.1
    if(!dots.visible)return
    for(let i=0;i<dots.count;i++){
      const d=(i+.5+phase*s*.4)*47/dots.count
      dots.setMatrixAt(i,stamp.makeTranslation(s*(17-Math.max(0,d-37)),Math.min(21,-16+d),.62))
    }
    dots.instanceMatrix.needsUpdate=true
  }
}

function plug(parent:Host) {
  const g=group(parent,undefined,'socket')
  const ivory=mat(0xe1d6bc,.41)
  const core=group(g)
  plate(core,[0,21,21.65],[29,17.5,2.53],4.5,.7,ivory)
  plate(core,[0,21,24],[27.5,16.4,3],3.5,.5,slate)
  const cap=group(g)
  plate(cap,[0,21,32.4],[29,17.5,16.5],4.5,.74,ivory,[[0,0,24.2,12.7,2.5]])
  plate(cap,[0,21,41.52],[28.4,16.9,2.5],4,.74,ivory,[[0,0,8.3,8.3,4.14]])
  for(const s of pair){
    const label=s>0?'line':'neutral'
    box(core,[6.35*s,21,13.34],[1.47,6.18,16.3],brass,.44,label)
    box(core,[6.35*s,21,18.3],[1.7,6.36,5.46],carbon,.36,label)
    box(core,[6.35*s,21,25.82],[4.6,6.51,1.94],brass,.46,label)
    rod(core,[6.35*s,21,26],[6.35*s,21,27.3],1.57,steel,label)
    pipe(core,[[6.35*s,21,26.2],[6.35*s,21,30.42],[1.48*s,21,34.45],[1.48*s,21,44.5]],
      1.41,s>0?0x9e5538:0x176fa8,label,3.1,12)
    for(let i=0;i<4;i++)box(cap,[0,21+8.68*s,28+i*3.16],[17,.94,1.3],bone,.41)
  }
  // Flexible neck, strain relief, and a cropped cable continuing toward the TV.
  rod(core,[0,21,42.2],[0,21,52.5],4.52,ivory,undefined,20)
  for(let i=0;i<5;i++)rod(core,[0,21,42.6+i*2.04],[0,21,43.76+i*2.04],5.67-.19*i,bone,undefined,20)
  pipe(core,[[0,21,52.5],[0,21,62],[0,28,65],[0,55,66]],3.77,ivory,undefined,9,20)
  rod(core,[0,54.94,66],[0,55,66],3.76,ivory,undefined,20)
  for(const i of pair) {
    rod(core,[i*1.5,54.6,66],[i*1.5,55.16,66],1.41,i>0?0x9d5630:0x1674bc)
    rod(core,[i*1.5,55,66],[i*1.5,55.26,66],.8,copper)
  }
  bake(cap);bake(core)
  return (z:number,t:number)=>{
    g.position.z=z
    cap.position.y=-37*smooth(t,.57,.89)
  }
}

function guides(parent:Host) {
  const g=group(parent)
  const wires=pair.map(s=>{
    const guide=mat(s>0?0xffad5c:0x5ccbf0,.39,.24,{transparent:true,opacity:.53,depthWrite:false})
    const m=rod(g,[6.35*s,21,0],[6.35*s,21,1],.64,guide,s>0?'line':'neutral')
    const light=new T.MeshBasicMaterial({color:s>0?0xffed8a:0x8ef6ff})
    const markers=new T.InstancedMesh(new T.SphereGeometry(1.31,9,6),light,7)
    markers.raycast=m.raycast=()=>{}
    markers.frustumCulled=false
    g.add(markers)
    const pose=new T.Matrix4()
    return (a:number,b:number,on:boolean,phase:number)=>{
      m.position.z=(a+b)*.5
      m.scale.y=b-a
      guide.opacity=on?.65:.17
      markers.visible=on
      if(!on)return
      for(let n=0;n<7;n++){
        pose.makeTranslation(s*6.35,21,a+(b-a)*(n+.5+phase*s*.39)/7)
        markers.setMatrixAt(n,pose)
      }
      markers.instanceMatrix.needsUpdate=true
    }
  })
  return (a:number,b:number,on:boolean,phase:number)=>{
    g.visible=b-a>.5
    if(g.visible)for(const run of wires)run(a,b,on,phase)
  }
}

export function socket(j:Journey):Assembly {
  const root=new T.Group()
  root.userData.pick='socket'
  back(group(root))
  const insulator=cradle(root)
  const fascia=group(root)
  const frame=trim(fascia)
  const face=socketFace(fascia)
  const contactsByWire=conductors.map(w=>contacts(root,w))
  const runs=conductors.map(w=>cable(root,w))
  const tv=plug(fascia),paths=guides(fascia)
  return {
    root,
    update(v) {
      const t=v.progress
      const open=smooth(t,.035,.9)
      const strip=72*smooth(t,.31,.98)
      const front=105*open+47*smooth(t,.13,.89)
      const pins=front+48*smooth(t,.01,.46)
      const phase=Math.sin(v.time*Math.PI)
      const on=j.e.powered.tv
      const detail=t>.98&&conductors.some(w=>w.name===j.detail)?j.detail:''
      fascia.visible=!detail
      frame.position.z=135*smooth(t,.14,.93)
      face.position.z=front
      insulator.position.z=strip
      tv(pins,t)
      for(const part of contactsByWire)part(strip,detail,on,phase)
      for(const run of runs)run(strip,phase,on,detail)
      paths(strip+9,pins+5.5,on,phase)
    },
  }
}
