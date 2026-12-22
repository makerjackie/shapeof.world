import * as T from 'three'
import {metal,mesh,random,canvasTex,clamp,box,cable,pi,sin,cos} from './kit.js'

// Draw the woven highlight, compressed seams and dart folds in UV space.
// Stowage changes between visits. These details are an illustration, and
// no number on a slip or colour patch represents inventory or calibration.
function ripstop(seed){
 const rand=random(seed)
 const tex=canvasTex(512,512,(ctx,w,h)=>{
  const im=ctx.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=x/w,t=y/h,i=(y*w+x)*4
   const weave=(y%4<2?1:-1)*(x%5<3?1:-1)
   const fold=sin(42*u-18*t+sin(7*t)*2.9)+.5*cos(86*t+sin(17*u))+.43*cos(101*u-23*t)
   const ridge=sin(24*t-8*u+cos(11*u))*Math.abs(2*u-1)
   const col=226+rand()*15+weave*5+fold*5+ridge*6-7*(x%36<2||y%37<2)
   im.data.set([col,col,col,255],i)
  }
  ctx.putImageData(im,0,0)
  for(let i=0;i<4;i++){
   ctx.translate(w,0);ctx.rotate(pi*.5)
   const v=ctx.createLinearGradient(0,0,0,75)
   v.addColorStop(0,'#554e486e');v.addColorStop(.12,'#43352b20')
   v.addColorStop(.36,'#b3acae08');v.addColorStop(.45,'#fafafa25');v.addColorStop(.465,'#655b5670')
   v.addColorStop(.52,'#b8aba548');v.addColorStop(.58,'#ffffff66');v.addColorStop(1,'#ddd3c700')
   ctx.fillStyle=v;ctx.fillRect(0,0,w,76)
   ctx.fillStyle='#4e49494f'
   for(let k=27;k<w-23;k+=7)ctx.fillRect(k,37,3,1.7)
   for(let n=0;n<34;n++){
    const x=15+rand()*482,y=32+rand()*16,dx=(rand()-.5)*64,h=19+rand()**2*106
    const grad=ctx.createLinearGradient(x,y,x+dx,y+h)
    grad.addColorStop(0,'#4a433e32');grad.addColorStop(.5,'#65594b16');grad.addColorStop(1,'#ffeedd00')
    ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x+dx,y+h);ctx.lineTo(x+7,y);ctx.fill()
   }
  }
 })
 return tex
}
export function fabrics(m){
 const cotton=ripstop(19),canvas=ripstop(364)
 const cloth=(color,t)=>metal(color,.009,.87,{map:t,bumpMap:t,bumpScale:.0023})
 m.fabric=[cloth(0xfffdf7,cotton),cloth(0xfffcf3,canvas),cloth(0xfbfafa,cotton),cloth(0xfdf7ee,canvas),cloth(0xfb4d18,canvas)]
 m.webbing=metal(0xd8d7ce,.015,.9,{map:cotton,bumpMap:cotton,bumpScale:.0018})
 m.patch=metal(0xeaeaea,.05,.61,{map:canvasTex(208,150,a=>{
  a.fillStyle='#111317';a.fillRect(0,0,208,150)
  const colours=['563a36','ce9686','748da3','5e7238','8682af','5eb4a8','e38c29','455ba1','bf454f','654087','9abc3d','e2ac18','1b398f','24854f','b62731','edcd16','b84e8e','0096b7','fafafa','c7c7c7','9c9c9c','80817e','505052','2c2d2e']
  for(let i=0;i<24;i++){
   a.fillStyle='#'+colours[i]
   a.fillRect(9+i%6*32,10+Math.floor(i/6)*33,27,28)
  }
 })})
}
function softCase(g,mat,w,h,d,r,seed){
 const half=[w/2,h/2,d/2],core=half.map(v=>v-r)
 const geo=new T.BoxGeometry(w,h,d,14,10,8)
 const vertices=geo.attributes.position
 for(let i=0;i<vertices.count;i++){
  const xyz=[vertices.getX(i),vertices.getY(i),vertices.getZ(i)]
  const [x,y,z]=xyz.map((v,j)=>v/half[j])
  // Radially round a box and displace by a few mm, letting the contents
  // swell in the middle and the webbing pinch at the edge of each pack.
  const mid=xyz.map((v,j)=>clamp(v,-core[j],core[j]))
  const normal=xyz.map((v,j)=>v-mid[j]),len=Math.hypot(...normal)||1
  const pinch=Math.exp(-(((Math.abs(x)-.652)/.113)**2))
  const fold=.0026*cos(seed+19*x+1.6*sin(4*y)+5*z)+.0019*sin(11*y+5*x-6*z+seed)
  const pull=.009*(1-y*y)*(1-x*x)+.003*cos(z*5)-.006*pinch
  const dist=r+fold+pull
  const p=mid.map((v,j)=>v+dist*normal[j]/len)
  vertices.setXYZ(i,p[0]+.003*sin(6*y+z+seed),p[1],p[2])
 }
 geo.computeVertexNormals()
 return mesh(g,geo,mat)
}
export function fabricShell(b,m,w,h,d,v,seed){
 const mat=m.fabric[v%5],r=Math.min(.065,Math.min(w,h,d)*.204)
 softCase(b,mat,w,h,d,r,seed)
 const liner=softCase(b,mat,w*.935,h*.895,d*.246,r*.53,seed*2.)
 liner.position.z=d*.398
 const edge=v===4?m.rust:m.webbing
 // A fabric lip and pulls on the pouch, plus the full-height ribbon
 // across its shorter wall. The long face is seen end-on in the aisle.
 for(const s of [-1,1]){
  const x=s*w*.5
  const points=[[x*.8,h*.479,d*.29],[x*.964,h*.425,d*.29],[x,h*.234,d*.287],[x*1.006,-h*.158,d*.297],[x*.971,-h*.421,d*.292],[x*.8,-h*.48,d*.291]]
  cable(b,edge,points,.007,14)
  for(let j of [-1,1]){
   const y=j*h*.298
   box(b,edge,x*.999,y,0,.011,.036,d*.826).rotation.x=.028*j
   box(b,edge,x*.999,y+.003,d*.168,.014,.043,.041)
  }
  const y=sin(seed)*.031
  cable(b,edge,[[x*.985,y+.104*h,d*.238],[x+s*.024,y+.103*h,d*.147],[x+s*.028,y-h*.092,d*.149],[x*.994,y-.123*h,d*.228]],.009,11)
  if(d>.243&&v!==4){
   const tab=box(b,m.paper,x*1.026,-h*.048,-d*.155,.0018,.127*h,.277*d)
   tab.rotation.x=.065*s
  }
 }
 const cord=w*.339
 cable(b,edge,[[-cord,-h*.429,d*.516],[0,-h*.446,d*.512],[cord,-h*.419,d*.507]],.004,8)
 if(w>.368){
  const base=w*(.08+.06*cos(seed))
  box(b,m.rim,base,-h*.427,d*.531,.017,.016,.018).rotation.z=.19
  cable(b,edge,[[base,-h*.42,d*.531],[base+.033,-h*.397,d*.562],[base+.042,-h*.377,d*.552],[base,-h*.422,d*.531]],.0034,10)
 }
}
