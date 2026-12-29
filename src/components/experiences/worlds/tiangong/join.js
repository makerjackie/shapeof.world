// The question behind the T: why is a lab docked in front first, then turned
// to the side? The visitor tries the side, then does it the way it was done.
// Sources and what is exaggerated: SOURCE.md, "亲手接一次".
import {$,icon} from './ui.js'
import {clamp,pi} from './kit.js'
import {joinFraming} from './join-framing.js'

const words={
 ask:['问天来了，接在哪儿？','它要长住在天和的侧面。直接从侧面接上去，行不行？'],
 side:['从侧面接上去……',''],
 spin:['整座站打起转来','推力没有对准重心，一顶就转，严重时会失控。所以真的问天没有这么接。'],
 front:['先对准正前方','推力几乎正对重心，接上时整座站很稳。'],
 turnW:['前面这个口，得让出来','梦天也要从正前方来。按住问天，把它转到侧面去。'],
 come:['梦天来了','问天已经让到一边。2022 年 9 月 30 日，这一转用了约一小时。'],
 turnM:['梦天转到另一边','按住梦天，往另一边拖。两边对称，整座站才稳。'],
 done:['丁字接成了','天和是一竖，问天和梦天是一横。2022 年 11 月 3 日，中国空间站就是这样接成的。']
}
const hints={turnW:'按住圆圈，顺着箭头拖',turnM:'按住圆圈，顺着箭头拖'}

/** Timeline positions used here: 1 Wentian in front, 2 at the side, 3 Mengtian in front, 4 the T. */
export function joining(tour,wake){
 let at='',value=0,side=null,whirl=0,speed=0,clock=0
 let framing,frameWidth,frameHeight
 function frame(width,height,small,lateral){
  if(!framing||width!==frameWidth||height!==frameHeight){
   framing=joinFraming(width,height,small,lateral)
   frameWidth=width;frameHeight=height
  }
  return framing(at,value,side,clock)
 }
 function say(next){
  at=next;clock=0
  const [head,text]=words[at]
  $('event').querySelector('h2').textContent=head
  $('event').querySelector('p').textContent=text
  $('joinAsk').hidden=at!=='ask'
  $('joinBack').hidden=at!=='spin'
  $('joinEnd').hidden=at!=='done'
  $('joinHint').hidden=!hints[at];$('joinHint').textContent=hints[at]??''
  wake()
 }
 function begin(){
  $('history').classList.add('joining');$('joinBar').hidden=false
  value=0;side=0;whirl=speed=0;say('ask')
 }
 function end(){
  if(!at)return
  at='';side=null;whirl=speed=0
  $('history').classList.remove('joining');$('joinBar').hidden=$('joinGrip').hidden=true
 }
 function front(){side=null;whirl=speed=0;value=.29;say('front')}
 $('fromSide').onclick=()=>{side=0;value=0;say('side')}
 $('fromFront').onclick=$('joinBack').onclick=front
 $('joinAgain').onclick=begin
 $('joinAll').onclick=()=>{end();tour.seek(4);wake()}
 icon($('joinBack'),'reset')
 const turning=()=>at==='turnW'||at==='turnM'
 function settle(){
  if(at==='turnW'&&value>=2){value=2;say('come')}
  if(at==='turnM'&&value>=4){value=4;say('done')}
 }
 /** Screen distance along the way the module swings, as a share of the whole quarter turn. */
 function turn(share){
  if(!turning())return
  const low=at==='turnW'?1:3
  value=clamp(value+share,low,low+1)
  if(value>low+.93)value=low+1
  settle();wake()
 }
 function update(dt){
  if(!at)return
  clock+=dt
  if(at==='side'){
   side=Math.min(1,side+dt/4.4)
   if(side>=1){speed=.62;say('spin')}
  }else if(at==='spin')whirl+=speed*dt
  else if(at==='front'){
   value=Math.min(1,value+dt/3.2)
   if(value>=1&&clock>3.9)say('turnW')
  }else if(at==='come'&&clock>1.4){
   value=Math.max(2.026,Math.min(3,value+dt/3.2))
   if(value>=3)say('turnM')
  }
 }
 /** Module tip in station coordinates, a little before and after now, to follow the pointer. */
 function swing(node,start=false){
  if(!turning())return null
  const s=at==='turnW'?1:-1,low=at==='turnW'?1:3
  const tip=share=>{
   const bend=clamp((.419+.581*share-.45)/.455),a=pi-s*bend*pi/2
   return [Math.sin(a)*node,0,Math.cos(a)*node]
  }
  const now=start?.06:clamp(value-low,.06,.8)
  return [tip(now),tip(now+.05),.05]
 }
 return {begin,end,turn,update,swing,frame,
  /** The hand that finished a turn must not go on to spin the camera. */
  get busy(){return at==='side'||at==='front'||at==='come'||at==='done'&&clock<1},
  get active(){return !!at},get moving(){return !!at&&!['ask','turnW','turnM','done'].includes(at)},
  get stage(){return at},get value(){return value},
  view(assembly){
   if(at==='ask'||at==='side'||at==='spin')return {...assembly(1),side,wt:1,mt:-1,ships:false,whirl}
   return {...assembly(value),ships:false,depart:-1}
  }}
}
