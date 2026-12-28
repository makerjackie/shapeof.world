/** Recalculate the numbers a visitor can actually read. No model imports. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, report, issues, traffic, logs } from './browser.mjs'

const result = {}
const sum = values => values.reduce((a,b) => a+b, 0)
// The inspector prints at most eight significant figures per value.
const near = (a,b) => assert.ok(Math.abs(a-b) < 2e-6, a+' vs '+b)
function check(rows,lang) {
  const v = Object.fromEntries(rows.map(r => [r.op, r.values]))
  assert.equal(Object.keys(v).length, rows.length)
  for (const [i,r] of rows.entries()) {
    assert.equal(Number(r.title.split(' · ')[0]),i)
    assert.equal(/[\u4e00-\u9fff]/u.test(r.title+r.note),lang==='zh',r.op)
    assert.ok(r.source && r.note && r.unit.includes(r.op), r.op)
    assert.ok(r.values.every(Number.isFinite),r.op)
    assert.equal(r.overflow,0,r.op)
  }
  if (v.tokenizer) assert.equal(v.tokenizer[0],v.input[0])
  assert.equal(v.embedding.length,12)
  assert.equal(v.hidden.length,12)
  assert.equal(v.encoder.length,12)
  assert.equal(v.globalKey.length,12)
  assert.equal(v.globalValue.length,12)
  assert.equal(v.logits.length,6)
  assert.equal(v.ngram.at(-1),v.input[0])
  assert.ok(v.memoryGate[0]>=0 && v.memoryGate[0]<=1)
  for (const [i,x] of v.buckets.entries()) assert.ok(x >= [0,31,68][i] && x < [31,68,109][i])
  near(sum(v.attention),1)
  const top=v.scores.map((x,i)=>[i,x+v.bias[i]]).sort((a,b)=>b[1]-a[1]).slice(0,2)
  assert.deepEqual(v.selected,top.map(([id])=>id))
  near(sum(v.weights),1.5)
  const mass=sum(v.selected.map(i=>v.scores[i]))
  v.selected.forEach((x,i)=>near(v.weights[i],1.5*v.scores[x]/mass))
  if(v.plan_image_grid) {
    const [width,height,h,w,n]=v.plan_image_grid
    assert.equal(width%14+height%14,0)
    assert.equal(n,(w+1)*h+2)
    assert.equal(n,v.imageSlots[0])
    assert.equal(v.merge_image_embeddings[0],129264)
  }
  if(v.distribution) {
    const prob=v.distribution.filter((_,i)=>i%2)
    near(sum(prob),1)
    const high=Math.max(...v.logits)
    const exp=v.logits.map(x=>Math.exp((x-high)/v.temperature[0])).sort((a,b)=>b-a)
    prob.forEach((x,i)=>near(x,exp[i]/sum(exp)))
    if(v.draw) {
      let u=v.draw[1]
      const index=prob.findIndex(p=>(u-=p)<0)
      assert.equal(v.distribution[2*index],v.draw[2])
    }
  }
  if(v.lookupRows) assert.equal(v.lookupRows.length,24)
  if(v.workedGate) {
    assert.equal(v.workedGate.length,24)
    const s=v.workedGate.filter((_,i)=>i%4===1)
    const w=v.workedGate.filter((_,i)=>i%4===3)
    near(sum(w),1.5)
    w.forEach((x,i)=>near(x,1.5*s[i]/sum(s)))
  }
  return v
}

const browser = await launch()
try {
  for (const [device,lang] of [['desktop','zh'],['small','en'],['phone','zh']]) {
    const page=await prepare(browser,device,{lang,fresh:true})
    page.setDefaultTimeout(10000)
    const key=device+'-'+lang
    const out=result[key]=[]
    const q=s=>page.locator(s)
    const hit=target=>device==='desktop'?target.click():target.tap()
    const press=sel=>hit(q(sel).first())
    try {
      await openWorld(page,lang)
      await shot(page,key+'-fresh',850)
      await press('.ds-sentence [data-end]')
      await hit(q('.ds-runline .wk-tabs button').nth(1))
      const chapters=['context','crop','merge','machine','board','ced','sparse','moe','engram','flow','neurons','sample','again']
      for(const [idx,at] of chapters.entries()) {
        if(idx>0) {
          await press('.wk-next')
          await q('.ds41[data-at='+at+'][data-shown=false]').waitFor()
          await press('.wk-next')
        }
        await q('.ds41[data-at='+at+'][data-shown=true]').waitFor()
        await press('.ds-caption button:not(.wk-pin)')
        await hit(q('.ds-dialog summary').filter({hasText:/逐步数值|Step-by-step values/}))
        await q('.ds-record').first().waitFor()
        // Open the first entry with the real pointer, then test all rows together at maximum height.
        await press('.ds-record > summary')
        await q('.ds-record[open] code').first().waitFor()
        await q('.ds-record').evaluateAll(els=>els.forEach(x=>{x.open=true}))
        await page.waitForTimeout(140)
        const rows=await q('.ds-record').evaluateAll(els=>els.map(el=>{
          const [unit,values]=[...el.querySelectorAll('code')].map(c=>c.textContent)
          return {op:el.dataset.operation, title:el.querySelector('summary').innerText,
            note:el.querySelector('p').innerText, source:el.querySelector('.ds-proof').innerText,
            unit, values:values==='∅'?[]:values.trim().split(/\s+/).map(Number),
            overflow:Math.max(0,...[el,...el.querySelectorAll('code,summary,p')].map(node=>node.scrollWidth-node.clientWidth-3))}
        }))
        const v=check(rows,lang)
        if(at==='context') assert.equal(v.input[0],lang==='zh'?19416:6939)
        if(at==='crop') assert.equal(v.imageSlots[0],197)
        if(at==='ced') assert.equal(v.boundedReplay[1],128)
        if(at==='moe') assert.ok(v.workedGate)
        if(at==='engram') assert.ok(v.lookupRows)
        if(at==='sample') assert.ok(v.draw)
        const focus={moe:'workedGate',engram:'lookupRows',sample:'distribution',merge:'imagePrefix',context:'buckets'}[at]
        if(focus) {
          await q('.ds-record[data-operation='+focus+']').evaluate(el=>el.scrollIntoView({block:'center'}))
          await shot(page,key+'-'+at+'-trace',160)
        }
        out.push({at,operations:rows.map(r=>r.op),inputs:v.prefix,attn:sum(v.attention)})
        await press('.ds-dialog button')
        await q('.ds-dialog[open]').waitFor({state:'hidden'})
      }
      // Change locale with the site's own controls. Check both address forms, the
      // current experiment, the no-analytics flag and each language's own token.
      await openWorld(page,lang,'at:context,shown:1,scene:1,future:1')
      for(const target of [lang==='zh'?'en':'zh',lang]) {
        if(await q('.locale-toggle:visible').count()) {
          await press('.locale-toggle:visible')
          await press('.locale-menu-item[aria-checked=false]')
        } else {
          await press('[aria-controls="experience-more-deepseek-v41-flash"]:visible')
          await press('.experience-more-narrow-only[lang]:visible')
        }
        const name=(target==='zh'?'/zh/':'/')+'deepseek-v41-flash'
        await page.waitForURL(url=>url.pathname===name,{waitUntil:'domcontentloaded',timeout:22000})
        await q('.ds41[data-language='+target+'][data-at=context] canvas[data-renderer]').waitFor()
        const url=new URL(page.url())
        assert.equal(url.searchParams.get('qa'),'1')
        assert.match(await q('.ds-caption').innerText(),/ΔH 0\.000/)
        assert.match(await q('.ds-sentence [data-end]').getAttribute('aria-label'),target==='zh'?/19416/:/6939/)
        await shot(page,key+'-to-'+target,620)
      }
      console.log(key,out.length,'inspections',sum(out.map(r=>r.operations.length)),'expanded records, 2 locale switches')
    } catch(e) {
      issues.push({key,completed:out.length,error:e.stack?.slice(0,540)||e.message})
      await shot(page,key+'-error',200).catch(()=>{})
    } finally { await page.context().close() }
  }
} finally {
  await report({result,version:browser.version()})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
assert.equal(logs.filter(o=>o.status>=400).length,0)
