import * as T from 'three'
import { bake, group, mat, mesh, rod } from '../kit'
import type { Assembly } from '../plan'
import type { Journey } from '../journey'
import { wireComparison } from '../model'
import { brass, steel, type Host } from './forms'

const tau=Math.PI*2
// Two enlarged coupons from the socket conductor. Only the ratios carry
// physical meaning. The insulator is retracted to expose the same length.
function coupon(host:Host,y:number,base:boolean) {
  const id=base?'wireReference':'wireSample', root=group(host,[0,y,0],id)
  const body=group(root)
  const copper=mat(0xe28a5a,.295,.68)
  const face=mat(0xf3ab74,.475,.51)
  const blue=mat(base?0x294f68:0x1b736c,.33,.12)
  const edge=mat(base?0x6291ab:0x5caa95,.42,.13)
  function turn(profile:number[][],finish:T.Material){
    const g=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),72)
    mesh(body,g,finish).rotation.z=-Math.PI/2
  }
  turn([[-53,.05],[-53,10.2],[-52.7,10.54],[-52.25,10.7],[-6.5,10.7],[-6.05,10.45],[-5.84,10.04],[-5.84,8.35],[-6.14,8.19],[-52,8.19]],blue)
  turn([[-52.9,6],[-52.9,8.31],[1.45,8.31],[1.9,8.07],[2.1,7.79],[2.1,6.05],[1.97,6]],mat(0xe1d8be,.39,.12))
  turn([[-53,.0],[-53,5.99],[40.77,5.99],[41.232,5.85],[41.4,5.59],[41.4,0]],copper)
  rod(body,[41.39,0,0],[41.436,0,0],5.585,face,id,62)
  for(let i=0;i<11;i++){
    const ring=mesh(body,new T.TorusGeometry(1.1+.42*i,.021,3,56),i%3?face:brass,[41.44,0,0])
    ring.rotation.y=Math.PI/2
  }
  for(let i=0;i<39;i++){
    const a=tau*i/39,b=Math.cos(a)*5.983,c=Math.sin(a)*5.983
    rod(body,[2.1,b,c],[40.638,b,c],.023,i%3?face:brass,undefined,4)
  }
  for(const x of [-46,-44,-20]){
    turn([[x,10.68],[x+.12,10.8],[x+1.08,10.8],[x+1.2,10.68]],edge)
  }
  for(const x of [-51,-13]){
    turn([[x,10.69],[x+.46,11.2],[x+.91,11.31],[x+2.68,11.31],[x+3.34,11.05],[x+3.56,10.68]],steel)
  }
  const faceMark=mesh(body,new T.RingGeometry(8.42,9.94,48),edge,[-5.833,0,0])
  faceMark.rotation.y=Math.PI/2
  // Gently raised longitudinal moulding on the coloured sleeve.
  for(let i=0;i<16;i++){
    const a=tau*i/16,b=Math.cos(a)*10.57,c=Math.sin(a)*10.57
    rod(body,[-40,b,c],[-23,b,c],.219,blue,undefined,5)
  }
  bake(body)
  const fins=Array.from({length:3},(_,i)=>{
    const light=new T.MeshBasicMaterial({transparent:true,color:0xffbb66,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
    const halo=group(root)
    for(const x of [8,19,30]){
      const wave=mesh(halo,new T.TorusGeometry(1,.012,4,36),light,[x,0,0])
      wave.rotation.y=Math.PI/2
      wave.castShadow=wave.receiveShadow=false
      wave.raycast=()=>{}
    }
    return (s:number,heat:number,ratio:number)=>{
      const f=(s*.54+i/3)%1
      halo.visible=heat>0
      const r=6*ratio+(.45+f*10)*Math.min(1.45,Math.pow(heat,.26))
      halo.scale.set(1,r,r)
      light.opacity=Math.min(1,.53*Math.sqrt(heat))*Math.sin(Math.PI*f)
    }
  })
  return (time:number,d:number,heat:number)=>{
    body.scale.set(1,d,d)
    for(const f of fins)f(time,heat,d)
  }
}
export function gauge(j:Journey):Assembly {
  const root=new T.Group()
  const top=coupon(root,21,true)
  const bottom=coupon(root,-21,false)
  return {root,update(v) {
    const m=wireComparison(j.o.areaRatio,j.o.currentRatio)
    top(v.time,1,1)
    bottom(v.time,m.diameter,m.loss)
  }}
}
