import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, type Ink } from '../kit'
import { bone, brass, carbon, fastener, lead, plate, porcelain, print, slate, steel, type, type Host } from '../electric/forms'

const both=[-1,1]
const plaster=mat(0xe4d9c5,.89)
const sand=mat(0xa89c89,.86)
const recess=0x293d4a
const supply=0x6085a1

/** Partial wall section. The rebate follows the box, narrowing around the conduit. */
function wall(parent:Host,offset:number,wood:boolean,outer:boolean) {
  const g=group(parent,[offset,0,0])
  const left=outer?-47:-56, right=outer?56:47
  // Keep the exposed lower edge open on the viewer's side. The intact
  // mains sample has only a shallow reveal underneath the faceplate.
  const xy=outer?[[left,-101],[right,-101],[right,58],[left,58]]:
    [[left,-40],[-40,-40],[-40,40],[40,40],[40,-40],[15,-40],[15,-101],[right,-101],[right,58],[left,58]]
  const shape=new T.Shape(xy.map(([x,y])=>new T.Vector2(x,y)))
  shape.closePath()
  const layer=(z:number,d:number,m:Ink)=>{
    mesh(g,new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),m,[0,0,z])
  }
  box(g,[(right+left)/2,-21.5,-55],[right-left,159,12],sand)
  layer(-49,41,sand)
  layer(-8,6,0xcabda7)
  layer(-2,6,wood?0xc09972:plaster)
  // Fine exposed grains on the sawn edge and an oak veneer on the TV wall.
  for(let i=0;i<54;i++){
    const d=.54+(i*1.677)%1.66
    const y=-99+(i*57)%155
    const flake=box(g,[outer?right:left,y,-58+(i*19.11)%(y<-40&&!outer?8:48)],
      [.12,d*.65,d*1.32],i%3?0xc3b7a1:0x827769)
    flake.rotation.x=i*2.13
  }
  if(wood){
    for(const s of both) {
      const x=s<0?left+3.5:right-3.5
      const depth=!outer&&s<0?98:159
      box(g,[x,58-depth*.5,4.72],[6.82,depth,1.5],0xd8b78f,.34)
      box(g,[x+1.6,58-depth*.5,5.5],[.18,depth,.08],0xb28966)
      if(!outer&&s<0)continue
      for(let i=0;i<3;i++) {
        const u=s*(19.6+8.55*i)
        box(g,[u,-70.6,4.7],[8.29,60.8,1.48],i===1?0xd2ac80:0xdbb58c,.32)
        box(g,[u-2,-70.6,5.47],[.18,60.8,.07],0xb68963)
      }
    }
    if(outer)box(g,[0,-70.6,4.7],[30.4,60.8,1.46],0xd5b187,.29)
    box(g,[0,49.3,4.71],[79.7,17.4,1.48],0xd7b18b,.46)
  }
}

function backBox(g:Host) {
  plate(g,[0,0,-45.9],[78.4,78.4,4.4],5,.51,slate)
  plate(g,[0,0,-43.67],[73,73,1.2],3,.22,recess)
  for(const i of both){
    box(g,[i*37.96,0,-19.5],[3.68,76.7,47.8],slate,.95)
    box(g,[i*25.44,-37.7,-19.5],[26.7,3.8,47.8],slate,.68)
    box(g,[i*30,0,-20.4],[12.6,13,46.6],slate,1.6)
    rod(g,[i*30,0,2.5],[i*30,0,5.23],4.45,brass,undefined,16)
    rod(g,[i*30,0,5.23],[i*30,0,5.44],2.54,carbon)
    for(const y of [-23,23]){
      rod(g,[i*22.7,y,-43.11],[i*22.7,y,-42.4],10.58,0x53616b,undefined,24)
      rod(g,[i*22.7,y,-42.4],[i*22.7,y,-41.9],9.42,0x35444f,undefined,24)
      for(const d of both)box(g,[i*22.7+d*8.99,y,-41.78],[2.42,1.74,.53],slate,.26)
    }
  }
  box(g,[0,37.96,-19.5],[74,3.68,47.8],slate,.85)
  plate(g,[0,0,3.54],[79.8,79.8,2.62],3.8,.42,slate,[[0,0,71.54,71.54,3.45]])
  // A longitudinal cut exposes the intact U/UTP jacket inside its own pipe.
  const pipeWall=group(g,[0,-101,-34])
  pipeWall.rotation.x=-Math.PI*.5
  function arc(y:number,h:number,r:number,inside:number,ink:Ink) {
    const s=new T.Shape()
    s.absarc(0,0,r,-.84,3.14,false)
    s.absarc(0,0,inside,3.14,-.84,true)
    s.closePath()
    const geo=new T.ExtrudeGeometry(s,{depth:h,curveSegments:15,bevelEnabled:false})
    mesh(pipeWall,geo,ink,[0,0,y])
  }
  arc(0,65,10,8.43,supply)
  for(const y of [1,5,54,58,62])arc(y,1.77,10.74,9.94,0x549cc2)
  for(const y of [12,48]){
    arc(y,4.44,11.38,10,lead)
    box(pipeWall,[0,12.2,y+2.24],[29,5.45,4.48],lead,.46)
  }
}

/** Stamped frame and its captive fasteners remain on the back box. */
function carrier(g:Host){
  const cuts:NonNullable<Parameters<typeof plate>[6]>=[[0,0,40,44,3.2]]
  for(const i of both) {
    cuts.push([30*i,0,11,6.45,3.18])
    for(const y of [-20,20])cuts.push([31*i,y,6.4,17.6,2.4])
    for(const x of [-15,15])cuts.push([x,32*i,19.6,5.61,2.8])
  }
  plate(g,[0,0,6.82],[81.6,81.6,2.6],4,.26,steel,cuts)
  plate(g,[0,0,7.7],[84,84,3.86],4.31,.35,bone,[[0,0,77.5,77.5,2.7]])
  for(const i of both){
    fastener(g,30*i,0,8.68,3.41)
    box(g,[0,i*25.1,8.31],[13,3.24,4.6],slate,.55)
    box(g,[0,i*25.1,10.65],[9.38,1.02,.22],carbon)
    for(const d of both) box(g,[36*i,35.2*d,8.35],[3.24,4.28,.72],lead,.33)
  }
}

export function mounting(parent:Host){
  const g=group(parent,undefined,'jackBox')
  backBox(g)
  carrier(g)
  bake(g)
  const finishes=new Map<boolean,T.Group>()
  return (wood:boolean)=>{
    if(!finishes.has(wood)){
      const piece=group(parent,undefined,'jackBox')
      wall(piece,0,wood,false)
      finishes.set(wood,bake(piece))
    }
    finishes.forEach((piece,key)=>piece.visible=wood===key)
  }
}

/** A moulded 86 mm face with a stepped, through-cut opening. */
export function fascia(parent:Host) {
  const g=group(parent)
  plate(g,[0,0,12.55],[86,86,5.85],5.5,1.11,porcelain,[[0,0,70.4,70.4,3.25]])
  plate(g,[0,0,13.21],[76,76,3.78],3.7,.45,0xa39583,[[0,0,68,68,2.6]])
  plate(g,[0,0,14.9],[71.61,71.61,5.48],3.35,.71,porcelain,[[0,0,20,23.7,1.68]])
  plate(g,[0,0,14.35],[21.26,25.1,6.49],1.81,.3,bone,[[0,0,16.69,22.16,1.01]])
  plate(g,[0,0,9.73],[24.34,28.21,5.37],1.96,.42,bone,[[0,0,17.23,23.2,1.15]])
  for(const i of both){
    box(g,[i*24,0,11.18],[1.55,58,2.9],bone,.28)
    box(g,[0,i*25.46,11.33],[11.2,1.92,3.54],bone,.52)
    for(const d of both)box(g,[17.7*i,14*d,11.42],[13.1,1.88,2.25],bone,.32)
  }
  // A stamped network glyph, legible without language-specific artwork.
  const ink=0x64767a
  for(const [x,y] of [[0,25],[-4.14,18.87],[4.14,18.87]]){
    plate(g,[x,y,17.71],[4.9,3.96,.16],.51,.03,ink,[[0,0,3.21,2.34,.27]])
    box(g,[x,x?21.62:22.42,17.69],[.76,1.46,.12],ink)
  }
  box(g,[0,21.99,17.69],[9,.76,.12],ink)
  print(g,[0,-22,17.71],24,6.12,256,c=>type(c,'CAT 6',12,3.23,3.8,'#667575',600))
  return bake(g)
}

/** Only the living room has an adjacent two-pole TV lead and unused earthed socket. */
export function neighbour(parent:Host){
  const g=group(parent,undefined,'socket')
  wall(g,0,true,true)
  plate(g,[0,0,7.83],[83.5,83.5,4.86],4.2,.56,bone)
  plate(g,[0,0,13.7],[86,86,5.6],5.4,1.2,porcelain,[[0,0,71,71,3.3]])
  plate(g,[0,0,15],[73.1,73.1,3.8],3,.57,0xa99982)
  const holes:NonNullable<Parameters<typeof plate>[6]>=[
    [-6.35,21,2.75,8.2,.71,0],[6.35,21,2.75,8.2,.71,0],
    [0,3.6,2.95,9.4,.71,0],[-8.5,-12.7,2.95,8.6,.71,-Math.PI/6],[8.5,-12.7,2.95,8.6,.71,Math.PI/6],
  ]
  plate(g,[0,0,17],[71.85,71.85,6.7],3.28,.75,porcelain,holes)
  for(const [x,y,w,h,r,a] of holes){
    const seat=group(g,[x,y,18.46])
    seat.rotation.z=a??0
    plate(seat,[0,0,0],[w+.77,h+.77,3.12],r+.38,.09,carbon,[[0,0,w-.34,h-.34,r-.15]])
    box(seat,[0,0,-1.07],[w,h,.52],0x252a29,.21)
  }
  print(g,[0,-27.7,20.4],42,6.5,256,c=>type(c,'10 A    250 V ~',21,3.43,3.08,'#938f85',500))
  const ivory=mat(0xe1d6bc,.41)
  plate(g,[0,21,21.65],[29,17.5,2.53],4.5,.7,ivory)
  plate(g,[0,21,24],[27.5,16.4,3],3.5,.5,slate)
  plate(g,[0,21,33.64],[29,17.5,17.6],4.5,.87,ivory)
  for(const i of both)for(let n=0;n<4;n++)box(g,[0,21+8.68*i,28+n*3.16],[17,.94,1.3],bone,.41)
  rod(g,[0,21,42.2],[0,21,52.5],4.52,ivory,undefined,20)
  for(let n=0;n<5;n++)rod(g,[0,21,42.6+n*2.04],[0,21,43.76+n*2.04],5.67-.19*n,bone,undefined,20)
  pipe(g,[[0,21,52.5],[0,21,66],[0,56.8,66]],3.77,ivory,undefined,11,20)
  rod(g,[0,56.77,66],[0,57,66],3.77,ivory,undefined,20)
  return bake(g)
}
