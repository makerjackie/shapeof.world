// Close-ups in the museum and exercise footage. Seams, buckles, fittings
// and the unoccupied shape are illustrative, not surveyed hardware.
import * as T from 'three'
import {box,cyl,torus,rod,group,metal,mesh,cable,pi,tau,cos,sin} from './kit.js'

function cloth(m,colour){
 const fabric=m.fabric[1]
 return metal(colour,.009,.862,{map:fabric.map,bumpMap:fabric.bumpMap,bumpScale:.0031})
}

// Vertex normals follow the actual folds. Baffles and a broad zip flap meet
// the straps on top of the bag. Keep a shallow silhouette when unoccupied.
export function bedding(b,m,vertical){
 const clothBlue=cloth(m,0x526e9b),binding=cloth(m,0x384f7c),lining=cloth(m,0x9caabe)
 const middle=.071,half=.853
 const a=vertical?.071:.052,shift=vertical?4.148:0
 const seams=[-.36,.16,.593]
 function surface(x,y,z){
  const u=(x-middle)/half
  const t=Math.min(1,Math.abs(u)),end=(1-.706*t**15)
  const pull=seams.reduce((sum,k)=>sum+Math.exp(-(((x-k)/.047)**2)),0)
  const height=a*(1-.172*u)*end*(1-.12*z*z-.221*pull)
  const edge=.173*(1-.072*u)*(1-.182*t**16)*(1-.026*pull)
  const fold=.011*sin(28*x+1.1*sin(7*z+6*x+shift))+.0078*sin(48*x-6*z+cos(28*x-z))+.0034*cos(92*x+12*z)
  const crease=.005*sin(17*z+11*x+1.27*cos(8*x))
  const sag=.009*sin(7*x+1.29)+.0043*sin(21*x+z)
  const py=-.163+sag+y*(height+(.79*fold+crease)*(1-.64*pull))
  const pz=.253+.0059*cos(15*x+shift)+z*(edge-.013*y*y+fold*.67)+.005*sin(6*y+x*32)
  return [x,py,pz]
 }
 // Round the corners before adding folds. Sample the same surface for the
 // zip, bias tape, end seam and the attachment strips on the upper fold.
 const shape=new T.BoxGeometry(2,2,2,106,8,24)
 const p=shape.attributes.position
 for(let i=0;i<p.count;i++){
  let u=p.getX(i),y=p.getY(i),z=p.getZ(i)
  u*=1-.006*y*y-.026*z*z
  y*=1-.17*z**8-.052*u**8
  z*=1-.016*u**8
  p.setXYZ(i,...surface(middle+u*half,y,z))
 }
 shape.computeVertexNormals()
 mesh(b,shape,clothBlue)
 for(const z of [-.964,.975]){
  const seam=[]
  for(let i=0;i<=74;i++)seam.push(surface(-.747+1.622*i/74,.39,z))
  cable(b,binding,seam,.0047,89)
 }
 const flap=new T.PlaneGeometry(1,1,94,7)
 const fp=flap.attributes.position
 for(let i=0;i<fp.count;i++){
  const x=.123+fp.getX(i)*1.477,z=fp.getY(i)*.334+.32+.053*sin(12*x)
  const [px,py,pz]=surface(x,1,z)
  fp.setXYZ(i,px,py+.005+.0016*cos(z*23),pz)
 }
 flap.computeVertexNormals()
 binding.side=T.DoubleSide
 mesh(b,flap,binding)
 const zip=[]
 for(let i=0;i<99;i++){
  const x=-.607+1.466*i/98,q=surface(x,1,.486+.053*sin(12*x))
  q[1]+=.007
  zip.push(q)
 }
 cable(b,lining,zip,.0028,106)
 const [zx,zy,zz]=zip[2]
 box(b,m.rim,zx,zy+.004,zz,.037,.014,.012)
 cable(b,m.strap,[[zx,zy,zz],[zx-.015,zy+.015,zz+.018],[zx-.056,zy+.006,zz+.031],[zx-.013,zy,zz+.021]],.003,12)
 for(const x of seams){
  const tape=new T.PlaneGeometry(1,1,6,34),pos=tape.attributes.position
  for(let i=0;i<pos.count;i++){
   const f=pos.getY(i)+.5
   const [px,py,pz]=surface(x+pos.getX(i)*.045+.006*sin(5*f),1.05,-1+2*f)
   pos.setXYZ(i,px,py+.009,pz)
  }
  tape.computeVertexNormals()
  mesh(b,tape,binding)
  const [px,py,pz]=surface(x,1,.984)
  const z=pz+.007
  box(b,binding,px,py-.05,z,.043,.111,.009)
  box(b,m.silver,px,-.167,z+.009,.052,.033,.013,.003)
  box(b,m.ink,px,-.167,z+.016,.036,.014,.004)
 }
 // Foil visible through the single round window on the museum reference.
 if(!vertical){
  const mirror=metal(0x9caaaf,.72,.417,{bumpMap:m.fabric[1].map,bumpScale:.018})
  const membrane=new T.CircleGeometry(.089,44)
  mesh(b,membrane,mirror,.428,.123,.148)
  torus(b,m.silver,.148,.094,.007,.428,.123,40)
  const patch=new T.PlaneGeometry(.084,.056,16,5),corners=patch.attributes.position
  for(let i=0;i<corners.count;i++){
   const x=.702+corners.getX(i),v=corners.getY(i)
   const [,py]=surface(x,0,1)
   // Follow the broad fold, suppress the local wrinkle under the applique.
   const z=Math.max(...[-.65,0,.65].map(h=>surface(x,h,1)[2]))
   corners.setXYZ(i,x,py*.46-.087+v,z+.009-.75*v*v)
  }
  patch.computeVertexNormals()
  mesh(b,patch,m.flag)
 }
 const pillow=group(b,-.748,-.115,.235)
 pillow.rotation.z=.097
 box(pillow,lining,0,0,0,.382,.146,.35,.052)
 cable(pillow,binding,[[-.154,0,.172],[-.029,.009,.178],[.117,-.009,.176],[.182,.002,.127],[.18,.005,-.079]],.003,21)
}

// A flat textile restraint, with padded back, binding and adjustment loops.
// The width changes over the hips. Do not put a body into the harness.
export function restraint(b,m){
 const shell=cloth(m,0x36343b),tape=cloth(m,0x232934)
 const wrap=(q,height,offset)=>{
  const r=.217+.017*sin(3*q+.57)+.007*cos(5*q)
  const tall=.049+.024*Math.max(0,cos(q-.27))**2
  return [(.827*r+offset)*cos(q),(1.13*r+offset)*sin(q),height*tall+.019*sin(2*q)-.006*cos(3*q)]
 }
 // A short, flattened closed section with rounded stitched rims.
 const shape=new T.TorusGeometry(.22,.036,10,75),p=shape.attributes.position
 for(let i=0;i<p.count;i++){
  const q=shape.attributes.uv.getX(i)*tau,a=shape.attributes.uv.getY(i)*tau
  const side=x=>Math.sign(x)*Math.abs(x)**.45
  p.setXYZ(i,...wrap(q,side(sin(a)),(.014+.002*sin(q*13))*side(cos(a))))
 }
 shape.computeVertexNormals();mesh(b,shape,shell)
 for(const k of [-1,1,0]){
  const edge=[]
  for(let i=0;i<=55;i++)edge.push(wrap(i*tau/55,k,k===0?.018:.011))
  cable(b,tape,edge,k===0?.006:.0037,70)
 }
 for(const s of [-1,1]){
  const q=pi*s*.5
  const pt=wrap(q,0,.014)
  box(b,m.strap,...pt,.071,.019,.103,.007)
  box(b,m.silver,pt[0],s*.269,pt[2],.069,.019,.06,.003)
  box(b,m.ink,pt[0],s*.277,pt[2],.052,.013,.036)
 }
 for(let j=-2;j<=2;j++){
  const q=.616*j
  const pt=wrap(q,0,.019)
  box(b,tape,...pt,.007,.031,.091).rotation.z=q
 }
 box(b,m.strap,-.179,0,0,.048,.148,.081,.008)
 box(b,m.silver,-.203,0,.002,.029,.078,.065,.007)
 box(b,m.rust,-.218,0,.005,.007,.051,.031)
}

// The white cover and blue frame are the useful identifiers in the photo.
// Use fine edge fasteners, retaining plates and shoe straps for scale.
export function flywheel(a,m,s){
 const edge=cloth(m,0x383d46),z=s*.12
 torus(a,m.handle,z,.272,.003,0,.337,60)
 torus(a,m.silver,z,.077,.003,0,.337,34)
 cyl(a,m.rim,s*.156,.043,.013,.043,0,.337,24)
 cyl(a,m.black,s*.163,.028,.014,.028,0,.337,8)
 for(let j=0;j<12;j++){
  const t=j*pi/6+.156
  const x=.269*sin(t),y=.337+.269*cos(t)
  cyl(a,m.rim,z,.005,.006,.005,x,y,7)
  cyl(a,m.ink,z+s*.004,.0021,.002,.0021,x,y,6)
 }
 for(const j of [-1,1]){
  const w=.313*j
  box(a,m.black,w,.026,.21*s,.067,.042,.125,.006)
  box(a,m.silver,w,.068,s*.147,.057,.024,.111,.004)
  cyl(a,m.black,s*.077,.02,.018,.02,w,.104,8)
  box(a,m.rim,w,.178,s*.079,.041,.021,.018)
 }
 const x=.136*s,y=.337+.114*s
 for(const dx of [-1,1]){
  box(a,m.rim,x+dx*.058,y+.013,s*.222,.012,.012,.113)
  for(let i=0;i<5;i++)box(a,m.handle,x+dx*.058,y+.021,s*(.174+.024*i),.006,.006,.006)
 }
 rod(a,edge,[x-.043,y+.079,s*.213],[x+.037,y+.082,s*.213],.016,12)
 box(a,m.rim,x+.044,y+.038,.231*s,.024,.033,.017)
}
