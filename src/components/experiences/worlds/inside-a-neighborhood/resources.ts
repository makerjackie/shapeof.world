import * as T from 'three'
import type { Assembly } from './plan'

/** Sets make disposal idempotent for shared geometry, atlas textures and instanced draws. */
export function release(root:T.Object3D){
  const geometries=new Set<T.BufferGeometry>()
  const materials=new Set<T.Material>()
  const textures=new Set<T.Texture>()
  root.traverse(obj=>{
    if(obj instanceof T.InstancedMesh)obj.dispose()
    const mesh=obj as T.Mesh
    if(mesh.geometry)geometries.add(mesh.geometry)
    if(mesh.material)for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(m)
  })
  geometries.forEach(g=>g.dispose())
  materials.forEach(m=>{
    for(const x of Object.values(m))if(x instanceof T.Texture)textures.add(x)
    m.dispose()
  })
  textures.forEach(t=>t.dispose())
}
// Three r183 stores the physical BRDF lookup texture at module scope. A
// renderer subscribes to it the first time a lit material is used. Release
// that subscription before deleting the renderer's material properties.
export function releaseLightingLut(renderer:T.WebGLRenderer,scene:T.Scene) {
  type Props={uniforms?:{dfgLUT?:{value?:T.Texture}}}
  let released=false
  scene.traverse(obj=>{
    if(released||!(obj instanceof T.Mesh))return
    for(const m of Array.isArray(obj.material)?obj.material:[obj.material]){
      if(!renderer.properties.has(m))continue
      const tex=(renderer.properties.get(m) as Props).uniforms?.dfgLUT?.value
      if(tex?.name==='DFG_LUT'){tex.dispose();released=true;break}
    }
  })
}
export function teardown(part:Assembly){
  part.dispose?.()
  part.root.removeFromParent()
  release(part.root)
}
export class XRay {
  private original=new Map<T.Mesh,T.Material|T.Material[]>()
  private skins=new Map<string,T.Material>()
  private active=false
  show(root:T.Object3D,show:boolean) {
    if(!show&&!this.active)return
    this.active=show
    if(!show){this.restore();return}
    root.traverseVisible(obj=>{
      if(!(obj instanceof T.Mesh)||obj.userData.stay||this.original.has(obj))return
      const m=Array.isArray(obj.material)?obj.material[0]:obj.material
      if(!m || m.userData.stay)return
      const key=[!!m.vertexColors,!!m.transparent,m.side].join(':')
      let skin=this.skins.get(key)
      if(!skin){
        skin=new T.MeshStandardMaterial({color:m.vertexColors?0xb9cdda:0x7799b5,roughness:.78,metalness:.05,
          vertexColors:!!m.vertexColors,transparent:true,opacity:m.transparent?.075:.34,depthWrite:true,side:T.FrontSide})
        this.skins.set(key,skin)
      }
      this.original.set(obj,obj.material)
      obj.material=skin
    })
  }
  restore(){
    this.original.forEach((mat,obj)=>{obj.material=mat});this.original.clear()
  }
  dispose(){this.restore();this.skins.forEach(m=>m.dispose());this.skins.clear()}
}
