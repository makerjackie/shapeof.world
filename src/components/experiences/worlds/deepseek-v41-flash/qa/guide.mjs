/** The short tour is a subset of the same live run. Check manual steps
 * on every screen, automatic playback on an opt-in unthrottled pass. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'
const browser=await launch(),frames={},results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,panelreal-zh,phone-en,small-zh,mini-en').split(',')
const numbers=q=>q.locator('.ds-signal-term .ds-signal-numbers').evaluate(el=>{
  const {from,to,term,w,transform}=el.dataset
  return {x:+from,y:+to,z:+term,w:+w,transform}
})
function eq(a,b,t=1e-9){assert.ok(Math.abs(a-b)<t,a+' and '+b)}
async function exercise(device,lang){
 const touch=!['desktop','laptop','widescreen'].includes(device)
 const key=device+'-'+lang
 const page=await prepare(browser,device,{lang,muted:true,weak:device==='small',reduced:true})
 const q=s=>page.locator(s)
 const tap=(s,i=0)=>touch?q(s).nth(i).tap():q(s).nth(i).click()
 const set=(s,v)=>q(s).first().fill(String(v))
 const wait=t=>page.waitForTimeout(t)
 const shotDetails=process.env.DS12_LIGHT!=='1'
 const stats=results[key]={stages:[],warnings:[],experiments:[],heights:[]}
 const mode=n=>q('.ds41[data-depth="'+n+'"]').waitFor()
 const select='.ds-pick-stage select'
 const spin='.ds-signal-axis input'
 const play='.ds-bench .wk-transport input'
 const step=s=>q('.ds-signal-nav[data-signal='+s+']').waitFor()
 const close=async()=>{
   await tap('.ds-dialog .wk-card-head button')
   await q('.ds-dialog[open]').waitFor({state:'hidden'})
 }
 const frame=async(name,light=false)=>{
   const id=key+'-'+name
   if(light)await wait(60)
   else await shot(page,id,138)
   const r=frames[id]=await rects(page)
   assert.doesNotMatch(r.text,/undefined|NaN|Infinity|\[object Object\]/)
   if(lang==='en')assert.doesNotMatch(r.text,/[\u4e00-\u9fff]/u)
   const bad=await page.evaluate(()=>{
     const root=document.querySelector('.ds-dialog[open]')||document.querySelector('.ds41')
     const errors=[]
     if(root.tagName==='DIALOG'){
       const card=root.querySelector('.wk-card')
       if(card.scrollWidth>card.clientWidth+2)errors.push(['dialog',card.scrollWidth-card.clientWidth])
       return errors
     }
     for(const el of root.querySelectorAll('.ds-bench button,.ds-bench input,.ds-bench select,.ds-caption button,.ds41-tools button')){
       if(!el.clientWidth||el.disabled)continue
       const a=el.getBoundingClientRect(), node=document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)
       if(!el.contains(node))errors.push(el.className||el.textContent.slice(0,18))
     }
     return errors
   })
   if(bad.length||r.overflow.length||r.scene[3]<88)stats.warnings.push([name,r.scene[3],r.overflow.slice(0,3),bad])
   stats.heights.push(r.scene[3])
 }
 const speed='.ds-walk-mode select'
 const rest='.ds-signal-track .wk-transport button'
 const jump=i=>set(play,i)
 const layer=async n=>assert.equal((await q('.ds-return-layer').innerText()).trim(),'L'+n)
 const block=['entry','prepare','query','phase','local','global','index','score','attend','project',
   'carry','router','gate','up','product','down','sum','mix','send']
 const expected=[[0,'entry'],[1,'memory'],...block.map(op=>[2,op]),[3,'index'],[19,'send'],[20,'global'],[24,'index'],[39,'send']]
 const follow=async i=>{
   const [id,name]=expected[i]
   await step(name)
   await layer(id)
   assert.equal(await q(speed).inputValue(),'3')
   assert.equal(await q(play).inputValue(),String(i))
   assert.equal(await q(play).getAttribute('max'),'25')
   const n=await numbers(page)
   if(!n.transform)eq(n.x*n.w,n.z)
   else eq(n.z,n.y)
   stats.stages.push([id,name,n.x,n.y])
 }
 const auto=process.env.DS12_GUIDE_PLAY==='1'
 page.setDefaultTimeout(8500)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await mode(1)
   await frame('00-input')
   await tap('.ds-launch-guide')
   await mode(4)
   if(!auto)await tap(rest)
   for(let i=0;i<expected.length;i++){
     if(i && !auto)await tap(i%2?'.wk-next':'.ds-next-stage')
     await follow(i)
     const op=expected[i][1]
     await frame(String(i+1).padStart(2,'0')+'-'+op,!shotDetails&&![0,5,13,22,25].includes(i))
     if(i===5&&!auto){
       await wait(240)
       const link=page.url()
       assert.match(new URL(link).searchParams.get('s'),/z:3.1006.-1.-1.3/)
       await page.reload({waitUntil:'domcontentloaded'})
       await step('phase')
       assert.equal(page.url(),link)
       await tap('.wk-steps-back')
       await step('query')
       await tap('.wk-next')
       await step('phase')
       await layer(2)
     }
   }
   if(!auto)await tap('.wk-next')
   await mode(3)
   await frame('27-readout')
   await tap('.wk-steps-back')
   await step('send')
   await layer(39)
   await jump(0)
   await step('entry')
   await layer(0)
   await q(speed).selectOption('1')
   assert.equal(await q(play).getAttribute('max'),'723')
   await jump(723)
   await step('send')
   await layer(39)
   await q(speed).selectOption('3')
   await step('entry')
   await layer(0)
   await q(select).selectOption('3')
   await step('phase')
   assert.equal(await q(speed).inputValue(),'0')
   await frame('28-browse')
   console.log(key,auto,stats.stages.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,550))
 }catch(e){
   console.error('failed',key,page.url(),e.message.slice(0,570))
   await shot(page,key+'-error')
   throw e
 }finally{await page.context().close()}
}
try{for(const l of layouts)await exercise(...l.split('-'))}
finally{await report({frames,results});await browser.close()}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
assert.deepEqual(Object.values(results).flatMap(r=>r.warnings),[])
