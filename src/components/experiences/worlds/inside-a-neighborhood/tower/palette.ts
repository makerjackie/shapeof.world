import * as T from 'three'
import { bake, box, group, mat } from '../kit'
import type {P} from '../plan'

export const stone=0xeee6d8, pale=0xd2c7b3, shadow=0x675e54, dark=0x26343b
export const zinc=0x7f9193, steel=0x9aadaf, graphite=0x233339
export const brass=0xc18a56, oak=0xc59463, teal=0x138680, gold=0xf5ad51
export const concrete=0xbebbb1, cement=0xaca89c
export const chalk=0xf4efe7, ink=0x141f29, safety=0xe29431
export const glow=0xffdc98

export function random(seed:number){
  let state=seed
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
}

export function lamp(color:number, emission:number, strength=1) {
  const m=mat(color,.34,.16,{emissive:emission,emissiveIntensity:strength})
  m.userData.live=true
  return m
}

/** One draw call for all the identical sections around a floor or a shaft. */
export class Panels {
  private xyz:number[]=[]
  private rgb:number[]=[]
  private names:string[]=[]
  private shade=new T.Color()

  add(x:number,y:number,z:number,w:number,h:number,d:number,color:number,name:string) {
    this.xyz.push(x,y,z,w,h,d)
    this.shade.setHex(color)
    this.rgb.push(this.shade.r,this.shade.g,this.shade.b)
    this.names.push(name)
  }

  build(parent:T.Object3D, material: T.Material=mat(0xffffff),casts=true) {
    const n=this.names.length
    const item=new T.InstancedMesh(new T.BoxGeometry(),material,n)
    item.instanceColor=new T.InstancedBufferAttribute(new Float32Array(this.rgb),3)
    const m=new T.Matrix4()
    for(let i=0,k=0;i<n;i++,k+=6){
      m.makeScale(this.xyz[k+3],this.xyz[k+4],this.xyz[k+5])
      m.setPosition(this.xyz[k],this.xyz[k+1],this.xyz[k+2])
      item.setMatrixAt(i,m)
    }
    item.userData.names=this.names
    item.userData.baked=true
    item.castShadow=casts; item.receiveShadow=true
    item.computeBoundingSphere()
    parent.add(item)
    return item
  }
}

// Long-lived floor numerals are geometry, so they can be seen in reflections and sections.
const lines=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg','cdefg']
export function numberMark(parent:T.Group,text:string,at:P,h:number,color:number|T.Material,angle=0,name='hall') {
  const base=group(parent,at,name)
  base.rotation.y=angle
  const d=.079*h
  for(let i=0;i<text.length;i++){
    const x=(i-(text.length-1)*.5)*h*.68
    for(const k of lines[text[i]==='B'?10:Number(text[i])]){
      const tall='bcef'.includes(k)
      const dx=tall? 'bc'.includes(k)?.25:-.25:0
      const dy=k==='a'?.50:k==='d'?-.50:k==='g'?0:'bf'.includes(k)?.25:-.25
      box(base,[x+dx*h,dy*h,0],tall?[d,.42*h,d*.5]:[.45*h,d,d*.5],color)
    }
  }
}

export function ledDigits(parent:T.Group,m:T.Material) {
  const slots=[group(parent),group(parent)]
  const marks=slots.map((slot,i)=>{
    slot.position.x=(i-.5)*.082
    const panels=Array.from({length:11},(_,n)=>{
      const base=group(slot)
      numberMark(base,n===10?'B':String(n),[0,0,0],.108,m,0,'lift')
      return bake(base)
    })
    return panels
  })
  let old=-1
  return (floor:number)=>{
    if(floor===old)return
    old=floor
    const first=floor===0?10:floor>9?Math.floor(floor/10):-1
    const last=floor===0?1:floor%10
    marks.forEach((parts,k)=>parts.forEach((p,i)=>p.visible=i===(k===0?first:last)))
  }
}
