/** Exercise direct links, tall and wide layouts, the inspector and actual document reentry. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, rects, report, traffic, issues, logs } from './browser.mjs'
const browser = await launch()
const results = {}
const configs=[
 ['desktop','zh',false,[{width:1440,height:900},{width:1280,height:720}]],
 ['small','en',false,[{width:320,height:568},{width:667,height:375}]],
 ['short','zh',true,[{width:375,height:667},{width:740,height:360}]],
]
const cases=[
 ['tokens',''],
 ['context','at:context,scene:1,shown:1,future:1,focus:1'],
 ['crop','at:crop,scene:1,crop:58,shown:1'],
 ['merge','at:merge,crop:58,shown:1,patch:32,marker:2'],
 ['machine','at:machine,layer:14,shown:1'],
 ['board','at:board,layer:25,u:-1.7,shown:1'],
 ['ced','at:ced,shown:1,long:1,split:129,cached:1'],
 ['sparse','at:sparse,shown:1,layer:25,cursor:1048575'],
 ['moe','at:moe,shown:1,bias:-2,expert:383'],
 ['engram','at:engram,shown:1,scene:1,layer:1'],
 ['flow','at:flow,f:4,image:1,crop:58,shown:1'],
 ['neurons','at:neurons,op:head,n:-1.8.0.-1.-1.0.0,shown:1'],
 ['sample','at:sample,shown:1,c:1,m:1,temp:0,seed:4294967295'],
 ['again','at:again,shown:1,t:'+'012345'.repeat(10)+'0123,scene:1,focus:1'],
 ['tokens','at:unavailable,layer:nothing,c:53599,scene:NaN,patch:Infinity,t:bad,cut:10,cursor:1e33'],
]
try {
for(const [device,lang,weak,sizes] of configs) {
  const page=await prepare(browser,device,{lang,muted:true,reduced:true,weak})
  page.setDefaultTimeout(11000)
  const q=sel=>page.locator(sel)
  const tag=device+'-'+lang
  const out=results[tag]=[]
  const writes=[]
  page.on('request',r=>{ if(!['GET','HEAD'].includes(r.method()))writes.push([r.method(),new URL(r.url()).pathname]) })
  const isMobile=device!=='desktop'
  const hit=loc=>isMobile ? loc.tap() : loc.click()
  const press=async sel=>hit(q(sel).first())
  const stage=async name=>{
    await q('.ds41[data-at="'+name+'"] canvas[data-renderer]').waitFor({timeout:16000})
    await q('.wk-next').waitFor()
    assert.equal(await q('.ds41 canvas').count(),1)
    assert.equal(await q('.ds41').getAttribute('data-language'),lang)
    assert.equal(await q('.ds41 canvas').getAttribute('data-renderer'),weak?'canvas2d':'webgl2')
  }
  try {
    let i=0
    for (const [at,s] of cases) {
      i++
      await page.setViewportSize(sizes[0])
      await openWorld(page,lang,s)
      await stage(at)
      await page.waitForTimeout(240)
      const first=await rects(page)
      assert.doesNotMatch(first.text,/NaN|undefined|Infinity/)
      assert.equal(first.extent[2],sizes[0].width)
      assert.ok(first.scene[3]>65)
      if(at==='tokens')assert.ok(first.text.includes(lang==='zh'?'19416':'6939'))
      if(at==='context')assert.match(await q('.ds-caption').innerText(),/ΔH 0\.000/)
      if(at==='crop')assert.equal(await q('.ds-bench input[type=range]').inputValue(),'58')
      if(at==='merge')assert.match(first.text,/197/)
      if(at==='sparse')assert.equal(await q('.ds-bench input[type=range]').first().inputValue(),'1048576')
      if(at==='moe')assert.match(first.text,/#383/)
      if(at==='engram')assert.match(first.text,lang==='zh'?/911,829/:/7,756,852/)
      if(at==='sample')assert.equal(await q('.ds-seed input').inputValue(),'4294967295')
      if(at==='again')assert.equal(await q('.ds-joined [data-fresh]').count(),64)
      await press('.ds-caption button:not(.wk-pin)')
      await q('.ds-dialog[open]').waitFor()
      // Expanding the numeric trace mounts additional nested details. Keep only
      // the stable, top-level controls to avoid accidentally tapping a child.
      const summaries=q('.ds-dialog .wk-card-body > details > summary')
      assert.ok(await summaries.count()>=4)
      for (const d of await summaries.all()) {
        if(!(await d.evaluate(x=>x.parentNode.open))) {
          await hit(d)
          await d.locator('..').evaluate(x=>x.open).then(open=>assert.ok(open))
        }
      }
      await q('.ds-dialog .ds-record').first().waitFor()
      await hit(q('.ds-dialog .ds-record > summary').last())
      await q('.ds-record[open] code').first().waitFor()
      await q('.ds-dialog a').last().scrollIntoViewIfNeeded()
      const facts=await q('.ds-dialog').innerText()
      assert.ok(facts.includes('314113f8a7dadb388215396ba5fbee2c610a04d6'))
      assert.doesNotMatch(facts,/NaN|undefined|Infinity/)
      const measured=await page.evaluate(()=>[...document.querySelectorAll('.ds-dialog, .ds-dialog .wk-card, .ds-dialog .wk-card-body, .ds-dialog table, .ds-dialog pre, .ds-dialog code')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+4).map(el=>[el.className||el.nodeName,el.scrollWidth-el.clientWidth]))
      await q('.ds-dialog .wk-card').evaluate(element=>{element.scrollTop=0})
      await shot(page,tag+'-'+i+'-'+at+'-data',140)
      if(measured.length) issues.push({tag,at,overflow:measured})
      await press('.ds-dialog button')
      await q('.ds-dialog[open]').waitFor({state:'hidden'})
      await page.setViewportSize(sizes[1])
      await page.waitForTimeout(290)
      const rotated=await rects(page)
      await shot(page,tag+'-'+i+'-'+at+'-turned',100)
      assert.equal(rotated.extent[2],sizes[1].width)
      assert.ok(rotated.scene[2]>100&&rotated.scene[3]>65)
      await stage(at)
      const url=page.url()
      const start=Date.now()
      await page.goto('about:blank')
      assert.equal(await q('.ds41').count(),0)
      await page.goBack({waitUntil:'domcontentloaded',timeout:20000})
      await stage(at)
      assert.equal(page.url(),url)
      const ms=Date.now()-start
      out.push({at,first,measured,rotated,ms})
      console.log(tag,at,'returned',ms,'ms',measured.length?'data: '+JSON.stringify(measured):'')
    }
    assert.deepEqual(writes,[])
  } catch(e) {
    issues.push({tag,error:e.message.slice(0,660)})
    await shot(page,tag+'-error',100).catch(()=>{})
    if(process.env.DS12_FAST)break
  } finally { await page.context().close() }
}
} finally {
  await report({results,version:browser.version()})
  await browser.close()
}
assert.equal(issues.length,0)
assert.deepEqual(traffic,{metrics:0,outside:0})
assert.equal(logs.filter(o=>o.status>=400).length,0)
