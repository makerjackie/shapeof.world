import * as T from 'three'
import { bake, group, mat, mesh, pipe, rod } from '../kit'
import { crossHeight, wallOffset } from './joint'
import type { P } from '../plan'

// A short raised pattern on a single Ø16 bar. Two half ribs meet each
// longitudinal ridge. Leave a plain seat at the transverse bar.
export function tiedCrossing(parent:T.Group) {
  const g=group(parent,[-.06,crossHeight,wallOffset],'rebar')
  const steel=mat(0xa36347,.48,.48), wire=mat(0x62676a,.34,.57)
  const xyz:number[]=[],indices:number[]=[]
  for(let k=-16;k<=16;k++){
    if(k===0)continue
    const start=xyz.length/3
    for(let a=0;a<=24;a++){
      const angle=a*Math.PI/12, q=Math.cos(angle), z=Math.sin(angle)
      const h=k*.0106+.0025*(1-2*Math.abs(q))
      for(const [r,dy] of [[.00756,-.00134],[.00871,-.0004],[.00871,.00038],[.00756,.00132]]){
        xyz.push(r*q,h+dy,r*z)
      }
      if(a<24)for(let s=0;s<3;s++){
        const i=start+a*4+s
        indices.push(i,i+1,i+4,i+1,i+5,i+4)
      }
    }
  }
  const ribs=new T.BufferGeometry()
  ribs.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  ribs.setIndex(indices)
  ribs.computeVertexNormals()
  mesh(g,ribs,steel)
  for(const z of [-.00788,.00788])rod(g,[0,-.176,z],[0,.176,z],.00076,steel,'rebar',6)
  const loop:P[]=[]
  for(let i=0;i<=32;i++) {
    const a=.13+i*(Math.PI*2-.26)/32
    loop.push([-.0048-.0143*Math.cos(a),.0117*Math.sin(a),.0117*Math.sin(a)])
  }
  pipe(g,loop,.00068,wire,'rebar',.001,7)
  for(const sign of [-1,1]){
    const end:P[]=[loop[sign===1?0:32]]
    for(let i=0;i<19;i++)end.push([-.0192-i*.00066,.00082*Math.cos(i*.735)*sign,.00082*Math.sin(i*.735)*sign+.00031*i])
    pipe(g,end,.00063,wire,'rebar',.00036,6)
  }
  bake(g)
  return g
}
