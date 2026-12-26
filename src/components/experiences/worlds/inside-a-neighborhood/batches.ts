import * as T from 'three'

type Solid = T.Mesh<T.BufferGeometry,T.Material>
type Part = {solid:Solid; local:T.Matrix4; pick?:string}
type Bin = {tint:boolean; paint:T.Material; parts:Part[]}
type Names = (string|undefined)[]

function ancestor(item:T.Object3D|null):string|undefined {
  for(let p=item;p;p=p.parent) if(typeof p.userData.pick==='string') return p.userData.pick
}

/** A merged surface remembers ownership as a run-length table in triangle order. */
export function hitPart(hit:T.Intersection) {
  const {object,faceIndex,instanceId}=hit, {ends,names}=object.userData as {ends?:number[];names?:Names}
  if(object.userData.segmentNames && faceIndex!=null)return object.userData.segmentNames[faceIndex] as string|undefined
  if(names) {
    if(instanceId!==undefined) return names[instanceId]??ancestor(object)
    if(ends && faceIndex!=null) {
      let lo=0,hi=ends.length-1
      while(lo<hi) {const j=(lo+hi)>>1; if(faceIndex<ends[j]) hi=j; else lo=j+1}
      if(names[lo]) return names[lo]
    }
  }
  return ancestor(object)
}

function surface(m:T.Material) {
  // Leave maps, glass, luminous and animated metal alone.
  if(m instanceof T.MeshStandardMaterial && m.type==='MeshStandardMaterial' && !m.userData.live && !m.transparent &&
    !m.map && !m.normalMap && !m.bumpMap && !m.roughnessMap && !m.metalnessMap && !m.envMap &&
    !m.displacementMap && !m.lightMap && !m.emissiveMap &&
    !m.emissive.getHex() && !m.vertexColors && !m.polygonOffset && !m.flatShading && !m.alphaMap && !m.aoMap &&
    !m.clippingPlanes && !m.wireframe && m.depthWrite && m.depthTest && m.opacity===1 && !m.userData.noBatch) {
    const near=m.roughness<.37?0:m.roughness<.77?1:2
    return {id:[near,m.metalness>=.4?1:0,m.side].join('/'),tint:true}
  }
  return {id:m.uuid,tint:false}
}
function flags(item:Solid,sample:Solid) {
  item.castShadow=sample.castShadow
  item.receiveShadow=sample.receiveShadow
  item.renderOrder=sample.renderOrder
  item.userData.baked=true
  if(item.material.userData.ambient) item.raycast=()=>{}
}
function instances(target:T.Group, bin:Bin, parts:Part[]) {
  const {solid:first}=parts[0]
  const batch=new T.InstancedMesh(first.geometry,bin.paint,parts.length)
  const names:Names=[]
  for(let i=0;i<parts.length;i++){
    const {solid,local,pick}=parts[i]
    batch.setMatrixAt(i,local)
    if(bin.tint) batch.setColorAt(i,(solid.material as T.MeshStandardMaterial).color)
    names.push(pick)
  }
  flags(batch,first)
  batch.userData.names=names
  batch.computeBoundingSphere()
  target.add(batch)
}
function combine(target:T.Group,bin:Bin,parts:Part[]) {
  if(!parts.length) return
  const first=parts[0].solid, hasColour=bin.tint || !!first.geometry.attributes.color
  let count=0, ni=0
  for(const {solid:{geometry:g}} of parts) {
    count+=g.attributes.position.count
    ni+=g.index?.count??g.attributes.position.count
  }
  // Only compress attributes whose range we know. Keep survey coordinates
  // at full precision, retain UVs on artwork, and leave HDR paint untouched.
  const xyz=new Float32Array(count*3)
  const norms=new T.BufferAttribute(new Int16Array(count*3),3,true)
  const uv=bin.tint?null:new Float32Array(count*2)
  const bounded=bin.tint&&!first.geometry.attributes.color&&parts.every(({solid})=>{
    const {r,g,b}=(solid.material as T.MeshStandardMaterial).color
    return Math.min(r,g,b)>=0&&Math.max(r,g,b)<=1
  })
  const colours=hasColour?new T.BufferAttribute(bounded?new Uint16Array(count*3):new Float32Array(count*3),3,bounded):null
  const index=count>65535?new Uint32Array(ni):new Uint16Array(ni)
  const names:Names=[],ends:number[]=[]
  const p=new T.Vector3(),normal=new T.Matrix3(), white=new T.Color(1,1,1)
  let offset=0, at=0
  for(const {solid,local,pick} of parts) {
    const {geometry:g}=solid
    const reflect=local.determinant()<0
    if(!g.attributes.normal) g.computeVertexNormals()
    const {position:pos,normal:n,uv:tex,color:col}=g.attributes
    const tint=bin.tint?(solid.material as T.MeshStandardMaterial).color:white
    normal.getNormalMatrix(local)
    for(let i=0;i<pos.count;i++) {
      const j=i+offset
      p.fromBufferAttribute(pos,i).applyMatrix4(local).toArray(xyz,j*3)
      p.fromBufferAttribute(n,i).applyNormalMatrix(normal)
      norms.setXYZ(j,p.x,p.y,p.z)
      if(uv&&tex){uv[j*2]=tex.getX(i);uv[j*2+1]=tex.getY(i)}
      colours?.setXYZ(j,tint.r*(col?.getX(i)??1),tint.g*(col?.getY(i)??1),tint.b*(col?.getZ(i)??1))
    }
    const size=g.index?.count??pos.count
    for(let i=0;i<size;i++){
      const k=reflect?i+([0,1,-1][i%3]):i
      index[at++]=offset+(g.index?.getX(k)??k)
    }
    offset+=pos.count
    if(!names.length || names[names.length-1]!==pick){names.push(pick);ends.push(at/3)}
    else ends[ends.length-1]=at/3
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('normal',norms)
  if(uv) geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
  if(colours) geometry.setAttribute('color',colours)
  geometry.setIndex(new T.BufferAttribute(index,1))
  const paint=bin.tint?bin.paint.clone():bin.paint
  if(bin.tint) paint.vertexColors=true
  const batch=new T.Mesh(geometry,paint)
  flags(batch,first)
  batch.userData.names=names; batch.userData.ends=ends
  target.add(batch)
}

/** Only call on static subtrees. A door or a moving assembly keeps its own group. */
export function bake(target:T.Group) {
  target.updateWorldMatrix(true,true)
  const inv=target.matrixWorld.clone().invert()
  const bins=new Map<string,Bin>()
  const keep: T.Object3D[]=[]
  const visit=(obj:T.Object3D) => {
    if(obj===target) return
    if((obj as T.Mesh).isMesh && !(obj as T.InstancedMesh).isInstancedMesh && !(obj as T.SkinnedMesh).isSkinnedMesh && !obj.userData.baked &&
       !Array.isArray((obj as T.Mesh).material) && !(obj as Solid).material.userData.noBatch && !(obj as T.Mesh).geometry.morphAttributes.position){
      const solid=obj as Solid, material=solid.material
      const {id,tint}=surface(material)
      const key=[id,solid.castShadow,solid.receiveShadow,obj.renderOrder,!!solid.geometry.attributes.color].join(':')
      let bin=bins.get(key)
      if(!bin) {
        const paint=tint?material.clone():material
        if(tint) (paint as T.MeshStandardMaterial).color.set(0xffffff)
        bin={tint,paint,parts:[]}
        bins.set(key,bin)
      }
      bin.parts.push({solid,local:inv.clone().multiply(solid.matrixWorld),pick:ancestor(solid)})
    } else if((obj as T.Mesh).isMesh || (obj as T.Line).isLine || (obj as T.Points).isPoints || (obj as T.Sprite).isSprite) keep.push(obj)
  }
  target.traverseVisible(visit)
  for(const obj of keep) {
    const pick=ancestor(obj)
    if(pick) obj.userData.pick=pick
    const m=inv.clone().multiply(obj.matrixWorld)
    m.decompose(obj.position,obj.quaternion,obj.scale)
    obj.updateMatrix()
  }
  target.clear()
  if(keep.length) target.add(...keep)
  for(const bin of bins.values()){
    const separate=new Map<T.BufferGeometry,Part[]>()
    const merged:Part[]=[]
    for(const part of bin.parts){
      const g=part.solid.geometry
      if(part.local.determinant()<0) {merged.push(part); continue}
      let list=separate.get(g)
      if(!list) {list=[]; separate.set(g,list)}
      list.push(part)
    }
    for(const [g,list] of separate) {
      // Large groups use hardware instancing. One-off shapes share a coloured vertex buffer.
      if(list.length>=20 && list.length*g.attributes.position.count>=3200) instances(target,bin,list)
      else for(const part of list) merged.push(part)
    }
    combine(target,bin,merged)
  }
  return target
}
