import * as T from 'three'
import { box, group, mat } from '../kit'
import { back, patch, spin } from './parts'
import { asphalt, grain, layer, rect, verge, type Finish } from './street'
import type { Drain } from './drain'

export const c=1.22,ri=.55
const ro=.68,top=.36,floor=-.58,rear=-1.24

/** The section is sawn along the axis. Each wall / soil mass is extruded
 * around a semicircular aperture that falls with its own pipe. */
function pierced(g:T.Group,d:Drain,x0:number,x1:number,lo:number,hi:number,r:number,color:string,m:T.Material){
  const path=new T.Shape()
  path.moveTo(0,lo)
  path.lineTo(-rear,lo);path.lineTo(-rear,hi);path.lineTo(0,hi)
  for(let i=0;i<=28;i++){
    const u=i*Math.PI/28
    path.lineTo(r*Math.sin(u),r*Math.cos(u))
  }
  path.closePath()
  const geo=new T.ExtrudeGeometry(path,{depth:x1-x0,bevelEnabled:false})
  geo.rotateY(Math.PI*.5).translate(x0,0,0)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getY(i))<r+.001)p.setY(i,p.getY(i)+d.centre(p.getX(i)))
  }
  geo.computeVertexNormals()
  grain(g,geo,lo,color,m)
}

function around(r:number){
  const plan=rect(.155,3.37,rear,0)
  for(let i=0;i<=48;i++){
    const a=i*Math.PI/48
    plan.splice(-1,0,[c+r*Math.cos(a),-r*Math.sin(a)])
  }
  return plan
}

export function surroundings(g:T.Group,f:Finish,d:Drain) {
  const h=d.h
  // The local origin is the centre of the basement wall. Its slab and
  // landscaping use the same levels as the full garage in the main scene.
  pierced(g,d,-.155,.155,-.73,h-1.30,d.inlet+.0385,'#cdc8bb',f.paving)
  const slab=rect(-1.46,.155,rear,0)
  layer(g,slab,h-1.30,h-.95,'#c5bfb4',f.paving)
  layer(g,slab,h-.95,h-.932,'#424749',f.paving)
  layer(g,slab,h-.932,h-.23,'#a57851',f.earth)
  verge(g,f,-1.46,-.632,rear,0,h)
  layer(g,rect(-.632,.155,rear,0),h-.23,h-.066,'#c2b598',f.gravel)
  for(let i=0;i<4;i++){
    for(let j=0;j<2;j++){
      box(g,[-.466+j*.334,h-.033,rear+.31*(i+.5)],[.332,.066,.307],i%2?'#dccfb9':'#cfbea5',.005)
    }
    box(g,[.095,h-.079,rear+.31*(i+.5)],[.12,.196,.306],'#e1ddd0',.009)
  }
  const earth=around(ro)
  layer(g,earth,top,h-.75,'#b28a65',f.earth)
  layer(g,earth,h-.75,h-.46,'#b9a184',f.gravel)
  const neck=around(.46)
  layer(g,neck,h-.46,h-.34,'#b9a184',f.gravel)
  asphalt(g,f,neck,h)
  box(g,[2.91,h+.001,rear*.5],[.1,.002,-rear],'#ede7d7')
  pierced(g,d,.155,c-ro,-.73,top,d.inlet+.002,'#c9a779',f.gravel)
  pierced(g,d,c+ro,3.37,-.73,top,d.outer+.002,'#c9a779',f.gravel)
  layer(g,rect(c-ro,c+ro,rear,-ro),-.73,top,'#a8825f',f.earth)
}

/** Two bores interrupt the bottom ring. Build the inside, outside and
 * section faces parametrically so the pipes can meet the open channel. */
function base(g:T.Group,d:Drain) {
  const wall=mat('#aba496',.82,.03,{side:T.DoubleSide})
  const cut=mat('#d1cabe',.79,.03,{side:T.DoubleSide})
  for(const sign of [-1,1]){
    const r=sign<0?d.inlet:d.outer
    for(const R of [ri,ro]){
      const angle=Math.asin(r/R)
      patch(g,wall,(u,v)=>{
        const t=angle+u*(Math.PI*.5-angle)
        return [c+sign*R*Math.cos(t),floor+v*(top-floor),-R*Math.sin(t)]
      },20,1)
    }
    for(const half of [1,-1]){
      const edge=half===1?top:floor
      for(const R of [ri,ro]){
        patch(g,wall,(u,v)=>{
          const z=-r*Math.sin(u*Math.PI*.5)
          const x=c+sign*Math.sqrt(R*R-z*z)
          const rim=d.centre(x)+half*r*Math.cos(u*Math.PI*.5)
          return [x,rim+v*(edge-rim),z]
        },14,1)
      }
      patch(g,cut,(u,v)=>{
        const x=c+sign*(ri+u*(ro-ri))
        const rim=d.centre(x)+half*r
        return [x,rim+v*(edge-rim),0]
      },1,1)
    }
  }
  // A U-shaped channel widens between the two bores, with sloping benches.
  // Use a circular parameter in both directions. The cylindrical wall
  // bounds the channel at its ends and the bench meets it tangentially.
  const bed=mat('#867b6d',.73,.04,{side:T.DoubleSide})
  const section=(t:number)=>{
    const x=c-ri*Math.cos(Math.PI*t),width=ri*Math.sin(Math.PI*t)
    const r=d.radius(x),angle=Math.asin(Math.min(1,width/r))
    return {x,r,width,angle,y:d.centre(x)}
  }
  patch(g,bed,(t,u)=>{
    const {x,r,angle,y}=section(t)
    return [x,y-r*Math.cos(angle*u),-r*Math.sin(angle*u)]
  },96,18)
  patch(g,bed,(t,u)=>{
    const {x,r,width,angle,y}=section(t)
    const run=Math.max(0,width-r)*u
    return [x,y-r*Math.cos(angle)+.04*run,-Math.min(width,r)-run]
  },96,1)
  patch(g,cut,(t,u)=>{
    const {x,r,y}=section(t)
    return [x,floor+(y-r-floor)*u,0]
  },96,1)
}

function lid(g:T.Group,h:number){
  const cast=mat('#464a4a',.62,.49)
  const raised=mat('#787e79',.44,.55)
  spin(g,[[.326,h-.095],[.452,h-.095],[.46,h-.062],[.46,h-.006],
    [.451,h],[.413,h],[.413,h-.051],[.326,h-.051]],cast,back)
  spin(g,[[0,h-.047],[.403,h-.047],[.409,h-.04],[.409,h-.009],
    [.403,h-.004],[0,h-.004]],cast)
  for(const r of [.066,.329,.387]){
    spin(g,[[r-.008,h-.004],[r,h-.004],[r,h],[r-.008,h]],raised)
  }
  // Low-relief tread, flush with the asphalt.
  for(let i=-6;i<=6;i++)for(let k=-6;k<=6;k++){
    const x=.047*i,z=.047*k
    if(Math.hypot(x,z)>.297||Math.hypot(x,z)<.084)continue
    const block=box(g,[x,h-.002,z],[.038,.004,.008],raised)
    block.rotation.y=(i+k)%2?.69:-.69
  }
}

/** Keep the inner face subtly shaded toward the bottom of each cast ring.
 * Its texture uses arc length so that aggregate stays round on curved walls. */
function castRing(g:T.Group,d:Drain,f:Finish,i:number,t:number){
  const y=top+i*t
  const part=spin(g,[[ri+.013,y],[ro-.012,y],[ro,y+.012],[ro,y+t-.018],
    [ro-.013,y+t-.007],[ri+.012,y+t-.007],[ri,y+t-.02],[ri,y+.013]],f.paving,back)
  const {geometry:geo}=part,{position:p,normal:n}=geo.attributes
  const uv=[],colors=[],tint=new T.Color(i%2?'#c6c2b6':'#cecabc')
  for(let j=0;j<p.count;j++){
    const a=ri*Math.atan2(p.getX(j),-p.getZ(j)),v=p.getY(j)-y
    const inside=p.getX(j)*n.getX(j)+p.getZ(j)*n.getZ(j)<-.14
    const patina=.026*Math.cos(a*26)+.012*Math.sin(a*73+i)
    const shade=inside?.78+.27*p.getY(j)/d.h-.19*Math.exp(-v*24)+patina:1
    uv.push(inside?a*1.8:p.getX(j)*1.8,p.getY(j)*1.8)
    colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
  }
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
}

export function chamber(g:T.Group,d:Drain,f:Finish){
  const shell=group(g,[c,0,0]),h=d.h
  spin(shell,[[0,-.73],[ro,-.73],[ro,floor],[0,floor]],'#a69e91',back)
  base(g,d)
  const n=Math.ceil((h-.75-top)/.82)
  const t=(h-.75-top)/n
  const seam='#6b6863'
  for(let i=0;i<n;i++){
    const y=top+i*t
    castRing(shell,d,f,i,t)
    spin(shell,[[ri+.007,y+t-.008],[ro-.014,y+t-.008],[ro-.014,y+t],[ri+.007,y+t]],seam,back)
  }
  spin(shell,[[ri,h-.75],[ro,h-.75],[ro,h-.46],[.46,h-.46],[.46,h-.095],
    [.343,h-.095],[.343,h-.573],[.514,h-.67],[ri,h-.70]],'#c8c4b9',back)
  lid(shell,h)
}
