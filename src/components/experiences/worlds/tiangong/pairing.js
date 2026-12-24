import {cite} from './source-links.js'
// The source photo and a second perspective of the same 3D object stay
// separate. No overlay implies that different viewpoints are registered.
import {referenceViews,wingLight,cropProjection} from './reference-views.js'
import {observations} from './landmarks.js'
import {guide,photographed} from './rack-guide.js'
import {$} from './ui.js'
import {equipment,photoRole} from './equipment.js'
import {archiveLights} from './irradiance.js'
import {visit} from './cabin-poses.js'
import {evidence} from './record.js'
import {album} from './gallery.js'
import {mediaPath,matchMedia,requestAnimationFrame,ResizeObserver} from './host.js'
import {clamp,sin,cos,mix,map,v} from './kit.js'
import copy from './copy.json'
const wing={
 type:'array',name:'问天柔性太阳翼',album:1,ref:'wing',proof:'在轨可见',
 limit:'机位按照片估算。桁架节距、接头和地球背景为示意。'
}
const overview=[
 '这里切换到神舟十二号进驻时的装载示意。左侧监控屏和成组物资可见。折叠桌展开的状态见第一课。',
 '神舟十四号进驻时的这幅画面中看不到自行车。柜门和蓝条有图可对，物资数量与固定方式为推演。',
 '这里按神舟十四号进驻画面看向圆形入口。另一头近方形的内门通往货物气闸。舱顶物资和系带按画面估算。'
]
const arrival=item=>item.i<0||item.type==='bundles'||item.type==='freight'
const places=equipment.flatMap((items,idx)=>[
 {room:idx,i:-1,name:copy.cabins[idx].name,album:20+idx,ref:['layout','wt','mt'][idx],
  proof:'在轨可见',limit:overview[idx]},...items])
export function pairing(engine,room,gallery,restore,openRack){
 const dialog=$('compare'),canvas=$('twinModel'),image=$('twinPhoto')
 const ctx=canvas.getContext('2d',{alpha:false})
 let index=0,current,origin,yaw,pitch,fov,queued=false,pointer,detail,tween,crop
 const clues=$('clues'),focus=$('photoAim'),reduced=matchMedia('(prefers-reduced-motion:reduce)')
 function photo(){
  const width=image.clientWidth,height=image.clientHeight
  focus.hidden=true;crop=null
  if(!detail||!image.naturalWidth||!image.complete||!width||!height){
   image.style.transform='';return
  }
  // Coordinates are relative to the original pixels, excluding bars added
  // by object-fit. Keep an edge in view for off-centre details.
  const {uv:[u,v]}=detail
  const zoom=detail.zoom*clamp(width/height*.485,1,1.48)
  const size=clamp(height*.139,16,54)
  focus.style.width=size+'px'
  const scale=Math.min(width/image.naturalWidth,height/image.naturalHeight)
  function at(view,full,t){
   const extent=full*scale,margin=(view-extent)*.5
   const pos=(margin+extent*t)*zoom
   const offset=extent*zoom<view?view*(1-zoom)*.5:
    clamp(view*.5-pos,view-(margin+extent)*zoom,-margin*zoom)
   const inset=size*.5+5
   const centre=clamp(pos+offset,inset,view-inset)
   return [centre-pos,centre]
  }
  const [dx,x]=at(width,image.naturalWidth,u),[dy,y]=at(height,image.naturalHeight,v)
  if(origin?.aspect)crop={width,height,zoom,dx,dy}
  image.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')'
  focus.style.left=x+'px';focus.style.top=y+'px';focus.hidden=false
 }
 image.addEventListener('load',()=>{photo();if(dialog.open)draw()})
 function crosshair(pt,w,h){
  if(!pt.front||pt.z>1||pt.z< -1||pt.x<0||pt.x>1||pt.y<0||pt.y>1)return
  const r=clamp(h*.066,8,44)
  ctx.save()
  ctx.translate(pt.x*w,pt.y*h)
  ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI)
  ctx.lineWidth=Math.max(3,r*.15);ctx.strokeStyle='#0509119e';ctx.stroke()
  ctx.lineWidth=Math.max(1.6,r*.076);ctx.strokeStyle='#ffbf77';ctx.stroke()
  ctx.fillStyle='#ffbf77'
  const tick=Math.max(1.3,r*.066)
  for(let n=0;n<4;n++){ctx.fillRect(-tick*.5,r*.76,tick,r*.49);ctx.rotate(Math.PI*.5)}
  ctx.restore()
 }
 function draw(){
  if(queued)return
  queued=true
  requestAnimationFrame(()=>{
   queued=false
   if(!dialog.open||$('schematic').open||engine.r.getContext().isContextLost())return
   const ratio=Math.min(1.75,devicePixelRatio||1)
   const w=Math.ceil(canvas.clientWidth*ratio),h=Math.ceil(canvas.clientHeight*ratio)
   if(!(w&&h))return
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   // For an overview use the same frame as the uncropped photograph.
   // A selected feature gets the full pane for the close-up.
   const aspect=detail?null:origin.aspect
   const width=aspect?Math.min(w,Math.round(h*aspect)):w
   const height=aspect?Math.min(h,Math.round(w/aspect)):h
   if(engine.r.domElement.width!==width||engine.r.domElement.height!==height)engine.size(width,height)
   if(tween){
    const u=map(performance.now()-tween.start,0,287)
    yaw=mix(tween.from[0],tween.to[0],u);pitch=mix(tween.from[1],tween.to[1],u);fov=mix(tween.from[2],tween.to[2],u)
    if(u<1)draw();else tween=null
   }
   const [x,y,z]=origin.eye,eye=[x,y,z]
   const direction=v(sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch))
   if(origin.axes)direction.transformDirection(origin.axes)
   const to=direction.add(v(x,y,z)).toArray()
   const lens=crop?cropProjection(fov,origin.aspect,crop.width,crop.height,crop.zoom,crop.dx,crop.dy):
    {fov:detail?fov*clamp(height/width*1.98,.68,1):fov}
   const cabinet=current.type==='technology'?{type:current.type,name:current.name,fraction:0}:undefined
   engine.render({eye,to,up:origin.up,inside:current.room,archive:arrival(current),cabinet,...lens,...(current===wing?wingLight:{})})
   if(aspect){ctx.fillStyle='#030609';ctx.fillRect(0,0,w,h)}
   ctx.drawImage(engine.r.domElement,Math.floor((w-width)/2),Math.floor((h-height)/2),width,height)
   if(detail)crosshair(engine.project(detail.xyz),width,height)
  })
 }
 function select(n=0,animate=true){
  detail=observations(current)[n-1]
  const from=[yaw,pitch,fov]
  yaw=origin.yaw;pitch=origin.pitch;fov=origin.fov||66
  if(detail&&!origin.axes){
   const eye=origin.eye,[x,y,z]=detail.xyz.map((v,i)=>v-eye[i])
   yaw=Math.atan2(x,-z);pitch=Math.atan2(y,Math.hypot(x,z));fov=detail.fov
  }
  tween=null
  if(animate&&!origin.axes&&!reduced.matches){
   const close=from[0]+Math.atan2(sin(yaw-from[0]),cos(yaw-from[0]))
   tween={from,to:[close,pitch,fov],start:performance.now()}
  }
  $('twinEvidence').textContent=detail?.seen||current.fact||album[current.album][2]
  $('twinLimit').textContent=detail?.limit||current.limit
  for(const b of clues.children)b.setAttribute('aria-pressed',String(+b.dataset.look===n))
  photo();draw()
 }
 function reset(){select(0)}
 function controls(){
  const points=observations(current)
  clues.hidden=!points.length
  clues.replaceChildren()
  if(points.length)for(const [i,name] of ['全景',...points.map(a=>a.title)].entries()){
   const b=document.createElement('button')
   b.dataset.look=i;b.textContent=name;b.onclick=()=>select(i)
   if(i)b.title='在两幅图中找「'+name+'」'
   clues.append(b)
  }
 }
 function inspect(i){
  index=(i+places.length)%places.length
  display(places[index])
 }
 function display(item){
  current=item
  const outside=current===wing
  const close=dialog.querySelector('[data-close]')
  close.title=outside?'返回空间站':'返回漫游'
  close.setAttribute('aria-label',close.title)
  $('twinEnter').hidden=outside
  $('twinBack').parentElement.hidden=outside
  const {name,room:idx,proof,album:key,ref,i:n}=current
  const [file,title,,type,by,id]=album[key]
  $('twinTitle').textContent=outside?name:copy.cabins[idx].name.slice(0,2)+'　/　'+(n<0?'舱内全景':name)
  $('twinGrade').textContent=current.type==='freight'?'拍摄条件待考':proof
  $('twinBy').textContent=id===undefined?'Wang 等 · 图 '+by:by
  $('twinType').textContent=photoRole(item,type)
  const facade=photographed[current.type]
  // The technology article is already the primary evidence link.
  $('twinReal').hidden=!facade||facade.url===evidence[ref][1]
  if(facade){cite($('twinReal'),facade.url);$('twinReal').title=facade.label}
  image.alt=title;image.src=mediaPath(file+'.webp')
  $('inspectRack').hidden=!guide[current.type]
  cite($('twinSource'),evidence[ref][1]);$('twinSource').title=evidence[ref][0]
  origin=referenceViews[current.type||'room'+idx]??visit(current)
  if(arrival(current))archiveLights(idx).then(()=>{if(current===item&&dialog.open)draw()})
  if(current.type==='bike')origin.fov=58
  if(current.type==='sleep')origin.fov=81
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0;controls();select(0,false)
 }
 $('cabinMark').onclick=$('proof').onclick=()=>{
  room.cruise(false);room.stopPad()
  if(room.idx===3){$('roomInfo').click();return}
  inspect(places.findIndex(item=>item.room===room.idx&&room.selected===item.i))
 }
 $('inspectRack').onclick=()=>openRack(current)
 $('twinBack').onclick=()=>inspect(index-1)
 $('twinNext').onclick=()=>inspect(index+1)
 $('twinOpen').onclick=$('twinEnlarge').onclick=()=>gallery(current.album)
 $('twinEnter').onclick=()=>{
  dialog.close();room.choose(current.room)
  if(current.i>=0)room.focus(current.i)
 }
 dialog.addEventListener('close',()=>{pointer=null;restore()})
 dialog.addEventListener('keydown',e=>{
  if(e.target===canvas||current===wing)return
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();inspect(index+(e.key==='ArrowLeft'?-1:1))
  }
 })
 $('twinReset').onclick=canvas.ondblclick=reset
 canvas.onpointerdown=e=>{
  if(pointer)return
  tween=null
  canvas.setPointerCapture(e.pointerId)
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
 }
 canvas.onpointermove=e=>{
  if(e.pointerId!==pointer?.id)return
  yaw=pointer.yaw+(pointer.x-e.clientX)*2.064/canvas.clientWidth
  pitch=clamp(pointer.pitch+(e.clientY-pointer.y)*1.516/canvas.clientHeight,-1.47,1.47)
  draw()
 }
 canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(pointer?.id===e.pointerId)pointer=null}
 canvas.onwheel=e=>{e.preventDefault();tween=null;fov=clamp(fov+e.deltaY*.035,29,105);draw()}
 canvas.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  tween=null
  const dir=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=dir*.106
  else pitch=clamp(pitch+dir*.106,-1.47,1.47)
  draw()
 }
 new ResizeObserver(()=>{if(dialog.open){photo();draw()}}).observe(canvas)
 engine.r.domElement.addEventListener('webglcontextrestored',()=>{if(dialog.open)draw()})
 return {draw,compareWing:()=>display(wing)}
}
