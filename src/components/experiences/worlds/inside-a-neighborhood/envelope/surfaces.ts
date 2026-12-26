import * as T from 'three'
import { mat, mesh } from '../kit'
import { random, TAU } from '../flat/forms'
import { back, front } from './lens'

type Finish='cut'|'wool'|'stone'
/** Fine aggregate on sawn surfaces, pressed fibres and honed stone. Fixed seed, linear greyscale. */
function grain(kind:Finish) {
  const rnd=random(2621), n=kind==='cut'?512:256, mask=n-1
  const pixels=new Uint8Array(n*n*4)
  const pixel=(x:number,y:number)=>4*((x&mask)+n*(y&mask))
  function put(i:number,v:number){
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,Math.max(0,v))
    pixels[i+3]=255
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const s=TAU*x/n,t=TAU*y/n
    const a=kind==='stone'?235+5*Math.sin(s+3*t+Math.cos(s*2+t)*.8)+7*Math.cos(6*s-5*t+Math.cos(t*4)):
      kind==='wool'?213+15*Math.sin(t*18+.53*Math.sin(s*3)):212+7*Math.cos(3*s+2*t)
    put(pixel(x,y),a+(rnd()-.5)*(kind==='stone'?28:71))
  }
  if(kind==='wool'){
    for(let k=0;k<13000;k++){
      const x=rnd()*n,y=rnd()*n,len=1+rnd()*17,slope=(rnd()-.5)*.58
      const tone=50+rnd()*290
      for(let i=0;i<len;i++){
        const j=pixel(x+i,y+i*slope+.48*Math.sin(.23*i))
        put(j,pixels[j]*.54+tone*.46)
      }
    }
  }else{
    const concrete=kind==='cut'
    for(let k=0;k<(concrete?10300:2100);k++){
      const x=rnd()*n,y=rnd()*n
      const r=concrete?1.05+15*rnd()**8:.41+1.4*rnd()**5
      const phase=rnd()*TAU,aspect=.54+.46*rnd(),c=Math.cos(phase),s=Math.sin(phase)
      const tone=concrete?91+rnd()*182:148+rnd()*95
      for(let u=-Math.ceil(r);u<=r;u++)for(let v=-Math.ceil(r);v<=r;v++){
        const w=u*c+v*s,h=v*c-u*s
        const d=Math.hypot(w,h/aspect)/r, theta=Math.atan2(h,w)
        const alpha=(1+.16*Math.sin(3*theta+phase)+.12*Math.cos(5*theta-phase)-d)*r+.5
        if(alpha<=0)continue
        const i=pixel(x+u,y+v)
        put(i,pixels[i]+Math.min(1,alpha)*(tone+(rnd()-.5)*29-pixels[i]))
      }
    }
  }
  const tex=new T.DataTexture(pixels,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true
  return tex
}

export function surfaces(){
  const surface=(kind:Finish,rough:number,relief:number)=>{
    const map=grain(kind)
    return mat(0xffffff,rough,.018,{map,vertexColors:true,bumpMap:map,bumpScale:relief})
  }
  return {
    cut:surface('cut',.87,.00048), wool:surface('wool',.99,.00095), stone:surface('stone',.48,.00013),
    profile:mat(0xffffff,.31,.45,{vertexColors:true}), alloy:mat('#32464c',.29,.55), bright:mat('#9faeb0',.26,.68),
    bronze:mat('#bb8d50',.32,.59), rubber:mat('#1c2528',.86,.01),
  }
}
export type Surfaces=ReturnType<typeof surfaces>
type Pair=[number,number]

/** Extrusions share their section with the glazing diagram. UVs are projected in metres. */
export function section(g:T.Group,outline:Pair[],ink:T.Material,start=back,end=front,tone?:string,holes:Pair[][]=[],caps:'both'|'top'|'none'='both') {
  const path=(a:Pair[])=>a.map(([x,y])=>new T.Vector2(x,y))
  const shape=new T.Shape(path(outline))
  // Mirroring the outer sash also reverses its chamber winding.
  for(const loop of holes){
    const points=path(loop)
    shape.holes.push(new T.Path(T.ShapeUtils.isClockWise(points)?points.reverse():points))
  }
  const geo=new T.ExtrudeGeometry(shape,{depth:end-start,bevelEnabled:false})
  geo.translate(0,0,start)
  if(ink.vertexColors) {
    const {position:p,normal:n,uv}=geo.attributes
    const c=new T.Color(tone??'#32464c'), edge=new T.Color('#b2c0c1'), colour=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const u=Math.abs(n.getX(i))>.65?z:x, v=Math.abs(n.getY(i))>.65?z:y
      uv.setXY(i,u*3.2,v*3.2)
      const exposed=caps==='both' ? Math.abs(n.getZ(i))>.75 : caps==='top' && n.getZ(i)>.75
      const tint=!tone&&exposed ? edge : c
      tint.toArray(colour,3*i)
    }
    geo.setAttribute('color',new T.BufferAttribute(colour,3))
  }
  return mesh(g,geo,ink)
}
export const rect=(a:number,b:number,y:number,h:number):Pair[]=>[[a,y],[b,y],[b,h],[a,h]]
