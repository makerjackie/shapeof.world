import {cite} from './source-links.js'
import {cos,sin,map,mix,clamp} from './kit.js'
import {guide} from './rack-guide.js'
import {equipment,roomLength,photoRole} from './equipment.js'
import {album} from './gallery.js'
import {evidence} from './record.js'
import {mediaPath,window,document} from './host.js'
import {$,arr,icon,updateSlider} from './ui.js'
import {hub,doors,heading,exits,transitBounds,transfer,rebase,axisIn,face,distanceIn,enterPassage,hubAngles,pointInStation} from './transit.js'
import words from './copy.json'
import views from './panorama.json'
import {bounds,visit,classroom} from './cabin-poses.js'
export function cabins(wake,show,reduced,setAudioPaused){
 let trip=null,onLeave,onTab,point=-1
 let idx=0,auto=false,selected=-1,yaw=0,pitch=0
 let aimYaw=0,aimPitch=0,changeHook,x=0,y=0,z=0,tx=0,ty=0,tz=0,blend=0
 let jx=0,jy=0,lift=0,owner=null
 const bar=$('walk'),index=$('gear'),stick=$('joystick'),focusCard=$('focus')
 const len=()=>idx===hub?3.96:roomLength[idx]-.957
 const start=()=>idx===hub?0:roomLength[idx]*.5-.339
 const progress=()=>clamp((start()-tz)/len())
 const current=()=>equipment[idx]?.[selected]
 const showList=v=>{
  index.hidden=!v;$('listGear').setAttribute('aria-expanded',v)
  if(v){toggleInfo(false);cruise(false);clearFocus();index.scrollTop=0}
 }
 function cruise(v,manualPause=false){
  setAudioPaused(manualPause)
  if(!v)trip=null
  if(v)leaveView()
  if(v&&idx===hub){flyTo(1);return}
  if(v===auto&&$('ride').title)return
  auto=v;icon($('ride'),auto?'pause':'play',auto?'暂停漫游':'自动漫游')
  $('steer').firstElementChild.textContent=auto?'自动漫游':'自由漫游'
  icon($('drift'),auto?'pause':'play');$('drift').lastChild.textContent=auto?'停一停':'往前飘'
 }
 function toggleInfo(v){
  $('roomText').hidden=!v;$('roomInfo').setAttribute('aria-expanded',v)
  $('classViews').setAttribute('aria-expanded',v)
  if(v)$('roomText').scrollTop=0
  if(v){showList(false);cruise(false);clearFocus()}
 }
 function moveTo(px,py,pz,free=false,fixed=false){
  if(!fixed){leaveView();onLeave?.()}
  ;[tx,ty,tz]=free||idx===hub?transitBounds(idx,px,py,pz,bounds):bounds(idx,px,py,pz)
  if(idx===hub)return
  const v=progress()
  updateSlider(bar,v)
  $('walkpct').textContent=Math.round(v*100)+'%'
 }
 function seek(n){moveTo(tx,ty,start()-clamp(n)*len())}
 function aim(angle){
  const d=angle-yaw
  aimYaw=yaw+Math.atan2(sin(d),cos(d))
 }
 function clearFocus(home=false){
  if(selected!==-1){
   selected=-1;focusCard.hidden=true
   $('inside').classList.remove('studying')
  }
  if(home){
   aim(idx===hub?hubAngles[1]:0);aimPitch=0;moveTo(0,.161,tz,true)
   toggleInfo(false);showList(false)
  }
 }
 function choose(i,keep=false){
  idx=i===hub?hub:(i+3)%3;stopPad();trip=null
  cruise(keep&&idx!==hub)
  clearFocus(true);aimYaw=aimPitch=0;blend=0
  // The two labs have their most recognizable fittings beside the node.
  // A manual visit starts facing those assemblies. Guided runs begin at
  // the same end of the slider in all three cabins.
  const view=keep||idx===hub?null:views[idx]
  if(view)moveTo(...view.eye)
  else moveTo(0,idx===0?.223:.065,start())
  x=tx;y=ty;z=tz;yaw=aimYaw=view?.yaw??0;pitch=aimPitch=view?.pitch??0
  if(idx===hub){yaw=aimYaw=hubAngles[1];x=tx=y=ty=z=tz=0}
  repaint(false)
 }
 function leaveView(){
  if(point<0)return
  point=-1
  $('viewNav').hidden=true;$('hallNav').hidden=idx===hub
  for(const b of $('classStops').children)b.removeAttribute('aria-current')
 }
 function goToView(n){
  const pose=classroom[idx]?.views[n]
  if(!pose)return
  onLeave?.()
  stand(pose,false)
  point=n
  $('viewNav').hidden=false;$('hallNav').hidden=true
  $('currentView').querySelector('b').textContent=pose.title
  $('currentView').querySelector('small').textContent=classroom[idx].source+' · '+pose.time
  $('classStops').children[n].setAttribute('aria-current','true')
  wake()
  changeHook?.(false)
 }
 function nextView(step){
  if(point<0)return
  let n=point+step
  if(n<0||n>=classroom[idx].views.length){
   choose((idx+step+classroom.length)%classroom.length)
   n=step>0?0:classroom[idx].views.length-1
  }
  goToView(n)
 }
 function stops(){
  const lesson=classroom[idx],group=$('classStops')
  $('classroom').hidden=$('classViews').hidden=!lesson
  group.replaceChildren()
  if(!lesson)return
  $('classroom').querySelector('strong').textContent=lesson.source
  cite($('classSource'),evidence[lesson.ref][1])
  for(const [i,view] of lesson.views.entries()){
   const button=document.createElement('button')
   const title=document.createElement('span'),time=document.createElement('time')
   title.textContent=view.title;time.textContent=view.time
   button.append(title,time);button.dataset.viewpoint=String(i)
   button.onclick=()=>goToView(i)
   group.append(button)
  }
 }
 function repaint(crossed){
  const at=idx===hub
  const info=at?{name:'天和 · 节点舱',text:'从天和向前看，右转到问天，左转到梦天。前向口接神舟十七号，径向口在拍照时空着。上方的出舱口可作备用。只开放三条舱间通道，门盖、管线、舱内朝向和距离均为示意。'}:words.cabins[idx]
  const where=at?'查看节点舱连接说明':'沿通道回节点舱'
  $('navMap').setAttribute('aria-label',where)
  $('navMap').title='位置和朝向示意 · '+where
  $('nodeNav').hidden=!at;$('hallNav').hidden=at
  $('inside').classList.toggle('inNode',at)
  $('listGear').hidden=at;$('roomPhoto').hidden=at
  $('nodePaper').hidden=!at
  cite($('nodePaper'),evidence.junction[1])
  const mark=$('cabinMark')
  mark.innerHTML=at?'<i></i>节点舱内景与距离为示意<span>看依据</span>':'<i></i>设备位置与外形为示意<span>看对照</span>'
  mark.title=at?'查看节点舱连接关系与复原范围':'对照舱内实拍与模型'
  $('roomText').querySelector('b').textContent=$('calmName').textContent=info.name
  $('roomText').querySelector('p').textContent=info.text
  stops()
  arr('[data-room]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.room)===idx))
  index.replaceChildren()
  if(!at)equipment[idx].forEach((s,i)=>{
   const button=document.createElement('button')
   button.dataset.item=s.type
   button.innerHTML='<small>'+String(i+1).padStart(2,'0')+'</small><span>'+s.name+'</span><em>'+s.proof+'</em>'
   button.onclick=()=>focus(i)
   index.append(button)
  })
  changeHook?.(crossed);wake()
 }
 // No teleport or reset at a port. Transform both the camera and its
 // destination into the adjoining frame, preserving world-space velocity.
 function cross(next){
  const rot=heading[idx]-heading[next]
  ;[x,y,z]=rebase(idx,next,[x,y,z])
  ;[tx,ty,tz]=rebase(idx,next,[tx,ty,tz])
  yaw+=rot;aimYaw+=rot;idx=next
  if(!index.hidden)showList(false)
  if(!$('roomText').hidden)toggleInfo(false)
  clearFocus()
  moveTo(tx,ty,tz,true)
  repaint(true)
 }
 function flyTo(target){
  if(idx!==hub)return
  if(target>2){toggleInfo(true);return}
  cruise(false);stopPad();toggleInfo(false)
  aim(hubAngles[target]);aimPitch=0
  trip={target,at:[x,y,z],time:0}
  wake()
 }
 function toHub(){
  if(idx===hub)return
  cruise(false);stopPad();clearFocus();toggleInfo(false);showList(false)
  aim(idx===0?0:Math.PI);aimPitch=0
  trip={target:hub,from:idx,d:distanceIn(idx,z)+doors[idx],at:[x,y,z],time:0}
  wake()
 }
 function fly(dt){
  const a=trip
  a.time+=dt
  if(a.target===hub){
   const fall=1-map(a.time,0,.426)
   const d=Math.max(0,a.d-Math.max(0,a.time-.352)*1.77)
   const eye=[a.at[0]*fall,a.at[1]*fall,axisIn(a.from,d-doors[a.from])]
   moveTo(...rebase(a.from,idx,eye),true)
   if(d<=0&&idx===hub)trip=null
  }else{
   const eye=enterPassage(a.target,a.at,a.time)
   moveTo(...rebase(hub,idx,eye),true)
   if(idx===a.target&&a.time>2.27)trip=null
  }
 }
 function focus(i){
  if(idx===hub){flyTo(i);return}
  const items=equipment[idx]
  selected=(i+items.length)%items.length
  const s=current(),{clientWidth:w,clientHeight:h}=$('space'),pose=visit(s,h>w)
  cruise(false);stopPad();toggleInfo(false);showList(false)
  $('inside').classList.add('studying')
  $('gearName').textContent=s.name
  $('gearFact').textContent=s.fact;$('gearLimit').textContent=s.limit
  $('gearIndex').textContent=words.cabins[idx].name.slice(0,2)+'   /   '+String(selected+1).padStart(2,'0')+' — '+String(items.length).padStart(2,'0')
  $('proof').textContent=s.proof+' · 对照'
  const [name,url]=evidence[s.ref],photo=$('spotPhoto')
  cite($('document'),url);$('document').title=name
  $('also').hidden=s.also===undefined
  $('openRack').hidden=!guide[s.type]
  const [file,title,,kind]=album[s.album]
  photo.querySelector('img').src=mediaPath(file+'.webp')
  photo.querySelector('span').textContent=photoRole(s,kind)
  photo.title='放大查看 · '+title
  photo.setAttribute('aria-label',photo.title)
  focusCard.hidden=false;focusCard.scrollTop=0
  $('spotDemo').hidden=s.type!=='freight'
  moveTo(...pose.eye);aim(pose.yaw);aimPitch=pose.pitch
  wake()
 }
 function manual(){
  leaveView()
  if(auto||trip)cruise(false)
  if(selected>=0)clearFocus()
  if(!index.hidden)showList(false)
  if(!$('roomText').hidden)toggleInfo(false)
 }
 function move(right,forward,up){
  manual()
  moveTo(tx+cos(yaw)*right+sin(yaw)*forward,ty+up,tz+sin(yaw)*right-cos(yaw)*forward,true)
 }
 function stand(view,preserve){
  const same=preserve&&[x,y,z].every((n,i)=>Math.abs(view.eye[i]-n)<1e-5)&&!auto&&!trip
  manual();stopPad()
  moveTo(...view.eye,true,true)
  x=tx;y=ty;z=tz
  // Switch back and forth at this point without losing the looked-at detail.
  if(!same){yaw=view.yaw;pitch=view.pitch}
  aimYaw=yaw;aimPitch=pitch
  blend=0
 }
 function step(n){move(0,n*len(),0)}
 function look(dx,dy){manual();aimYaw+=dx;aimPitch=clamp(aimPitch+dy,-1.414,1.414)}
 function guided(dt){
  moveTo(.039*sin(progress()*6.28),idx===0?.229:.087,tz-dt*(idx?.626:.709))
  const p=progress()
  if(p>=.999&&Math.abs(z-tz)<.129){
   if(idx<2)choose(idx+1,true);else cruise(false)
   return
  }
  const glance=(a,b,c,d)=>map(p,a,b)*(1-map(p,c,d))
  if(idx===0){
   const bed=glance(.747,.827,.867,.968),run=glance(.529,.627,.681,.775)
   const desk=glance(.016,.067,.101,.173),ops=glance(.115,.166,.216,.314)
   aim(.963*bed-.913*ops+.934*desk);aimPitch=.128*bed-.619*run-.28*desk
  }else if(idx===1){
   const bike=glance(.237,.398,.457,.533)
   aim(.859*glance(.022,.107,.132,.253)-1.027*bike+1.08*glance(.71,.824,.876,.964))
   aimPitch=-.58*bike
  }else{
   aim(-1.083*glance(.008,.089,.139,.241)+.862*glance(.329,.378,.433,.532)-.798*glance(.739,.838,.876,.978))
   aimPitch=1.031*glance(.161,.234,.282,.383)-.21*glance(.381,.437,.496,.581)
  }
 }
 function update(dt){
  const h=Math.max(1,Math.hypot(jx,jy))
  if(jx||jy||lift)move(jx/h*dt*.913,jy/h*dt*1.674,lift*dt*.821)
  if(trip)fly(dt)
  else if(auto)guided(dt)
  const a=reduced&&selected>=0?1:1-Math.exp(-dt*(selected<0?12:6.4))
  ;[x,y,z]=transitBounds(idx,mix(x,tx,a),mix(y,ty,a),mix(z,tz,a),bounds)
  const next=transfer(idx,[x,y,z])
  if(next!==idx)cross(next)
  yaw=mix(yaw,aimYaw,a);pitch=mix(pitch,aimPitch,a)
  blend=mix(blend,selected<0?0:1,a)
  const [X,,Z]=pointInStation(idx,[x,y,z])
  // The cue is a topological locator. Along either laboratory the
  // connecting passage is expanded to be legible at phone sizes.
  const u=Math.sign(X)*(Math.min(2.235,Math.abs(X))*7.16+Math.max(0,Math.abs(X)-2.235)*4.63)
  const v=Math.min(Z,1.61)*7.45+Math.max(0,Z-1.61)*2.88
  $('mapEye').setAttribute('transform','translate('+(86+u).toFixed(1)+' '+(25+v).toFixed(1)+') rotate('+((yaw+heading[idx])*180/Math.PI).toFixed(1)+')')
 }
 function camera(small){
  const eye=[x,y,z],to=[x+sin(yaw)*cos(pitch),y+sin(pitch),z-cos(yaw)*cos(pitch)]
  return {eye,to,fov:idx===hub?(small?103:85):small?mix(94,103,blend):mix(72,67,blend),inside:idx,linked:true,deckStudy:current()?.type==='technology',
   shift:small?0:-clamp(386/$('space').clientWidth,.21,.391)*blend,
   rise:small?.28*blend:0,roll:auto?.041*sin(progress()*7.01):0}
 }
 function pad(e){
  if(e.pointerId!==owner)return
  const r=stick.getBoundingClientRect(),s=r.width*.345
  const dx=(e.clientX-r.x-r.width*.5)/s,dy=(r.y+r.height*.5-e.clientY)/s
  const length=Math.max(1,Math.hypot(dx,dy))
  jx=dx/length;jy=dy/length
  stick.lastElementChild.style.transform='translate('+jx*s+'px,'+(-jy*s)+'px)'
  wake()
 }
 function resetStick(){
  jx=jy=0;owner=null;stick.lastElementChild.style.transform=''
 }
 function stopPad(){resetStick();lift=0}
 stick.onpointerdown=e=>{
  if(owner!==null)return
  owner=e.pointerId;stick.setPointerCapture(owner);manual();pad(e)
 }
 stick.onpointermove=pad
 stick.onpointerup=stick.onlostpointercapture=stick.onpointercancel=e=>{if(owner===e.pointerId)resetStick()}
 for(let i of [1,-1]){
  const el=$(i===1?'raise':'lower')
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);manual();lift=i;move(0,0,i*.067);wake()}
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=()=>{if(lift===i)lift=0}
  el.onclick=e=>{if(!e.detail){move(0,0,i*.132);wake()}}
 }
 window.addEventListener('blur',stopPad)
 document.addEventListener('visibilitychange',stopPad)
 $('roomInfo').onclick=$('classViews').onclick=$('currentView').onclick=()=>toggleInfo($('roomText').hidden)
 $('prevView').onclick=()=>nextView(-1)
 $('nextView').onclick=()=>nextView(1)
 $('leaveView').onclick=()=>{manual();wake()}
 $('closeBrief').onclick=()=>toggleInfo(false)
 $('roomPhoto').onclick=()=>show(20+idx)
 $('spotPhoto').onclick=()=>show(current().album)
 $('also').onclick=()=>show(current().also)
 $('gearNext').onclick=()=>focus((selected+1)%equipment[idx].length)
 $('gearPrev').onclick=()=>focus(selected-1)
 $('listGear').onclick=()=>showList(index.hidden)
 $('leaveFocus').onclick=()=>{clearFocus(true);wake()}
 bar.oninput=()=>{const n=Number(bar.value);manual();clearFocus(true);seek(n)}
 $('ride').onclick=()=>{
  if(idx===hub){if(trip)trip=null;else flyTo(1);wake();return}
  if(auto){cruise(false,true);return}
  manual();clearFocus(true)
  if(progress()>.99||cos(yaw)<0)choose(idx,true)
  cruise(true)
 }
 $('navMap').onclick=()=>{if(idx===hub)toggleInfo($('roomText').hidden);else toHub()}
 $('swap').onclick=()=>choose((idx+1)%3)
 arr('[data-fly]').forEach(el=>el.onclick=()=>flyTo(+el.dataset.fly))
 arr('[data-room]').forEach(el=>el.onclick=()=>(onTab||choose)(Number(el.dataset.room)))
 choose(0)
 return {choose,update,focus,goToView,get viewpoint(){return point},clearFocus,step,move,look,camera,cruise,stopPad,toggle:()=>$('ride').click(),
  stand,onLeave(f){onLeave=f},onTab(f){onTab=f},bind(f){changeHook=f},get auto(){return auto},get moving(){return !!(auto||trip||jx||jy||lift)},
  get idx(){return idx},
  get spots(){return idx===hub?exits:[...equipment[idx].map(s=>[s.pin,s.label,s.proof]),[[0,.044,face(idx)],'穿过节点舱']]},
  activate(i){if(idx!==hub&&i===equipment[idx].length)toHub();else focus(i)},
  get selected(){return selected},get item(){return current()},get busy(){return trip||selected>=0||!index.hidden||!$('roomText').hidden}}
}
