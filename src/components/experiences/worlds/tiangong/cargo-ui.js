import {$,icon,updateSlider} from './ui.js'
import {clamp} from './kit.js'
import {phases,transfer} from './cargo.js'
const steps=[
 ['收回载荷','航天员装好载荷后，转移机构从工作舱缩回气闸舱。'],
 ['关闭内舱门','载荷已经进入气闸舱。先关严内门，两道门不能同时打开。'],
 ['转向 90°','两道门关严后，气闸舱开始泄压。转移机构转过直角，对准朝向地球的外门。'],
 ['外门沿弧面滑开','外舱门宽 1.2 米。电机带动舱门，沿舱壁滑向一侧。'],
 ['把载荷送出舱','载荷转移机构能运送重达 400 公斤的货物。载荷在舱口等待机械臂抓取。']
]
export function cargoDemo(wake,normal,setAudioPaused){
 let u=0,playing=false,cut=true,active=false
 const input=$('payloadAt')
 function play(p,manual=false){
  setAudioPaused(manual&&!p)
  playing=p
  icon($('flowPlay'),p?'pause':u>=1?'reset':'play',p?'暂停演示':u>=1?'重新演示':'演示货物出舱')
  wake()
 }
 function set(t){
  u=clamp(t)
  const {innerOpen:a,outerOpen:b,stage:k}=transfer(u)
  $('phaseTitle').textContent=steps[k][0]
  $('phaseCopy').textContent=steps[k][1]
  $('cargoStep').textContent='0'+(k+1)+' / 0'+steps.length
  $('inner').textContent='内门'+(a===1?'开启':a?'关闭中':'已关')
  $('outer').textContent='外门'+(b===1?'开启':b?'开启中':'已关')
  $('inner').classList.toggle('loose',a>0);$('outer').classList.toggle('loose',b>0)
  input.setAttribute('aria-valuetext',steps[k][0])
  updateSlider(input,u)
  if(u>=1)play(false)
 }
 function toggle(){
  if(u>=1)set(0)
  play(!playing,true)
 }
 function display(v=true,auto=false){
  active=v
  $('flow').hidden=$('payload').hidden=!v
  $('tg').classList.toggle('unloading',v)
  if(v){
   cut=true;$('section').lastChild.textContent='看外观'
   set(0)
  }
  play(v&&auto)
 }
 input.oninput=()=>{set(Number(input.value));play(false)}
 $('flowNext').onclick=()=>{set(phases.find(n=>n>u+.001)??0);play(false)}
 $('flowPlay').onclick=toggle
 $('section').onclick=()=>{
  cut=!cut
  $('section').lastChild.textContent=cut?'看外观':'看剖面'
  normal()
 }
 return {display,toggle,update(dt){if(active&&playing)set(u+dt/15.8)},get active(){return active},get playing(){return playing},get cut(){return cut},get value(){return u}}
}
