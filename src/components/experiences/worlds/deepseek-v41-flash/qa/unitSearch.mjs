/** Check a per-channel sensitivity experiment against independent miniature replay. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'
const browser=await launch(),frames={},results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,phone-en,small-zh,panelreal-zh').split(',')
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
 const stats=results[key]={stages:[],warnings:[],experiments:[],ms:[],heights:[]}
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
 const open=async()=>{
   await tap('.ds-caption button',1)
   await q('.ds-dialog[open] .ds-measure-layer').waitFor()
 }
 const intoView=s=>q(s).first().scrollIntoViewIfNeeded()
 const checkGrid=async(name)=>{
   await intoView('.ds-measurement')
   await frame(name)
   const bad=await q('.ds-dialog .wk-card').evaluate(card=>
     [...card.querySelectorAll('button,.ds-gate-cases,.ds-gate-index,.ds-measurement,.ds-eval')].filter(el=>
       el.clientWidth>0&&el.scrollWidth>el.clientWidth+3).map(el=>[el.className,el.textContent.slice(0,16),el.scrollWidth-el.clientWidth]))
   if(bad.length)stats.warnings.push([name,bad])
 }
 const whole=process.env.DS12_ALL_GATES==='1'||(device==='desktop'&&process.env.DS12_LIGHT!=='1')
 const count='.ds-test-grid'
 const done=n=>q(count+'[data-measured="'+n+'"]').waitFor({timeout:90000})
 const active='.ds-gate-cases [aria-pressed=true]'
 const chosen=()=>q('.ds-measurement').getAttribute('data-site')
 page.setDefaultTimeout(7200)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   for(const scene of [0,1]){
     if(scene)await tap('.ds-depth-context .wk-tabs button',1)
     const [name,changes]=(lang==='zh'?[['L7 · S · G6',1],['L35 · S · G10',0]]:[['L0 · S · G7',208],['L3 · #126 · G10',77]])[scene]
     await tap('.ds-open-coordinate')
     await step('gate')
     const before=await numbers(page)
     await open()
     let start=Date.now()
     await tap('.ds-measure-layer')
     await done(84)
     stats.ms.push(Date.now()-start)
     assert.equal(await chosen(),name)
     assert.equal(await q('.ds-gate-cases button').count(),84)
     await checkGrid(scene+'-layer')
     await tap('.ds-gate-cases [data-case="0"]')
     await q(active).press('ArrowDown')
     assert.equal(await q(active).getAttribute('data-case'),'12')
     await q('.ds-test-grid .ds-range input').fill('84')
     assert.equal(await q(active).getAttribute('data-case'),'83')
     await tap('.ds-peak-gate')
     assert.equal(await chosen(),name)
     await tap('.ds-stop-lookup')
     await tap('.ds-measure-all')
     await q('.ds-test-grid[data-scope="all"]').waitFor()
     await tap('.ds-stop-lookup')
     assert.equal(await q(count).count(),0)
     if(whole){
       start=Date.now()
       await tap('.ds-measure-all')
       await done(3360)
       stats.ms.push(Date.now()-start)
       assert.equal(Number(await q(count).getAttribute('data-flips')),changes)
       assert.equal(await chosen(),name)
       assert.equal(await q('.ds-gate-index button:enabled').count(),40)
       await tap('.ds-gate-index button',39)
       assert.match(await chosen(),/^L39/)
       await tap('.ds-peak-gate')
       assert.equal(await chosen(),name)
       stats.experiments.push([scene,name,changes])
       await checkGrid(scene+'-all')
     }else{
       await tap('.ds-measure-layer')
       await done(84)
     }
     const tv=Number(await q(active).getAttribute('data-tv'))
     assert.ok(tv>0&&tv<=1)
     await tap('.ds-apply-gate')
     await q('.ds-dialog[open]').waitFor({state:'hidden'})
     await step('gate')
     await tap('.ds-bench .ds-ripple')
     await mode(1)
     await tap('.ds-open-coordinate')
     await tap('.ds-block-coordinate')
     assert.deepEqual(await numbers(page),before)
     await tap('.ds-return-layer')
     await mode(2)
     await tap('.ds-depth-views .wk-tabs button')
     await mode(1)
   }
   await tap('.ds-depth-score')
   await tap('.ds-depth-pages [data-page=effects]')
   await tap('.ds-one-gate')
   await tap('.ds-measure-all')
   await q('.ds-test-grid[data-scope="all"]').waitFor()
   await close()
   await wait(200)
   assert.equal(await q(count).count(),0)
   console.log(key,stats.ms,stats.experiments,JSON.stringify(stats.warnings).slice(0,560))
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
