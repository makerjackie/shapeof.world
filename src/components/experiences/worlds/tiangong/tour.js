import {stops as datesAndLabels} from './dimensions.js'
import {clamp} from './kit.js'
import {$,arr,icon,updateSlider} from './ui.js'
import {assemblyAt} from './construction.js'

// Timeline positions refer to milestones, not a linear time scale.
export const dates=datesAndLabels.map(s=>s[0])
const labels=datesAndLabels.map(s=>s[1])
const short=['天和','问天','转位','梦天','成 T','撤离']
const heads=['天和核心舱入轨','问天前向对接','从一字到 L 字','梦天前向对接','三舱组成 T 字','神舟十六号撤离']
const chapter=[
 '天和率先升空。这个长 16.6 米的核心舱承担整站控制，也是航天员在太空的第一间屋。',
 '问天先对接天和的前向端口。柔性太阳翼在对接后第二次展开。',
 '转位机构先锁住节点舱的支座，问天再从前方转向侧方，腾出前向对接口。',
 '梦天也先从正前方接近天和。对接完成后，三大舱段在轨道上会合。',
 '梦天转到另一侧。问天和梦天共同撑起 T 字的一横，天和构成一竖。',
 '神舟十六号从朝向地球的径向口撤离。神舟十七号在前，天舟六号在后，三舱两船一同入镜。'
]
/** @param {(paused: boolean) => void} [setAudioPaused] */
export function buildTour(setAudioPaused=()=>{}){
 let value=0,target=0,playing=false,index=-1
 const build=$('build'),parent=$('stops')
 function write(n){
  value=clamp(n,0,5)
  updateSlider(build,value)
  let i=value<=.01?0:Math.min(5,Math.ceil(value-.012))
  if(index===i)return
  index=i;build.setAttribute('aria-valuetext',dates[i]+' '+heads[i])
  $('event').querySelector('time').textContent=dates[i]
  $('event').querySelector('h2').textContent=heads[i]
  $('event').querySelector('p').textContent=chapter[i]
  Array.from(parent.children).forEach((el,k)=>el.setAttribute('aria-current',k===i?'step':'false'))
 }
 function play(v,manual=false){
  setAudioPaused(manual&&!v)
  playing=v;icon($('animate'),v?'pause':'play',v?'暂停':'播放建造历程')
  if(v){if(value>=4.985)write(0);target=null}
 }
 function go(n){play(false);target=clamp(n,0,5)}
 labels.forEach((name,i)=>{
  const el=document.createElement('button')
  el.style.left=i*20+'%'
  const long=document.createElement('span'),tiny=document.createElement('span')
  long.textContent=name;tiny.textContent=short[i];el.append(long,tiny)
  el.setAttribute('aria-label',name);el.title=dates[i];el.onclick=()=>go(i)
  parent.append(el)
 })
 build.oninput=()=>{play(false);target=null;write(Number(build.value))}
 $('skip').onclick=()=>go(value>4.98?0:Math.floor(value+.018)+1)
 $('animate').onclick=()=>play(!playing,true)
 function update(dt){
  if(playing){
   const fraction=value%1
   const rest=fraction<.072||fraction>.933
   write(value+dt*(rest?.114:.258))
   if(value>=5)play(false)
  }else if(target!==null){
   const t=target-value
   if(Math.abs(t)<.006){write(target);target=null}
   else write(value+Math.sign(t)*Math.min(Math.abs(t),dt*(.38+Math.min(1.26,Math.abs(t)*1.71))))
  }
 }
 const view=(n=value)=>assemblyAt(n)
 write(0)
 return {view,update,play,go,seek(n=0){play(false);target=null;write(n)},toggle:()=>$('animate').click(),skip:()=>$('skip').click(),get value(){return value},get moving(){return target!==null},get playing(){return playing}}
}
