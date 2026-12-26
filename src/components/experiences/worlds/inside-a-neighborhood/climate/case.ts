import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, shade } from '../kit'
import { panel, screw, tau } from '../communications/forms'
import { removable } from '../publicData/parts'
import { smooth } from '../model'
import { axial, enamel, fanX, fanZ, floorOfCase, iron, rim, rotor, slate, supports } from './core'

/** One folded steel panel with a real aperture for the fan, matching the shell in the flat. */
function grille(g:T.Group){
  const face=new T.Shape()
  face.moveTo(-329,-328);face.lineTo(329,-328);face.quadraticCurveTo(350,-328,350,-307)
  face.lineTo(350,307);face.quadraticCurveTo(350,328,329,328)
  face.lineTo(-329,328);face.quadraticCurveTo(-350,328,-350,307)
  face.lineTo(-350,-307);face.quadraticCurveTo(-350,-328,-329,-328)
  const opening=new T.Path()
  opening.absarc(fanX,0,228,0,tau,true);face.holes.push(opening)
  mesh(g,new T.ExtrudeGeometry(face,{depth:9,bevelThickness:2,bevelSize:2,bevelSegments:3,curveSegments:18}),enamel,[0,0,183])
  const trim=mat(0x43565e,.38,.47),metal=mat(0xb7beb9,.33,.57)
  panel(g,[262,0,195],[168,625,4],13,1,0xd3d7cf)
  panel(g,[262,207,199],[118,32,6],7,2,trim)
  for(let i=0;i<3;i++)box(g,[221+i*10,207,203],[5,15,3],i===0?0xe0af73:0x8b999c,1.2)
  for(let i=0;i<10;i++){
    panel(g,[262,-154-i*11,199],[99,5.6,4],2.7,1.8,slate)
    panel(g,[262,-152-i*11,201],[96,3.3,4],1.5,1.2,enamel)
  }
  for(const x of [-325,156,326])for(const y of [-295,295])screw(g,[x,y,197],5.4)
  for(const s of [-1,1])for(let k=0;k<3;k++)
    panel(g,[fanX,s*(263+k*13),196],[333,6.1,6],3,2,0xc7cbc2)
  const guard=group(g,[fanX,0,0])
  rim(guard,[0,0,192],232,9,trim,84)
  rim(guard,[0,0,193],241,3,metal,84)
  for(let i=0;i<14;i++){
    const r=45+13.8*i,z=198+15*(1-r*r/(229*229))
    rim(guard,[0,0,z],r,2.52,trim,72)
  }
  for(let i=0;i<12;i++){
    const strut=group(guard)
    strut.rotation.z=i*tau/12
    pipe(strut,[[39,0,215],[129,0,212],[225,0,202],[230,0,194]],3.2,trim,undefined,8)
    if(i%3===0)screw(strut,[232,0,202],4.5)
  }
  axial(guard,[0,0,213],47,11,iron,56)
  axial(guard,[0,0,219],43,4,trim,56)
  rim(guard,[0,0,221],36,1.3,slate)
  for(let i=0;i<3;i++)rim(guard,[0,0,222],9+i*5,1.57,metal,32)
}

function chassis(g:T.Group) {
  const zinc=mat(0xaeb7b9,.35,.54)
  const base=group(g,[0,floorOfCase+13,0]);base.rotation.x=-Math.PI/2
  panel(base,[0,0,0],[708,394,26],18,4,enamel)
  panel(base,[0,0,14],[684,374,8],16,3,zinc)
  for(const a of [-1,1]){
    panel(g,[a*346,-8,-183],[14,662,24],6,2.3,zinc)
    panel(g,[a*346,-8,175],[14,662,21],6,2.3,enamel)
    for(const z of [-155,155])box(g,[a*318,-317,z],[33,20,23],slate,4)
    box(g,[a*339,318,0],[18,18,372],zinc,3)
    box(g,[a*342,-307,0],[17,38,363],enamel,5)
  }
  box(g,[0,-307,-178],[698,32,22],slate,4)
  box(g,[0,319,-178],[698,18,22],slate,4)
  // Channels and vibration isolators are separate from the projecting slab.
  supports(g,true)
  box(g,[0,-667,40],[860,183,944],0xdcd4c3,14)
  box(g,[0,-727,512],[830,22,13],0xaa9e88)
  box(g,[0,-602,511],[823,7,7],0xe5dac9,2.6)
  shade(g,[0,-574.8,0],846,717,.64)
  for(const s of [-1,1])shade(g,[s*244,-575,0],252,656,.72)
}

export function casing(root:T.Group){
  const base=group(root),guard=group(root),cap=group(root),slide=group(root)
  chassis(base);grille(guard)
  const top=group(cap,[0,341,0]);top.rotation.x=-Math.PI/2
  panel(top,[0,0,0],[718,400,28],18,6,enamel)
  panel(top,[0,0,-15],[705,384,5],14,2,slate)
  for(const s of [-1,1]){
    const side=group(cap,[348*s,0,0]);side.rotation.y=s*Math.PI/2
    panel(side,[0,0,0],[375,648,13],13,4,0xd4d8d1)
    for(let i=0;i<17;i++){
      const y=147-i*24
      panel(side,[0,y,7],[277,12,4],5,1,iron)
      panel(side,[0,y+4,10],[284,8,9],3,2,enamel)
    }
    panel(side,[0,232,8],[158,52,5],17,2,0xb9c1ba)
    panel(side,[0,229,10],[133,27,5],9,2,slate)
    for(const a of [-1,1])for(const b of [-1,1]){
      screw(side,[a*159,b*286,7],4.8)
      if(b===1)screw(top,[s*313,a*148,14.5],4.7)
    }
  }
  // A sliding motor carrier uncovers the coil while keeping its guide shafts attached.
  const rack=group(root,[fanX,0,0])
  const metal=mat(0x9fa9ab,.33,.63)
  for(const s of [-1,1]){
    const y=s*282
    box(base,[fanX,y,-122],[65,35,52],iron,5)
    rod(base,[fanX,y,-100],[fanX,y,71],13,slate,undefined,24)
    rod(slide,[fanX,y,58],[fanX,y,322],8,metal,undefined,18)
    box(rack,[0,y,70],[42,30,27],iron,6)
    screw(rack,[0,y,84],5.1)
    box(rack,[0,157*s,62],[28,248,18],metal,5)
    box(rack,[0,174*s,70],[7,181,4],slate,1.8)
  }
  axial(rack,[0,0,64],67,71,iron,48)
  for(const z of [31,52,72,95])rim(rack,[0,0,z],66,3,slate,42)
  axial(rack,[0,0,107],16,35,metal,24)
  const blades=rotor(root,true)
  bake(base);bake(rack);bake(slide)
  const cover=removable(cap),screen=removable(guard)
  return (u:number,t:number,time:number,working:boolean)=>{
    const lift=smooth(t,0,.41),pull=smooth(t,.05,.53)
    cap.position.y=lift*164
    cap.position.z=-lift*89
    guard.position.z=pull*294
    cover(1-smooth(lift,.23,.98));screen(1-smooth(pull,.16,.96))
    slide.scale.z=(12+245*u)/264
    slide.position.z=58*(1-slide.scale.z)
    rack.position.z=245*u;blades.position.z=fanZ+245*u
    if(working)blades.rotation.z=-time*6.43
  }
}
