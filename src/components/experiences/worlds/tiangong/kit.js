import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// Lettering on the hardware and on saved photographs.
export const face='"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'
export const pi=Math.PI, tau=2*pi, sin=Math.sin, cos=Math.cos
export const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n))
export const mix=(a,b,q)=>a+(b-a)*q
export const smooth=t=>(t=clamp(t),t*t*(3-2*t))
export const map=(t,a,b)=>smooth((t-a)/(b-a))
export function random(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export function group(parent,x=0,y=0,z=0) {
 const g=new T.Group();g.position.set(x,y,z);if(parent)parent.add(g);return g
}
export function canvasTex(w,h,paint,repeat=false,srgb=true){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const ctx=c.getContext('2d',{willReadFrequently:true});paint(ctx,w,h)
 const t=new T.CanvasTexture(c)
 if(srgb)t.colorSpace=T.SRGBColorSpace
 t.anisotropy=8
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping
 return t
}
const mats=new Map(),geos=new Map()
// Shared parts belong to one renderer. Drop them when the visitor returns.
export function resetParts(){mats.clear();geos.clear()}
export function metal(color,metalness=.28,roughness=.58,more={}){
 return new T.MeshStandardMaterial({color,roughness,metalness,...more})
}
export function glow(color,intensity=1){
 return new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(intensity),toneMapped:false})
}
export function material(m){
 if(m?.isMaterial)return m
 if(!mats.has(m))mats.set(m,metal(m))
 return mats.get(m)
}
function geo(k,build){
 if(!geos.has(k))geos.set(k,build())
 return geos.get(k)
}
export function mesh(g,geometry,m,x=0,y=0,z=0) {
 let obj=new T.Mesh(geometry,material(m));obj.position.set(x,y,z);obj.castShadow=obj.receiveShadow=true
 g.add(obj);return obj
}
export function box(g,m,x,y,z,a,b,c,r=0){
 let k
 if(r>0)k=mesh(g,geo([a,b,c,r].join('/'),()=>new RoundedBoxGeometry(a,b,c,1,r)),m,x,y,z)
 else {k=mesh(g,geo('box',()=>new T.BoxGeometry(1,1,1)),m,x,y,z);k.scale.set(a,b,c)}
 return k
}
// All vehicles use the local Z axis from docking ring towards rear.
export function cyl(g,m,z,r,len,r2=r,x=0,y=0,n=40,open=false){
 const ratio=r2/r
 const k=mesh(g,geo('c'+[n,ratio,open].join('/'),()=>new T.CylinderGeometry(ratio,1,1,n,1,open)),m,x,y,z)
 k.rotation.x=pi/2;k.scale.set(r,len,r);return k
}
export function torus(g,m,z,r,w,x=0,y=0,n=48){
 return mesh(g,geo('t'+[r,w,n].join('/'),()=>new T.TorusGeometry(r,w,6,n)),m,x,y,z)
}
export function ball(g,m,x,y,z,r,sy=1,sz=1,n=20){
 const k=mesh(g,geo('s'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.7))),m,x,y,z)
 k.scale.set(r,r*sy,r*sz);return k
}
export function rod(g,m,p1,p2,w=.02,n=7) {
 const a=v(...p1),b=v(...p2),dir=b.clone().sub(a),mid=a.add(b).multiplyScalar(.5)
 const k=cyl(g,m,mid.z,w,dir.length(),w,mid.x,mid.y,n)
 k.quaternion.setFromUnitVectors(v(0,1,0),dir.normalize());return k
}
export function cable(g,m,pts,w=.028,n=11){
 const curve=new T.CatmullRomCurve3(pts.map(x=>v(...x)))
 return mesh(g,new T.TubeGeometry(curve,n,w,6,false),m)
}
export function plane(g,m,x,y,z,w,h) {
 const k=mesh(g,geo('p',()=>new T.PlaneGeometry()),m,x,y,z)
 k.scale.set(w,h,1);k.castShadow=false;return k
}
// Collapse hardware within one independently moving component, retaining materials.
export function weld(g) {
 g.updateWorldMatrix(true,true)
 const inv=g.matrixWorld.clone().invert(),parts=new Map()
 g.traverse(o=>{
  if(!o.isMesh)return
  const k=o.material
  if(!parts.has(k))parts.set(k,[])
  let geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
  geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
  parts.get(k).push(geo)
 })
 g.clear()
 for(const [m,p] of parts){
  let b=mergeGeometries(p);let o=mesh(g,b,m);o.castShadow=!m.transparent&&!m.isMeshBasicMaterial
  for(const x of p)x.dispose()
 }
 return g
}
export function labelTex(text,color='#203552',bg='transparent',size=70){
 const t=canvasTex(512,128,(a,w,h)=>{
  a.fillStyle=bg;a.fillRect(0,0,w,h)
  a.fillStyle=color;a.font='700 '+size+'px '+face
  a.textAlign='center';a.textBaseline='middle';a.fillText(text,w/2,h/2+2,w-12)
 })
 return metal(0xffffff,.02,.63,{map:t,alphaTest:.35,polygonOffset:true,polygonOffsetFactor:-1})
}
export function banner(){
 const t=canvasTex(300,200,(a,w,h)=>{
  a.fillStyle='#d8261b';a.fillRect(0,0,w,h);a.fillStyle='#ffdf14'
  for(const [x,y,r] of [[50,50,30],[100,20,10],[120,40,10],[120,70,10],[100,90,10]]){
   const angle=r===30?-pi/2:Math.atan2(50-y,50-x)
   a.beginPath()
   for(let i=0;i<10;i++){const b=angle+i*pi/5,rr=i%2?r*.382:r;a.lineTo(x+rr*cos(b),y+rr*sin(b))}
   a.closePath();a.fill()
  }
 })
 return metal(0xffffff,0,.75,{map:t})
}
export function surface(g,z,r,a){const p=group(g,cos(a)*r,sin(a)*r,z);p.rotation.z=a-pi*.5;return p}
export function fineGrain(seed=1){
 const rng=random(seed)
 return canvasTex(512,512,(c,w,h)=>{
  let p=c.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4,l=128+38*(rng()-.5)+15*sin(x*.27+sin(y*.22))+14*sin((y+x)*.18+sin(y*.12))
   p.data.set([l,l,l,255],i)
  }
  c.putImageData(p,0,0)
  c.lineWidth=1
  for(let i=0;i<130;i++){
   c.strokeStyle=i%2?'#aaa':'#606060'
   const x=rng()*w,y=rng()*h;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rng()-.5)*65,y+(rng()-.45)*60);c.stroke()
  }
 },true,false)
}
