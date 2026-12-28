/** Verify links between public tensors, their shards and the miniature circuitry. */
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
 const proof='.ds-reference-rows'
 const head=proof+' > summary'
 const keyrow=proof+' .ds-shard-file'
 const open=async()=>{
   await tap('.ds-caption button',1)
   await tap(head)
   await q(proof+'[open]').waitFor()
 }
 const field=async(n=0)=>q(keyrow).nth(n).evaluate(node=>({...node.dataset}))
 const show=async(tag,s=keyrow)=>{
   await q(s).first().scrollIntoViewIfNeeded()
   await frame(tag)
   const issue=await q('.ds-dialog[open] .wk-card').evaluate(card=>[...card.querySelectorAll('.ds-eval,button,label,summary,.ds-depth-pages,code')]
     .filter(elem=>elem.clientWidth>0&&elem.scrollWidth>elem.clientWidth+2)
     .map(e=>[e.className,e.clientWidth,e.scrollWidth,e.innerText.slice(0,18)]))
   if(issue.length)stats.warnings.push([tag,issue])
 }
 const resume=async()=>{
   await tap('.ds-open-official')
   await q('.ds41[data-at=board]').waitFor()
   await frame('board')
   await tap('.ds-resume-operation')
   await step('gate')
 }
 page.setDefaultTimeout(6100)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await set(play,14)
   if(await q('.ds-branches button').first().getAttribute('aria-pressed')!=='true')await tap('.ds-branches button',0)
   await tap('.ds-depth-views .wk-tabs button',1)
   await tap('.ds-open-signal')
   await set(play,1)
   await step('memory')
   await open()
   const e=await field()
   assert.equal(e.name,'layers.14.engram.embed.weight')
   assert.equal(e.file,'48')
   assert.equal(await q(keyrow).count(),4)
   await show('01-memory')
   await close()
   await set(play,4)
   await step('phase')
   await open()
   assert.equal(await q(keyrow).count(),0)
   await show('02-phase',proof)
   await close()
   await set(play,13)
   await step('gate')
   const raw=await numbers(page)
   await open()
   const range=keyrow+' input'
   await set(range,383)
   const r=await field()
   assert.equal(r.file,'17')
   assert.equal(r.name,'layers.14.ffn.experts.383.w1.weight')
   await show('03-projection')
   await resume()
   assert.deepEqual(await numbers(page),raw)
   await tap('.ds-return-layer')
   await tap('.ds-branches button',6)
   await tap('.ds-open-signal')
   await set(play,13)
   await step('gate')
   await tap('.ds-block-coordinate')
   const ripple=await q('.ds-bench .ds-ripple').innerText()
   await open()
   assert.equal((await field()).name,'layers.14.ffn.shared_experts.w1.weight')
   await resume()
   assert.equal(await q('.ds-bench .ds-ripple').innerText(),ripple)
   await tap('.ds-block-coordinate')
   await tap('.ds-return-layer')
   await set(play,29)
   await tap('.ds-open-signal')
   await set(play,5)
   await step('index')
   await open()
   const keys=await q(keyrow).evaluateAll(nodes=>nodes.map(n=>[n.dataset.name,n.dataset.file]))
   stats.experiments.push(keys)
   assert.deepEqual(keys.map(x=>x[1]),['31','31','23','23'])
   await show('04-index')
   await tap('.ds-open-official')
   await q('.ds41[data-at=board]').waitFor()
   assert.match(await q('.ds-return-model').innerText(),/L28/)
   await set(play,7)
   await tap('.ds-operators')
   await tap('.ds-ledger > summary')
   await tap('.ds-ledger .ds-check-shard summary')
   await set('.ds-ledger .ds-shard-file input',362)
   const locator='.ds-ledger .ds-shard-file'
   assert.equal(await q(locator).first().getAttribute('data-name'),'layers.28.ffn.experts.362.w1.weight')
   await show('05-ledger',locator)
   await close()
   await tap('.ds-open-operation')
   await step('gate')
   assert.match(await q('.ds-return-layer').innerText(),/L28/)
   await frame('06-linked')
   console.log(key,stats.experiments.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,350))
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
