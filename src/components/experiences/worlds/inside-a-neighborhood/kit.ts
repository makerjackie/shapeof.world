import * as T from 'three'
import type { P } from './plan'

export type Ink = string | number | T.Material
type Host = T.Object3D
const yAxis = new T.Vector3(0,1,0)
export const mat = (color:string|number, roughness=.66, metalness=.04, options:T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...options })

// Shared unit shapes have no life cycle outside this world. Clear the CPU cache on exit.
const shape = new Map<string,T.BufferGeometry>()
const palette = new Map<string|number,T.MeshStandardMaterial>()
function geometry(key:string, create:()=>T.BufferGeometry) {
  let g=shape.get(key)
  if (!g) { g=create(); shape.set(key,g) }
  return g
}
function paint(ink:Ink) {
  if (typeof ink === 'object') return ink
  let m=palette.get(ink)
  if(!m) { m=mat(ink); palette.set(ink,m) }
  return m
}
export function group(parent:Host, at?:P, pick?:string) {
  const g=new T.Group()
  if(at) g.position.fromArray(at)
  if(pick) g.userData.pick=pick
  parent.add(g)
  return g
}
export function mesh(parent:Host, geometry:T.BufferGeometry, ink:Ink, at?:P, pick?:string) {
  const material=paint(ink)
  const item = new T.Mesh(geometry,material)
  if(at) item.position.fromArray(at)
  if(pick) item.userData.pick=pick
  item.castShadow=!material.transparent && material.depthWrite
  item.receiveShadow=true
  parent.add(item)
  return item
}

// A 4×4 grid on each face. Shared edge normals keep small fillets bright at grazing angles.
function round(size:P, r:number) {
  const g=new T.BoxGeometry(1,1,1,3,3,3)
  const {position:p,normal:n}=g.attributes
  const u=new T.Vector3()
  const a=size[0]/2-r,b=size[1]/2-r,c=size[2]/2-r
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    u.set(Math.abs(x)>.4?Math.sign(x):0,Math.abs(y)>.4?Math.sign(y):0,Math.abs(z)>.4?Math.sign(z):0).normalize()
    n.setXYZ(i,u.x,u.y,u.z)
    p.setXYZ(i,a*Math.sign(x)+r*u.x,b*Math.sign(y)+r*u.y,c*Math.sign(z)+r*u.z)
  }
  return g
}
export function box(parent:Host,at:P,size:P,ink:Ink,bevel=0,pick?:string) {
  const r=Math.min(bevel,Math.min(...size)*.499)
  if(r>0) return mesh(parent,geometry('r'+size.join('/')+'/'+r,()=>round(size,r)),ink,at,pick)
  const m=mesh(parent,geometry('b',()=>new T.BoxGeometry()),ink,at,pick)
  m.scale.fromArray(size)
  return m
}
export function ball(parent:Host,at:P,size:P,ink:Ink,pick?:string,segments=12) {
  const m=mesh(parent,geometry('s'+segments,()=>new T.SphereGeometry(.5,segments,Math.max(4,Math.ceil(segments*.67)))),ink,at,pick)
  m.scale.fromArray(size)
  return m
}
export function rod(parent:Host,a:P,b:P,r:number,ink:Ink,pick?:string,sides=12) {
  const d=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a))
  const m=mesh(parent,geometry('c'+sides,()=>new T.CylinderGeometry(1,1,1,sides)),ink,undefined,pick)
  m.position.fromArray(a).addScaledVector(d,.5)
  m.scale.set(r,Math.max(1e-6,d.length()),r)
  m.quaternion.setFromUnitVectors(yAxis,d.normalize())
  return m
}

/** Rounded elbow with straight runs. Points can include a repeated joint. */
export function roundPath(pts:P[],bend=.035) {
  const path=new T.CurvePath<T.Vector3>()
  const points=pts.map(p=>new T.Vector3(...p)).filter((p,i,a)=>!i||p.distanceToSquared(a[i-1])>1e-12)
  let now=points[0]??new T.Vector3()
  const line=(to:T.Vector3)=>{ if(to.distanceToSquared(now)>1e-14) path.add(new T.LineCurve3(now,to)); now=to }
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1], b=points[i], c=points[i+1]
    const len=Math.min(bend,a.distanceTo(b)*.48,b.distanceTo(c)*.48)
    if(len<=0) { line(b); continue }
    line(b.clone().lerp(a,len/a.distanceTo(b)))
    const end=b.clone().lerp(c,len/c.distanceTo(b))
    path.add(new T.QuadraticBezierCurve3(now,b,end))
    now=end
  }
  line(points[points.length-1]??now)
  if(!path.curves.length) line(now.clone().addScaledVector(yAxis,.00001))
  return path
}

// Sample straight/curved runs independently so elbows stay round even on a 75 m riser.
export function tubeGeometry(path:T.CurvePath<T.Vector3>, radius:number, sides=8) {
  const stations:T.Vector3[]=[]
  for(const c of path.curves) {
    const pts=c.getPoints(c instanceof T.LineCurve3?1:5)
    if(stations.length) pts.shift()
    stations.push(...pts)
  }
  const count=stations.length, xyz=new Float32Array(count*sides*3), norm=new Float32Array(xyz.length)
  const uv=new Float32Array(count*sides*2), index:number[]=[]
  const prev=new T.Vector3(), tangent=new T.Vector3(), axis=new T.Vector3(), side=new T.Vector3(), n=new T.Vector3()
  for(let i=0;i<count;i++){
    const p=stations[i]
    tangent.subVectors(stations[Math.min(count-1,i+1)],p).normalize()
      .add(side.subVectors(p,stations[Math.max(0,i-1)]).normalize()).normalize()
    if(tangent.lengthSq()<.5) tangent.copy(prev.lengthSq()>.1?prev:yAxis)
    if(i===0) axis.set(...(Math.abs(tangent.y)>.9?[1,0,0] as P:[0,1,0] as P)).cross(tangent).normalize()
    else axis.applyQuaternion(new T.Quaternion().setFromUnitVectors(prev,tangent)).normalize()
    side.crossVectors(tangent,axis).normalize()
    prev.copy(tangent)
    for(let j=0;j<sides;j++){
      const theta=2*Math.PI*j/sides, k=i*sides+j, l=i*sides+(j+1)%sides
      n.copy(axis).multiplyScalar(Math.cos(theta)).addScaledVector(side,Math.sin(theta))
      n.toArray(norm,k*3); n.multiplyScalar(radius).add(p).toArray(xyz,k*3)
      uv[2*k]=j/sides; uv[2*k+1]=i/(count-1)
      if(i) index.push(k-sides,l-sides,k,l-sides,l,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  g.setAttribute('normal',new T.BufferAttribute(norm,3))
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.setIndex(index)
  return g
}

export function pipe(parent:Host,pts:P[],r:number,ink:Ink,pick?:string,bend=.035,sides=8) {
  return mesh(parent,tubeGeometry(roundPath(pts,bend),r,sides),ink,undefined,pick)
}

let contact:T.DataTexture|undefined
const shadows=new Map<number,T.MeshBasicMaterial>()
export function softSpot() {
  if(contact) return contact
  const size=64,b=new Uint8Array(size*size*4)
  for(let z=0;z<size;z++) for(let x=0;x<size;x++){
    const d=(((x+.5)/size-.5)**2+((z+.5)/size-.5)**2)*4
    const o=(z*size+x)*4
    b[o]=b[o+1]=b[o+2]=255; b[o+3]=Math.round(255*Math.max(0,1-d)**2)
  }
  contact=new T.DataTexture(b,size,size)
  contact.magFilter=contact.minFilter=T.LinearFilter
  contact.needsUpdate=true
  return contact
}
export function shade(parent:Host,at:P,width:number,depth:number,opacity=.35) {
  let m=shadows.get(opacity)
  if(!m) {
    m=new T.MeshBasicMaterial({color:0x180f0c,map:softSpot(),transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false})
    m.userData.ambient=true
    shadows.set(opacity,m)
  }
  const item=mesh(parent,geometry('plane',()=>new T.PlaneGeometry()),m,at)
  item.rotation.x=-Math.PI/2; item.scale.set(width,depth,1); item.receiveShadow=false
  item.raycast=()=>{}
  return item
}

export function clearKit() {
  shape.clear(); palette.clear(); shadows.clear(); contact=undefined
}

export { bake, hitPart } from './batches'
