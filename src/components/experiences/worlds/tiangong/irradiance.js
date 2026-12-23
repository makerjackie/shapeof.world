// Optional Cycles light maps for the interactive build. Coordinates refer to
// a single mesh's own vertices and therefore follow free flight and room
// rotations. Dynamic cabinets, portal shutters and the node keep live light.
import * as T from 'three'
import {mediaPath} from './host.js'
export const baked=true
const cache=[]
async function readUV(url){
 const response=await fetch(url)
 if(!response.ok)throw Error('Missing cabin atlas')
 const body=await response.arrayBuffer()
 const gz=new Uint8Array(body,0,2)
 let data=body
 if(gz[0]===31&&gz[1]===139){
  const stream=new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))
  data=await new Response(stream).arrayBuffer()
 }
 const index=new DataView(data),objects=[]
 let pos=0
 const take=()=>{const k=index.getUint32(pos,true);pos+=4;return k}
 while(pos<data.byteLength){
  const ordinal=take(),count=take(),ranges=take()
  if(ordinal>300||count>1000000||ranges>count)throw Error('Invalid light map header')
  const uv=new Uint16Array(count*2)
  for(let i=0;i<ranges;i++){
   const start=take(),len=take()
   if(start+len>count)throw Error('Invalid light map coordinates')
   uv.set(new Uint16Array(data,pos,len*2),start*2)
   pos+=len*4
  }
  objects.push({ordinal,count,uv})
 }
 return objects
}
async function local(id){
 // Mengtian has a revised door and restraints. Ship its matching UVs
 // and light map together, leaving the two other rooms on the v2 assets.
 const image=id===2?new URL('./assets/mengtian-light-data.webp',import.meta.url).href:mediaPath('room'+id+'.webp')
 const coords=id===2?new URL('./assets/mengtian.uv.gz',import.meta.url).href:mediaPath('room'+id+'.uv.gz')
 const [map,objects]=await Promise.all([new T.TextureLoader().loadAsync(image),readUV(coords)])
 if(map.image.width!==2048||map.image.height!==2048)throw Error('Wrong light map dimensions')
 map.anisotropy=4
 map.colorSpace=T.NoColorSpace
 return {map,objects}
}
const safe=(p,name)=>p.catch(err=>{console.warn('Fallback to live shading',name,err.message);return null})
// The cabins are not needed for the first picture. They load in the
// background, or at once when the visitor goes inside.
let rooms
export function cabinLights(){
 return rooms??=Promise.all([0,1,2].map(async i=>{cache[i]=await safe(local(i),i)}))
}
export function resetLights(){rooms=undefined;cache.length=0}
export async function lights(){
 const loader=new T.TextureLoader()
 const t=await safe(loader.loadAsync(mediaPath('orbital.webp')),'sky')
 if(t){
  t.colorSpace=T.SRGBColorSpace
  t.mapping=T.EquirectangularReflectionMapping
 }
 return t
}
export function lightRoom(root,id){
 if(!cache[id])return false
 const surfaces=[]
 root.traverse(o=>{if(o.isMesh)surfaces.push(o)})
 const {map,objects}=cache[id]
 // A stale bake must drop out rather than cast light on the wrong panel.
 if(!objects.every(({ordinal,count})=>surfaces[ordinal]?.geometry.attributes.position.count===count)){
  console.warn('Cabin layout changed, ignoring light map',id)
  return false
 }
 const scale=[1.06,1.44,1.04][id]
 for(const {ordinal,uv} of objects){
  const obj=surfaces[ordinal],mat=obj.material.clone()
  obj.geometry.setAttribute('irradianceUV',new T.BufferAttribute(uv,2,true))
  obj.material=mat
  mat.customProgramCacheKey=()=> 'tg-irradiance-1'
  mat.onBeforeCompile=shader=>{
   shader.uniforms.atlas={value:map}
   shader.uniforms.energy={value:scale}
   shader.vertexShader='attribute vec2 irradianceUV; varying vec2 iuv;\n'+shader.vertexShader.replace(
    '#include <uv_vertex>','#include <uv_vertex>\n iuv=irradianceUV;')
   shader.fragmentShader='uniform sampler2D atlas;uniform float energy;varying vec2 iuv;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    'float lod=clamp(log2(max(length(dFdx(iuv)),length(dFdy(iuv)))*2048.),0.,1.3);\n'+
    'vec3 lightFilm=textureLod(atlas,iuv,lod).rgb;\n'+
    'vec3 lit=diffuseColor.rgb*(lightFilm*lightFilm*2.75*energy+.014)+totalSpecular*.82+totalEmissiveRadiance;\n'+
    'outgoingLight=mix(outgoingLight,lit,step(.0001,iuv.x)*.966);\n#include <opaque_fragment>')
  }
 }
 root.userData.baked=objects.length
 return true
}
