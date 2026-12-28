/** Check the final score decomposition, rollback, sharing and first new expert. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'
const browser=await launch(),frames={},results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,panelreal-zh,phone-en,small-zh,mini-en').split(',')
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
 const gap='.ds-bench .ds-gap-equation'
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
       // World-kit pins contain a floating tooltip wider than the target.
       // Keep their hit test, measure inline text only on normal controls.
       if(!el.matches('.wk-pin')&&el.scrollWidth>el.clientWidth+3)errors.push(['wide',el.className||el.innerText,el.scrollWidth-el.clientWidth])
       const a=el.getBoundingClientRect(), node=document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)
       if(!el.contains(node))errors.push(el.className||el.textContent.slice(0,18))
     }
     return errors
   })
   if(bad.length||r.overflow.length||r.scene[3]<88)stats.warnings.push([name,r.scene[3],r.overflow.slice(0,3),bad])
   stats.heights.push(r.scene[3])
 }
 const row=n=>'.ds-gap-bars [data-channel="'+n+'"]'
 const openGap=async()=>{
   await tap('.ds-bench .ds-open-gap')
   await q(gap).waitFor()
 }
 const getData=s=>q(s).first().evaluate(e=>({...e.dataset}))
 const head=()=>getData(gap)
 const travel='.ds-depth-views .wk-tabs button'
 page.setDefaultTimeout(7200)
 try{
   await openWorld(page,lang)
   await tap('.ds-start-depth')
   await mode(1)
   for(const scene of [0,1]){
     if(scene)await tap('.ds-depth-context .wk-tabs button',1)
     await tap('.ds-open-coordinate')
     await step('gate')
     await tap('.ds-block-coordinate')
     await tap('.ds-bench .ds-ripple')
     await mode(1)
     await frame(scene+'-launch',!shotDetails)
     await openGap()
     const g=await head()
     const terms=await q('.ds-gap-bars button').evaluateAll(rows=>rows.map(n=>Number(n.dataset.value)))
     const max=terms.map(Math.abs).indexOf(Math.max(...terms.map(Math.abs)))
     assert.equal(max,Number(g.focus))
     assert.equal(terms.length,12)
     eq(terms.reduce((s,x)=>s+x,0),+g.shift)
     eq(Number(g.start)+Number(g.shift),+g.end)
     const pair=await q('.ds-leaders button').evaluateAll(rows=>rows.map(n=>({...n.dataset})))
     eq(Math.log(+pair[0].current/+pair[1].current),+g.end)
     eq(Math.log(+pair[0].before/+pair[1].before),+g.start)
     await frame(scene+'-gap')
     await tap(row((max+1)%12))
     assert.equal(+(await head()).focus,(max+1)%12)
     await tap(row(max))
     await wait(220)
     const link=page.url()
     assert.match(new URL(link).searchParams.get('s'),/gap:1/)
     if(!scene){
       await page.reload({waitUntil:'domcontentloaded'})
       await q(gap).waitFor()
       assert.deepEqual(await head(),g)
     }
     await tap(gap)
     const box='.ds-dialog .ds-revert'
     await q(box).waitFor()
     const table=await q('.ds-gap-ledger td').evaluateAll(rows=>rows.map(n=>+n.dataset.number))
     eq(table[0]-table[2],+g.start)
     eq(table[1]-table[3],+g.end)
     const data=await q('.ds-dialog .ds-depth-values').first().locator('tbody tr').evaluateAll(rows=>
       rows.map(r=>[...r.querySelectorAll('td')].map(t=>+t.dataset.value)))
     assert.equal(data.length,12)
     data.forEach(([x,w,n],i)=>{eq(x*w,n);eq(n,terms[i])})
     const first=await getData('.ds-bench .ds-first-switch')
     const left=await getData(box)
     eq(+left.margin,+g.end-terms[max])
     await set(box+' input',.5)
     eq(+(await getData(box)).margin,+g.end-terms[max]/2)
     await set(box+' input',1)
     eq(+(await getData(box)).margin,+g.end)
     if(!scene)await frame('rollback',!shotDetails)
     await close()
     assert.deepEqual(await head(),g)
     if(!scene && lang==='zh'){
       assert.equal(max,8)
       eq(+g.end,.0068441553897)
       assert.ok(+left.margin<0)
       assert.equal(+first.layer,12)
       assert.equal(first.incoming,'227,38')
       assert.equal(first.outgoing,'302,333')
     }
     stats.experiments.push({g,terms,pair,link,left,first})
     await tap('.ds-bench .ds-first-switch')
     await mode(2)
     assert.equal(await q(play).inputValue(),first.layer)
     const active=await getData('.ds-branches [aria-pressed=true]')
     assert.equal(active.branch,first.incoming.split(',')[0])
     const marked=await q('.ds-branches [data-incoming]').evaluateAll(rows=>rows.map(n=>n.dataset.branch).join(','))
     assert.equal(marked,first.incoming)
     await frame(scene+'-first')
     await tap('.ds-why-switch')
     const routes='.ds-dialog .ds-route-change'
     await q(routes).waitFor()
     const rows=()=>q(routes+' .ds-rank-cost td').evaluateAll(cells=>cells.map(c=>+c.dataset.value))
     const paths=await q(routes+' svg path').count()
     assert.equal(paths,6+first.incoming.split(',').length)
     const picked=await getData(routes)
     assert.equal(picked.selected,active.branch)
     const before=await rows()
     assert.equal(before[10],0)
     assert.ok(before[11]>0)
     eq(before[2]+before[4],before[6])
     eq(before[3]+before[5],before[7])
     assert.ok(before[6]<before[8]&&before[7]>=before[9])
     await q(routes).scrollIntoViewIfNeeded()
     await frame(scene+'-ranking',!shotDetails)
     await tap('.ds-ranks button[data-motion=out]')
     const switched=await rows()
     assert.equal(switched[11],0)
     assert.ok(switched[10]>0)
     await tap('.ds-rank-products summary')
     const linear=await q('.ds-rank-products tr:has(td)').evaluateAll(list=>
       list.map(r=>[...r.querySelectorAll('td')].map(t=>+t.dataset.value)))
     assert.equal(linear.length,12)
     linear.forEach(([x,w,y])=>eq(x*w,y))
     eq(linear.reduce((s,v)=>s+v[2],0),switched[1]-switched[0])
     await q('.ds-rank-products').scrollIntoViewIfNeeded()
     await frame(scene+'-router',!shotDetails)
     await close()
     await tap(travel)
     await mode(1)
     await tap('.ds-unmute-expert')
   }
   await tap('.ds-other-sentence')
   await openGap()
   await frame('context')
   await tap('.ds-leaders button',1)
   await q('.ds-deep-words').waitFor()
   await tap(travel,0)
   await mode(1)
   await tap('.ds-other-sentence')
   await tap(travel,1)
   await mode(2)
   if(shotDetails){
     for(const id of [0,1,2,14,19,20,24,25,39]){
       await set(play,id)
       await frame('layer-'+id)
     }
   }
   console.log(key,stats.experiments.length,Math.min(...stats.heights),JSON.stringify(stats.warnings).slice(0,710))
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
