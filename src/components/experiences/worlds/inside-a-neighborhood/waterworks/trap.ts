import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod } from '../kit'
import type { Journey } from '../journey'
import type { Frame, P } from '../plan'
import { bound, lerp, smooth } from '../model'
import { deck } from './deck'
import { down, grid, metalwork, random, section, Specks, tau, type Host, type Metals, type Station } from './form'
import { wetFloor } from './surface'

const R=.028
const invert=-.339, crown=-.394
// Integrate the actual 56 mm bore over circular bends, then invert the volume table.
// The table covers the interval between a completely dry bend and the dipped crown.
const fill=[0,.0182,.0483,.0879,.1348,.1872,.2435,.3018,.3606,.4178,.4707,.514]
function waterline(j:Journey) {
  const {seal,trapBase}=j.d
  if(seal>0 || trapBase>=.514) return lerp(crown,invert,seal)
  const i=Math.max(1,fill.findIndex(v=>v>=trapBase))
  const t=bound((trapBase-fill[i-1])/(fill[i]-fill[i-1]))
  return lerp(i===1?-.45:-.454+.005*i,-.449+.005*i,t)
}

/** The dip and outlet weir differ by 111 mm on centre. Deduct one clear bore for the seal. */
function route() {
  const path:Station[]=[down(-.029),down(-.364)]
  const quarter=(point:(c:number,s:number)=>Station)=>{
    for(let i=1;i<=15;i++)path.push(point(Math.cos(i*Math.PI/30),Math.sin(i*Math.PI/30)))
  }
  quarter((c,s)=>({x:-.058+.058*c,y:-.364-.058*s,nx:c,ny:-s}))
  path.push({x:-.149,y:-.422,nx:0,ny:-1})
  quarter((c,s)=>({x:-.149-.058*s,y:-.364-.058*c,nx:-s,ny:-c}))
  quarter((c,s)=>({x:-.26+.053*c,y:-.364+.053*s,nx:-c,ny:-s}))
  path.push(outlet(-.33),outlet(-.56))
  return path
}
const outlet=(x:number):Station=>({x,y:-.311+.02*(x+.26),nx:.019996,ny:-.9998})

function plumbing(parent:Host,m:Metals,path:Station[]) {
  const g=group(parent,undefined,'trap')
  const resin=mat('#e9e8dd',.41,.12),rim=mat('#fff2d4',.26,.25)
  section(g,path.slice(0,-2),.031,R,resin,m.bore,rim,m.cover)
  const arm=group(g,undefined,'branch')
  section(arm,path.slice(-3),.031,R,resin,m.bore,rim,m.cover)
  for(const y of [-.210,-.301]) {
    section(g,[down(y),down(y-.034)],.035,.031,resin,m.bore,rim)
    section(g,[down(y+.001),down(y-.003)],.036,.031,m.steel,m.seal,m.nickel)
    section(g,[down(y-.031),down(y-.035)],.036,.031,m.steel,m.seal,m.nickel)
    for(let i=0;i<3;i++)section(g,[down(y-.008-i*.006),down(y-.010-i*.006)],.0358,.035,resin,m.bore,rim)
  }
  for(const x of [-.282,-.514]){
    section(arm,[outlet(x),outlet(x-.035)],.035,.031,resin,m.seal,rim)
    for(const d of [.001,.031])section(arm,[outlet(x-d),outlet(x-d-.004)],.0365,.0345,m.steel,m.bore,m.nickel)
  }
  // Two-part pipe hanger with a soft liner and a threaded drop rod.
  const x=-.392,y=outlet(x).y
  box(arm,[x,-.185,0],[.064,.01,.053],m.steel,.0018)
  for(const side of [-1,1]){
    const a=x+side*.021
    rod(arm,[a,-.19,0],[a,-.196,0],.0055,m.nickel,undefined,6)
    const z=side*.043
    box(arm,[x,y,z],[.023,.006,.020],m.steel,.001)
    rod(arm,[x,y-.009,z],[x,y+.009,z],.0027,m.nickel)
    rod(arm,[x,y-.009,z],[x,y-.004,z],.0055,m.nut,undefined,6)
  }
  rod(arm,[x,-.189,0],[x,y+.036,0],.004,m.steel)
  for(const b of [-.195,-.253,-.271])rod(arm,[x,b,0],[x,b-.009,0],.008,m.nickel,undefined,6)
  section(arm,[outlet(x+.012),outlet(x-.012)],.035,.0311,m.seal,m.seal,m.nut)
  section(arm,[outlet(x+.012),outlet(x-.012)],.038,.035,m.nickel,m.nut,m.steel)
  // Formed steel rails, the clear section remains visible between them.
  for(const sign of [-1,1]) {
    const pts:P[]=[]
    for(let i=0;i<=12;i++) {
      const a=Math.PI*i/12
      pts.push([x+sign*.009,y+.036*Math.cos(a),.036*Math.sin(a)])
    }
    pipe(arm,pts,.00145,m.nickel,undefined,.001,6)
  }
  bake(g)
}

const levelGLSL=`
uniform float clock;
uniform float level;
uniform float head;
float surface(float x){
  float h=head*(1.+.044*sin(x*180.+clock*15.)+.045*sin(x*99.+clock*11.));
  return level+h+.02*min(x+.26,0.);
}`
const vertex=`
varying vec3 local;
${levelGLSL}
#include <clipping_planes_pars_vertex>
void main(){
  local=position;
  #ifdef SURFACE
    local.y=surface(local.x);
  #endif
  vec4 mvPosition=modelViewMatrix*vec4(local,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <clipping_planes_vertex>
}`
const fragment=`
varying vec3 local;
${levelGLSL}
#include <clipping_planes_pars_fragment>
// Exact distance from this fragment to the nearest pipe centreline in the section.
float bore(vec2 p) {
  if (p.y<-.364) return abs(length(vec2(p.x-clamp(p.x,-.149,-.058),p.y+.364))-.058);
  float outlet=p.x<-.26?abs(p.y+.311-.02*(p.x+.26)):abs(length(p+vec2(.260,.364))-.053);
  return min(abs(p.x),outlet);
}
void main(){
  #include <clipping_planes_fragment>
  float h=surface(local.x)-local.y;
  float rho=length(vec2(bore(local.xy),local.z));
  if(rho>.028 || (local.x<-.26 && head<.00001))discard;
  #ifdef SURFACE
    vec3 c=mix(vec3(.086,.59,.75),vec3(.55,.93,1.),smoothstep(.015,.028,rho));
  #else
    if(h<0.) discard;
    float glow=smoothstep(.017,.029,rho);
    float rip=.5+.5*sin(local.x*100.+local.y*210.+clock*5.);
    vec3 c=mix(vec3(.014,.41,.70),vec3(.005,.125,.31),smoothstep(.0,.12,h));
    c+=vec3(.027,.16,.16)*(glow+rip*head*4.);
    c=mix(c,vec3(.53,1.,1.),1.-smoothstep(.0005,.0028,h));
  #endif
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function trapped(parent:Host,path:Station[]){
  const g=group(parent,undefined,'trap')
  const uniforms={clock:{value:0},level:{value:invert},head:{value:0}}
  const paint=(top=false)=>new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms,
    defines:top?{SURFACE:1}:{},clipping:true,side:T.DoubleSide,
  })
  // Open cut, curved back and free surface are real geometry at their correct depth.
  const body=paint()
  const cut=grid(path.length,2,(i,k)=>{
    const {x,y,nx,ny}=path[i],r=k?R:-R
    return [x+r*nx,y+r*ny,.0001]
  })
  const side=grid(path.length,21,(i,k)=>{
    const {x,y,nx,ny}=path[i],angle=Math.PI*k/20,r=R-.00035
    return [x+r*Math.cos(angle)*nx,y+r*Math.cos(angle)*ny,-Math.sin(angle)*r]
  })
  const surface=grid(161,2,(i,k)=>[-.56+.59*i/160,0,-k*R])
  for(const piece of [mesh(g,cut,body),mesh(g,side,body),mesh(g,surface,paint(true))]){
    piece.castShadow=false
    piece.raycast=()=>{}
    piece.frustumCulled=false
  }
  return (time:number,h:number,head:number)=>{
    g.visible=h>-.44998
    uniforms.clock.value=time
    uniforms.level.value=h
    uniforms.head.value=head
  }
}

/** Small tick rule between the dipped crown and the standing level. */
function gauge(parent:Host,m:Metals) {
  const g=group(parent,undefined,'trap')
  const x=-.102
  const steel=mat('#a2b6b6',.28,.43,{emissive:'#23323b'})
  const brass=mat('#efc384',.29,.58,{emissive:'#522404'})
  for(let i=0;i<=11;i++){
    const y=crown+.005*i
    const major=i===0||i===11||i===10
    const width=major?.023:i%2===0?.013:.007
    box(g,[x+width*.5,y,.002],[width,major?.00145:.00085,.0016],i===10?brass:steel)
  }
  box(g,[x,-.3665,.002],[.0012,.056,.0012],m.nickel)
  for(const side of [-1,1]){
    for(let i=1;i<=4;i++)box(g,[x+side*(.011*i+.018),invert,.002],[.006,.00085,.001],steel)
  }
  bake(g)
  const level=box(parent,[x-.005,crown,.002],[.003,.055,.003],mat('#67d5ef',.3,.2,{emissive:'#1887a7'}),.0008,'trap')
  return (seal:number)=>{
    level.visible=seal>.001
    level.position.y=crown+seal*.0275
    level.scale.y=seal
  }
}

// The guide is tied to the scrubber. Its gold dot stays legible through the slab
// and follows the thin running layer (not the air in the horizontal branch).
function tracer(parent:Host) {
  const width={value:.058},alpha={value:1}
  const paint=new T.ShaderMaterial({
    uniforms:{width,alpha},transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`
      uniform float width;
      varying vec2 q;
      void main(){
        q=2.*position.xy;
        vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);
        centre.xy+=width*position.xy;
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      uniform float alpha;
      varying vec2 q;
      void main(){
        float r=length(q),aa=max(.017,fwidth(r)*.64);
        float core=1.-smoothstep(.34-aa,.34+aa,r);
        float bezel=1.-smoothstep(.423-aa,.423+aa,r);
        float ring=1.-smoothstep(.038-aa,.038+aa,abs(r-.73));
        vec3 amber=vec3(1.,.52,.13);
        vec3 tint=mix(vec3(.013,.051,.08),amber,core+ring);
        tint=mix(tint,vec3(1.,.97,.79),1.-smoothstep(.03,.26,length(q-vec2(-.07,.08))));
        gl_FragColor=vec4(tint,alpha*max(max(bezel,ring*.93),.22*(1.-smoothstep(.4,1.,r))));
        #include <colorspace_fragment>
      }`,
  })
  const dot=mesh(parent,new T.PlaneGeometry(1,1),paint)
  dot.castShadow=false
  dot.raycast=()=>{}
  dot.renderOrder=8
  return (v:Frame,p:T.Vector3,head:number,t:number)=>{
    dot.visible=t>=0&&t<1
    if(!dot.visible)return
    width.value=(v.mobile?.081:.058)*bound(v.distance/1.79,.42,1.22)
    alpha.value=1-smooth(t,.94,1)
    const y=invert+head*.55+.02*Math.min(0,p.x+.26)
    dot.position.set(p.x,p.x<-.207?Math.min(p.y,y):p.y,.003)
  }
}

function echoes(parent:Host) {
  const g=group(parent,undefined,'trap')
  const rings=Array.from({length:3},()=>{
    const m=new T.MeshBasicMaterial({color:'#54cfdf',transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide})
    const arc=mesh(g,new T.RingGeometry(.983,1,56,1,Math.PI*1.302,Math.PI*.396),m,[-.052,-.396,.073])
    arc.raycast=()=>{}
    return {m,arc}
  })
  return (v:Frame,activity:number,guided:boolean)=>{
    g.visible=activity>0 && v.floor>1
    for(let i=0;i<rings.length;i++){
      const {m,arc}=rings[i]
      const pulse=guided&&v.progress<1
      const t=pulse?bound(4*(v.progress-.625)-i*.25):(v.time*.81+i/3)%1
      const r=.067+(pulse?.348:.30)*t
      arc.scale.setScalar(r)
      // Transmission falls after passing through the dropped ceiling.
      const fade=1-.52*smooth(r,.28,.326)
      m.opacity=Math.sin(t*Math.PI)*(pulse?.93:v.mobile?.78:.64)*activity*fade
    }
  }
}

function stream(parent:Host,path:Station[]){
  const material=mat('#a1ecff',.24,.19,{emissive:'#4fa4cb'})
  const air=mat('#f4d79d',.47,.06,{emissive:'#a45b23',transparent:true,opacity:.56,depthWrite:false})
  const bubbles=new Specks(parent,128,material),gas=new Specks(parent,64,air)
  const water=mat('#47b9e5',.20,.26,{emissive:'#0c405e',transparent:true,opacity:.84,depthWrite:false})
  const jets=new Specks(parent,64,water)
  const rnd=random(8935)
  const particles=Array.from({length:120},()=>[rnd(),rnd(),rnd(),rnd()])
  const point=new T.Vector3(),guide=tracer(parent)
  const lengths=[0]
  for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y))
  function along(t:number) {
    const d=t*lengths[lengths.length-1]
    let k=1
    while(k<path.length-1&&lengths[k]<d)k++
    const f=bound((d-lengths[k-1])/(lengths[k]-lengths[k-1]))
    point.set(lerp(path[k-1].x,path[k].x,f),lerp(path[k-1].y,path[k].y,f),0)
    return Math.atan2(path[k].y-path[k-1].y,path[k].x-path[k-1].x)
  }
  return (v:Frame,level:number,head:number,inflow:number,guided:boolean) => {
    const t=v.time
    // At the small-screen framing, a millimetre projects to less than half a pixel.
    const enlarge=v.mobile?bound(v.distance-.83):0
    bubbles.size=1+.44*enlarge
    gas.size=1+.67*enlarge
    if(inflow>0) {
      const a=bound(Math.sqrt(inflow/.17),.3,1.3)
      for(let i=0;i<6;i++){
        const x=(i-2.5)*.005,z=.002+i*.0015
        for(let n=0;n<6;n++){
          const q=((t*2.8+particles[i][1])+n/6)%1
          const y=-.031+q*(level+head+.031)
          jets.add(x+.0015*Math.cos(i+q*19+t*8),y,z,.00115*a,.035,.0016*a)
        }
      }
      for(let i=0;i<44;i++){
        const [u,d,f,w]=particles[i]
        const q=(u+t*(1.48+.42*f))%1,y=-.025+q*q*(level+head+.022)
        const r=.0009+.0016*d
        bubbles.add((w-.5)*.036,y,.002+f*.014,r*a,r*(1+q*2.3),r*a)
      }
    }
    if(head>0){
      for(let i=0;i<70;i++){
        const [u,d,f,w]=particles[i]
        const q=(u+t*.54)%1
        const angle=along(.32+.68*q)
        const out=point.x<-.232
        const y=out?invert+head*(.18+.60*d)+Math.min(0,point.x+.26)*.02:point.y+(d-.5)*.033
        const r=.00065+.0012*w
        if(y>level+head-.001)continue
        bubbles.add(point.x,y,.0007+f*.004,out?r*2.5:r,r,r,angle)
      }
    }else if(v.seal===0){
      // Gas can travel only through the part of the bore left open above the water.
      for(let i=0;i<47;i++){
        const [u,a,b,c]=particles[i]
        const q=1-(u+t*.283)%1
        const angle=along(q)
        const r=.00145+a*.00175
        const y=Math.max(point.y+(b-.5)*.021,level+r+.002)
        if(y>crown-r && y<-.381 && point.x<-.048&&point.x>-.16)continue
        gas.add(point.x,y,.0008+c*.005,r*2.9,r,r,angle)
      }
      if(level<crown-.001)for(let i=0;i<13;i++){
        const [u,a,b]=particles[i],q=(u+t*.85)%1
        const r=(.002+a*.0017)*(1-q)
        gas.add(.044*(a-.5)+.021*q*Math.sin(t*4+6*q),-.014+.089*q,.034*(b-.5),r,2.8*r,r,q*Math.cos(t*4+6*q))
      }
    }
    const phase=guided?v.progress/(v.floor>1?.66:1):-1
    if(phase>=0&&phase<1)along(phase)
    guide(v,point,head,phase)
    bubbles.show()
    gas.show()
    jets.show()
  }
}

export function trap(parent:Host,j:Journey) {
  const root=group(parent,[5.43,0,-1.91],'trap')
  root.rotation.y=-Math.PI/2
  const metal=metalwork(),path=route()
  const lower=deck(root,metal)
  plumbing(root,metal,path)
  const surface=wetFloor(root)
  const liquid=trapped(root,path),rule=gauge(root,metal),noise=echoes(root),flow=stream(root,path)
  return {root,update(v:Frame){
    lower.g.visible=v.floor>1
    lower.glow.emissiveIntensity=v.powered.lights?.92:0
    const h=waterline(j),q=v.flows.shower/60
    const rate=Math.min(j.w.showerCapacity,q+(j.d.pond>0?j.w.showerCapacity:0))
    const head=v.seal>=.99999?.012*Math.pow(rate/.17,.51):0
    surface(v,j.d.pond,rate)
    liquid(v.time,h,head)
    rule(v.seal)
    const guided=head>0&&v.focus==='trap'&&j.timed
    flow(v,h,head,rate,guided)
    noise(v,Math.min(1,Math.sqrt(rate/.18)),guided)
  }}
}
