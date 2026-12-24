// Optional Cycles light maps for the interactive build. Coordinates refer to
// a single mesh's own vertices and therefore follow free flight and room
// rotations. Movable cabinet parts, deck cutaways and highlights stay live.
import * as T from 'three'
import {texturePath} from './host.js'
export const baked=true
const cache=[],pending=[]
let generation=0,archiveId=-1
async function readUV(url,id){
 const response=await fetch(await url)
 if(!response.ok)throw Error('Missing cabin atlas')
 const body=await response.arrayBuffer()
 const gz=new Uint8Array(body,0,2)
 let data=body
 if(gz[0]===31&&gz[1]===139){
  const stream=new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))
  data=await new Response(stream).arrayBuffer()
 }
 return decodeUV(data,id)
}

// v3 stores 16 additional XYZ samples per draw call. Checking the shape
// as well as the vertex count prevents an old shadow on a moved cabinet.
export function decodeUV(data,id){
 const index=new DataView(data),objects=[]
 let pos=0
 const take=()=>{const k=index.getUint32(pos,true);pos+=4;return k}
 if(take()!==0x334c4754||take()!==id)throw Error('Wrong cabin atlas')
 let last=-1
 while(pos<data.byteLength){
  const ordinal=take(),count=take(),ranges=take()
  if(ordinal<=last||ordinal>300||!count||count%3||count>1500000||!ranges||ranges>count)throw Error('Invalid light map header')
  last=ordinal
  const marks=new Int16Array(data,pos,48)
  pos+=96
  let end=0
  const uv=new Uint16Array(count*2)
  for(let i=0;i<ranges;i++){
   const start=take(),len=take()
   if(start<end||!len||start%3||len%3||start+len>count)throw Error('Invalid light map coordinates')
   end=start+len
   uv.set(new Uint16Array(data,pos,len*2),start*2)
   pos+=len*4
  }
  objects.push({ordinal,count,uv,marks})
 }
 if(!objects.length)throw Error('Empty cabin atlas')
 return objects
}
async function local(id){
 const base='room'+id
 const [map,objects]=await Promise.all([
  texturePath(base+'.webp').then(url=>new T.TextureLoader().loadAsync(url)),
  readUV(texturePath(base+'.uv.gz'),id)
 ])
 if(map.image.width!==2048||map.image.height!==2048){map.dispose();throw Error('Wrong light map dimensions')}
 map.anisotropy=4
 map.colorSpace=T.NoColorSpace
 return {map,objects}
}
const safe=(p,name)=>p.catch(err=>{console.warn('Fallback to live shading',name,err.message);return null})
// The cabins are not needed for the first picture. They load in the
// background, or at once when the visitor goes inside.
function request(i){
 if(pending[i])return pending[i]
 const ticket=generation
 return pending[i]=safe(local(i),i).then(atlas=>{
  if(ticket!==generation){atlas?.map.dispose();return}
  // A comparison can finish loading after a different room was opened.
  if(i>=4&&i!==archiveId){atlas?.map.dispose();pending[i]=null;return}
  if(atlas)cache[i]=atlas
  else pending[i]=null
 })
}
export function cabinLights(){return Promise.all([0,1,2,3].map(request))}
// The early configurations are loaded only when a comparison is opened.
// Keep just one extra texture resident on mobile.
export function archiveLights(room){
 const i=4+room
 archiveId=i
 for(let k=4;k<7;k++)if(k!==i&&cache[k]){
  cache[k].map.dispose();cache[k]=pending[k]=null
 }
 return request(i)
}
export function resetLights(){
 generation++;archiveId=-1
 for(const entry of cache)entry?.map.dispose()
 cache.length=pending.length=0
}
export async function lights(){
 const loader=new T.TextureLoader()
 const t=await safe(texturePath('orbital.webp').then(url=>loader.loadAsync(url)),'sky')
 if(t){
  t.colorSpace=T.SRGBColorSpace
  t.mapping=T.EquirectangularReflectionMapping
 }
 return t
}
export function fitsAtlas(position,{count,marks}){
 if(!position||position.count!==count)return false
 const xyz=position.array
 for(let k=0;k<16;k++){
  const j=3*Math.floor((count-1)*k/15)
  for(let c=0;c<3;c++)if(!(Math.abs(xyz[j+c]-marks[3*k+c]*.001)<.0011))return false
 }
 return true
}
export function lightRoom(root,id){
 if(!cache[id]||root.userData.skipped)return false
 const surfaces=[]
 root.traverse(o=>{if(o.isMesh)surfaces.push(o)})
 const {map,objects}=cache[id]
 // A stale bake must drop out rather than cast light on the wrong panel.
 if(!objects.every(o=>fitsAtlas(surfaces[o.ordinal]?.geometry.attributes.position,o))){
  root.userData.skipped=true
  console.warn('Cabin layout changed, ignoring light map',id)
  return false
 }
 const scale=[1.06,1.38,1.03,1.72,1.06,1.41,1.12][id]
 for(const {ordinal,uv} of objects){
  const obj=surfaces[ordinal],mat=obj.material.clone()
  obj.geometry.setAttribute('irradianceUV',new T.BufferAttribute(uv,2,true))
  obj.material=mat
  mat.customProgramCacheKey=()=> 'tg-irradiance-3'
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
