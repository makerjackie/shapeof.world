/** Drill down from the 40-layer network without replacing the experiment. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'
const browser=await launch(),frames={},results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,phone-en,small-zh,mini-en,panel-zh').split(',')
const stops=['entry','memory','prepare','query','phase','local','global','index','score','attend','project',
 'carry','router','gate','up','product','down','sum','mix','send']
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
 const stats=results[key]={stages:[],warnings:[],sums:[],heights:[]}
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
 const branch='.ds-branches [aria-pressed=true]'
 page.setDefaultTimeout(5900)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await mode(1)
   await set(play,14)
   await tap('.ds-depth-views .wk-tabs button',1)
   const chosen=await q(branch).getAttribute('data-branch')
   await frame('00-layer')
   await tap('.ds-open-signal')
   await mode(4)
   assert.equal(await q(select+' option').count(),20)
   for(const [i,name] of stops.entries()){
     if(i)await tap('.ds-next-stage')
     await step(name)
     assert.equal(await q(play).inputValue(),String(i))
     const data=await numbers(page)
     const text=(await q('.ds41 .wk-title h2').innerText()).trim()
     if(data.transform)eq(data.y,data.z)
     else eq(data.w*data.x,data.z)
     stats.stages.push([name,text,data])
     await frame(String(i+1).padStart(2,'0')+'-'+name,!shotDetails&&![0,4,13,17].includes(i))
     const slider=q(spin)
     const max=Number(await slider.getAttribute('max'))
     await set(spin,max)

     if(name==='phase'){
       await tap('.ds-signal-term')
       const pair='.ds-dialog .ds-live-pairs button'
       const input='.ds-dialog .ds-live-rope input'
       const old=Number(await q(input).inputValue())
       const endpoint=async i=>q(pair).nth(i).evaluate(b=>Object.fromEntries(Object.entries(b.dataset).map(([k,v])=>[k,+v])))
       for(const p of [0,1,old]){
         await set(input,p)
         for(const j of [0,1,2]){
           await tap(pair,j)
           const r=await endpoint(j)
           assert.equal(r.pair,[0,16,31][j])
           eq(r.x*Math.cos(r.angle)-r.y*Math.sin(r.angle),r.u)
           eq(r.x*Math.sin(r.angle)+r.y*Math.cos(r.angle),r.v)
           eq(Math.hypot(r.x,r.y),Math.hypot(r.u,r.v))
           if(!p)eq(r.angle,0)
           if(!j)eq(r.angle,p)
           eq((await numbers(page)).y,r.u)
         }
       }
       await frame('positions')
       await tap(pair,0)
       const proof='.ds-dialog .ds-relative'
       const values=()=>q(proof).evaluate(e=>({
         reference:Number(e.dataset.initial), score:Number(e.dataset.score),
         distance:Number(e.dataset.gap), pair:e.dataset.xy.split(',').map(Number),
       }))
       const sliders=q(proof+' input')
       const a=await values()
       eq(a.score,a.reference)
       await sliders.nth(0).fill('7')
       const b=await values()
       eq(b.score,b.reference)
       assert.notDeepEqual(a.pair,b.pair)
       const dot=({pair:[x,y,r,s]})=>x*r+y*s
       eq(dot(a),dot(b))
       await sliders.nth(1).fill('1')
       const c=await values()
       assert.notEqual(c.score,c.reference)
       assert.equal(c.distance,b.distance+1)
       await sliders.nth(0).fill('0')
       eq(c.score,(await values()).score)
       await q(proof).scrollIntoViewIfNeeded()
       await frame('relative')
       await sliders.nth(2).fill(await sliders.nth(2).getAttribute('max'))
       await sliders.nth(1).fill('0')
       assert.equal((await values()).distance,0)
       stats.relative=[a,b,c]
       await close()
       await set(spin,2)
       const direct=await numbers(page)
       eq(direct.x,direct.y)
       await set(spin,12)
     }
     if(name==='query'){
       await tap('.ds-signal-term')
       const terms=q('.ds-dialog .ds-live-dot .ds-live-bars button')
       assert.equal(await terms.count(),6)
       for(let j=0;j<6;j++){
         await tap('.ds-dialog .ds-live-dot .ds-live-bars button',j)
         const term=Number(await terms.nth(j).getAttribute('data-value'))
         eq(term,(await numbers(page)).z)
       }
       await close()
     }
     if(name==='gate'){
       await tap('.ds-signal-term')
       const gates=q('.ds-dialog .ds-live-gate .ds-live-bars button')
       assert.equal(await gates.count(),12)
       for(let j=0;j<12;j++){
         await tap('.ds-dialog .ds-live-gate .ds-live-bars button',j)
         const value=Number(await gates.nth(j).getAttribute('data-value'))
         const live=await numbers(page)
         eq(live.y,value)
         eq(live.x/(1+Math.exp(-live.x)),value)
       }
       await frame('12-gates')
       await close()
       assert.equal(await slider.inputValue(),'12')
       const after=await numbers(page)
       eq(after.x/(1+Math.exp(-after.x)),after.y)
       await wait(250)
       const link=page.url()
       await page.reload({waitUntil:'domcontentloaded'})
       await step(name)
       assert.equal(page.url(),link)
       assert.deepEqual(await numbers(page),after)
       await tap('.ds-signal-guide')
       const f=await q('.ds-probe .ds-eval b').first().innerText()
       eq(after.y,Number(f.split('=')[1].trim().replace('−','-')),1e-5)
       await frame('curve')
       await tap('.ds-back-facts')
       assert.equal(await q('.ds-signal-path [data-jump]').count(),20)
       await close()
       await tap('.ds-switch-branch')
       assert.notDeepEqual(await numbers(page),after)
     }
     if(shotDetails&&['memory','query','phase','index','attend','router','down','mix'].includes(name)){
       await tap('.ds-signal-term')
       await q('.ds-signal-products').waitFor()
       await frame('proof-'+name)
       const values=await q('.ds-signal-products tr[data-term]').evaluateAll(rr=>rr.map(n=>Number(n.dataset.term)))
       const after=await numbers(page)
       eq(values.reduce((s,x)=>s+x,0),after.y)
       stats.sums.push([name,values.length,after.y])
       const ctrl=q('.ds-dialog .ds-range input:is([aria-label="逐条连线"],[aria-label="All wires"])')
       await ctrl.fill(await ctrl.getAttribute('max'))
       await close()
     }
     await set(spin,1)
   }
   await tap('.ds-next-stage')
   await step('entry')
   assert.match(await q('.ds-return-layer').innerText(),/L15/)
   assert.equal(await q(select+' option').count(),18)
   await q(select).selectOption('3')
   await step('phase')
   await tap('.ds41-tools .wk-round')
   await frame('lens')
   await tap('.ds41-tools .wk-round')
   await tap('.ds-return-layer')
   await mode(2)
   await set(play,39)
   await tap('.ds-open-signal')
   await q(select).selectOption('17')
   await step('send')
   await tap('.ds-next-stage')
   await mode(3)
   await frame('head')
   if(!touch){
     await tap('.ds-depth-views .wk-tabs button',1)
     await set(play,0)
     await tap('.ds-open-signal')
     assert.equal(await q(select+' option').count(),17)
     await tap('.ds-bench .wk-transport button')
     await step('prepare')
     await tap('.ds-bench .wk-transport button')
     await wait(3200)
     await step('prepare')
   }
   console.log(key,chosen,stats.stages.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,470))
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
