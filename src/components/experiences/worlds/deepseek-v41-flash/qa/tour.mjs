/** Verify seek, manual step, playback and restoration through real boundaries. */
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
 const offset=[0]
 for(let i=0;i<40;i++)offset.push(offset[i]+17+Number([1,14].includes(i))+Number(i>=2)+Number([2,8,14,20].includes(i)))
 const check=async(n,last)=>{
   const position=last?offset[n+1]-1:offset[n]
   await jump(position)
   await step(last?'send':'entry')
   await layer(n)
   const t=await numbers(page)
   stats.stages.push([n,last,t.x,t.y])
   assert.equal(await q(play).inputValue(),String(position))
 }
 page.setDefaultTimeout(6200)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await tap('.ds-open-coordinate')
   await tap('.ds-block-coordinate')
   const cut=await q('.ds-bench .ds-ripple').innerText()
   assert.equal(await q(speed).inputValue(),'0')
   await q(speed).selectOption('1')
   assert.equal(await q(play).getAttribute('max'),'723')
   await frame('00-plane')
   const list=shotDetails?Array.from({length:40},(_,id)=>id):[0,14,19,20,39]
   for(const i of list){
     await check(i,false)
     await check(i,true)
   }
   await check(19,true)
   await frame('01-L19')
   await tap('.wk-next')
   await step('entry')
   await layer(20)
   await frame('02-L20')
   await tap('.wk-steps-back')
   await step('send')
   await layer(19)
   await q(speed).selectOption('2')
   await wait(300)
   const url=page.url()
   await page.reload({waitUntil:'domcontentloaded'})
   await step('send')
   await layer(19)
   assert.equal(await q(speed).inputValue(),'2')
   assert.equal(page.url(),url)
   await tap(rest)
   await step('entry')
   await tap(rest)
   await layer(20)
   await wait(1000)
   await step('entry')
   await tap(rest)
   await step('prepare')
   await tap(rest)
   await frame('03-pause')
   await jump((lang==='zh'?offset[7]+11:10))
   await step('gate')
   assert.equal(await q('.ds-bench .ds-ripple').innerText(),cut)
   await q(speed).selectOption('0')
   assert.equal(await q(play).getAttribute('max'),lang==='zh'?'17':'16')
   await q(speed).selectOption('2')
   await jump(722)
   await tap(rest)
   await step('send')
   await mode(3)
   await frame('04-output')
   console.log(key,stats.stages.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,450))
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
