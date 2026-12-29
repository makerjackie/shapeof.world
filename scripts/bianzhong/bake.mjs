// Bake visibility once for the fixed suspension. The virtual camera may
// move. AO and direct occlusion remain attached to the casting.
import { Vector3 } from 'three'
import { MeshoptEncoder } from 'meshoptimizer'
import { gzipSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function bake(parts, draft) {
  const vertices=[], indices=[]
  for (const p of parts) {
    const offset=vertices.length
    for (const v of p.vertices) vertices.push(v)
    for (const i of p.indices) indices.push(i+offset)
  }
  const n=vertices.length, side=draft?640:1152
  const map=new Float32Array(side*side), x=new Float32Array(n), y=new Float32Array(n), z=new Float32Array(n)
  const origin=new Vector3(0,1.02,0)
  const key=new Vector3(-.87,.54,.48).normalize()
  const tangent=new Vector3(0,1,0).cross(key).normalize(), bitangent=key.clone().cross(tangent)
  const totals=new Float32Array(n), lit=new Float32Array(n)

  function project(dir) {
    const u=new Vector3(dir.z,0,-dir.x).normalize()
    const v=dir.clone().cross(u)
    const scale=side/2.46
    for(let i=0;i<n;i++){
      const p=vertices[i].p
      x[i]=side*.5+scale*(p.dot(u)-origin.dot(u))
      y[i]=side*.5+scale*(p.dot(v)-origin.dot(v))
      z[i]=p.dot(dir)
    }
    map.fill(-1e3)
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i], b=indices[i+1], c=indices[i+2]
      const x0=x[a], y0=y[a], z0=z[a]
      const bx=x[b]-x0, by=y[b]-y0, cx=x[c]-x0, cy=y[c]-y0
      const inv=1/(bx*cy-cx*by)
      if(!Number.isFinite(inv))continue
      const loX=Math.max(0,Math.ceil(Math.min(x0,x[b],x[c])))
      const hiX=Math.min(side-1,Math.max(x0,x[b],x[c]))
      const loY=Math.max(0,Math.ceil(Math.min(y0,y[b],y[c])))
      const hiY=Math.min(side-1,Math.max(y0,y[b],y[c]))
      const bz=z[b]-z0, cz=z[c]-z0
      for(let row=loY;row<=hiY;row++) for(let col=loX;col<=hiX;col++){
        const s=((col-x0)*cy-(row-y0)*cx)*inv
        const t=((row-y0)*bx-(col-x0)*by)*inv
        if(s>=0 && t>=0 && s+t<=1){
          const j=row*side+col
          map[j]=Math.max(map[j],z0+bz*s+cz*t)
        }
      }
    }
  }

  console.log(n,'vertices,',indices.length/3,'triangles')
  for(const direct of [false,true]){
    const samples=direct ? (draft?9:46) : (draft?24:135)
    totals.fill(0); lit.fill(0)
    for(let s=0;s<samples;s++){
      const a=s*2.3999632, t=(s+.5)/samples, r=direct ? Math.sqrt(t) : 2*Math.sqrt(t*(1-t))
      const dir=direct ? key.clone().addScaledVector(tangent,r*Math.cos(a)*.225)
        .addScaledVector(bitangent,r*Math.sin(a)*.35).normalize()
        : new Vector3(r*Math.cos(a),1-2*t,r*Math.sin(a))
      project(dir)
      for(let i=0;i<n;i++){
        const factor=dir.dot(vertices[i].normal)
        if(factor<=0)continue
        const row=Math.round(y[i])
        const depth=row>=side?0:map[Math.round(x[i])+side*row]-z[i]
        const bias=(draft?.0024:.00127)/Math.max(.18,factor)
        totals[i]+=factor
        lit[i]+=factor*(depth>bias ? (direct ? 0 : 1-Math.exp(-depth*5.8)) : 1)
      }
    }
    for(let i=0;i<n;i++){
      vertices[i][direct?'sun':'ao']=totals[i]===0?1:lit[i]/totals[i]
    }
  }
}

/** Position in H/15360 (H/8192 for the taller hook). U/V, section angle and wall height. Octahedral
 * normal, edge polishing, visibility of the room and of the main window. */
export async function pack(name, mesh, fixedUnits=0) {
  await MeshoptEncoder.ready
  const {vertices,indices}=mesh
  const buf=new ArrayBuffer(20*vertices.length), bytes=new Uint8Array(buf), view=new DataView(buf)
  for(let i=0;i<vertices.length;i++){
    const o=i*20, v=vertices[i]
    const {x,y,z}=v.normal
    const s=1/(Math.abs(x)+Math.abs(y)+Math.abs(z))
    const qx=z>=0?x*s:(1-Math.abs(y*s))*(x<0?-1:1)
    const qy=z>=0?y*s:(1-Math.abs(x*s))*(y<0?-1:1)
    const units=fixedUnits || (v.kind===7?8192:15360)
    view.setInt16(o,Math.round(v.p.x*units),true)
    view.setInt16(o+2,Math.round(v.p.y*units),true)
    view.setInt16(o+4,Math.round(v.p.z*units),true)
    bytes[o+6]=v.kind
    bytes[o+7]=Math.round(255*v.wear)
    view.setInt16(o+8,Math.round(v.u*8192),true)
    view.setInt16(o+10,Math.round(v.v*8192),true)
    view.setUint16(o+12,Math.round((v.angle/Math.PI/2+1)%1*65536),true)
    view.setUint16(o+14,Math.round(v.h*65535),true)
    const normal=Math.round((qx+1)*2047.5)+4096*Math.round((qy+1)*2047.5)
    bytes[o+16]=normal
    bytes[o+17]=normal>>>8
    bytes[o+18]=normal>>>16
    bytes[o+19]=Math.round((v.ao??1)*15)*16 + Math.round((v.sun??1)*15)
  }
  const verts=MeshoptEncoder.encodeVertexBufferLevel(bytes,vertices.length,20,3,0)
  const faces=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(Uint32Array.from(indices).buffer),indices.length,4)
  const header=new Uint32Array([vertices.length,indices.length,verts.length])
  const data=gzipSync(Buffer.concat([new Uint8Array(header.buffer),verts,faces]),{level:9})
  console.log(name,vertices.length,indices.length/3,data.length,'bytes')
  const art=resolve(import.meta.dirname,'../../src/components/experiences/worlds/bianzhong/art')
  mkdirSync(art,{recursive:true})
  writeFileSync(resolve(art,name+'.bin'),data)
}


// Order is increasing azimuth, then increasing height. Share normals across
// the texture seam but keep the two copies of its texture coordinates.
export function grid(part,cols,rows,closed,make) {
  const {indices,vertices}=part, offset=vertices.length
  const id=(i,j)=>offset+j*(cols+1)+i
  const p=(i,j)=>vertices[id(i,j)].p
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    vertices.push(make(i/cols,j/rows,i,j))
    if(i*j){
      const a=id(i-1,j-1), b=a+1, c=id(i,j),d=c-1
      indices.push(a,b,d,d,b,c)
    }
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const left=i>0?i-1:closed?cols-1:0, right=i<cols?i+1:closed?1:cols
    const a=p(i,j)
    const du=p(right,j).clone().sub(a).normalize().add(a.clone().sub(p(left,j)).normalize())
    const dv=p(i,Math.min(rows,j+1)).clone().sub(a).normalize().add(a.clone().sub(p(i,Math.max(0,j-1))).normalize())
    const v=vertices[id(i,j)]
    v.normal=du.cross(dv).normalize()
    if(v.normal.lengthSq()<.01) v.normal=new Vector3(0,1,0)
  }
}

