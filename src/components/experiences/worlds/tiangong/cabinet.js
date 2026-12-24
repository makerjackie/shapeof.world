import {cite} from './source-links.js'
// A second, movable view of a real scene graph. The main scene is paused
// while a modal is open, so the two views can share a single GL context.
import {$} from './ui.js'
import {requestAnimationFrame,ResizeObserver} from './host.js'
import {cameraFrom} from './engine.js'
import {clamp,mix,smooth} from './kit.js'
import {guide,photographed,lifeSource} from './rack-guide.js'
import {trialPositions} from './technology-rack.js'
import {equipment} from './equipment.js'
import copy from './copy.json'

const collection=equipment.flat().filter(e=>guide[e.type])
const pad=n=>String(n).padStart(2,'0')
export function cabinetViewer(engine,reduced,resume){
 const panel=$('schematic'),canvas=$('rackModel'),slider=$('rackAt')
 const ctx=canvas.getContext('2d',{alpha:false})
 const cursors=new Map()
 let yaw,pitch,zoom,fraction=1,index,queued=false,animation,outer=false
 function update(t){
  fraction=clamp(t);slider.value=Math.round(fraction*1000)
  slider.style.setProperty('--value',fraction*100+'%')
  slider.setAttribute('aria-valuetext','展开 '+Math.round(fraction*100)+'%')
 }
 function pin(id,point){
  const p=engine.project(point),mark=$(id)
  mark.style.left=p.x*100+'%';mark.style.top=p.y*100+'%'
  mark.hidden=outer||!p.front||p.x<.03||p.x>.97||p.y<.05||p.y>.94
 }
 function draw(){
  if(queued)return
  queued=true
  requestAnimationFrame(now=>{
   queued=false
   if(!panel.open||engine.r.getContext().isContextLost())return
   const ratio=Math.min(2,Math.max(1.45,devicePixelRatio||1))
   const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
   if(!w||!h)return
   if(animation){
    const t=clamp((now-animation.start)/animation.duration)
    update(mix(animation.from,animation.to,t))
    if(t>=1)animation=null
    else draw()
   }
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   const output=engine.r.domElement
   if(output.width!==w||output.height!==h)engine.size(w,h)
   const {type,name}=collection[index]
   const u=smooth(fraction),target=[0,-.071-.057*u,-.298+.269*u]
   const distance=(type==='technology'?3.68+u*.94:4.66+u*1.16)*Math.max(1,.94*h/w)/zoom
   engine.render({eye:cameraFrom(yaw,pitch,distance,target),to:target,fov:33,cabinet:{type,name,fraction,outer}})
   ctx.drawImage(output,0,0,w,h)
   if(type==='technology'){
    trialPositions(u).panels.forEach(({x,y,z},i)=>pin(i?'rackB':'rackA',[x,y,z+.003]))
    return
   }
   if(fraction>.02){
    ctx.save();ctx.strokeStyle='rgba(255,202,144,'+(.68*u)+')'
    ctx.setLineDash([4*ratio,5*ratio]);ctx.lineWidth=ratio
    for(let side of [-1,1])for(const [y,dy,dz] of [[.741,.285,.722],[-.528,type==='centrifuge'?-.062:.024,.917],[-.899,-.209,1.038]]){
     const a=engine.project([side*.43,y,-.539*u]),b=engine.project([side*.43,y+dy*u,dz*u-.699])
     if(!a.front||!b.front||dz*u-.699<=-.539*u)continue
     ctx.beginPath();ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(b.x*w,b.y*h);ctx.stroke()
    }
    ctx.restore()
   }
   pin('rackA',[-.332,.55+.285*u,.722*u+.13])
   pin('rackB',[-.332,-.393+(type==='centrifuge'?-.062:.024)*u,.917*u+.128])
  })
 }
 function run(to){
  if(outer)surface(false)
  if(reduced||Math.abs(fraction-to)<.04){animation=null;update(to)}
  else animation={start:performance.now(),from:fraction,to,duration:340+660*Math.abs(fraction-to)}
  draw()
 }
 function reset(){zoom=1;yaw=outer?-.334:-.802;pitch=outer?.09:.224;draw()}
 function surface(want){
  const {type}=collection[index],device=photographed[type]
  outer=want&&!!device?.alternate
  $('rackShell').hidden=!device?.alternate
  $('rackShell').textContent=outer?'看功能分解':'看机柜外观'
  $('rackShell').setAttribute('aria-pressed',String(outer))
  $('rackMark').textContent=outer?'外观示意':'功能分解示意'
  $('rackDetails').textContent=outer?device.description:guide[type].description
  $('rackLabel').textContent=outer?'外观参考 · 设备照片':device?'2019 年手册与实物资料':'设计资料 · 2019 年'
  $('rackCaveat').textContent=type==='technology'?'尺寸取自 2019 年手册表 5.12。只按照片示意一种组合。导轨、面板附件和拉出的距离为示意。':outer?'对照公开照片建模。柜位、尺寸和线缆为示意。实际设备可能有调整。':'按功能拆分。柜位、形状与间距为示意，实装细节可能有调整。'
  $('caseLinks').hidden=!device
  $('rackCulture').hidden=!['bio','plant'].includes(type)
  $('rackFunctions').hidden=outer
  if(device){
   cite($('rackHardware'),device.url,device.label)
   if(!$('rackCulture').hidden)cite($('rackCulture'),lifeSource)
  }
 }
 $('rackShell').onclick=()=>{
  animation=null;surface(!outer)
  if(outer){update(0);reset()}
  else {reset();run(1)}
 }
 function show(i,animate=false){
  index=(i+collection.length)%collection.length
  const {room,type,name}=collection[index]
  const {upper,lower,url,page,figure}=guide[type]
  $('rackCount').textContent=copy.cabins[room].name.slice(0,2)+'　'+pad(index+1)+' / '+pad(collection.length)
  $('rackTitle').textContent=name
  $('rackUpper').textContent=upper;$('rackLower').textContent=lower
  const wasOuter=outer
  surface(wasOuter&&!animate)
  if(wasOuter&&!outer){update(1);reset()}
  $('rackPage').textContent='图 '+figure+' · PDF 第 '+page+' 页'
  cite($('rackRef'),url)
  if(!panel.open)panel.showModal()
  panel.scrollTop=0;$('rackComment').scrollTop=0
  cursors.clear()
  if(animate){update(0);reset();run(1)}
  else draw()
 }
 $('rackPrev').onclick=()=>show(index-1)
 $('rackNext').onclick=()=>show(index+1)
 $('rackReset').onclick=canvas.ondblclick=reset
 $('rackSpread').onclick=()=>run(1)
 $('rackShut').onclick=()=>run(0)
 slider.oninput=()=>{animation=null;if(outer)surface(false);update(+slider.value/1000);draw()}
 const span=()=>{const [a,b]=[...cursors.values()];return Math.max(18,Math.hypot(a.x-b.x,a.y-b.y))}
 canvas.onpointerdown=e=>{
  if(cursors.size>=2)return
  canvas.setPointerCapture(e.pointerId)
  cursors.set(e.pointerId,{x:e.clientX,y:e.clientY})
 }
 canvas.onpointermove=e=>{
  const p=cursors.get(e.pointerId)
  if(!p)return
  const x=e.clientX,y=e.clientY
  if(cursors.size===1){
   yaw-=(x-p.x)*5.08/canvas.clientWidth
   pitch=clamp(pitch+(y-p.y)*3.09/canvas.clientHeight,-1.48,1.48)
   cursors.set(e.pointerId,{x,y})
  }else{
   const old=span()
   cursors.set(e.pointerId,{x,y});zoom=clamp(zoom*span()/old,.71,2.29)
  }
  draw()
 }
 canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>cursors.delete(e.pointerId)
 canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.00162),.71,2.29);draw()}
 panel.onkeydown=e=>{
  if(e.target===slider||!e.key.startsWith('Arrow'))return
  e.preventDefault()
  const dir=e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   if(e.target!==canvas)return show(index+dir)
   yaw+=dir*.112
  }else pitch=clamp(pitch+dir*.112,-1.48,1.48)
  draw()
 }
 new ResizeObserver(()=>{if(panel.open)draw()}).observe(canvas)
 panel.addEventListener('close',()=>{animation=null;cursors.clear();resume()})
 engine.r.domElement.addEventListener('webglcontextrestored',()=>{if(panel.open)draw()})
 return (item,facade=false)=>{
  const i=collection.indexOf(item)
  if(i>=0){show(i,true);if(facade&&photographed[item.type]?.alternate)$('rackShell').click()}
 }
}
