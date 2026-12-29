import { CatmullRomCurve3, Vector3 } from 'three'
import { grid } from './bake.mjs'

const pi=Math.PI, tau=pi*2, {cos,sin}=Math
const vec=(...args)=>new Vector3(...args)
const up=vec(0,1,0), forward=vec(0,0,1)
const part=()=>({vertices:[],indices:[]})
const surface=(p, kind=4, wear=0, u=0,v=0,angle=0,h=1) => ({p,kind,wear,u,v,angle,h})

// Turned parts. In a profile each row gives radius, axial position, edge
// wear and (optionally) a separate decorative treatment.
function turn(part,base,axis,path,segments=32,kind=4,anchor=null,flute=0) {
  const a=axis.clone().normalize()
  const ex=(Math.abs(a.y)>.96 ? forward : up).clone().cross(a).normalize()
  const ez=a.clone().cross(ex)
  grid(part,segments,path.length-1,true,(u,v,i,j)=>{
    const [r,t,wear=0,style=kind]=path[j], angle=tau*u
    const radius=r*(1+flute*cos(8*angle))
    const p=base.clone().addScaledVector(a,t)
      .addScaledVector(ex,radius*cos(angle)).addScaledVector(ez,radius*sin(angle))
    return surface(p,style,wear,u,v,anchor?.angle,anchor?.height)
  })
}

// Vary the section along a tube, transporting the local basis with the curve.
function castTube(part,path,kind=4,segments=12,steps=28,wear=.19){
  const spline=new CatmullRomCurve3(path.map(([x,y,z])=>vec(x,y,z)))
  const frames=spline.computeFrenetFrames(steps,false)
  grid(part,segments,steps,true,(u,v,i,j)=>{
    const k=v*(path.length-1), k0=Math.min(path.length-2,Math.floor(k))
    const radius=path[k0][3]+(path[k0+1][3]-path[k0][3])*(k-k0)
    const p=spline.getPointAt(v).addScaledVector(frames.normals[j],radius*cos(u*tau))
      .addScaledVector(frames.binormals[j],radius*sin(u*tau))
    return surface(p,kind,wear,u,v)
  })
}
function bead(part,x,y,z,rx,ry,rz,kind=4,wear=.28,n=18,rings=12){
  grid(part,n,rings,true,(u,v)=>{
    const a=tau*u,b=(v-.5)*(pi-.004)
    const p=vec(x+rx*cos(a)*cos(b),y+ry*sin(b),z-rz*sin(a)*cos(b))
    return surface(p,kind,wear,u,v)
  })
}

export { bead, castTube, forward, part, surface, turn, up, vec }
// A small bevel follows both the perimeter and the ends of the board.
export function slab(g,x,y,z,w,h,d,kind,corner=.005,angle=0) {
  const r=Math.min(corner,w*.42,h*.42,d*.42)
  const layers=[
    [r,-d/2,.02,.0001],[r,-d/2,.1,.984],[.27*r,-d/2+.33*r,.34,1],
    [0,-d/2+r,.34,1],[0,d/2-r,.34,1],[.27*r,d/2-.33*r,.5,1],
    [r,d/2,.12,.984],[r,d/2,.025,.0001],
  ]
  grid(g,12,layers.length-1,true,(u,v,i,j)=>{
    const [k,t,wear,f]=layers[j]
    const corner=(i/3|0)%4, a=(i%3)*pi/4+corner*pi/2
    const X=((corner===0||corner===3 ? 1:-1)*(w/2-r)+(r-k*.96)*cos(a))*f
    const Y=((corner<2 ? 1:-1)*(h/2-r)+(r-k*.96)*sin(a))*f
    const p=vec(x+X*cos(angle)+t*sin(angle),y+Y,z+t*cos(angle)-X*sin(angle))
    return surface(p,kind,wear,X/w+.5,Y/h+.5)
  })
}

