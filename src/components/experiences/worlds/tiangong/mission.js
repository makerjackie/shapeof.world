import {pi,sin,cos,face} from './kit.js'
import {setTimeout,translate,stageRect} from './host.js'
import {$,updateSlider} from './ui.js'
import {original} from './record.js'
import {baked} from './irradiance.js'
import {offset} from './still.js'
// A mission-inspired viewfinder. The ellipse sets sequencing and is not a
// flight dynamics solution. A virtual 36 mm sensor determines horizontal FOV.
export function photoMission(engine){
 const sliders=[$('flight'),$('focal'),$('tilt')]
 const finder=$('finder')
 let box,last,opts,state=0,settings=null
 const states=[
  ['寻找机位','沿绕飞轨迹向前，找到从上方俯拍天宫的位置。'],
  ['微调构图','橙线这边的翼尖快出框了。缩短焦距，或微调滚转角。'],
  ['拉近一些','天宫太小了，增加焦距再拍一张。'],
  ['取景达标','地球在身后，两翼完整入镜。现在可以拍了。']
 ]
 function display(){
  sliders.forEach((el,i)=>{
   updateSlider(el);const n=Number(el.value)
   const txt=i===0?Math.round(n)+'%':i===1?n+' mm':n+'°'
   el.parentNode.querySelector('output').textContent=txt
   el.setAttribute('aria-valuetext',txt)
  })
 }
 function set(prog=37,mm=143,roll=32){
  sliders.forEach((el,i)=>el.value=[prog,mm,roll][i]);display()
 }
 function change(i,d){const el=sliders[i];el.value=Number(el.value)+d;display()}
 sliders.forEach(el=>el.addEventListener('input',display))
 function layout(w,h,small){
  const desk=stageRect($('desk')),top=stageRect($('mast')).bottom
  const bottom=stageRect($('modes')).top,landscape=h<=510&&w>h
  const high=small?desk.top:bottom,end=small?w:desk.left
  const maxWidth=small?w*.9:end-Math.min(.112*w,175)
  const maxHeight=high-top-(small?91:landscape?82:137)
  const W=Math.min(maxWidth,Math.max(96,maxHeight)*1.5),H=W/1.5
  const x=.5*end,y=(top+high)/2
  box={x:(x-W/2)/w,y:(y-H/2)/h,w:W/w,h:H/h}
  Object.assign(finder.style,{width:W+'px',height:H+'px',left:(x-W*.5)+'px',top:(y-H*.5)+'px'})
 }
 function view(){
  const [prog,mm,roll]=sliders.map(el=>Number(el.value))
  const p=prog/100,a=p*pi*1.5
  const eye=[.41*sin(a*2),-200*cos(a),-312*sin(a)]
  // A fixed transverse up vector avoids a flip at the local vertical.
  opts={eye,to:[0,0,0],up:[-1,0,0],roll:roll*pi/180,
   fov:360/pi*Math.atan(12/(mm*box.h)),shift:box.x*2+box.w-1,rise:1-(box.y*2+box.h),
   sun:[-.759,.74,.47],fill:.95,coast:true,orbit:.483+.034*p,lat:.131,skyCloud:.7}
  settings={prog,mm,roll}
  return opts
 }
 function evaluate(){
  const fit=engine.fitting(box),{prog}=settings
  const where=prog<11?'下方保持点附近':prog<46?'前方':prog<87?'上方':'后方'
  $('where').textContent=where
  state=prog<51||prog>82?0:!fit.inside?1:fit.coverage<.58?2:3
  const edges=['top','right','bottom','left']
  edges.forEach((d,i)=>finder.classList.toggle(d,fit.edges[i]))
  if(state!==last){
   $('quality').textContent=states[state][0]
   $('tip').textContent=states[state][1]
   finder.classList.toggle('ok',state===3)
   last=state
  }
  return state
 }
 function capture(){
  const camera=view()
  engine.render(camera)
  const ok=evaluate()===3
  const src=engine.r.domElement
  const fw=src.width,fh=src.height
  const sheet=document.createElement('canvas')
  const z=sheet.getContext('2d',{alpha:false})
  // Draw the same frustum directly to a 3:2 output. This allows the
  // photograph to be saved without any UI elements or cross-origin images.
  sheet.width=1350;sheet.height=990
  try{
   engine.size(1350,900)
   const view={...camera,fov:360/pi*Math.atan(12/settings.mm),rise:0,shift:0}
   // Average a fixed view at the actual output size. The photo label is
   // drawn once afterwards, preserving sharp type and original framing.
   const n=baked?(fw*fh>1250000?8:4):1
   for(let i=0;i<n;i++){
    engine.render(n===1?view:offset(view,src,i))
    z.globalAlpha=1/(1+i)
    z.drawImage(src,0,0)
   }
   z.globalAlpha=1
  }finally{engine.size(fw,fh);engine.render(camera)}
  z.fillStyle='#08111c';z.fillRect(0,900,1350,90)
  z.textBaseline='middle';z.font='560 25px '+face;z.fillStyle='#eeeeed';z.fillText(translate('世界的形状     /     中国空间站三维示意    ·    地表合成'),35,945)
  z.textAlign='right';z.fillStyle='#ffbf7b';z.font='24px '+face;z.fillText('2023.10.30    ·    '+settings.mm+' mm    /    '+settings.roll+'°',1314,945)
  const href=sheet.toDataURL('image/jpeg',.963)
  $('save').href=href
  $('print').src=href
  $('result').textContent=ok?'天宫绕飞全景已定格':'再换个角度试试'
  $('feedback').textContent=ok?'整站和太阳翼都在画面里。':states[state][1]
  if(ok){
   const ref=document.createElement('a');ref.target='_blank';ref.href=original;ref.rel='noopener noreferrer'
   ref.textContent='查看官方全景原图 ↗';ref.style.color='var(--accent)'
   $('feedback').append(document.createTextNode('  '),ref)
  }
  const el=$('flash')
  el.className='';void el.offsetWidth;el.className='firing'
  setTimeout(()=>{if(!$('photo').open&&$('tg').dataset.view==='3')$('photo').showModal()},145)
  return ok
 }
 $('retake').onclick=()=>set()
 $('snap').onclick=capture
 return {layout,view,evaluate,capture,change,set,display,get frame(){return box},get status(){return state}}
}
