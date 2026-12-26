import * as T from 'three'
import { bake, box, group, mesh, rod, type Ink } from '../kit'
import type { P } from '../plan'

/** Millimetres in the casing. Match the tower's case centre and slab elevation.
 * The shared route ends between the two stubs, 126 mm above the centre. */
export const centre:P=[2.83,.544,4.932]
export const floorOfCase=-354
export const fanX=-89,fanY=0,fanZ=139
export const enamel=0xe0e2da,iron=0x32424b,slate=0x65777d,copper=0xc27b4f
export const services=[
  {x:-19,outer:17,bore:6.35,jacket:0xd8d4c6},
  {x:19,outer:14,bore:3.175,jacket:0xeee9db},
] as const
export function axial(g:T.Group,[x,y,z]:P,r:number,d:number,c:Ink,n=24) {
  return rod(g,[x,y,z-d/2],[x,y,z+d/2],r,c,undefined,n)
}
export function rim(g:T.Group,[x,y,z]:P,r:number,d:number,c:Ink,n=56) {
  return mesh(g,new T.TorusGeometry(r,d,n>40?7:4,n),c,[x,y,z])
}

/** Footprint stays just east of the balcony rail. Horizontal channels sit on four rubber pads. */
export function supports(g:T.Group,detail:boolean) {
  for(const s of [-1,1]){
    const x=s*244
    box(g,[x,-491,0],[83,153,407],0xbab7a9,detail?5:0)
    box(g,[x,-571.5,0],[105,8,436],slate)
    box(g,[x,-410,0],[88,11,419],slate)
    box(g,[x,-367,0],[71,26,405],0xa9b2b2,detail?4:0)
    for(const a of [-1,1]){
      const z=153*a
      rod(g,[x,-405,z],[x,-379,z],31,0x283035,undefined,detail?24:10)
      if(detail){
        rod(g,[x,-401,z],[x,-398,z],31.4,0x4a5659,undefined,24)
        rod(g,[x,-382,z],[x,-379,z],32,0x909899,undefined,24)
        rod(g,[x,-574,a*211],[x,-561,a*211],7,0x6c787b,undefined,6)
        box(g,[x+a*31,-367,0],[5,22,401],slate,2)
        box(g,[x,-494,a*203],[55,95,3],0x98968f,1)
      }
    }
  }
}

/** Three swept, twisted blades. A coarse mesh in the flat uses the same pitch and silhouette. */
export function rotor(g:T.Group,detail:boolean) {
  const hub=group(g,[fanX,fanY,fanZ])
  const n=detail?24:7,m=detail?13:4
  const xyz:number[]=[],idx:number[]=[]
  for(let i=0;i<=n;i++){
    const t=i/n,pitch=.58-.31*t
    for(let j=0;j<=m;j++){
      const u=j/m,v=u-.5
      const chord=58+142*Math.sin(t*2.03)
      const r=38+174*t-32*t**6*v*v
      const a=-.27+.94*t*t+v*chord/r
      const z=chord*v*Math.sin(pitch)+15*(1-4*v*v)*Math.sin(t*Math.PI)-8*t
      xyz.push(r*Math.cos(a),r*Math.sin(a),z)
      if(i&&j){
        const k=i*(m+1)+j
        idx.push(k-m-2,k-1,k,k-m-2,k,k-m-1)
      }
    }
  }
  const blade=new T.BufferGeometry()
  blade.setAttribute('position',new T.Float32BufferAttribute(xyz,3));blade.setIndex(idx);blade.computeVertexNormals()
  const finish=new T.MeshStandardMaterial({color:0x304550,roughness:.39,metalness:.22,side:T.DoubleSide})
  for(let i=0;i<3;i++)mesh(hub,blade,finish).rotation.z=i*Math.PI*2/3
  axial(hub,[0,0,-2],54,63,iron,detail?48:16)
  axial(hub,[0,0,29],49,5,slate,detail?48:16)
  if(detail){
    rim(hub,[0,0,31],45,2,iron)
    axial(hub,[0,0,32],22,5,0x344045,36)
    axial(hub,[0,0,37],11,7,0x9ca7a6,6)
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3
      axial(hub,[33*Math.cos(a),33*Math.sin(a),32],4.8,5,0x9ea8a7,8)
    }
  }
  return bake(hub)
}
