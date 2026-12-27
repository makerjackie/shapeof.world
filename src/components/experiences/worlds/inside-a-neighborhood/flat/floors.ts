import * as T from 'three'
import { bake, box, group, mat, mesh, rod } from '../kit'
import { CH, port, type Frame } from '../plan'
import { random, TAU, type Host } from './forms'

/** Oak boards in world units. The seams and the long grain continue across the removable square. */
export function oakFinish() {
  const width=512, height=512, rows=16, cols=3
  const data=new Uint8Array(width*height*4)
  const rnd=random(4231)
  const base=[204,159,112]
  for(let row=0;row<rows;row++) {
    const shifts=[.02,.42,.70,.27,.93,.51,.16,.81]
    const plank=Array.from({length:cols},()=>({
      tone:(rnd()-.5)*21,
      dark:rnd()>.8?-.09:0,
      knots:rnd(),
      phase:rnd()*50,
    }))
    for(let z=0;z<height/rows;z++){
      const v=(z+.5)/(height/rows)
      const grain=(rnd()-.5)*4
      for(let x=0;x<width;x++){
        const t=(x+.5)/width*cols+shifts[row%shifts.length]
        const {tone,dark,knots,phase}=plank[Math.floor(t)%cols]
        const u=t%1
        const knot=(u-knots)*4
        const bend=v+.076*Math.sin(u*4.52+phase)+.024*Math.sin(phase*.91+u*11)
        const bands=.9*bend+.15*Math.sqrt(knot*knot+(v-.26)**2)
        let light=tone+grain+(rnd()-.5)*7+3*Math.sin(bands*TAU*5.1+phase)+3*Math.sin(bend*TAU*12)
        if(z===0) light-=32
        if(z===1) light+=3
        if(u<.005) light-=20
        if(dark&&Math.abs(knot)<.25) light-=25*Math.exp(-((knot*5)**2+((v-.26)*4)**2))
        const k=(x+width*(z+row*height/rows))*4
        for(let j=0;j<3;j++)data[k+j]=Math.max(0,base[j]*(1+dark)+light)
        data[k+3]=255
      }
    }
  }
  const map=new T.DataTexture(data,width,height)
  map.generateMipmaps=true; map.magFilter=T.LinearFilter; map.minFilter=T.LinearMipmapLinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping; map.anisotropy=4; map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return mat(0xffffff,.61,.015,{map})
}

type Rect = [number,number,number,number]
const roomCuts: Array<[Rect,string]> = [
  [[-5.8,-2.6,-1.25,1.05],'study'], [[-5.8,-2.6,1.05,4.3],'smallBedroom'],
  [[-2.6,2.6,-4.4,-1.25],'entry'], [[-2.6,-2.15,-1.25,1.05],'study'],
  [[-2.6,-2.15,1.05,4.3],'smallBedroom'], [[2.6,5.9,-1.25,4.3],'bedroom'],
  [[-2.15,2.6,-1.25,3.16],'living'],[[-2.15,-.26,3.16,4.16],'living'],
  [[.74,2.6,3.16,4.16],'living'], [[-2.15,2.6,4.16,4.3],'living'],
]
const wetCuts: Array<[Rect,string]> = [
  [[-5.8,-2.6,-4.4,-1.25],'kitchen'], [[2.6,5.9,-4.4,-1.25],'bath'],
  [[-1.8,2.4,4.3,5.9],'balcony'],
]
const square:Rect=[-.26,.74,3.16,4.16]
function sheet(parent:Host,[a,b,c,d]:Rect,y:number,h:number,ink:T.Material|string,pick:string,uv=false){
  if(!uv) {
    const item=box(parent,[(a+b)/2,y-h/2,(c+d)/2],[b-a,h,d-c],ink,0,pick)
    item.userData.cement=pick==='slab'||pick==='screed'
    return item
  }
  const g=new T.BoxGeometry(b-a,h,d-c).translate((a+b)/2,y-h/2,(c+d)/2)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++)g.attributes.uv.setXY(i,p.getX(i)/3.72,(p.getZ(i)+.22)/2.88)
  return mesh(parent,g,ink,undefined,pick)
}

function tile(parent:Host, [x0,x1,z0,z1]:Rect, pick:string) {
  const shower=pick==='bath', patio=pick==='balcony'
  const rnd=random(shower?581:200)
  const series=shower?['#c0cec8','#b7c8c6','#c5d2cc','#bcc9c6']:patio?
    ['#b8aa95','#bcb5a5','#c1b8a3','#cdbfae']:['#ded4c4','#e3dacc','#d9d1c2','#e7decd']
  const dx=patio?.35:shower?.40:.60,dz=dx
  const nx=Math.ceil((x1-x0)/dx),nz=Math.ceil((z1-z0)/dz)
  const step=(lo:number,hi:number,count:number,extras:number[])=>[
    ...Array.from({length:count+1},(_,n)=>lo+(hi-lo)*n/count),...extras,
  ].sort((a,b)=>a-b)
  const xs=step(x0,x1,nx,shower?[5.37,5.43,5.49]:[])
  const zs=step(z0,z1,nz,shower?[-1.97,-1.91,-1.85]:[])
  const [drainX,,drainZ]=port.drain
  const y=(x:number,z:number)=> shower?-.014+Math.min(.014,.014*Math.hypot(x-drainX,z-drainZ)):0
  const grout=shower?'#858f8d':'#9d9487'
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const x=xs[i-1],z=zs[j-1],w=xs[i]-x,d=zs[j]-z
    if(shower&&Math.abs(x+w/2-drainX)<.06&&Math.abs(z+d/2-drainZ)<.06)continue
    const gap=shower && (Math.abs(x+w/2-drainX)<.06 || Math.abs(z+d/2-drainZ)<.06)?.0001:.0035
    const g=new T.BoxGeometry(w-gap,.01,d-gap).translate(x+w/2,-.005,z+d/2)
    const p=g.attributes.position
    if(shower)for(let k=0;k<p.count;k++) p.setY(k,p.getY(k)+y(p.getX(k),p.getZ(k)))
    g.computeVertexNormals()
    mesh(parent,g,series[Math.floor(rnd()*series.length)],undefined,pick)
  }
  sheet(parent,[x0,x1,z0,z1],shower?-.016:-.005,.005,grout,pick)
}

function rebar(parent: Host) {
  for(const i of [-1,1]){
    for(let n=0;n<12;n++){
      const y=i>0?-.088:-.152
      const s=(n+.5)/12
      rod(parent,[-.26,y,3.16+s],[.74,y,3.16+s],.005,'#7b5745','rebar',7)
      rod(parent,[s-.26,y-i*.011,3.16],[s-.26,y-i*.011,4.16],.005,'#705040','rebar',7)
    }
  }
}

/** The bathroom recess falls towards one drain; the living room has a removable dry section. */
export function createFloor(parent:Host,finishSurfaces?:(g:Host)=>void) {
  const body=group(parent), plug=group(parent), steel=group(parent), ducts=group(parent)
  const finish=group(parent), cushion=group(parent), level=group(parent), seal=group(parent)
  const wood=group(parent), pad=group(parent), screed=group(parent), conduit=group(parent)
  const boards=oakFinish()
  const slabInk='#9a9690'
  for(const rect of [[-6,6,-4.5,3.16],[-6,-.26,3.16,4.16],[.74,6,3.16,4.16],[-6,6,4.16,4.5],[-1.8,2.4,4.5,5.9]] as Rect[]) {
    sheet(body,rect,-.06,.12,slabInk,'slab')
  }
  sheet(plug,square,-.06,.12,slabInk,'slab')
  rebar(steel)
  // Board, underlay and cementitious levelling layer are physically 14 + 2 + 44 mm.
  const dry = (a:Host,b:Host,c:Host,rect:Rect,pick:string) => {
    sheet(a,rect,0,.014,boards,pick,true)
    sheet(b,rect,-.014,.002,'#8b7758',pick==='corner'?pick:'underlay')
    sheet(c,rect,-.016,.044,'#bdaf94',pick==='corner'?pick:'screed')
  }
  for(const [rect,pick] of roomCuts) dry(finish,cushion,level,rect,pick)
  dry(wood,pad,screed,square,'corner')
  for(const [rect,pick] of wetCuts) {
    tile(finish,rect,pick)
    sheet(cushion,rect,pick==='bath'?-.023:-.01,pick==='bath'?.004:.017,'#d0bfa6','tiles')
    sheet(seal,rect,-.027,.002,'#458888','waterproof')
    sheet(level,rect,-.029,.031,'#b7ac99','screed')
  }
  // Turn the membrane up behind the tile skirting. The doorway stays open.
  for(const [x,z,w,d] of [[5.89,-2.84,.008,3.08],[4.24,-4.391,3.26,.008],[4.24,-1.306,3.26,.008],[2.674,-1.84,.008,1.06],[2.674,-4.02,.008,.7]]) {
    box(seal,[x,.0705,z],[w,.199,d],'#367f80',0,'waterproof')
  }
  // Junctions lie inside the screed, the corrugations are revealed with the square.
  for(const [z,colour] of [[3.42,'#d87339'],[3.53,'#db8345'],[3.91,'#766a99']] as const) {
    const y=-.037
    const pick=z>3.7?'dataRun':z>3.5?'acRun':'outletRun'
    rod(conduit,[-.26,y,z],[.74,y,z],.011,colour,pick)
    for(let j=0;j<2;j++){
      const x=.393+j*.094
      rod(conduit,[x,y,z],[x+.053,y,z],.0132,'#6d6152',pick)
      for(const a of [x+.002,x+.045])rod(conduit,[a,y,z],[a+.008,y,z],.0152,colour,pick)
    }
    for(const [x0,x1] of [[z>3.7?-2.217:z>3.5?-2.145:-2.105,-.26],[.74,z>3.7?2.55:z>3.5?2.52:2.48]]) rod(ducts,[x0,y,z],[x1,y,z],.011,colour,pick)
    for(const x of [-.18,.28,.59]){
      rod(conduit,[x-.017,y,z],[x+.017,y,z],.013,'#bfafa0',pick)
      box(conduit,[x,y-.017,z],[.042,.009,.068],'#857f77',.0018,pick)
    }
  }
  for(const p of [body,plug,level,screed]) finishSurfaces?.(p)
  for(const p of [body,plug,steel,finish,cushion,level,seal,wood,pad,screed,conduit,ducts]) bake(p)
  return (v:Frame) => {
    const e=v.explode, c=v.corner
    const frame=!!(v.mask&CH.structure), noCover=v.peel>=.36||frame
    const bars=v.peel>=.96||frame||v.focus==='rebar'
    body.position.y=-e*.68
    plug.position.y=steel.position.y=body.position.y
    plug.visible=!bars||!noCover
    steel.visible=bars&&noCover
    finish.visible=wood.visible=!noCover
    cushion.visible=pad.visible=v.peel<.428&&!frame
    seal.visible=level.visible=screed.visible=v.peel<.52&&!frame
    conduit.visible=!frame&&v.peel<.96&&(c>.003||e>.005||v.peel>=.52)
    ducts.visible=!frame&&v.peel<.96&&(e>.005||v.peel>=.52)
    level.position.y=screed.position.y=.18*e
    seal.position.y=.29*e
    cushion.position.y=.40*e
    finish.position.y=.59*e
    // Slide each sample to the west and tilt it away from the viewer.
    const fold=(part:T.Group,r:number,lift:number,dx:number,base:number)=>{
      part.rotation.z=c*r
      part.position.set(.24*(1-Math.cos(c*r))-c*dx,base+c*lift-.24*Math.sin(c*r),-.075*c)
    }
    fold(wood,.81,.84,.62,finish.position.y)
    fold(pad,.65,.57,.57,cushion.position.y)
    fold(screed,.38,.30,.53,level.position.y)
  }
}
