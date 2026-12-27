import * as T from 'three'
import { mat } from '../kit'
import { ash, oak, random, TAU, walnut, type Host } from './forms'

/**
 * Procedural grain on solid oak and fine basket weave on soft furnishings.
 * Project before merging. Densities are in metres, so a throw and its edging
 * don't gain different sizes of yarn when they share a drawing batch.
 */
function mapOf(kind:'wood'|'linen'|'cast') {
  const n=kind==='wood'?256:128
  const rnd=random(44345)
  const data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++) {
    const v=y/n,fibre=rnd()
    for(let x=0;x<n;x++){
      const u=x/n,i=4*(x+n*y)
      let value=240
      if(kind==='wood') {
        const line=v+.032*Math.sin(TAU*u)+.009*Math.cos(TAU*(u*3-v*2))
        value=231+8*(fibre-.5)+5*Math.sin(TAU*line*42)+4*Math.sin(TAU*line*51)+11*(rnd()-.5)
        value-=12*Math.max(0,Math.sin(TAU*line*17))**4
      } else if(kind==='linen'){
        const warp=(x>>2)%2===((y>>2)%2),phase=(warp?x:y)&3
        value=(phase===0?183:phase===3?214:239)+(rnd()-.5)*27
      } else {
        const veins=Math.sin(TAU*(u*7+v*3))*.55+Math.cos(TAU*(u*5+v*6))*.56
        value=234+veins*4+(rnd()-.5)*25
        if(rnd()<.018)value-=46
      }
      data[i]=data[i+1]=data[i+2]=Math.min(255,Math.round(value))
      data[i+3]=255
    }
  }
  const map=new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true
  return map
}

export function finishes(){
  const timber=mat('#ffffff',.61,.015,{vertexColors:true,map:mapOf('wood')})
  const linen=mat('#ffffff',.92,.012,{vertexColors:true,map:mapOf('linen'),side:T.DoubleSide})
  const stone=mat('#ffffff',.88,.01,{vertexColors:true,map:mapOf('cast')})
  const grains=new Set([
    oak,ash,walnut,'#b3875c','#926841','#985c37','#a76238','#9e6748','#986342','#ad734c','#b88b62',
    '#c39262','#633a26','#d5b390','#804f34','#995f3c','#b58b64','#bc936e','#9b6445','#7f5038',
  ].map(x=>x.slice(1)))
  const rnd=random(8058)
  return (root:Host) => {
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o.userData.baked)return
      const m=o.material
      if(!(m instanceof T.MeshStandardMaterial)||m.map||m.transparent||m.userData.live||m.metalness>.24)return
      const next=o.userData.cloth?linen:o.userData.cement?stone:grains.has(m.color.getHexString())?timber:undefined
      if(!next)return
      const geo=o.geometry.clone()
      const points=geo.attributes.position
      const n=points.count
      const uv=new Float32Array(n*2),col=new Float32Array(n*3)
      geo.computeBoundingBox()
      const size=geo.boundingBox!.getSize(new T.Vector3()).multiply(o.scale)
      if(Math.max(size.x,size.y,size.z)<.11)return
      const axes=([0,1,2] as const).map(i=>[size.getComponent(i),i]).sort((a,b)=>b[0]-a[0])
      const origin=rnd(),start=rnd()
      for(let j=0;j<n;j++){
        const x=points.getX(j)*o.scale.x,y=points.getY(j)*o.scale.y,z=points.getZ(j)*o.scale.z
        const a=[x,y,z]
        const u=a[axes[0][1]],v=a[axes[1][1]],w=a[axes[2][1]]
        const scale=next===linen?4.6:next===stone?.91:1.95
        uv[j*2]=(u+.183*w)*scale*(next===timber?.39:1)+origin
        uv[j*2+1]=(v+.761*w+.015*u)*scale+start
        const tone=.937+.08*Math.min(1,Math.max(0,y/Math.max(size.y,.074)+.5))
        col[j*3]=m.color.r*tone
        col[j*3+1]=m.color.g*tone
        col[j*3+2]=m.color.b*tone
      }
      geo.setAttribute('uv',new T.BufferAttribute(uv,2))
      geo.setAttribute('color',new T.BufferAttribute(col,3))
      o.geometry=geo; o.material=next
    })
  }
}
