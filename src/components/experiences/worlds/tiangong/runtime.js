import {Raycaster,Vector2} from 'three'
import {bind,localize,stagePoint} from './host.js'
import {createEngine,anchors,cameraFrom} from './engine.js'
import {clamp,mix,sin,resetParts} from './kit.js'
import {$,arr,icon,toast,lamp,hasDialog,dialogs} from './ui.js'
import {photoMission} from './mission.js'
import {cabinLights,resetLights} from './irradiance.js'
import {panorama} from './panorama.js'
import {settle} from './still.js'
import {buildTour} from './tour.js'
import {joining} from './join.js'
import {cabins} from './roam.js'
import {cabinetViewer} from './cabinet.js'
import {pairing} from './pairing.js'
import {atlas} from './anatomy.js'
import {records} from './library.js'
import {gallery} from './gallery.js'
import {cargoDemo} from './cargo-ui.js'
import {modules,armTarget} from './dimensions.js'
import copy from './copy.json'
const modeIds=['orbit','history','gate','camera','split']
const order=[0,4,1,2,3]
// Targets sit on each module's axis. Radius is kept outside the hull.
const focus=[
 [[0,0,7.39],.949,.321,19.6],[[8.08,0,0],.305,.37,22.8],
 [[-8.39,0,0],-.353,.384,22.8],[[0,0,-6.31],1.964,.33,18.7],
 [[0,0,19.47],1.17,.433,21.7],[armTarget,-.28,1.05,10.82],
 [[18.89,0,12.1],.783,.493,30]
]
const pinNames=['天和','问天','梦天','神舟十七号','天舟六号','大机械臂','太阳翼']
/**
 * Starts the station in its shadow root.
 * @param {any} environment the scoped document, timers and observers
 * @param {{start?: Record<string, number|undefined>, report?: (place: any) => void, setAudioPaused?: (paused: boolean) => void, camera?: (take: () => string|null) => void}} [page]
 *   `start` restores a shared link or the place left before a language change,
 *   `report` tells the page where the visitor is, `camera` hands over the shutter for share images.
 */
export function mount(environment,{start={},report=()=>{},setAudioPaused=()=>{},camera=()=>{}}={}){
 bind(environment);resetParts();resetLights()
 // Timers of this visit. After leaving they never fire again, which also
 // stops a start that is still loading.
 const {document,window,requestAnimationFrame,setTimeout,clearTimeout,matchMedia,ResizeObserver}=environment
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const shell=$('tg'),world=$('world')
 const coolDown=()=>new Promise(requestAnimationFrame)
 const localised=environment.translate('天宫')!=='天宫'
 // Some laptops switch GPU adapters when the first WebGL drawing buffer
 // is submitted. Let that happen before creating the station's shaders.
 async function waitForContext(gl){
  if(!gl.isContextLost())return
  await new Promise((resolve,reject)=>{
   const restored=()=>{clearTimeout(timer);resolve()}
   const timer=setTimeout(()=>{
    world.removeEventListener('webglcontextrestored',restored)
    reject(Error('Could not restore WebGL'))
   },6000)
   world.addEventListener('webglcontextrestored',restored,{once:true})
  })
 }
 async function startGraphics(){
  const gl=world.getContext('webgl2',{antialias:true,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL 2 unavailable')
  const recover=e=>e.preventDefault()
  world.addEventListener('webglcontextlost',recover)
  try{
   for(let frame=0;frame<4;frame++){
    await waitForContext(gl)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.flush()
    await coolDown()
   }
   await waitForContext(gl)
  }finally{world.removeEventListener('webglcontextlost',recover)}
 }
 function graphicsUnavailable(){$('fail').hidden=false;$('loader').hidden=true}
 main().catch(e=>{
  if(!world.isConnected)return
  console.error(e)
  graphicsUnavailable()
 })
async function main(){
 let mode=0,part=-1,light=0,tags=true,hand=false,elapsed=0,ready=false
 let width=0,height=0,small=false,lateral=false,activeUntil=0,frameTime=0,dirty=true
 let xdrag=0,ydrag=0,zoom=1,ox=0,oy=0,oz=1
 let markers=[],hold=null,touchDist=0
 const fingers=new Map(),keys=new Set(),nav=[]
 const keyClock=new Map()
 const ray=new Raycaster()
 const scene={lift:0,az:0,yaw:.525,pitch:.402,r:0,shift:0,rise:0,roll:0,t:[0,0,1]}
 $('references').innerHTML=records()
 if(localised){$('tg').dataset.lang='en';localize(shell)}
 function wake(){dirty=true;activeUntil=performance.now()+1650}
 function shade(){
  if(reduced||!ready)return
  $('gates').getAnimations().forEach(a=>a.cancel())
  $('gates').animate([{opacity:.81},{opacity:0}],{duration:410,easing:'ease-out'})
 }
 const show=gallery()
 const cargo=cargoDemo(wake,normal,setAudioPaused)
 dialogs()
 order.forEach(i=>{
  const name=copy.modes[i]
  const b=document.createElement('button')
  b.textContent=name;icon(b,modeIds[i])
  b.dataset.mode=i;b.setAttribute('aria-current',i===0?'page':'false')
  b.onclick=()=>change(i);$('modes').append(b);nav[i]=b
 })
 await startGraphics()
 const engine=await createEngine(world)
 const idle=settle(engine)
 const film=photoMission(engine),tour=buildTour(setAudioPaused),room=cabins(wake,show,reduced,setAudioPaused)
 const join=joining(tour,wake)
 const scope=panorama(engine,room,wake,shade)
 const study=atlas(engine,wake,normal,show,i=>change(2,i),beginCargo,reduced,setAudioPaused)
 function resume(){resize();render(0);wake()}
 const openRack=cabinetViewer(engine,reduced,()=>$('compare').open?redrawPair():resume())
 const {draw:redrawPair,compareWing}=pairing(engine,room,show,resume,openRack)
 $('openRack').onclick=()=>openRack(room.item)
 let unit=-1
 const gl=engine.r.getContext()
 // Render a very small first frame to compile the materials on the user's
 // GPU. Leave the cover visible until the context is usable.
 for(let i=0;i<2;i++){
  await coolDown()
  await waitForContext(gl)
  engine.size(320,180);engine.render()
 }
 function resize(){
  idle.release()
  width=world.clientWidth;height=world.clientHeight
  lateral=height<=510&&width>height
  small=!lateral&&(width<=720||width/height<=.9)
  // Bound both fill rate and memory while retaining details on a phone.
  const cap=small?1250000:2600000
  const pixel=Math.min(small?1.84:1.53,Math.sqrt(cap/(width*height)),Math.max(1.31,devicePixelRatio||1))
  engine.size(Math.max(1,Math.round(width*pixel)),Math.max(1,Math.round(height*pixel)))
  if(mode===3)film.layout(width,height,small)
  scene.r=0;wake()
 }
 function closeInfo(){
  if(cargo.active)cargo.display(false)
  $('inspect').hidden=true;$('intro').hidden=mode!==0
  shell.classList.remove('detail')
  part=-1
 }
 function direct(){
  hand=true;elapsed=0
  if(!mode&&part<0)shell.classList.add('explore')
  wake()
 }
 function normal(){
  xdrag=ox=0;ydrag=oy=0;zoom=oz=1;hand=false
  elapsed=0
  shell.classList.remove('explore')
  wake()
 }
 function info(i){
  if(mode!==0)return
  if(cargo.active)cargo.display(false)
  normal()
  if(i<0){closeInfo();makePins();return}
  part=i%7
  const item=copy.items[part]
  shell.classList.add('detail')
  $('intro').hidden=true;$('inspect').hidden=false
  $('seq').textContent=String(part+1).padStart(2,'0')+'   /   07'
  $('itemName').textContent=item.name
  $('itemEn').textContent=item.en
  $('number').textContent=part<3?modules[part].length:item.stat
  $('unit').textContent=item.unit
  $('number').parentElement.classList.toggle('long',item.stat.length>7)
  $('bio').textContent=item.text
  $('compareArray').hidden=part!==6
  $('enter').hidden=part>2
  $('analyse').hidden=part>4
  $('dispatch').hidden=part!==2
  makePins()
 }
 // Open a view by its place in the station, as saved in a shared link.
 async function place({mode:to=0,room:cabin=0,item=-1,unit:study=-1,part:spot=-1,step=0,view=-1}){
  if(to===4)unit=study
  await change(to,cabin)
  if(to===0&&spot>=0)info(spot)
  if(to===1)tour.seek(step)
  if(to===2&&cabin<3&&item>=0)room.focus(item)
  else if(to===2&&cabin<3&&view>=0)room.goToView(view)
 }
 function where(){
  const at={mode}
  if(mode===0)at.part=cargo.active?2:part
  if(mode===1)at.step=Math.round(tour.value)
  if(mode===2){at.room=room.idx;at.item=room.selected;if(room.viewpoint>=0)at.view=room.viewpoint}
  if(mode===4)at.unit=study.unit
  return at
 }
 let known=''
 function share(){
  const at=where(),key=JSON.stringify(at)
  if(key!==known){known=key;report(at)}
 }
 async function inside(){
  let done=false
  const lit=cabinLights().then(()=>{done=true;if(world.isConnected)wake()})
  await Promise.race([lit,new Promise(ok=>setTimeout(ok,60))])
  if(done)return
  shell.classList.add('first')
  // Continue in live light on slow connections. Attach textures when ready.
  await Promise.race([lit,new Promise(ok=>setTimeout(ok,740))])
  shell.classList.remove('first')
 }
 let request=0
 async function change(i,cabin=0){
  if(!ready)return
  const ticket=++request
  if(i===2){await inside();if(ticket!==request||!world.isConnected)return}
  setAudioPaused(false)
  shade();normal();keys.clear();keyClock.clear()
  if(mode===1){tour.play(false);join.end()}
  if(mode===2){scope.stop();room.cruise(false);room.stopPad()}
  mode=i;shell.dataset.view=mode
  closeInfo()
  for(const s of arr('[data-section]'))s.hidden=Number(s.dataset.section)!==mode
  nav.forEach((b,k)=>b.setAttribute('aria-current',k===mode?'page':'false'))
  if(mode===2)room.choose(cabin)
  if(mode===4){study.choose(unit);unit=-1;study.mark(tags)}
  if(mode===3)film.display()
  if(mode===1)tour.seek()
  resize();guidance();makePins()
  render(0)
 }
 function reset(){
  setAudioPaused(false)
  if(cargo.active){normal();cargo.display(true,!reduced)}
  else if(mode===0)info(-1)
  else if(mode===1){normal();tour.seek()}
  else if(mode===2)room.choose(room.idx)
  else if(mode===4)normal()
  else film.set()
  wake()
 }
 function guidance(){
  const s=small?['拖动旋转  ·  双指缩放','建造示意','拖动环顾舱内','']:['拖动旋转  ·  滚轮缩放','拖动旋转  ·  滚轮缩放','拖动环顾  ·  方向键移动','']
  $('hint').textContent=mode===2?'拖动环顾  ·  滚轮进退':mode===4?s[0]:s[mode]
 }
 function makePins(){
  $('beacons').replaceChildren();markers=[]
  if(!tags||mode!==0&&mode!==2||part>=0)return
  const pins=mode===0?anchors.map((p,i)=>[p,pinNames[i]]):room.spots
  pins.forEach(([p,name,proof],i)=>{
   const b=document.createElement('button')
   b.className='pin'
   const a=document.createElement('span');a.textContent=name;b.append(a)
   b.setAttribute('aria-label',mode===0?copy.items[i].name:name)
   if(proof){
    b.dataset.proof=proof;b.setAttribute('aria-label',name+' · '+proof+' · 位置为示意')
   }
   b.dataset.pin=i;b.hidden=true
   b.onclick=()=>{if(mode===0)info(i);else{room.activate(i);wake()}}
   $('beacons').append(b)
   markers.push({b,p,i})
  })
 }
 function movePins(){
  const used=[]
  const cabin=mode===2
  // Snap the hit targets to screen pixels. The exterior drifts slowly while
  // the pointer is away, but the hotspots remain still during selection.
  const distance=p=>Math.hypot(...p.map((n,i)=>n-engine.last.eye[i]))
  if(cabin)markers.sort((a,b)=>distance(a.p)-distance(b.p))
  for(const {b,p,i} of markers){
   const pt=engine.project(p)
   const x=pt.x*width,y=pt.y*height
   const margin=cabin?(small?.174:.075):small?.065:.037
   const garage=cabin&&(room.viewpoint>=0||room.busy||used.length>=($('inside').classList.contains('full')?small?2:4:1)||distance(p)>6.2||distance(p)<.336||
    y<(lateral?117:small?204:198)||y>height-(small?261:lateral?122:182))
   const skip=(!hand&&!small&&!cabin&&pt.x<.338)||(small&&!cabin&&pt.y<.353)
   const hidden=skip||!pt.front||pt.z>1||pt.z< -1||pt.x<margin||pt.x>1-margin||
    pt.y<(cabin?.255:.11)||pt.y>(cabin?.72:small?.802:.863)||garage||
    used.some(([a,b])=>cabin?Math.abs(a-x)<135&&Math.abs(b-y)<67:Math.hypot(a-x,b-y)<(small?35:31))
   if(b.hidden!==hidden)b.hidden=hidden
   if(!hidden){
    used.push([x,y]);b.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)'
    // Keep a long name inside the picture; the dot stays on the device.
    const label=b.firstChild,half=label.offsetWidth/2+8
    label.style.marginLeft=Math.round(clamp(x,half,width-half)-x)+'px'
   }
  }
 }
 room.bind(crossed=>{if(mode===2){if(!crossed)shade();makePins();wake()}})
 $('prev').onclick=()=>info((part+6)%7)
 $('next').onclick=()=>info((part+1)%7)
 $('back').onclick=()=>info(-1)
 $('enter').onclick=()=>change(2,part)
 function beginCargo(){
  if(mode!==0)change(0)
  info(2);normal();shade()
  $('inspect').hidden=true
  cargo.display(true,!reduced)
  scene.r=0;wake()
 }
 $('see').onclick=()=>show([7,8,9,6,2,10,1][part])
 $('compareArray').onclick=compareWing
 $('diagram').onclick=()=>show(14)
 $('analyse').onclick=()=>{unit=part;change(4)}
 $('cargoPhoto').onclick=()=>show(12)
 $('returnMT').onclick=()=>info(2)
 $('dispatch').onclick=$('spotDemo').onclick=beginCargo
 $('reset').onclick=reset
 $('board').onclick=()=>change(2)
 $('join').onclick=async()=>{await change(1);join.begin();scene.r=0}
 // Inside, one button and one light. Everything else waits behind "自己逛".
 const roomy=v=>{$('inside').classList.toggle('full',v);room.stopPad();wake()}
 $('drift').onclick=()=>room.toggle()
 $('moreCabin').onclick=()=>{room.cruise(false);roomy(true)}
 $('lessCabin').onclick=()=>roomy(false)
 $('light').onclick=()=>{
  light=(light+1)%3
  icon($('light'),['sun','dusk','moon'][light],'切换日照')
  toast(['日照','晨昏线','地影'][light]);wake()
 }
 $('tags').onclick=()=>{
  tags=!tags;$('tags').setAttribute('aria-pressed',tags)
  study.mark(tags);makePins();toast(tags?'已显示标注':'标注已隐藏');wake()
 }
 function scale(d){
  if(mode===2){room.step(-d*.231);wake();return}
  if(mode===4){direct();zoom=clamp(zoom*Math.exp(d),.441,1.875);return}
  if(mode===3){film.change(1,Math.round(d*-64));wake();return}
  direct();zoom=clamp(zoom*Math.exp(d),cargo.active?.583:part>=0?.46:.216,2.55)
 }
 function drag(dx,dy){
  if(mode===3){film.change(0,dx*.17);film.change(2,dy*.32)}
  if(mode===2)room.look(-dx*.00565,dy*.00565)
  if(mode===1&&join.swing(1)){
   // Follow the hand: how far the pointer went along the way the module swings on screen.
   const [now,then,share]=join.swing(15),a=engine.project(now),b=engine.project(then)
   const ux=(b.x-a.x)*width,uy=(b.y-a.y)*height,long=ux*ux+uy*uy
   if(long>.01)join.turn(clamp((dx*ux+dy*uy)/long*share,-.12,.12))
  }else if(mode===1&&join.busy)return
  else if(mode<=1||mode===4){
   direct()
   xdrag-=dx*5.68/Math.max(width,520);ydrag=clamp(ydrag+dy*3.55/height,-2.86,1.15)
  }
  wake()
 }
 function pick(x,y){
  if(mode===2){
   const entries=markers.filter(m=>!m.b.hidden).map(m=>[m.i,engine.project(m.p)])
   const target=entries.find(([,p])=>Math.hypot(p.x*width-x,p.y*height-y)<52)
   if(target)room.activate(target[0])
   else if(room.busy)room.clearFocus()
   return
  }
  if(mode!==0||cargo.active)return
  ray.setFromCamera(new Vector2(2*x/width-1,1-2*y/height),engine.cam)
  const {core,labs,primary,forward,aft,parkedArm}=engine.station
  const units=[core,labs[0].body,labs[1].body,forward,aft,parkedArm,primary,labs[0].sails,labs[1].sails]
  // A nested detail (arm or platform) follows its module. A later
  // entry can give it its own card. Skip hidden construction poses.
  const targets=new Map()
  units.forEach((g,i)=>g.traverseVisible(o=>{if(o.isMesh)targets.set(o,Math.min(i,6))}))
  const hit=ray.intersectObjects([...targets.keys()],false)[0]
  if(hit)info(targets.get(hit.object))
  else if(part>=0)info(-1)
 }
 function distance(){
  const [a,b]=Array.from(fingers.values())
  return Math.hypot(a.x-b.x,a.y-b.y)
 }
 world.addEventListener('pointerdown',ev=>{
  if(ev.button>0||hasDialog())return
  world.setPointerCapture(ev.pointerId)
  fingers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY})
  hold=fingers.size===1?{x:ev.clientX,y:ev.clientY}:null
  if(fingers.size===2)touchDist=distance()
  wake()
 })
 world.addEventListener('pointermove',ev=>{
  const last=fingers.get(ev.pointerId)
  if(!last)return
  const dx=ev.clientX-last.x,dy=ev.clientY-last.y
  last.x=ev.clientX;last.y=ev.clientY
  if(fingers.size>=2){
   const r=distance()
   if(r>9&&touchDist>9)scale(Math.log(touchDist/r))
   touchDist=r;return
  }
  if(hold&&Math.hypot(ev.clientX-hold.x,ev.clientY-hold.y)<4)return
  hold=null;if(dx||dy)drag(dx,dy)
 })
 function release(ev){
  if(ev.type==='pointerup'&&hold&&fingers.size===1)pick(...stagePoint(ev))
  fingers.delete(ev.pointerId);hold=null;wake()
 }
 world.addEventListener('pointerup',release);world.addEventListener('pointercancel',release)
 world.addEventListener('lostpointercapture',release)
 world.addEventListener('wheel',ev=>{
  ev.preventDefault()
  if(!ev.deltaY)return
  const d=clamp(ev.deltaY*(ev.deltaMode===1?.04:ev.ctrlKey?.012:.0017),-.29,.29)
  scale(mode===2?-d:d)
 },{passive:false})
 world.addEventListener('dblclick',ev=>{if(mode===2){room.clearFocus(true);wake()}})
 function keypress(e){
  // The page around the stage has its own fields and shortcuts.
  const panels=[...globalThis.document.querySelectorAll('dialog[open],[aria-modal=true]')]
  if(panels.some(p=>p.checkVisibility({visibilityProperty:true})))return
  const from=e.composedPath()[0],own=e.composedPath().includes(shell)
  if(e.key==='Escape'){
   const open=arr('dialog[open]').at(-1)
   const back=open||(cargo.active||mode===2&&room.busy||mode===0&&part>=0)
   if(!back)return
   e.preventDefault()
   if(open)open.close()
   else if(cargo.active)info(2)
   else if(mode===2)room.clearFocus(true)
   else info(-1)
   wake();return
  }
  if(hasDialog()||e.defaultPrevented)return
  if(!own&&from!==globalThis.document.body)return
  const c=e.code
  if(e.metaKey||e.ctrlKey||e.altKey||from.tagName==='INPUT'&&!(mode===2&&c.startsWith('Key')))return
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD'].includes(c)||mode===2&&['KeyQ','KeyE'].includes(c)){
   if(mode===2&&!keys.has(c)){
    // Integrate the leading edge even when a short tap lands entirely
    // between WebGL frames (notably the first frame of a new room).
    keyClock.set(c,e.timeStamp)
    cabinKey(c,.032)
   }
   keys.add(c);e.preventDefault();wake()
  }else if(c==='KeyR')reset()
  else if(c==='Equal'||c==='NumpadAdd')scale(-.15)
  else if(c==='Minus'||c==='NumpadSubtract')scale(.15)
  else if(c==='Space'&&!e.repeat&&!['A','BUTTON'].includes(from.tagName)){
   e.preventDefault()
   if(cargo.active)cargo.toggle()
   else if(mode===1&&!join.active)tour.toggle()
   else if(mode===2)room.toggle()
   else if(mode===3)film.capture()
   else if(mode===4)study.toggle()
   else if(mode===0)$('join').click()
  }else if(c.startsWith('Digit')&&Number(c.at(-1))<=5&&Number(c.at(-1))>0)change(order[Number(c.at(-1))-1])
 }
 window.addEventListener('keydown',keypress,{capture:true})
 function cabinKey(c,dt){
  const right=Number(c==='ArrowRight'||c==='KeyD')-Number(c==='ArrowLeft'||c==='KeyA')
  const forward=Number(c==='ArrowUp'||c==='KeyW')-Number(c==='ArrowDown'||c==='KeyS')
  const lift=Number(c==='KeyE')-Number(c==='KeyQ')
  if(dt>0)room.move(right*.945*dt,forward*1.781*dt,lift*.884*dt)
 }
 function elapsedKey(c,now){
  const previous=keyClock.get(c)??now
  keyClock.set(c,Math.max(previous,now))
  return clamp((now-previous)*.001,0,.185)
 }
 window.addEventListener('keyup',e=>{
  if(!keys.has(e.code))return
  if(mode===2&&!hasDialog()&&!document.hidden)cabinKey(e.code,elapsedKey(e.code,e.timeStamp))
  keys.delete(e.code);keyClock.delete(e.code);wake()
 })
 window.addEventListener('blur',()=>{keys.clear();keyClock.clear();hold=null;fingers.clear()})
 // The arrow key that starts the swing also finishes it, though the path bends on screen.
 function swingBy(dx,dy,dt){
  const way=join.swing(13,true),from=engine.project(way[0]),to=engine.project(way[1])
  join.turn(dt*.5*Math.sign(dx*(to.x-from.x)*width-dy*(to.y-from.y)*height));wake()
 }
 function keyFrame(dt){
  if(!keys.size)return
  const is=(a,b)=>Number(keys.has(a)||keys.has(b))
  const dx=is('ArrowRight','KeyD')-is('ArrowLeft','KeyA'),dy=is('ArrowUp','KeyW')-is('ArrowDown','KeyS')
  if(mode===2){
   const now=performance.now()
   for(const key of keys)cabinKey(key,elapsedKey(key,now))
   wake()
  }else if(mode===3){
   if(dx)film.change(0,dx*dt*17)
   if(dy)film.change(1,dy*Math.ceil(dt*28))
   wake()
  }else if(mode===1&&join.swing(1))swingBy(dx,dy,dt)
  else drag(-dx*dt*201,dy*dt*201)
 }
 function pose(dt){
  const frame=mode===1&&join.active?join.frame(width,height,small,lateral):null
  const ratio=width/height,phase=mode===1?(frame?join.view(tour.view):tour.view()):null
  const t=scene.r===0||reduced?1:1-Math.exp(-dt*(hand?13:6.28))
  ox=mix(ox,xdrag,hand?t:1);oy=mix(oy,ydrag,hand?t:1);oz=mix(oz,zoom,hand?t:1)
  if(mode===4)return study.view(width,height,small,lateral,ox,oy,oz)
  const fov=frame?.fov??(small?46:34.5)
  const item=cargo.active?[cargo.cut?[-11.37,-.51,0]:[-11.98,-.58,0],cargo.cut?3.404:-.591,cargo.cut?-.132:-.929,cargo.cut?12.95:11.76]:part>=0?focus[part]:null
  const nameplate=!hand||item
  let shift=small?0:item?.246:phase?.239:nameplate?.342:0
  let rise=small?(phase?-.012:hand&&!item?-.011:-.154):phase?.124:.032
  if(small&&item)rise=-.21
  if(lateral&&phase)shift=.32
  if(lateral&&item)shift=.379
  if(cargo.active){rise=small?-.066:lateral?.19:.128;shift=small?0:.372}
  let yaw=item?item[1]:phase?phase.yaw:.563
  let pitch=item?item[2]:phase?phase.pitch:.407
  if(!hand&&!reduced&&!item&&!phase){yaw+=.134*sin(elapsed*.14);pitch+=.039*sin(elapsed*.12)}
  if(small&&!phase&&!item){yaw=.453+(hand?0:.1*sin(elapsed*.14));pitch=.425}
  const target=frame?frame.offset:item?item[0]:phase?phase.offset:[0,0,1.21]
  let r=small?Math.max(70,83/ratio):Math.max(75.7,(nameplate?179.5:143)/ratio)
  if(width<1135&&!small)r*=1.024
  if(item){r=small?item[3]*1.045/ratio:item[3]*Math.max(1,1.65/ratio)}
  if(cargo.active&&small)r=(height<660?10.67:8.55)/Math.min(.65,ratio)
  if(frame){
   r=frame.radius;shift=frame.shift;rise=frame.rise;yaw=frame.yaw;pitch=frame.pitch
  }else if(phase){
   // Keep room for the captions above and the timeline below. On a
   // landscape phone, the limiting dimension is height, not width.
   const top=small?(height<=725?208:254):lateral?45:height<721?68:92
   const bottom=small?205:lateral?112:height<721?188:239
   const available=Math.max(.272,1-(top+bottom)/height)
   const minRange=1.015*(small?65:91)/available
   rise=(bottom-top)/height+.023
   r=Math.max(r*(small?.97:1),minRange)*phase.range
  }
  const roll=frame?frame.roll:item?-.021:phase?-.086:-.168
  // Use shortest yaw while switching between two focused modules.
  const step=Math.atan2(Math.sin(yaw+ox-scene.yaw),Math.cos(yaw+ox-scene.yaw))
  scene.yaw+=t*step
  // Cross the pole on the way back to the dates, without spinning the T.
  scene.pitch=mix(scene.pitch,frame?Math.PI-clamp(pitch+oy,-1.51,1.53):clamp(pitch+oy,-1.51,1.53),t)
  // The assembly camera tips down as the lab swings across. Keep the
  // Earth limb below the phone caption while the station turns.
  const skyLift=small&&phase?phase.pitch-mix(.40,.46,clamp((height-560)/260)):0
  scene.lift=mix(scene.lift,frame?.lift??skyLift,t);scene.az=mix(scene.az,frame?.az??0,t)
  scene.roll=mix(scene.roll,roll,t);scene.r=mix(scene.r,r*oz,t);scene.rise=mix(scene.rise,rise,t);scene.shift=mix(scene.shift,shift,t)
  for(let i=0;i<3;i++)scene.t[i]=mix(scene.t[i],target[i],t)
  const eye=cameraFrom(scene.yaw,scene.pitch,scene.r,scene.t)
  const lit=lamp(light)
  if(cargo.active){
   lit.payload=cargo.value;lit.section=cargo.cut
   if(cargo.cut)lit.coreWings=0
   if(!light){lit.sun=cargo.cut?[.19,-.43,-.98]:[.32,-.69,.87];lit.fill=1.25;lit.power=3.42}
  }
  return {...phase,...lit,eye,to:scene.t,shift:scene.shift,rise:scene.rise,
   roll:scene.pitch>Math.PI/2?scene.roll+Math.PI:scene.roll,lift:scene.lift,az:scene.az,fov,orbit:lit.orbit+(reduced?0:elapsed*.000149)}
 }
 // A ring on the module to hold, with an arrow along the way it swings.
 let lastGrip=''
 function grip(){
  const way=join.swing(13),el=$('joinGrip')
  if(!way){if(!el.hidden)el.hidden=true;return}
  if(el.hidden)el.hidden=false
  const a=engine.project(way[0]),b=engine.project(way[1])
  const transform=`translate(${a.x*width}px,${a.y*height}px) rotate(${Math.atan2((b.y-a.y)*height,(b.x-a.x)*width)}rad) scale(var(--handle))`
  if(lastGrip!==transform){el.style.transform=transform;lastGrip=transform}
 }
 function render(dt){
  keyFrame(dt)
  if(cargo.active)cargo.update(dt)
  if(mode===1){tour.update(dt);join.update(dt)}
  if(mode===2)room.update(dt)
  if(mode===4)study.update(dt)
  if(mode!==0||hand||part>=0||!$('beacons').querySelector('.pin:is(:hover,:focus-visible)'))elapsed+=dt
  const opts=mode===3?film.view():mode===2?room.camera(small):pose(dt)
  idle.reset()
  if(mode!==2||!scope.render(opts))engine.render(opts)
  if(mode===1&&join.active)grip()
  if(mode===3)film.evaluate()
  else if(mode===4)study.layout(width,height,small,lateral)
  else movePins()
  dirty=false
  share()
 }
 function loop(now){
  if(!document.hidden&&!hasDialog()&&!gl.isContextLost()){
   const dt=Math.min(.06,Math.max(0,(now-frameTime)/1000))
   const still=!dirty&&!fingers.size&&!keys.size&&now>activeUntil
   const sleep=still&&!cargo.playing&&(mode===3||mode===0&&(part>=0||hand||reduced||elapsed>33)||mode===1&&!tour.playing&&!tour.moving&&!join.moving||mode===2&&!room.moving||mode===4&&!study.moving)
   if(sleep){if(!scope.active)idle.sample(small||lateral?4:8)}
   else if(!still||mode>0||dt>.032||dirty){frameTime=now;render(dt)}
  }else{frameTime=now;dirty=true}
  requestAnimationFrame(loop)
 }
 let recoveryTimer
 world.addEventListener('webglcontextlost',ev=>{
  ev.preventDefault();shell.classList.add('first')
  keys.clear();keyClock.clear();fingers.clear();hold=null
  clearTimeout(recoveryTimer)
  recoveryTimer=setTimeout(()=>{if(gl.isContextLost())graphicsUnavailable()},7000)
 })
 world.addEventListener('webglcontextrestored',()=>{
  clearTimeout(recoveryTimer)
  $('fail').hidden=true;$('loader').hidden=false
  resize();render(0);shell.classList.remove('first');wake()
 })
 document.addEventListener('visibilitychange',wake)
 // The dynamic viewport can settle after the resize event, e.g. while
 // rotating a phone or scrolling its browser chrome. Track the actual box.
 function fitViewport(){
  const w=world.clientWidth,h=world.clientHeight
  if(w>0&&h>0&&(w!==width||h!==height)&&!hasDialog()){resize();guidance()}
 }
 new ResizeObserver(fitViewport).observe($('space'))
 for(const id of ['flight','focal','tilt'])$(id).addEventListener('input',wake)
 for(const t of ['input','click','focusin'])shell.addEventListener(t,wake)
 resize();guidance();makePins();film.set();render(0)
 gl.finish();await coolDown()
 await waitForContext(gl)
 ready=true;shell.classList.remove('first')
 await place(start)
 // The share card draws the same frame once more and reads it at once.
 camera(()=>{
  if(!world.isConnected||gl.isContextLost())return null
  render(0)
  return world.toDataURL('image/jpeg',.9)
 })
 frameTime=performance.now();wake();requestAnimationFrame(loop)
 engine.closeups().then(()=>{if(world.isConnected)wake()})
 // Warm the cabins while the visitor looks around outside.
 if(!navigator.connection?.saveData)setTimeout(cabinLights,5000)
}
}
