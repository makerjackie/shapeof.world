import { Vector3 } from 'three'

/**
 * A small dual graph on a sphere, built once per capillary mesh.
 *
 * All sites lie on the unit sphere and these seeded point sets contain
 * no coplanar quadruples. Grow a triangular hull from a tetrahedron. A
 * new site replaces the patch facing it with a fan along the boundary.
 * Adjacent triangles give one short capillary segment. Pull each vertex
 * two-thirds of the way from circumcentre to centroid to soften outliers.
 */
export function network(count:number, seed:()=>number) {
  const {sqrt,sin,cos}=Math
  const sites=Array.from({length:count},(_,i)=>{
    const y=(i+.5)/count*2-1, r=sqrt(1-y*y), angle=i*2.399963
    const offset=()=> (seed()-.5)*1.28/sqrt(count)
    return new Vector3(r*cos(angle)+offset(),y+offset(),r*sin(angle)+offset()).normalize()
  })
  const n=sites.length
  const start=[0,Math.floor(n/3),Math.floor(2*n/3),n-1]
  const centre=start.reduce((v,i)=>v.add(sites[i]),new Vector3()).multiplyScalar(.25)
  const normal=new Vector3(), edge=new Vector3()
  function triangle(a:number,b:number,c:number) {
    normal.subVectors(sites[b],sites[a]).cross(edge.subVectors(sites[c],sites[a])).normalize()
    if(normal.dot(centre)>normal.dot(sites[a])) normal.negate()
    return {corners:[a,b,c],axis:normal.clone(),height:normal.dot(sites[a])}
  }
  const faces=start.map((_,i)=>triangle(start[(i+1)%4],start[(i+2)%4],start[(i+3)%4]))
  const key=(a:number,b:number)=>a<b?a*n+b:b*n+a
  const rim=new Set<number>()
  for(let i=0;i<n;i++){
    if(start.includes(i)) continue
    for(let k=faces.length-1;k>=0;k--){
      const face=faces[k]
      if(face.axis.dot(sites[i])<=face.height) continue
      faces.splice(k,1)
      for(let j=0;j<3;j++){
        const id=key(face.corners[j],face.corners[(j+1)%3])
        if(!rim.delete(id)) rim.add(id)
      }
    }
    for(const id of rim) faces.push(triangle(Math.floor(id/n),id%n,i))
    rim.clear()
  }
  const links=new Map<number,Vector3>()
  const segments:[Vector3,Vector3][]=[]
  const mid=new Vector3()
  for(const {corners,axis} of faces){
    mid.set(0,0,0)
    for(const i of corners) mid.add(sites[i])
    const a=axis.lerp(mid.multiplyScalar(1/3),.66).normalize()
    for(let j=0;j<3;j++){
      const id=key(corners[j],corners[(j+1)%3])
      const b=links.get(id)
      if(!b) links.set(id,a)
      else {
        segments.push(a.y<b.y ? [a,b] : [b,a])
        links.delete(id)
      }
    }
  }
  return segments
}
