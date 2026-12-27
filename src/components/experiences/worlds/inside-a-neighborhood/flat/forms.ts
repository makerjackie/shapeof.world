import * as T from 'three'
import { ball, box, group, mat, mesh, pipe, rod, shade, type Ink } from '../kit'
import type { P } from '../plan'

export type Host = T.Object3D
export const TAU = Math.PI * 2
export const oak = '#b47a49', ash = '#d6ad80', walnut = '#75452e', ink = '#25383e', brass = '#b48647', ivory = '#f5e6ce', chalk = '#eee7da'
export const library = [ink,'#d88e48','#356b63','#f1d8aa','#b75137','#d5b77c','#cbd5c3','#566581']
export function random(seed: number) {
  let n = seed
  return () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296)
}
export const pilotKeys=['router','ont','ac','heater','fridge','washer','tv','kettle','hair'] as const
export function palette() {
  const live = (m: T.MeshStandardMaterial) => { m.userData.live = true; return m }
  const light = (colour: string, energy = 1) => live(mat(colour,.4,0,{emissive:colour,emissiveIntensity:energy}))
  return {
    chrome: mat('#a6b4b6',.28,.61),
    bronze: mat('#bb8d50',.32,.59),
    ceramic: mat('#f6f4ee',.29,.03),
    mirror: mat('#9db6bd',.1,.78),
    glazed: mat('#9fbeca',.22,.08,{transparent:true,opacity:.25,depthWrite:false}),
    fabric: mat('#f0e1c3',.86,.03,{side:T.DoubleSide}),
    leaf: mat('#4b8960',.68,.03,{side:T.DoubleSide}),
    lamp: light('#ffd18b',1.2),
    tv: light('#174453',.3),
    screen: light('#42e5cc',.8),
    phone: light('#6abefe',.5),
    hob: light('#e77242'),
    pilot:Object.fromEntries(pilotKeys.map(k=>[k,light('#77f9af')])),
    water: mat('#77d4d2',.12,.11,{transparent:true,opacity:.68,depthWrite:false}),
  }
}
export type Palette = ReturnType<typeof palette>

export function table(parent: Host, at:P, width:number, thick:number, depth:number, material:Ink, radius:number) {
  // An eased rectangular planform with a small bevel on the two edges.
  const e = Math.min(.008,thick*.28,radius*.5)
  return shell(parent,at,[
    [width-2*e,depth-2*e,radius-e,-thick/2], [width,depth,radius,-thick/2+e],
    [width,depth,radius,thick/2-e],[width-2*e,depth-2*e,radius-e,thick/2],
  ],material,4,true)
}

/** Rounded rectangular loft. Rings are [width, depth, fillet, local height]. */
type Loop = [number,number,number,number]
export function shell(parent:Host, at:P, loops: Loop[], colour:Ink, steps=5, lids=false) {
  const xyz:number[]=[], triangles:number[]=[]
  const n = 4*(steps+1)
  for(let j=0;j<loops.length;j++){
    const [w,d,r,h]=loops[j]
    for(let quadrant=0;quadrant<4;quadrant++){
      for(let i=0;i<=steps;i++){
        const a=(quadrant+i/steps)*Math.PI/2
        const x=(w/2-r)*(quadrant<2?1:-1)+r*Math.sin(a)
        const z=(d/2-r)*(quadrant===0||quadrant===3?1:-1)+r*Math.cos(a)
        xyz.push(x,h,z)
      }
    }
    if(!j) continue
    for(let i=0;i<n;i++){
      const u=(j-1)*n+i,v=(j-1)*n+(i+1)%n
      triangles.push(u,v,u+n,v,v+n,u+n)
    }
  }
  if(lids) {
    const k=(loops.length-1)*n
    for(let i=1;i<n-1;i++) triangles.push(0,i+1,i,k,k+i,k+i+1)
  }
  return mesh(parent, surface(xyz,triangles), colour,at)
}
export function surface(xyz:number[], triangles:number[]){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(triangles)
  g.computeVertexNormals()
  return g
}
export function profile(parent:Host, at:P, points:number[][], colour:Ink, sides=14) {
  const g=new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),sides)
  return mesh(parent,g,colour,at)
}
export function disc(parent:Host, at:P, radius:number, thickness:number, material:Ink, sides=20){
  const [x,y,z]=at
  return rod(parent,[x,y-thickness/2,z],[x,y+thickness/2,z],radius,material,undefined,sides)
}

/** A stuffed cushion with tucked corners, a bowed midline and a slightly irregular seam. */
export function cushion(parent: Host, at:P, size:P, material:Ink, tilt=0, trim?:Ink) {
  const [w,h,d]=size
  const p=group(parent,at); p.rotation.y=tilt
  const fillet=Math.min(w*.21,d*.21,h*.55)
  const layers: Loop[]=[]
  for(const [f,s] of [[-.5,.42],[-.46,.78],[-.39,.94],[-.27,.99],[-.04,1],[.19,.99],[.39,.94],[.46,.75],[.5,.28]]){
    layers.push([w*s,d*s,fillet*s,h*f])
  }
  const shellMesh=shell(p,[0,0,0],layers,material,3,true)
  shellMesh.userData.cloth=true
  const points=shellMesh.geometry.attributes.position
  for(let i=0;i<points.count;i++) {
    const x=points.getX(i)/w,z=points.getZ(i)/d
    points.setY(i,points.getY(i)+.017*h*(Math.sin(x*20+z*4)+Math.sin(x*3-z*19)))
  }
  shellMesh.geometry.computeVertexNormals()
  if(trim){
    const x=w*.499, z=d*.499, y=-h*.04
    pipe(p,[[0,y,z],[x,y,z],[x,y,-z],[-x,y,-z],[-x,y,z],[0,y,z]],.0032,trim,undefined,fillet,5)
  }
  return p
}

/** A draped strip joining a list of centre-line positions. */
export function sheet(parent:Host,path:P[],width:number,material:Ink,fold:number,axis:'x'|'z'='z', divisions=22){
  const xyz:number[]=[], indices:number[]=[]
  for(let j=0;j<path.length;j++){
    const [x,y,z]=path[j]
    const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)]
    const sx=b[0]-a[0], sy=b[1]-a[1], sz=b[2]-a[2]
    const lot=Math.max(1e-8,Math.hypot(sx,sy,sz))
    for(let i=0;i<=divisions;i++){
      const u=i/divisions, t=(u-.5)*width
      const wave=fold*(.72*Math.cos(u*6*TAU+j*.07)+.23*Math.sin(u*8*TAU+j*.13)+.4*Math.cos(u*2*TAU+j*.11))
      const sag=fold*Math.cos(u*TAU*3)*Math.min(1,j*.35)
      if(axis==='z') xyz.push(x-wave*sy/lot,y+wave*sx/lot+sag,z+t+.006*Math.sin(j))
      else xyz.push(x+t+.006*Math.sin(j),y+wave*sz/lot+sag,z-wave*sy/lot)
      if(j&&i) {
        const k=j*(divisions+1)+i
        indices.push(k-divisions-2,k-divisions-1,k,k,k-1,k-divisions-2)
      }
    }
  }
  const m=mesh(parent,surface(xyz,indices),material)
  m.userData.cloth=true
  return m
}

/** Each plant has bending petioles, a central vein and pointed blades. */
export function plant(parent: Host, at:P, scale:number, seed:number, pot:Ink=chalk, variety:'palm'|'herb'|'stem'='palm'){
  const p=group(parent,at)
  p.scale.setScalar(scale)
  const rnd=random(seed)
  const r=variety==='palm'?.14:.115
  profile(p,[0,0,0],[[.01,0],[r*.68,0],[r*.75,.01],[r,.211],[r,.23],[r+.004,.236],[r+.004,.244],[r-.013,.244],[r-.015,.24],[r-.019,.21],[.002,.21]],pot)
  disc(p,[0,.218,0],r-.018,.008,'#533829',14)
  shade(p,[0,.004,0],r*2.7,r*2.7)
  const count=variety==='stem'?7:variety==='palm'?20:14
  const greens=['#355f45','#4e8150','#487555','#759657','#719d5e']
  for(let i=0;i<count;i++){
    const a=i*2.399963+rnd()*.19
    const h=.252+(i/count)*(variety==='herb'?.24:.48)+rnd()*.083, l=(.065+rnd()*.20)*(1.27-.48*i/count)
    const w=(.042+rnd()*.039)*(variety==='stem'?.51:variety==='herb'?1.33:1)
    const q=group(p)
    q.rotation.y=a
    rod(q,[0,.215,0],[l*.63,h,0],.0046,greens[i%5],undefined,5)
    const xyz:number[]=[], indices:number[]=[]
    for(let j=0;j<8;j++){
      const t=j/7, bow=(.125+.1*i/count)*Math.sin(t*2.57)-t*.14*(1-i/count)
      const width=w*Math.sin(Math.PI*t)**(variety==='herb'?.54:.95)
      const d=l*.63+t*(variety==='herb'?.115:.17+.103*i/count)
      xyz.push(d,h+bow,width,d,h+bow+width*.34,0,d,h+bow,-width)
      if(j>0){
        const u=j*3
        for(const s of [u,u+1]) indices.push(s-3,s,s+1,s-3,s+1,s-2)
      }
    }
    mesh(q,surface(xyz,indices),mat(greens[i%5],.68,.03,{side:T.DoubleSide}))
    if(variety==='stem') {
      for (let k=0;k<5;k++) ball(q,[l*.63+Math.sin(k*TAU/5)*.024,h+.045,Math.cos(k*TAU/5)*.024],[.04,.047,.04],i%2?'#e8a347':'#d6754d',undefined,6)
    }
  }
  return p
}

export function book(parent:Host,at:P,size:P,colour:Ink,yaw=0) {
  const p=group(parent,at); p.rotation.y=yaw
  const [w,h,d]=size
  for(const sign of [-1,1]) box(p,[0,sign*(h-.004)/2,0],[w,.004,d],colour)
  box(p,[-.5*w+.004,0,0],[.008,h,d],colour)
  box(p,[.001,0,0],[w-.009,h-.007,d-.009],'#f2dec0')
  box(p,[-.16*w,h/2+.0007,-.2*d],[.36*w,.001,.037*d],ivory)
  return p
}
export function cup(parent: Host, at:P, colour:Ink, drink=true) {
  const p=group(parent,at)
  profile(p,[0,0,0],[[.006,0],[.032,0],[.038,.03],[.04,.09],[.036,.09],[.032,.013],[0,.013]],colour,16)
  if(drink) disc(p,[0,.076,0],.035,.004,'#754533')
  pipe(p,[[.035,.07,0],[.071,.069,0],[.071,.027,0],[.036,.025,0]],.005,colour,undefined,.014,6)
  return p
}
