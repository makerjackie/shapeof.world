// Original, defocused foundry for the mould scene. Both soft sources are
// on the axis of the casting. From the repo root run
// node scripts/bianzhong/foundry.mjs [--draft] with C++17 and cwebp.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
const root=resolve(import.meta.dirname,'../..')
const scratch=resolve(root,'out/build/foundry')
const draft=process.argv.includes('--draft')
const {cos,sin,PI}=Math
const lines=[]
let seed=692
const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
const emit=(...xs)=>lines.push(xs.flat(2).join(' '))
const material=(rgb,metal=.02,rough=.67,fibre=[0,0,0])=>emit('m',rgb,metal,rough,0,fibre)

// Closed sections, including the underside and lips of the clay vessels.
function loft(rows,closed=true){
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    for(let j=closed?0:1;j<a.length;j++){
      const k=(j+a.length-1)%a.length
      emit('q',a[j],a[k],b[k],b[j])
    }
  }
}
function crock(x,y,z,scale,contour,tilt=0,n=28){
  loft(contour.map(([r,h])=>Array.from({length:n},(_,i)=>{
    const a=2*PI*i/n, v=r*(.98+.04*random())
    const u=v*cos(a), l=h+(.5-random())*.014
    return [x+scale*(u*cos(tilt)+l*sin(tilt)),y+scale*v*sin(a),z+scale*(l*cos(tilt)-u*sin(tilt))]
  })))
}
function billet(x,y,z,w,d,h,angle=0,b=.009,tilt=0){
  b=Math.min(w*.34,h*.34,d*.34,b)
  w/=2
  d/=2
  const ring=(s,k)=>{
    const a=w-k,c=d-k,e=Math.max(.00001,b-k)
    return [[a-e,c],[a,c-e],[a,-c+e],[a-e,-c],[-a+e,-c],[-a,-c+e],[-a,c-e],[-a+e,c]].map(([u,v])=>
      [x+u*cos(angle)-v*sin(angle)+s*tilt,y+v*cos(angle)+u*sin(angle),z+s])
  }
  const start=ring(0,b),end=ring(h,b)
  loft([start,ring(b,0),ring(h-b,0),end])
  for(const row of [start,end])for(let j=1;j<=5;j+=2)emit('q',row[0],row[j],row[j+1],row[j+2])
}
function rod(from,to,r){
  const direction=to.map((q,i)=>q-from[i]), len=Math.hypot(...direction)
  const [x,y,z]=direction.map(v=>v/len)
  const a=Math.atan2(y,x)
  loft([from,to].map(p=>Array.from({length:10},(_,i)=>{
    const c=r*cos(2*PI*i/10),s=r*sin(2*PI*i/10)
    return [p[0]-c*sin(a)-s*z*cos(a),p[1]+c*cos(a)-s*z*sin(a),p[2]+s*(x*cos(a)+y*sin(a))]
  })))
}
const wood=()=>material([.163,.087,.044],.017,.57,[.7,11,13])
const post=()=>material([.115,.066,.032],.036,.62,[11,14,1])
const earth=()=>material([.157,.108,.074])
const soot=()=>material([.051,.039,.034],.04,.76)
const bronze=()=>material([.33,.168,.074],.72,.49)
const bowl=[[0,0],[.128,0],[.184,.064],[.235,.249],[.222,.264],[.198,.246],[.141,.087],[.118,.055],[0,.056]]
const pot=[[0,0],[.109,0],[.12,.014],[.116,.041],[.218,.204],[.222,.256],[.21,.29],[.139,.356],[.14,.384],[.154,.401],[.143,.415],[.124,.412],[.113,.349],[0,.213]]

// A worn earth floor, charred planks, tenoned beams and diagonal braces.
earth()
billet(0,1,-.15,10,7,.15)
billet(0,4.24,0,11,.5,5)
post()
for(let i=-15;i<16;i++){
  billet(i*.293,3.15+.051*random(),0,.257+.034*random(),.17,4.6,.03*random(),.009)
}
for(const x of [-3.1,-1.5,1.31,2.99]){
  billet(x,1.78,.033,.257,.302,4.52,.035,.02)
  billet(x,1.78,.008,.322,.356,.195,.022,.024)
}
wood()
for(const z of [.34,1.85,2.61,2.97])billet(0,2.83,z,9,.214,.161,.006,.01)
billet(0,1.59,2.49,8.3,.39,.25,.034,.026)
billet(-2.89,1.6,1.41,.127,.168,1.196,0,.012,.892)
billet(2.71,1.68,1.37,.121,.18,1.182,0,.012,-.742)

// A squat unlit shaft furnace, uneven hand-laid clay courses.
for(const [cx,cy,k] of [[-1.376,1.18,1],[2.06,2.25,.774]]){
  soot()
  crock(cx,cy,0,k,[[.0,0],[.674,.018],[.629,1.018],[.38,1.563],[.263,1.571],[.261,.997],[0,.866]],.016)
  for(let j=0;j<12;j++){
    const r=.737-(j>6?.043*(j-6):.009*j)
    const count=15-Math.round(j*.32)
    for(let i=0;i<count;i++){
      const a=2*PI*(i+(j%2)*.5)/count-.25
      if(sin(a)<-.92 && j<4)continue
      if(random()<.18)soot()
      else earth()
      billet(cx+r*k*cos(a),cy+r*k*sin(a),k*(j*.127+.008),r*k*6.06/count,k*(.155+.026*random()),k*(.131+.008*random()),a+PI/2,.016)
    }
  }
  soot()
  crock(cx,cy,1.508*k,k,[[.506,0],[.503,.07],[.46,.094],[.304,.097],[.284,.071],[.282,-.023]])
}

// Low benches, stacked crucibles, scraps of fired clay. Slight specular
// breaks on a scoop and the rims of the bronze vessels carry the shimmer.
for(const [x,y,h] of [[1.66,.77,.816],[-2.31,.05,.577],[.02,2.368,1.23]]){
  post()
  for(const a of [-1,1])for(const b of [-1,1])billet(x+.72*a,y+.217*b,0,.144,.154,h,.04,.012)
  wood()
  billet(x,y-.25,h-.14,1.52,.055,.126)
  billet(x,y,h-.081,1.92,.66,.082,-.014)
  for(let i=0;i<4;i++){
    const q=x+.485*(i-1.5)
    if(i===0)bronze()
    else (i%2?earth:soot)()
    const n=i===1?4:1
    for(let j=0;j<n;j++)crock(q,y+.146*(random()-.5),h+.064*j,1.02-.05*random(),i===2?pot:bowl,.078*random())
  }
  earth()
  crock(x+.11,y-.18,0,1.72,pot)
}
bronze()
for(let i=0;i<5;i++){
  const x=1.59+i*.143
  const z=1.402+.374*random()
  const dx=(random()-.5)*.077
  rod([x,1.426,2.671],[x+dx,1.426,z],.015)
  if(i%2)crock(x+dx,1.392,z-.081,.388,bowl,.04)
  else billet(x+dx,1.415,z-.111,.07,.011,.194,.314,.002)
}
for(const x of [-2.4,-1.99,1.638,1.854,2.099]){
  post()
  const top=[x,1.139,1.74+.53*random()]
  const start=[x*.73,.327,0]
  rod(start,top,.022)
  bronze()
  rod([top[0]-.018,top[1]-.036,top[2]-.092],top,.026)
}
for(let i=0;i<367;i++){
  const x=random()*4.8-2.4, y=1.68*random()-.23
  const k=.017+.137*random()**2
  if(random()<.67)soot()
  else earth()
  billet(x,y,.011*random(),k,k*.416,k*random()*.513,PI*random(),k*.042)
}

emit('l',[0,0,1.018],[1,.384,.111],51,.26)
emit('l',[0,0,1.546],[1,.283,.094],18,.17)
mkdirSync(scratch,{recursive:true})
const exe=resolve(scratch,'render')
const dest=draft ? resolve(scratch,'proof.webp') : resolve(root,'src/components/experiences/worlds/bianzhong/art/foundry.webp')
execFileSync('c++',['-std=c++17','-ffast-math','-O3',resolve(import.meta.dirname,'light.cpp'),'-o',exe])
execFileSync(exe,[draft?'draft':'full','foundry'],{cwd:scratch,input:lines.join('\n'),stdio:['pipe','inherit','inherit']})
execFileSync('cwebp',['-quiet','-m','6','-q','81',resolve(scratch,'foundry.ppm'),'-o',dest])
rmSync(exe)
rmSync(resolve(scratch,'foundry.ppm'))

