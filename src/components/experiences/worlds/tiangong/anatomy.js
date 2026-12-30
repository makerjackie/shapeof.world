import {readSource} from './source-links.js'
import {$,arr,icon,updateSlider} from './ui.js'
import {splitAt} from './hardware.js'
import {cameraFrom} from './engine.js'
import {clamp,map} from './kit.js'
import {evidence} from './record.js'
import {stageRect} from './host.js'
import {coreAft,nodeFace} from './dimensions.js'
import copy from './copy.json'
const sets=[
 [
  ['节点舱','前向口接神舟，侧向口连接两个实验舱。径向口朝地球，另一侧是口径 85 厘米的出舱口。'],
  ['小柱段','直径约 2.8 米。生活设施集中在这里。2023 年全景照里，天和的短翼从两侧伸出。分段图省略翼面。'],
  ['大柱段','最大直径 4.2 米。为日常工作、监控和实验提供空间。'],
  ['后端通道与资源舱','后端通道通往后向对接口，外侧的资源舱承担推进等功能。两者在图中合并展示。']
 ],[
  ['工作舱','八个实验机位，还布置了三个睡眠区和一个卫生区。'],
  ['气闸舱','出舱口口径 1 米。按 2019 年设计，气闸舱外的两块暴露平台可装 14 个载荷适配器。'],
  ['资源舱','这一端连接太阳翼。按 2019 年设计，资源舱有 8 个载荷适配器位置，朝天面 1 个，对地面 7 个。']
 ],[
  ['工作舱','设十三个标准载荷机柜工位，用于微重力物理等研究。外壁圆形和矩形附件的用途未确认。'],
  ['载荷舱与货物气闸','货物气闸嵌在载荷舱里。内门通向工作舱，外门朝地球。载荷转移机构能在两门之间转向 90°。'],
  ['资源舱','两副可跟踪太阳的柔性太阳翼安装在这一端。图中省略翼面。']
 ],[
  ['轨道舱','这一端装有主动对接机构。锁紧后，航天员通过直径约 80 厘米的通道进入空间站。'],
  ['返回舱','航天员乘坐它升空和返回地面。三舱中，只有这一段带着乘组着陆。'],
  ['推进舱','为在轨飞行和返回制动提供能源与动力。进入大气层前与返回舱分离。']
 ],[
  ['货物舱','天舟六号打通了货物舱的后锥段，密封舱的装载空间增加了 4.4 立方米。'],
  ['推进舱','为飞船提供推进能力。天舟还能为空间站补加推进剂。']
 ]
]
const names=copy.items.slice(0,5).map(i=>i.name)
const rows=names.map((name,i)=>[name,[
 '三个舱与两艘飞船围绕天和连接。前端的节点舱让两座实验室并排展开。',
 '2022 年 9 月 30 日，问天从天和前方向侧方转位，腾出前向对接口。',
 '梦天在 2022 年 11 月 3 日完成转位，三大舱段形成 T 字基本构型。',
 '神舟十七号在天和前端对接。此时神舟十六号已经离开径向口。',
 '天舟六号从后端对接天和，为空间站送来物资和推进剂。'
][i]])
const snapNames=['天和','问天','梦天','神舟十七号','天舟六号']
export function mounts(f){
 const dx=10.7*map(f,.18,.985)
 return [[0,1.8,7.47],[7.45+dx,1.82,0],[-7.45-dx,1.82,0],[0,1.25,-6.12-11.5*map(f,0,.73)],[0,1.43,19.12+9.35*map(f,.085,.835)]]
}
const ns='http://www.w3.org/2000/svg'
const band=(el,chosen)=>el.setAttribute('aria-pressed',String(chosen))
export function atlas(engine,wake,reset,show,enter,beginCargo,reduced,setAudioPaused){
 let unit=-1,selected=0,target=1,spread=1,playhead=-1,shown=true
 let points=[],strokes=[],seams=[],moving=false
 const leaders=$('leaders'),labels=$('callouts'),rail=$('spread'),legend=$('partLegend')
 const list=()=>unit<0?rows:sets[unit]
 function stroke(cls){
  const el=document.createElementNS(ns,'path')
  el.setAttribute('class',cls);leaders.append(el);return el
 }
 function note(n){
  selected=n
  const [name,text]=list()[n]
  legend.querySelector('b').textContent=name
  legend.querySelector('p').textContent=text
  points.forEach((el,i)=>band(el,i===n))
  $('unitMore').hidden=unit>=0&&!(unit===2&&n===1)&&!(unit===0&&n===0)
  const cta=unit<0?'拆解'+snapNames[n]:unit===0?'进入节点舱':'模拟货物出舱'
  $('unitMore').lastChild.textContent=cta;$('unitMore').setAttribute('aria-label',cta)
  wake()
 }
 function rebuild(){
  leaders.replaceChildren();labels.replaceChildren()
  const body=list()
  seams=Array.from({length:body.length-1},()=>stroke('seam'))
  points=body.map(([name],i)=>{
   const el=document.createElement('button')
   const label=unit<0?snapNames[i]:name
   el.innerHTML='<i></i><span>'+label+'</span>'
   el.title='查看'+name
   el.onclick=()=>{if(selected===i&&unit<0)choose(i);else note(i)}
   labels.append(el);return el
  })
  strokes=points.map(()=>stroke('lead'))
  note(0)
 }
 function set(v){spread=clamp(v);updateSlider(rail,spread)}
 function play(v,manual=false){
  setAudioPaused(manual&&!v)
  playhead=v?0:-1
  if(v){target=spread<.5?0:1;set(target)}
  icon($('assemble'),v?'pause':'play',v?'暂停拆解':'演示分解与合拢')
  wake()
 }
 function choose(i,animate=true){
  unit=i;reset();play(false)
  target=1;set(animate&&!reduced?0:1)
  $('partScope').textContent=i<0?'构型示意　/　2023.10.30':'分段示意　/　0'+(i+1)
  $('splitName').textContent=i<0?'三舱两船':names[i]
  $('partLimit').textContent=i<0?'间距为展示所需，飞行时各舱相连。':'按功能分组，切面与间距为示意，省略部分翼臂。'
  $('partCabin').hidden=i<0||i>2
  $('partPhoto').lastChild.textContent=i<0?'对照后向实拍':i<3?'对照构型图':'查阅结构资料'
  arr('[data-unit]').forEach(b=>band(b,+b.dataset.unit===unit))
  rebuild();wake()
 }
 $('partCabin').onclick=()=>enter(unit)
 $('partPhoto').onclick=()=>{
  if(unit<3){show([2,7,8,9,6,6][unit+1]);return}
  readSource(evidence[unit===3?'crew':'cargo'][1])
 }
 $('unitMore').onclick=()=>unit<0?choose(selected):unit===0?enter(3):beginCargo()
 $('assemble').onclick=()=>play(playhead<0,true)
 $('fitPart').onclick=()=>{reset();wake()}
 $('explode').onclick=()=>{play(false);target=1}
 $('collapse').onclick=()=>{play(false);target=0}
 rail.oninput=()=>{play(false);target=+rail.value;set(target)}
 arr('[data-unit]').forEach(b=>b.onclick=()=>choose(+b.dataset.unit))
 function update(dt){
  if(playhead>=0){
   playhead+=dt*.236
   const n=map(playhead,0,.423)-map(playhead,.566,1)
   set(target===1?1-n:n)
   if(playhead>=1)play(false)
  }else if(Math.abs(target-spread)>.001){
   const diff=target-spread
   set(reduced?target:spread+Math.sign(diff)*Math.min(Math.abs(diff),dt*(.58+Math.min(.479,Math.abs(diff)))))
  }else if(target!==spread)set(target)
  moving=Math.abs(target-spread)>.001||playhead>=0
 }
 function view(w,h,small,lateral,dx,dy,zoom){
  const all=unit<0,rotated=small&&!all&&w/h<.91
  const top=small?179:lateral?61:137,bottom=small?234:lateral?110:184
  const height=Math.max(h-top-bottom,h*(small?.324:lateral?.515:.51))
  const p=clamp((all?1.145:.323)+dy,-1.535,1.535)
  const yaw=(all?.181:-1.303)+dx
  const target=all?[0,0,1.75]:[0,0,0],aspect=w/h
  const fov=all?31:27
  // Fit the envelope in the region left free for the labels. No metric
  // scale is shown since offsets in the cut drawing are arbitrary.
  const minW=[70,27,26,26,14.8,14.9][unit+1],minH=all?63:unit===3?6.1:7.8
  const roomW=w*(small?.895:lateral?.61:.739)
  const scale=Math.max((rotated?minH:minW)/roomW,(rotated?minW:minH)/height)
  const dist=h*scale/(2*Math.tan(fov*Math.PI/360))
  return {eye:cameraFrom(yaw,p,dist*zoom,target),to:target,fov,
   roll:rotated?Math.PI*.5+.05:all?-.103:.036,
   rise:(bottom-top)/h,shift:lateral?.086:0,fill:.863,env:.68,rim:.804,
   black:true,slate:true,spread,study:unit}
 }
 function layout(w,h,small,lateral){
  labels.hidden=leaders.hidden=!shown
  if(!shown)return
  const all=unit<0,rotated=small&&!all&&w/h<.91
  const bands=all?[]:splitAt(unit,spread)
  const coords=all?mounts(spread):bands.map(b=>[0,0,b.mid])
  const foot=small?214:lateral?106:165,head=small?168:lateral?57:134
  function screen(p){
   const v=engine.project(p)
   return {x:w*v.x,y:h*v.y,front:v.front}
  }
  const fixed=coords.map(screen)
  const obstacles=[$('partNav'),$('partsHeader'),legend,$('partTransport')].map(stageRect)
  const gaps=all?[
   [[nodeFace,0,0],[nodeFace+10.7*map(spread,.18,.985),0,0]],
   [[-nodeFace,0,0],[-nodeFace-10.7*map(spread,.18,.985),0,0]],
   [[0,0,-nodeFace],[0,0,-nodeFace-11.5*map(spread,0,.73)]],
   [[0,0,coreAft],[0,0,coreAft+9.35*map(spread,.085,.835)]]
  ]:bands.slice(1).map((b,i)=>[[0,0,bands[i].hi],[0,0,b.lo]])
  for(let i=0;i<seams.length;i++){
   const [a,b]=gaps[i].map(screen)
   seams[i].setAttribute('d',a.front&&b.front?'M'+a.x+' '+a.y+'L'+b.x+' '+b.y:'')
  }
  const used=[],rise=small||lateral?14:20
  const widths=points.map(n=>{
   if(n.hidden)n.hidden=false
   return n.offsetWidth
  })
  for(const i of [selected,...points.map((_,i)=>i).filter(n=>n!==selected)]){
   const node=points[i],line=strokes[i],{x,y,front}=fixed[i]
   const left=small?8:17,half=(widths[i]||73)*.5
   const distance=small?Math.min(102,w*.213):lateral?57:Math.min(133,h*.166)
   let vx=all?[-1,.7,-.69,1,1][i]:rotated?(i%2?1:-1):.28
   let vy=all?[.48,-.82,-.82,-.21,-.2][i]:rotated?-.18:(i%2?1:-1)
   if(rotated)vx*=1.28
   const samples=[
    [vx,vy],[vx,-vy],[-vx,vy],[-vx,-vy],
    [1,0],[-1,0],[0,-1],[0,1],[1.29,.86],[-1.29,-.86],
    [1.09,-.95],[-1.09,.95],[-1.85,0],[1.85,0]
   ]
   let X=0,Y=0,best=1e6
   const penalty=(px,py,k)=>{
    const outside=obstacles.some(r=>r.left<px+half+6&&r.right>px-half-6&&r.top<py+rise&&r.bottom>py-rise)
    const overlap=used.some(([a,b,d])=>Math.abs(px-a)<d+half+5&&Math.abs(py-b)<34)
    const tooClose=fixed.some(p=>Math.abs(px-p.x)<half+(rotated?29:14)&&Math.abs(py-p.y)<(rotated?26:34))
    return 1000*Number(overlap)+900*Number(outside)+48*Number(tooClose)+k+.004*Math.hypot(px-x,py-y)
   }
   for(let j=0;j<samples.length;j++){
    const [a,b]=samples[j]
    const rx=clamp(x+distance*a,half+left,w-half-left)
    const ry=clamp(y+distance*b,head,h-foot)
    const score=penalty(rx,ry,j)
    if(score<best){X=rx;Y=ry;best=score}
    if(score<1)break
   }
   const hide=!front||x<0||x>w||y<0||y>h||best>=899
   node.hidden=hide
   const rx=X+(x>X?-1:1)*Math.min(24,Math.abs(X-x)*.27)
   line.setAttribute('d',hide?'':'M'+x+' '+y+' L'+rx+' '+Y+' L'+X+' '+Y)
   line.classList.toggle('chosen',i===selected)
   if(!hide){used.push([X,Y,half]);node.style.transform='translate3d('+X+'px,'+Y+'px,0) translate(-50%,-50%)'}
  }
 }
 return {choose,view,layout,update,note,toggle:()=>$('assemble').click(),
  mark(v){shown=v},get unit(){return unit},get moving(){return moving},get selected(){return selected}}
}
