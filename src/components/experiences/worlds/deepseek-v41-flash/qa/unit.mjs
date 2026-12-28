/** Manual intervention, state round-trip, propagation, restore and guided descent. */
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
 const gate='.ds-block-coordinate'
 const ripple='.ds-bench .ds-ripple'
 const next=()=>tap('.wk-next')
 const statsForCut=()=>q(ripple).evaluate(e=>({...e.dataset}))
 const state=()=>new URL(page.url()).searchParams.get('s')
 page.setDefaultTimeout(6300)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await mode(1)
   await frame('00-start')
   for(const scene of [0,1]){
     if(scene)await tap('.ds-depth-context .wk-tabs button',1)
     const [layer,k,changes,p,lead]=(lang==='zh'?
       [[7,6,25,.317838074990623,.3200208693358523],[35,10,3,.4365155786534887,.4365155786534887]]:
       [[0,7,35,.058764156177328,.7027497446419398],[3,10,25,.10627355533027498,.7257360441857377]])[scene]
     await tap('.ds-open-coordinate')
     await step('gate')
     assert.match(await q('.ds-return-layer').innerText(),new RegExp('L'+layer))
     assert.match(await q(gate).innerText(),new RegExp('G'+k))
     const before=await numbers(page)
     eq(before.x/(1+Math.exp(-before.x)),before.y)
     await frame(scene+'-gate')
     await tap(gate)
     const result=await statsForCut()
     assert.equal(await q(gate).getAttribute('aria-pressed'),'true')
     eq(+result.leading,lead)
     eq(+result.after,p)
     assert.equal(+result.changed,changes)
     assert.equal(await q(ripple+' rect').count(),40)
     await frame(scene+'-effect')
     await wait(170)
     const link=page.url()
     assert.match(state(),new RegExp('ab:'+(k-1)))
     stats.experiments.push({before,result,link})
     if(!scene) {
       await page.reload({waitUntil:'domcontentloaded'})
       await step('gate')
       assert.deepEqual(await statsForCut(),result)
       assert.equal(page.url(),link)
       await tap('.ds-signal-guide')
       await tap('.ds-back-facts')
       await q('.ds-unit-audit').waitFor()
       await frame('audit')
       await close()
       await tap('.ds-next-stage')
       await step('up')
       await tap('.ds-next-stage')
       await step('product')
       assert.deepEqual(await statsForCut(),result)
       await frame('product')
     }
     await tap(ripple)
     await mode(1)
     assert.equal(await q(play).inputValue(),String(layer))
     assert.equal(await q('.ds-branches [data-off]').count(),0)
     await frame(scene+'-cascade')
     await set(play,39)
     await tap('.ds-open-coordinate')
     await step('gate')
     assert.deepEqual(await statsForCut(),result)
     await tap(gate)
     assert.deepEqual(await numbers(page),before)
     await set(spin,k%12+1)
     await tap(gate)
     assert.notDeepEqual(await statsForCut(),result)
     await tap(gate)
     await tap('.ds-return-layer')
     await mode(2)
     await tap('.ds-depth-views .wk-tabs button')
     await mode(1)
   }
   if(shotDetails){
     await set(play,14)
     await next()
     await mode(2)
     await next()
     await step('entry')
     const stages=await q(select+' option').count()
     assert.equal(stages,20)
     for(let i=0;i<stages;i++){
       if(i)await next()
       await q('.ds-signal-nav').waitFor()
       assert.equal(await q(play).inputValue(),String(i))
       stats.stages.push(await q('.ds-signal-nav').getAttribute('data-signal'))
     }
     await next()
     await mode(3)
     await frame('readout')
     await next()
     await q('.ds41[data-at=board]').waitFor()
   }
   console.log(key,stats.experiments.length,stats.stages.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,470))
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
