import * as T from 'three'
import { ball, box, group, mat, mesh } from '../kit'
import { random, TAU } from '../flat/forms'
import type { P } from '../plan'

type XZ=[number,number]
type Grain='earth'|'gravel'|'paving'
const colour=new T.Color()
function grains(kind:Grain) {
  const n=256,rnd=random(kind==='earth'?375:kind==='gravel'?215:681)
  const raw=new Uint8Array(n*n*4)
  const fill=(x:number,y:number,k:number)=>{
    const q=4*((x&255)+(y&255)*n)
    const c=Math.min(255,k)
    raw[q]=c;raw[q+1]=c;raw[q+2]=c;raw[q+3]=255
  }
  // Tile both very fine grains and irregular broken aggregate across the cut.
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const undulation=kind==='earth'?12*Math.sin(y*.196+1.3*Math.sin(x*.074))+8*Math.sin(y*.442+.5*Math.sin(x*.098)):0
    fill(x,y,144+103*rnd()+undulation)
  }
  const rough=kind==='gravel'
  for(let i=0;i<(rough?1340:670);i++){
    const u=Math.floor(rnd()*256),v=Math.floor(rnd()*256)
    const f=rnd(),r=rough?1+f*f*5.2:kind==='earth'?.6+f*f*2.94:.58+1.13*f
    const tilt=.82*(rnd()-.5),a=130+116*rnd()
    for(let j=-Math.ceil(.7*r);j<=.7*r;j++)for(let k=-Math.ceil(r);k<=r;k++){
      if((k+tilt*j)**2+2.1*j*j<=r*r*(.87+.27*rnd()))fill(u+k,v+j,a+17*rnd()+j*5)
    }
  }
  const map=new T.DataTexture(raw,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return mat('#ffffff',.91,.018,{map,vertexColors:true})
}
export function finishes(){
  return {earth:grains('earth'),gravel:grains('gravel'),paving:grains('paving')}
}
export type Finish=ReturnType<typeof finishes>
export const rect=(x0:number,x1:number,z0:number,z1:number):XZ[]=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]

/** Extrude a footprint in plan. Use metres to project the same grain scale
 * onto the side cuts, the surface and the rebates around a chamber. */
export function layer(g:T.Group,points:XZ[],base:number,top:number,c:string,m:T.Material){
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
  const geo=new T.ExtrudeGeometry(shape,{depth:top-base,bevelEnabled:false})
  geo.rotateX(-Math.PI/2).translate(0,base,0)
  return grain(g,geo,base,c,m)
}

export function grain(g:T.Group,geo:T.BufferGeometry,base:number,c:string,m:T.Material){
  const {position:p,normal:n,uv}=geo.attributes
  const col=[]
  colour.set(c)
  for(let i=0;i<p.count;i++){
    const hor=Math.abs(n.getY(i))>.8
    uv.setXY(i,Math.abs(n.getX(i))>.7?p.getZ(i):p.getX(i),hor?p.getZ(i):p.getY(i))
    const k=hor||p.getY(i)>base+.0001?1:.87
    col.push(colour.r*k,colour.g*k,colour.b*k)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  return mesh(g,geo,m)
}

/** A planting strip and a few tufts of longer grass give the roads a common edge. */
export function verge(g:T.Group,f:Finish,x0:number,x1:number,z0:number,z1:number,h:number){
  const plan=rect(x0,x1,z0,z1)
  layer(g,plan,h-.23,h-.022,'#765138',f.earth)
  layer(g,plan,h-.022,h,'#789451',f.gravel)
  const rnd=random(400),coords:number[]=[],colors:number[]=[]
  const count=Math.ceil(68*(x1-x0)*(z1-z0))
  for(let i=0;i<count;i++){
    const x=x0+.041+(x1-x0-.082)*rnd(),z=z0+.034+(z1-z0-.068)*rnd()
    const size=.041+.147*rnd()
    for(let j=0;j<13;j++){
      const a=j*2.4+i,u=Math.cos(a),v=Math.sin(a),w=.003+.008*rnd()
      const t=size*(.46+.53*rnd()),s=t*(.16+.81*rnd())
      const blade=(d:number,y:number,b:number)=>{
        coords.push(x+u*d-v*b,h+y,z+v*d+u*b)
        const gain=.46+.98*y/t
        colors.push(gain*colour.r,gain*colour.g,gain*colour.b)
      }
      colour.set(['#69904e','#7fa856','#a4b95d','#567441'][(i+j)%4])
      blade(0,-.004,-w);blade(0,-.004,w);blade(s*.41,.69*t,-.72*w)
      blade(0,-.004,w);blade(s*.41,.69*t,.72*w);blade(s*.41,.69*t,-.72*w)
      blade(s*.41,.69*t,-.72*w);blade(s*.41,.69*t,.72*w);blade(s,t,0)
    }
    if(i%4===0)ball(g,[x,h+.011,z],[.059,.038,.074],i%8?'#b3a98b':'#a99e7e',undefined,7)
  }
  const turf=new T.BufferGeometry()
  turf.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  turf.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  turf.computeVertexNormals()
  mesh(g,turf,mat('#ffffff',.82,.02,{vertexColors:true,side:T.DoubleSide}))
}

export function asphalt(g:T.Group,f:Finish,plan:XZ[],h:number) {
  layer(g,plan,h-.34,h-.10,'#9e9689',f.gravel)
  layer(g,plan,h-.10,h-.04,'#635f58',f.gravel)
  layer(g,plan,h-.04,h,'#49535b',f.paving)
}

/** A notch in the backfill leaves the service bed uncovered. Y=0 locally
 * is the line axis. The top of the pavement is exactly world Y=0. */
export function inletStreet(g:T.Group,f:Finish,h:number,supply:boolean,r:number) {
  const a=supply?-1.07:-1.39,b=supply?1.66:1.39
  const rear=-1.14,front=supply?-.29:-.167,ledge=supply?.98:.315
  const face=rect(a,b,rear,front),base=rect(a,b,rear,ledge)
  const sand=supply?-.264:-r-.009,cut=supply?.296:.18
  layer(g,base,sand-.235,sand-.108,'#875c40',f.earth)
  layer(g,base,sand-.108,sand,'#c7a374',f.gravel)
  if(supply)mainBed(g,f,a,b,rear,front,ledge,sand,cut)
  else layer(g,face,sand,cut,'#cdad80',f.earth)
  const fill=h-.51
  layer(g,face,cut,cut+.13,'#ccaa79',f.gravel)
  layer(g,face,cut+.13,fill,'#ad805c',f.earth)
  layer(g,face,fill,h-.34,'#b9a184',f.gravel)
  asphalt(g,f,rect(a,.006,rear,front),h)
  layer(g,rect(.006,.12,rear,front),h-.34,h-.2685,'#b5a58c',f.gravel)
  const curb=group(g,[.006,h,0])
  for(let i=0;i<2;i++){
    const d=(front-rear)*.5
    box(curb,[.057,-.122,rear+(i+.5)*d],[.114,.293,d-.004],'#d0cdc1',.008)
  }
  layer(g,rect(.12,b,rear,front),h-.34,h-.23,'#997858',f.earth)
  layer(g,rect(.12,.829,rear,front),h-.23,h-.064,'#b9ac93',f.gravel)
  const d=(front-rear)/4
  for(let i=0;i<4;i++)for(let k=0;k<2;k++){
    const at:P=[.12+(k+.5)*.355,h-.032,rear+d*(i+.5)]
    box(g,at,[.352,.064,d-.003],['#cfc1aa','#e2d2b8','#d6ccb7'][(i+k)%3],.004)
  }
  verge(g,f,.829,b,rear,front,h)
  box(g,[-.239,h+.001,(front+rear)*.5],[.069,.002,front-rear],'#eee9d7',.0004)
  // The surface has been sawn through the verge rather than lifted clear.
  for(let k=0;k<7;k++)box(g,[-.054,h+.001,rear+.109+.042*k],[.076,.003,.017],'#2c343b',.001)
}

export function chips(g:T.Group,range:[number,number],z:[number,number],height:number,n:number){
  const rnd=random(914)
  const stone=['#a68d70','#9a7c61','#d4b28b','#c1ab8b','#b19d83']
  const chip=new T.DodecahedronGeometry(1,0)
  for(let i=0;i<n;i++){
    const x=range[0]+(range[1]-range[0])*rnd(),w=z[0]+(z[1]-z[0])*rnd()
    const r=.004+.013*rnd()
    const pebble=mesh(g,chip,stone[i%5],[x,height,w])
    pebble.scale.set(1.33*r,.65*r,r);pebble.rotation.y=rnd()*TAU
  }
}

/** Profile of the continuous granular bed beneath the tee. The rear fill
 * surrounds the larger bell at the cut face, then follows the smaller barrel. */
function mainBed(g:T.Group,f:Finish,a:number,b:number,rear:number,front:number,ledge:number,sand:number,cut:number){
  const pour=(shape:T.Shape,z0:number,z1:number)=>{
    const geo=new T.ExtrudeGeometry(shape,{depth:z1-z0,curveSegments:36,bevelEnabled:false})
    geo.translate(0,0,z0)
    grain(g,geo,sand,'#d1a673',f.earth)
  }
  for(const [lo,hi,r]of [[rear,-.391,.217],[-.391,front,.26]]){
    const path=new T.Shape()
    path.moveTo(a,sand);path.lineTo(a,cut);path.lineTo(b,cut);path.lineTo(b,sand);path.closePath()
    const bore=new T.Path()
    bore.absarc(0,0,r,0,Math.PI*2,false)
    path.holes.push(bore)
    pour(path,lo,hi)
  }
  for(const [lo,hi,r]of [[front,-.249,.26],[-.249,.249,.215],[.249,.391,.26],[.391,ledge,.215]]){
    const shelf=hi===.249?.186:.118
    const path=new T.Shape()
    path.moveTo(a,sand);path.lineTo(a,-.158)
    path.absarc(0,0,r,Math.PI+Math.asin(.158/r),Math.PI*2-Math.asin(shelf/r),false)
    path.lineTo(.476,-shelf);path.lineTo(.536,-.118)
    path.lineTo(b,-.118);path.lineTo(b,sand);path.closePath()
    pour(path,lo,hi)
  }
}
