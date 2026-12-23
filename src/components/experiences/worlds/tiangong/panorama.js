// A fixed Cycles viewpoint in the same station coordinate system as the
// walker. Only rotation is available at this point. A translation hands
// the view straight back to the live mesh at the current head angle.
import * as T from 'three'
import views from './panorama.json'
import {document,mediaPath,matchMedia} from './host.js'
import {$,toast} from './ui.js'

// A second Cycles pass at the same eye point covers only Mengtian's
// new door and stowage. Leave the linked passage and other rooms intact.
// Source rectangles in the packed pass, then origins in the 6144 px view.
const regions=[
 [0,0,2880,1056,1552,0],
 [2880,0,608,656,1232,1232],
 [2880,656,544,512,4112,864]
]
async function mengtian(image){
 const url=new URL('./assets/mengtian-panorama-mask.webp',import.meta.url).href
 const pass=await new T.ImageLoader().loadAsync(url)
 if(pass.width!==3488||pass.height!==1168)throw Error('Invalid Mengtian render')
 const sheet=document.createElement('canvas')
 sheet.width=image.width;sheet.height=image.height
 const ctx=sheet.getContext('2d',{alpha:false})
 if(!ctx)throw Error('No panorama canvas')
 ctx.drawImage(image,0,0)
 const scale=sheet.width/6144
 for(const [u,v,w,h,x,y] of regions){
  ctx.drawImage(pass,u,v,w,h,x*scale,y*scale,w*scale,h*scale)
 }
 return sheet
}

async function load(i,large){
 const loader=new T.TextureLoader()
 const name='look'+i+'.webp'
 let t
 if(large){
  try{t=await loader.loadAsync(mediaPath('detail'+i+'.webp'))}catch{}
 }
 t??=await loader.loadAsync(mediaPath(name))
 try{
  if(t.image.width!==2*t.image.height)throw Error('Invalid 360 view')
  if(i===2){
   t.image=await mengtian(t.image)
   t.needsUpdate=true
  }
 }catch(err){t.dispose();throw err}
 t.wrapS=T.RepeatWrapping
 t.anisotropy=4
 return t
}

export function panorama(engine,room,wake,shade){
 const key=$('scope'),scene=new T.Scene(),camera=new T.Camera()
 const r=engine.r,cam=engine.cam
 const uniforms={picture:{value:null},lens:{value:cam.projectionMatrixInverse},head:{value:new T.Matrix3()}}
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 uv0;void main(){uv0=position.xy;gl_Position=vec4(uv0,0.,1.);}',
  fragmentShader:'varying vec2 uv0;uniform sampler2D picture;uniform mat3 head;uniform mat4 lens;\n'+
   'void main(){'+
   'vec3 d=normalize(head*(lens*vec4(uv0,1.,1.)).xyz);'+
   'vec2 p=vec2(atan(d.x,-d.z)*.159154943,asin(clamp(d.y,-1.,1.))*.318309886)+.5;'+
   // Derivatives across the 360-degree seam have a one-turn jump.
   'vec2 u=dFdx(p),v=dFdy(p);u.x-=floor(.5+u.x);v.x-=floor(.5+v.x);'+
   'gl_FragColor=vec4(textureGrad(picture,p,u,v).rgb,1.);}'
 }))
 mesh.frustumCulled=false
 scene.add(mesh)
 let active=-1,waiting=false,id=0,previous=-1
 key.hidden=false
 function label(){
  key.setAttribute('aria-pressed',active>=0)
  key.setAttribute('aria-busy',waiting)
  key.title=active>=0?'退出精看，保留当前朝向':waiting?'取消加载':'前往固定视点，360° 环顾三维复原'
  key.setAttribute('aria-label',key.title)
  key.querySelector('b').textContent=waiting?'···':active>=0?'返回':'360°'
  key.querySelector('span').textContent=waiting?'加载中':active>=0?'漫游':'精看'
  $('inside').classList.toggle('panoramic',active>=0)
  const mark=$('cabinMark')
  if(active>=0){
   mark.dataset.base=mark.innerHTML
   mark.innerHTML='<i></i>'+(active===3?'节点舱三维示意':'设备位置与外形示意')+' · 移动退出<span>'+(active===3?'看依据':'看对照')+'</span>'
  }else if(mark.dataset.base){
   mark.innerHTML=mark.dataset.base
   delete mark.dataset.base
  }
 }
 function stop(){
  if(active<0&&!waiting)return
  ++id
  active=-1;waiting=false
  uniforms.picture.value?.dispose()
  uniforms.picture.value=null
  delete key.dataset.resolution
  label();wake()
 }
 async function start(){
  room.cruise(false);room.stopPad()
  const ticket=++id,i=room.idx
  waiting=true;label()
  try{
   const high=r.capabilities.maxTextureSize>=6144&&r.domElement.width>=1210&&!matchMedia('(pointer:coarse)').matches
   const t=await load(i,high)
   if(ticket!==id||room.idx!==i){t.dispose();return}
   room.stand(views[i],previous===i)
   active=i
   waiting=false
   uniforms.picture.value=t
   key.dataset.resolution=t.image.width
   shade();label();wake()
  }catch{
   if(ticket===id){
    stop()
    toast('全景暂不可用，保留实时漫游')
   }
  }
 }
 label()
 key.onclick=()=>{
  if(active>=0||waiting){previous=active;stop()}
  else start()
 }
 room.onLeave(()=>{previous=-1;stop()})
 room.onTab(i=>{
  const stay=active>=0||waiting
  room.choose(i)
  if(stay)start()
 })
 function render(o){
  if(active<0)return false
  if(o.inside!==active||o.eye.some((n,k)=>Math.abs(n-views[active].eye[k])>1e-5)){
   stop();return false
  }
  // prepare also sets the transform used by mesh-anchored evidence pins.
  engine.prepare(o)
  uniforms.head.value.setFromMatrix4(cam.matrixWorld)
  r.setRenderTarget(null)
  r.render(scene,camera)
  return true
 }
 return {render,start,stop,get active(){return active>=0}}
}
