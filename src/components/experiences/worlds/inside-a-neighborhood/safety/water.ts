import * as T from 'three'
import { mat, mesh } from '../kit'
import { tau } from '../communications/forms'

/** The jet strikes the hub and spreads over the slotted plate before it
 * breaks up. Only the near field is drawn. Time and droplets are illustrative. */
export function spray(g:T.Group) {
  const geometry=new T.BufferGeometry()
  const n=90,rings=15
  const pos=new T.BufferAttribute(new Float32Array(n*rings*3),3).setUsage(T.DynamicDrawUsage),tint=[]
  const indices=[]
  for(let j=0;j<rings;j++)for(let i=0;i<n;i++){
    const a=tau*i/n,k=j*n+i,l=j*n+(i+1)%n
    const line=Math.pow(.5+.5*Math.sin(a*14+Math.sin(a*13)),3)
    tint.push(.075+.48*line,.49+.45*line,.86+.28*line,1-(j>11?(j-11)/3:0))
    if(j)indices.push(k-n,k,l-n,k,l,l-n)
  }
  geometry.setAttribute('position',pos)
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,4))
  geometry.setIndex(indices)
  const film=mat('#e3f9ff',.115,.26,{transparent:true,opacity:.68,depthWrite:false,
    vertexColors:true,side:T.DoubleSide,emissive:'#126184',emissiveIntensity:.27})
  const sheet=mesh(g,geometry,film)
  sheet.userData.pass=true
  sheet.frustumCulled=false
  const count=1120
  const droplet=new T.SphereGeometry(1,6,4)
  const vertex=droplet.attributes.position,colours=[]
  for(let i=0;i<vertex.count;i++){
    const k=.5+.5*vertex.getY(i),scale=.14+k
    vertex.setX(i,vertex.getX(i)*scale)
    vertex.setZ(i,vertex.getZ(i)*scale)
    colours.push(.92,1,1,k)
  }
  droplet.setAttribute('color',new T.Float32BufferAttribute(colours,4))
  droplet.computeVertexNormals()
  const drops=new T.InstancedMesh(droplet,mat('#d5f4ff',.123,.12,{
    vertexColors:true,transparent:true,opacity:.88,depthWrite:false,
    emissive:'#2f5467',emissiveIntensity:.57}),count)
  drops.frustumCulled=false;drops.userData.pass=true
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  g.add(drops)
  const m=new T.Matrix4()
  // Reuse one buffer. The strands follow the radial slots with slight
  // variations in launch angle and curvature, thinning towards their ends.
  const seeds=Array.from({length:count},(_,i)=>{
    const a=tau*(i+(i%2?.15:.54)+.28*Math.sin(i*110.2))/18
    const skew=Math.sin(i*82.87)
    drops.setColorAt(i,new T.Color(i%5?i%2?'#addef9':'#539ec9':'#f1feff'))
    return {sn:Math.sin(a),cs:Math.cos(a),seed:i*.6172%1,steep:.58+.53*skew,
      size:.251+.159*Math.cos(i*354.84),speed:1.7+.33*Math.sin(i*224.8)}
  })
  return (time:number,extent:number)=>{
    for(let i=0;i<n;i++){
      const a=tau*i/n,sn=Math.sin(a),cs=Math.cos(a),cut=.5+.5*Math.sin(a*18)
      for(let j=0;j<rings;j++){
        const wave=Math.sin(5*a-time*11+j*1.56)*.24+.27*Math.sin(8*a+time*12-j)
        const r=j<=8?5.63-.49*Math.sin(j*.38)+wave:
          j===9?7+wave:j===10?10+wave:14+(j-11)*(3+5*cut)+wave
        const y=j<=8?12.87-3.43*j:j===9?-16.3+wave:j===10?-17.65+wave:
          -18.09+wave-(j-11)*(1.92+1.39*cut+.5*Math.cos(7*a))
        pos.setXYZ(j*n+i,r*sn,y,r*cs)
      }
    }
    pos.needsUpdate=true
    geometry.computeVertexNormals()
    for(let i=0;i<count;i++) {
      const {sn,cs,seed,steep,size,speed}=seeds[i]
      const t=(time*speed+seed)%1
      const q=t*92,dy=steep+.008*q
      const r=12+q,y=-18.34-steep*q-.004*q*q
      const w=size*Math.min(1,(1-t)*6,Math.max(.0001,(extent-t)*11)),h=w*(3.1+8.9*(1-t))
      // Tangent, down-stream direction and sheet normal.
      drops.setMatrixAt(i,m.set(-cs*w,sn*h,dy*sn*w,sn*r, 0,-dy*h,w,y,
        sn*w,cs*h,dy*cs*w,cs*r, 0,0,0,1))
    }
    drops.instanceMatrix.needsUpdate=true
  }
}
