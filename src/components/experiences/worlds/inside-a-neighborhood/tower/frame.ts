import * as T from 'three'
import { group } from '../kit'
import { contextWeight } from './joint'
import { floorY, HEIGHT, LEVELS, ROOF, type Frame } from '../plan'
import { facing, finish, floorStep, front, machineSlab, raftTop, rear, slab, stairX } from './mechanics'
import { brass, cement, concrete, pale, Panels, stone } from './palette'

// These openings match the inhabited shell at the selected floor, down to the sill heights.
export const frontBays=[
  [-5.35,-2.65,.96,2.53],[-1.8,2.4,0,2.55],[3.06,5.47,.96,2.53],
] as const
export const sideBays=[
  [-3.32,-1.82,1.22,2.46],[-1.01,.73,.96,2.50],
] as const
export const mirror=(x:number,west:boolean)=>west?x:12-x

/** A continuous reinforced concrete wall building with two-way slabs and coupling beams. */
export function structure(parent:T.Group){
  const root=group(parent,undefined,'concrete')
  const planes=new Panels(), walls=new Panels(), edges=new Panels()
  const clear=ROOF-floorStep
  function pier(x:number,z:number,w:number,d:number,top=clear,base=raftTop,tag='shear'){
    walls.add(x,(base+top)*.5,z,w,top-base,d,tag==='shear'?0xb4b4aa:cement,tag)
  }
  // Apartment walls stand directly on the raft. Openings receive individual lintels below.
  pier(6,-.05,.2,8.90)
  for(const west of [true,false]){
    for(const [a,b] of [[-6,-5.35],[-2.65,-1.8],[2.4,3.06],[5.47,6]]){
      pier(mirror((a+b)*.5,west),4.40,b-a,.20)
    }
    for(const [a,b] of [[-4.5,-3.32],[-1.82,-1.01],[.73,4.30]]){
      pier(mirror(-5.90,west),(a+b)*.5,.2,b-a)
    }
    for(const [a,b] of [[-5.8,-.56],[.56,6]])pier(mirror((a+b)*.5,west),facing,b-a,.2)
    pier(mirror(-2.6,west),-3.415,.2,1.97)
    pier(mirror(2.6,west),1.021,.2,2.278)
  }
  // Core walls bound unobstructed hoistways and two independent staircases.
  for(const x of [1.64,5.216,8.402])pier(x,-9.14,.204,3.108,machineSlab,raftTop,'shaft')
  pier(5.021,-10.614,6.969,.217,machineSlab,raftTop,'shaft')
  for(const [a,b] of [[1.64,2.69],[3.81,6.28],[7.4,8.41]])pier((a+b)*.5,front,b-a,.2,machineSlab,raftTop,'shaft')
  for(const x of stairX){
    const dir=x<0?-1:1
    pier(x+dir*1.506,-7.632,.2,6.079,clear,raftTop,'stairs')
    pier(x-dir*1.541,-8.333,.2,4.621,clear,raftTop,'stairs')
    pier(x,-4.619,2.95,.2,clear,raftTop,'stairs')
    for(const s of [-1,1])pier(x+s*1.209,rear+.119,.652,.207,clear,raftTop,'stairs')
  }
  // A short transfer edge local to the entrance is supported on two columns.
  for(const x of [-1.52,1.511,8.596,11.934,14.352]){
    pier(x,-10.53,.4,.4,clear,raftTop,'column')
  }
  for(let n=1;n<=LEVELS+1;n++){
    const y=floorY(n)-finish-slab*.5, next=n===LEVELS+1
    const shade=n%6===1?0xdad7cd:0xc7c7c0
    planes.add(6,y,0,24,slab,9,shade,'slab')
    // Each well is a real opening. The stair flights include their own half-landings.
    planes.add(6,y,(front+facing)*.5,17.6,slab,Math.abs(front-facing),shade,'slab')
    planes.add(-.58,y,(front+rear)*.5,4.436,slab,front-rear,shade,'slab')
    planes.add(11.604,y,(front+rear)*.5,6.398,slab,front-rear,shade,'slab')
    for(const x of [.30,11.70])planes.add(x,y,5.20,4.20,slab,1.4,shade,'slab')
    for(const x of [2.86,9.14])planes.add(x,y,4.948,.92,slab,.896,shade,'slab')
    // The entrance storey and upper floors use different beam depths.
    const depth=n===1?.566:.339
    for(const x of [0,12]){
      edges.add(x,y-.06-depth/2,-4.5,1.12,depth,.2,cement,'beam')
      edges.add(x,y-.064-depth/2,-10.527,3.036,depth,.304,concrete,'beam')
    }
    for(const x of [3.25,6.84])edges.add(x,y-.409,front,1.121,.704,.2,cement,'beam')
    for(const x of stairX)edges.add(x,y-.234,-10.68,1.841,.368,.188,pale,'beam')
    edges.add(11.468,y-.252,-10.566,6.269,.438,.32,concrete,'beam')
    for(const west of [true,false]){
      for(const [a,b,,top] of frontBays){
        const h=n===1?.489:HEIGHT-floorStep-top
        edges.add(mirror((a+b)*.5,west),y-slab*.5-h*.5,4.4,b-a,h,.2,cement,'beam')
      }
      for(const [a,b,,top] of sideBays){
        const h=n===1?.501:HEIGHT-floorStep-top
        edges.add(mirror(-5.9,west),y-slab*.5-h*.5,(a+b)*.5,.2,h,b-a,concrete,'beam')
      }
      // Shallow downstands under the balcony and along the two apartment bays.
      edges.add(mirror(.30,west),y-.109,5.82,4.203,.116,.161,stone,'beam')
      edges.add(mirror(-2.6,west),y-.218,-.054,.20,.298,8.702,concrete,'beam')
      edges.add(mirror(2.6,west),y-.218,-.054,.20,.298,8.702,concrete,'beam')
    }
    if(!next&&n%4===0)edges.add(6,y-.119,4.493,.202,.122,.052,brass,'shear')
  }
  // B1 is kept open at the public entry and along the aisles.
  for(const x of [-5.9,6,17.9])pier(x,4.189,.41,.419,floorY(1)-floorStep,raftTop,'column')
  const parts=[walls.build(root),planes.build(root),edges.build(root)]
  // Only change the tint of the actual selected instances. Keep their
  // transform, clip surface, depth and raycast identity intact.
  const materials=parts.map(p=>p.material as T.Material)
  const originals=parts.map(o=>o.instanceColor!.array.slice())
  const tint=new T.Color(0xe1a162)
  const m=new T.Matrix4()
  let key=''
  return (v:Frame)=>{
    // Fade the real structural members in around the exposed joint as
    // the camera travels back. Never alter the shared X-ray material.
    const mix=contextWeight(v)
    for(const [i,material] of materials.entries()){
      const faded=mix<1
      material.opacity=mix
      if(faded!==material.transparent){
        material.transparent=faded
        parts[i].castShadow=!faded
        material.needsUpdate=true
      }
    }
    const revision=v.focus+':'+v.floor
    if(key===revision)return
    key=revision
    parts.forEach((part,n)=>{
      const attribute=part.instanceColor!
      attribute.array.set(originals[n])
      for(let i=0;i<part.count;i++){
        const layer=v.focus==='rebar'&&part.userData.names[i]==='slab'
        if(!layer&&part.userData.names[i]!==v.focus)continue
        part.getMatrixAt(i,m)
        const {12:x,13:h,14:z}=m.elements
        if((layer||v.focus==='slab')&&Math.abs(h-v.y+.12)<.01||
           v.focus==='shear'&&Math.abs(x-5.735)<.01&&Math.abs(z-4.4)<.01||
           v.focus==='column'&&Math.abs(x+1.52)<.01||
           v.focus==='beam'&&Math.abs(x)<.01&&z<-10&&Math.abs(h-v.y)<.65)part.setColorAt(i,tint)
      }
      attribute.needsUpdate=true
    })
  }
}

/** Continuous deck over B1. The core and both lifts interrupt the garage ceiling. */
export function lowerDeck(parent:T.Group){
  const deck=new Panels()
  for(const [x,z,w,d] of [[6,.700,24,10.4],[-.58,-6.054,4.436,3.109],[11.604,-6.054,6.398,3.109],[-.58,-9.206,4.436,3.189],[11.604,-9.206,6.398,3.189],[5.02,-6.054,6.765,3.109]]){
    deck.add(x,-1.125,z,w,.35,d,concrete,'slab')
    deck.add(x,-.475,z,w,.95,d,0x967b60,'shear')
  }
  for(const x of [-5.79,2.21,10.21,17.79])deck.add(x,-1.584,.70,.392,.576,10.4,concrete,'beam')
  for(const z of [-4.27,4.29])deck.add(6,-1.579,z,24,.581,.378,concrete,'beam')
  return deck.build(parent)
}
