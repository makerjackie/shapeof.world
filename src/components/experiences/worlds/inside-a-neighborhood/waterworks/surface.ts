import * as T from 'three'
import { bake, group, mat, mesh, pipe } from '../kit'
import { bound } from '../model'
import type { Frame, P } from '../plan'
import { east, north, south, tileY, west } from './deck'
import { grid, random, Specks, tau, type Host } from './form'

function screen(parent:Host) {
  const g=group(parent,[.046,-.0121,0],'drain')
  const hair=mat('#613e2c',.38,.12),floss=mat('#9c774c',.42,.17)
  const r=random(889)
  for(let i=0;i<34;i++) {
    const x=-.014-r()*.046,z=(r()-.5)*.06
    const list:P[]=[]
    for(let k=0;k<14;k++){
      const a=tau*k/11+i
      const d=.009+.008*Math.sin(i+k*.34)+r()*.005
      list.push([x+d*Math.cos(a),.001+r()*.003,z+d*Math.sin(a)])
    }
    pipe(g,list,.00044+r()*.0006,i%3?hair:floss,undefined,.002,4)
  }
  bake(g)
  return g
}

function pool(parent:Host) {
  const clock={value:0},depth={value:0},energy={value:0}
  const paint=new T.ShaderMaterial({
    uniforms:{clock,depth,energy},transparent:true,depthWrite:false,clipping:true,side:T.DoubleSide,
    vertexShader:`
      varying vec3 p;
      uniform float depth;
      #include <clipping_planes_pars_vertex>
      void main(){
        p=vec3(position.x,position.y<0.?position.y:depth,position.z);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      varying vec3 p;
      uniform float clock;
      uniform float energy;
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        float d=length(p.xz);
        float h=p.y+.014-.014*d;
        if(h<0.)discard;
        float u=length(p.xz-vec2(.033,-.206));
        float ring=energy*sin(u*235.-clock*17.);
        float light=sin(155.*d+clock*8.+.8*ring)+.58*ring;
        float foam=energy*smoothstep(1.34,1.55,light);
        vec3 water=mix(vec3(.018,.31,.46),vec3(.24,.69,.79),light*.13+.35);
        float edge=1.-smoothstep(.00004,.00045,h);
        gl_FragColor=vec4(water+.24*foam+.31*edge,.35+min(.4,h*45.)+.08*foam);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const water=mesh(parent,grid(2,2,(i,k)=>[i?south:north,0,k?east:west]),paint)
  water.raycast=()=>{}
  water.renderOrder=4
  // Visible water has a volume right up to the four exposed slice faces.
  const rim=mesh(parent,grid(5,2,(i,k)=>{
    const x=[north,south,south,north,north][i],z=[west,west,east,east,west][i]
    return [x,k?0:-.014,z]
  }),paint)
  rim.renderOrder=3
  rim.raycast=()=>{}
  return (time:number,pond:number,q:number)=>{
    rim.visible=water.visible=pond>.001
    clock.value=time
    // Integrate V=πh³/(3s²), slope s=1.4%. Outside the sloping shower patch
    // the illustrative level spreads out across the rest of the bathroom floor.
    const h=Math.min(.014,Math.cbrt(3*.014**2*pond/(1000*Math.PI)))
    depth.value=-.014+h+Math.min(.048,Math.max(0,pond-14.66)/9500)
    energy.value=bound(q/.17)
    return depth.value
  }
}

export function wetFloor(parent:Host) {
  const debris=screen(parent),pond=pool(parent)
  const drops=new Specks(parent,140,mat('#aedfee',.20,.30,{emissive:'#1c6682',transparent:true,opacity:.74,depthWrite:false}))
  const trails=new Specks(parent,128,mat('#4cbedf',.21,.31,{emissive:'#286273',transparent:true,opacity:.70,depthWrite:false}))
  const rand=random(739)
  const samples=Array.from({length:126},()=>[rand(),rand(),rand(),rand()])
  return (v:Frame,litres:number,drain:number)=>{
    const q=v.flows.shower/60,t=v.time
    debris.visible=v.clog>.015
    debris.scale.set(v.clog,.45+.9*v.clog,.36+.64*v.clog)
    const h=pond(t,litres,q)
    const speed=bound(Math.sqrt(q/.17),0,1.5)
    if(speed>.001){
      for(let i=0;i<116;i++){
        const [u,d,a,b]=samples[i]
        const x=.04+Math.cos(a*tau)*.137*b
        const z=-.211+Math.sin(a*tau)*.125*b
        const life=(u+t*(2.9+d))%1
        const y=Math.max(h,tileY(x,z))+.001
        const r=(.0006+d*.0019)*speed
        if(i<72) {
          const w=r*Math.min(1,life*6)
          drops.add(x,y+.089*(1-life*life),z,w,w*(1+life*4.2),w)
        } else {
          const k=4*life*(1-life)
          drops.add(x+(a-.5)*.047*life,y+.031*d*k,z+(b-.5)*.038*life,r*k,r*k*1.55,r*k)
        }
      }
    }
    if(drain>.001) {
      for(let i=0;i<91;i++) {
        const [u,d,a,b]=samples[i]
        const theta=(.18+.52*a)*Math.PI
        const k=(u+t*(.63+.72*b))%1
        const r=.046+(.11+d*.135)*(1-k)
        const x=Math.cos(theta)*r,z=-Math.sin(theta)*r
        const y=Math.max(tileY(x,z),h)+.00135
        const w=.0012+d*.002
        trails.add(x,y,z,w,.0008,w*(2+1.4*b))
      }
    }
    drops.show()
    trails.show()
  }
}
