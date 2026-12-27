import * as THREE from 'three'
import { seatedGeometry } from './people'
import { DECK } from './aircraft-shapes'

// Each set of five rows shares one draw and one set of vertex buffers. The
// second index list removes very small features outside the close-up range.
const BLOCK=30
const fabrics=[
  0x875646,0x8c9fa6,0x884653,0x2f5066,0xc59769,0x655064,0x60634b,0x7b463c,
  0xd6c4ae,0x2e3b59,0x89716a,0x4d665d,0x5a536f,0x9d6c45,0xc3c6c1,0x59708b,
  0x585d65,0xa76250,0xb5a787,0x70434f,0x4c5750,0xe2dacc,0x4b6771,
].map(rgb=>new THREE.Color(rgb))

function study(seed:number) {
  // The airport's existing posed travellers already have reading, resting and
  // clasped hands, glasses, caps, rolled collars and properly profiled shoes.
  const shape=seatedGeometry(seed)
  const p=shape.getAttribute('position').array as Float32Array
  const c=shape.getAttribute('color').array as Float32Array
  const n=shape.getAttribute('normal').array as Float32Array
  const indices=shape.getIndex()!.array
  const quant=new Map<number,number>()
  const remap=new Uint16Array(p.length/3)
  let cloth=0, nearest=Infinity
  for(let k=0;k<p.length;k+=3) {
    const x=p[k], y=p[k+1], z=p[k+2]
    // Sample the side of the chest, away from the zip, face and arms.
    const d=(x-.079)**2+(y-.903)**2+(z-.115)**2
    if(d<nearest) { nearest=d; cloth=k }
    const scale=y>1.055 ? 29 : 17
    const colour=(Math.round(c[k]*7)*9+Math.round(c[k+1]*7))*9+Math.round(c[k+2]*7)
    const key=(((Math.round(x*scale)+16)*64+Math.round(y*scale))*32+Math.round(z*scale)+16)*1024+colour
    let representative=quant.get(key)
    if(representative===undefined) {
      representative=k/3
      quant.set(key,representative)
    }
    remap[k/3]=representative
  }
  const far:number[]=[]
  for(let k=0;k<indices.length;k+=3) {
    const a=remap[indices[k]], b=remap[indices[k+1]], d=remap[indices[k+2]]
    if(a!==b && a!==d && b!==d) far.push(a,b,d)
  }
  const fabric=new Float32Array(p.length/3)
  for(let k=0;k<c.length;k+=3) {
    const ratio=c[k]/c[cloth]
    if(ratio>.76 && ratio<1.18 && Math.abs(c[k+1]-c[cloth+1]*ratio)<.001 &&
      Math.abs(c[k+2]-c[cloth+2]*ratio)<.001) fabric[k/3]=ratio
  }
  return {p,c,n,indices,far,fabric,height:shape.boundingBox!.max.y}
}

type Figure=ReturnType<typeof study>
interface Place {
  pose:THREE.Matrix4
  figure:Figure
  row:number
  seat:number
}

function block(root:THREE.Group,finish:THREE.Material,places:Place[]) {
  const nearEnds=[0], farEnds=[0]
  let size=0
  for(const {figure} of places) {
    size+=figure.p.length
    nearEnds.push(nearEnds[nearEnds.length-1]+figure.indices.length)
    farEnds.push(farEnds[farEnds.length-1]+figure.far.length)
  }
  const origin=(places[0].pose.elements[12]+places[places.length-1].pose.elements[12])*.5
  const position=new Float32Array(size), normal=new Int16Array(size), color=new Uint8Array(size)
  const Index=size/3>65535 ? Uint32Array : Uint16Array
  const near=new Index(nearEnds[places.length]), far=new Index(farEnds[places.length])
  let offset=0
  for(const [i,{pose,figure,row,seat}] of places.entries()) {
    const {p,c,n,indices,far:reduced,fabric,height}=figure
    const x=pose.elements[12]-origin, z=pose.elements[14]
    const jacket=fabrics[(row*7+seat*3+Math.floor(row/4))%fabrics.length]
    const tone=.921+((row*17+seat*19)%14)*.012
    const width=.803+((row*3+seat*5)%7)*.01
    // The traveller beside 1F is resting back, with hands on their lap.
    const resting=row===0 && seat===4
    const crown=resting ? 1.161 : 1.197+((row*7+seat*9)%13)*.009
    const stature=(crown-.48)/(height-.48)
    const lean=resting ? -.031 : (((row*9+seat*7)%11)-5)*.009
    const glance=(((row*5+seat*11)%13)-6)*.032
    const cs=Math.cos(glance), sn=Math.sin(glance)
    for(let j=0;j<p.length;j+=3) {
      const t=offset+j, y=p[j+1]
      const head=THREE.MathUtils.smoothstep(y,1.023,1.122)
      const co=1+(cs-1)*head, si=sn*head
      const sx=.912+.078*head, sz=width+(.98-width)*head
      position[t]=x+sx*(p[j]*co+p[j+2]*si)+lean*Math.max(0,y-.56)
      position[t+1]=y-.66+Math.max(0,y-.48)*(stature-1)
      position[t+2]=z+sz*(p[j+2]*co-p[j]*si)
      const nx=(n[j]*co+n[j+2]*si)/sx, nz=(n[j+2]*co-n[j]*si)/sz
      const ny=(n[j+1]-(y>.56 ? lean*nx : 0))/(y>.48 ? stature : 1)
      const f=32767/Math.sqrt(nx*nx+ny*ny+nz*nz || 1)
      normal[t]=nx*f; normal[t+1]=ny*f; normal[t+2]=nz*f
      const cloth=fabric[j/3]
      color[t]=Math.min(255,Math.round(255*(cloth ? cloth*jacket.r : c[j]*tone)))
      color[t+1]=Math.min(255,Math.round(255*(cloth ? cloth*jacket.g : c[j+1]*tone)))
      color[t+2]=Math.min(255,Math.round(255*(cloth ? cloth*jacket.b : c[j+2]*tone)))
    }
    for(let k=0;k<indices.length;k++) near[nearEnds[i]+k]=indices[k]+offset/3
    for(let k=0;k<reduced.length;k++) far[farEnds[i]+k]=reduced[k]+offset/3
    offset+=p.length
  }
  const lod=new THREE.LOD()
  lod.name='Seated passengers'
  lod.position.set(origin,DECK+.66,0)
  const pos=new THREE.BufferAttribute(position,3)
  const normals=new THREE.BufferAttribute(normal,3,true)
  const colours=new THREE.BufferAttribute(color,3,true)
  function level(indices:Uint16Array|Uint32Array,distance:number) {
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',pos)
    geometry.setAttribute('normal',normals)
    geometry.setAttribute('color',colours)
    geometry.setIndex(new THREE.BufferAttribute(indices,1))
    const mesh=new THREE.Mesh(geometry,finish)
    mesh.receiveShadow=true
    lod.addLevel(mesh,distance,.06)
    return geometry
  }
  const close=level(near,0), distant=level(far,9.65)
  root.add(lod)
  return (count:number) => {
    lod.visible=count>0
    close.setDrawRange(0,nearEnds[count])
    distant.setDrawRange(0,farEnds[count])
  }
}

/** Lazily prepare only occupied blocks when the section is actually open. */
export function cabinPassengers(root:THREE.Group,finish:THREE.Material,poses:THREE.Matrix4[]) {
  const cast:Figure[]=[]
  const blocks:ReturnType<typeof block>[]=[]
  let last=-1
  return (occupied:number) => {
    if(occupied===last) return
    last=occupied
    const count=Math.max(Math.ceil(occupied/BLOCK),blocks.length)
    for(let id=0;id<count;id++) {
      const start=id*BLOCK
      if(!blocks[id]) {
        const seats=poses.slice(start,start+BLOCK).map((pose,k)=>{
          const row=Math.floor((poses.length-1-start-k)/6)
          // In 1F the placement has been swapped to the last boarding slot.
          const slot=(start+k===poses.length-1 ? 1 : start+k===poses.length-5 ? 5 : k%6)
          const seat=slot%2 ? 5-Math.floor(slot/2) : slot/2
          // No style repeats within two neighbouring rows.
          const style=(row*5+[6,10,8,2,0,4][slot])%12
          const figure=cast[style]??(cast[style]=study(style))
          return {pose,figure,row,seat}
        })
        blocks[id]=block(root,finish,seats)
      }
      blocks[id](THREE.MathUtils.clamp(occupied-start,0,BLOCK))
    }
  }
}
