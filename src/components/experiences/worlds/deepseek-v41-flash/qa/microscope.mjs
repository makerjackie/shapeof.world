/** Audit the human-readable graph, not an imported copy of its implementation. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'
const results={},frames={}
const browser=await launch()
const locales=[['desktop','zh'],['phone','en'],['panel','zh'],['small','en']]
const all=process.env.DS12_LAYOUTS?.split(',').map(v=>v.split('-'))??locales
const byWord = {
  zh:[['派','36.7%','14.7%','皮'],['公司','39.4%','6.5%','品牌']],
  en:[['▁downstream','47.5%','7.4%','▁upstream'],['▁branch','41.9%','18.0%','▁before']],
}
const closeTo=(a,b,t=1e-4)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const number=s=>Number(s.replace(/−/g,'-'))
async function exercise([device,lang]){
  const weak=device==='small'
  const key=device+'-'+lang+(weak?'-soft':'')
  const result=results[key]={units:[],topics:[],points:[],ops:[],bends:[],panels:[],warnings:[]}
  const touch=device!=='desktop'
  const page=await prepare(browser,device,{lang,weak,muted:true,reduced:true,dpr:device==='phone'?2:1})
  const q=s=>page.locator(s)
  const hit=target=>touch?target.tap():target.click()
  const tap=(s,i=0)=>hit(q(s).nth(i))
  const wait=ms=>page.waitForTimeout(ms)
  const at=async name=>q('.ds41[data-at='+name+'] canvas[data-renderer]').waitFor()
  const speed=q('.ds-bench .wk-transport input')
  const set=async(i,slider=speed)=>{
    await slider.fill(String(i))
    assert.equal(await slider.inputValue(),String(i))
  }
  const open=async (s='.ds-caption button:not(.wk-pin)')=>{
    await tap(s)
    await q('.ds-dialog[open]').waitFor()
  }
  const close=async()=>{
    await tap('.ds-dialog .wk-card-head button')
    await q('.ds-dialog[open]').waitFor({state:'hidden'})
  }
  const frame=async name=>{
    const tag=key+'-'+name
    await shot(page,tag,145)
    frames[tag]=await rects(page)
  }
  const enlarge=async label=>{
    const original=await rects(page)
    const toggle='.ds41-tools .wk-tools button'
    await tap(toggle)
    const next=await rects(page)
    await frame(label+'-large')
    assert.equal(await q('.ds41').getAttribute('data-lens'),'true')
    if(touch && next.extent[1]>next.extent[0])assert.ok(next.scene[3]>original.scene[3]+40,label)
    result.panels.push({label,before:original.scene,after:next.scene})
    await tap(toggle)
  }
  const check=async (label,live=false)=>{
    const row=await page.evaluate(()=>{
      const scope=document.querySelector('.ds-dialog[open]')??document.querySelector('.ds41')
      const boxes=[scope,...scope.querySelectorAll('.wk-card,.wk-card-head,.wk-card-body,button,code,table,.ds-chips,.ds-probe,.ds-stations,.ds-assembly,.ds-eval,label,output,.ds-range,.ds-outcome,.ds-impact,.ds-runline')]
      return {
        bad:boxes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+4&&!n.classList.contains('wk-pin')).map(n=>[n.tagName,n.className,n.scrollWidth-n.clientWidth,n.textContent.slice(0,42)]),
        text:scope.innerText,
        visible:document.querySelector('.ds-viewport')?.clientHeight,
        width:document.documentElement.scrollWidth-innerWidth,
      }
    })
    assert.doesNotMatch(row.text,/undefined|NaN|Infinity|\[object Object\]/)
    if(lang==='en')assert.doesNotMatch(label==='topic-tokenize'?row.text.replace('“苹果” has ID 19416',''):row.text,/[\u4e00-\u9fff]/u,label)
    assert.ok(row.width<=2)
    if(live && row.visible<=64)result.warnings.push([label,'too small',row.visible])
    if(row.bad.length)result.warnings.push([label,...row.bad])
    return row.text
  }
  page.setDefaultTimeout(6600)
  try {
    await openWorld(page,lang)
    await tap('.ds-enter-machine')
    await at('machine')
    await frame('map')
    await enlarge('map')
    assert.equal(await speed.getAttribute('max'),'45')
    for(let i=0;i<46;i++){
      await set(i)
      const text=await check('module-'+i,true)
      result.units.push((await q('.ds41 .wk-title h2').innerText()).trim())
      if(i>=3&&i<43)assert.ok(text.includes('L'+(i-3)),i+' '+text.slice(0,90))
      if([0,1,2,4,17,23,28,42,43,44,45].includes(i)){
        if([1,17,45].includes(i))await frame('component-'+i)
        await open('.ds-budget')
        const count=await q('.ds-dialog .ds-stations button').count()
        assert.equal(count,({0:3,1:6,2:4,43:3,44:3,45:5})[i]??9)
        await tap('.ds-inventory-table > summary')
        await check('budget-'+i)
        if(i===17) {
          await q('.ds-breakdown').first().evaluate(el=>el.scrollIntoView({block:'center'}))
          await frame('budget')
        }
        await close()
      }
    }
    await tap('.ds-jump button[data-unit="17"]')
    await tap('.ds-bench .wk-action')
    await at('board')
    for(let i=0;i<9;i++){
      await set(i)
      await check('board-'+i,true)
      if([1,3,7].includes(i))await frame('board-'+i)
    }
    await set(7)
    await enlarge('board')
    await open('.ds-operators')
    await frame('board-inside')
    await tap('.ds-library > summary')
    const topics=await q('.ds-library [data-topic]').evaluateAll(nodes=>nodes.map(n=>n.dataset.topic))
    assert.equal(new Set(topics).size,45)
    await close()
    const focus=['rope','yarn','silu','swiglu','route','sigmoid','gelu','relu','rms','candidate','window','mhc','sinkhorn','attend','softmax','precision','draft','verify','weightPrecision']
    for(const id of device==='desktop'||device==='phone'?topics:focus) {
      await open('.ds-operators')
      await tap('.ds-library > summary')
      await tap('.ds-library [data-topic="'+id+'"]')
      await q('.ds-dialog .ds-formula').waitFor()
      const allInputs=q('.ds-probe input')
      const kind=await q('.ds-probe').count()?await q('.ds-probe').getAttribute('data-probe'):null
      if(!touch)assert.ok(await q('.ds-back-facts').evaluate(n=>n===document.activeElement))
      const formula=await q('.ds-formula').innerText()
      assert.ok(formula.length>3)
      assert.ok(await q('.ds-locate button:enabled').count()>0,id)
      if(kind){
        const last=await allInputs.count()
        for(let i=0;i<last;i++){
          const field=allInputs.nth(i)
          for(const a of ['min','max'])await set(Number(await field.getAttribute(a)),field)
        }
        if(id==='silu'){
          await set(-1,allInputs.first())
          assert.match(await q('.ds-probe').innerText(),/−0\.26894/)
        }
        if(id==='rope'){
          await set(1,allInputs.nth(0))
          await set(0,allInputs.nth(1))
          await set(0,allInputs.nth(2))
          const txt=await q('.ds-graph').textContent()
          assert.match(txt,/0\.54030/)
          assert.match(txt,/0\.84147/)
          await set(14,allInputs.nth(2))
          assert.match(await q('.ds-eval b').innerText(),/160000/)
        }
        if(id==='window'){
          await tap('.ds-probe .ds-chips button',2)
          assert.match(await q('.ds-probe code').innerText(),/\[1, 128\]/)
          assert.equal(await q('.ds-window [data-full=true]').count(),128)
        }
        if(id==='sinkhorn'){
          const values=await q('.ds-matrix th').allInnerTexts()
          assert.equal(values.length,8)
          for(const x of values)closeTo(number(x),1,.02)
        }
        if(['rope','silu','swiglu','sinkhorn','window','rms','sink'].includes(id)){
          await q('.ds-probe').evaluate(n=>n.scrollIntoView({block:'center'}))
          await frame('formula-'+id)
        }
      }
      await check('topic-'+id)
      const links=await q('.ds-locate [data-layer]:enabled').count()
      if(id==='silu')assert.equal(links,40)
      if(id==='engram')assert.equal(links,2)
      result.topics.push({id,kind,links})
      await tap('.ds-back-facts')
      await q('.ds-dialog .ds-library').waitFor({state:'attached'})
      await close()
    }
    await open('.ds-operators')
    await tap('.ds-dialog .ds-chips [data-topic=silu]')
    await tap('.ds-locate [data-layer="25"]')
    await at('board')
    assert.equal(await speed.inputValue(),'7')
    assert.match(await q('.ds-return-model').innerText(),/L25/)
    await tap('.ds-bench .wk-action')
    await at('neurons')
    assert.equal(await speed.inputValue(),'17')
    await frame('expert')
    await enlarge('expert')
    await tap('.ds-return-path')
    await at('flow')
    for(let i=0;i<13;i++){
      await set(i)
      await check('flow-'+i,true)
      await open('.ds-flow-vector')
      await check('flow-facts-'+i)
      result.points.push(await q('.ds-dialog .ds-values').innerText())
      if([2,4].includes(i)){
        await tap('.ds-attention-lines summary')
        assert.ok(await q('.ds-attention-lines button').count()>=4)
      }
      await close()
    }
    await set(6)
    await frame('route')
    await enlarge('route')
    await tap('.ds-head')
    await at('neurons')
    for (let i=0;i<21;i++){
      await set(i)
      if([0,2,5,13,14,16,17,18,19,20].includes(i))await frame('op-'+i)
      const t=await check('op-'+i,true)
      assert.ok(t.includes((i+1)+' / 21'))
      await open('.ds-wire')
      const e=await q('.ds-equation').innerText()
      const selections=q('.ds-selectors input')
      const nodes=selections.first(), edges=selections.nth(1)
      const nu=Number(await nodes.getAttribute('max'))+1, ne=Number(await edges.getAttribute('max'))+1
      assert.ok(nu>=2&&ne>=2)
      for(const n of [0,nu-1]) await set(n,nodes)
      for(const n of [0,ne-1]) await set(n,edges)
      assert.ok(await q('.ds-terms [aria-pressed=true]').count())
      await check('ops-facts-'+i)
      result.ops.push({i,e,nu,ne})
      await close()
    }
    await set(19)
    await enlarge('head')
    const bench='.ds-bench .wk-tabs button'
    for (const n of [0,1]) {
      if(await q(bench).nth(n).getAttribute('aria-pressed')!=='true')await tap(bench,n)
      const [word,before,after,top]=byWord[lang][n]
      const term=await q('.ds-wire').innerText()
      const baseline=await q('.ds-outcome').innerText()
      assert.ok(baseline.includes(word)&&baseline.includes(before),baseline)
      await frame('full-'+n)
      await tap('.ds-cut')
      const cut=await q('.ds-outcome').innerText()
      assert.ok(cut.includes(word)&&cut.includes(after)&&(cut.includes(top)||(await q('.ds41 .wk-title').innerText()).includes(top)),cut)
      assert.notEqual(await q('.ds-wire').innerText(),term)
      await frame('cut-'+n)
      await open('.ds-outcome')
      await frame('inspect-cut-'+n)
      await check('after-cut-'+n)
      const table=await q('.ds-terms tbody tr').evaluateAll(nodes=>nodes.map(tr=>[...tr.children].map(td=>td.innerText)))
      assert.equal(table.length,13)
      const contribution=table.reduce((v,[_name,x,y,z])=>{
        closeTo(number(x)*number(y),number(z),.00045)
        return v+number(z)
      },0)
      const logits=await q('.ds-before-after tbody tr').evaluateAll(nodes=>nodes.map(tr=>[...tr.children].map(td=>td.innerText)))
      assert.equal(logits.length,6)
      const affected=logits.find(x=>x[0]===word)
      closeTo(contribution,number(affected[1]),.0013)
      const z=logits.map(x=>Math.exp(number(x[1])))
      const total=z.reduce((a,b)=>a+b,0)
      logits.forEach((x,i)=>closeTo(z[i]/total,parseFloat(x[3].replace('<',''))/100,.0011))
      const meter=q('.ds-terms').first()
      await meter.evaluate(el=>el.scrollIntoView({block:'center'}))
      await frame('terms-'+n)
      await close()
      await wait(280)
      const state=new URL(page.url()).searchParams.get('s')
      assert.match(state,/op:head/)
      assert.match(state,/n:[^,]+\.0/)
      await page.reload({waitUntil:'domcontentloaded'})
      await at('neurons')
      assert.equal(await q('.ds-outcome').innerText(),cut)
      await tap('.ds-cut')
      assert.equal(await q('.ds-wire').innerText(),term)
      assert.equal(await q('.ds-outcome').innerText(),baseline)
      await tap('.ds-cut')
      await tap('.ds41-tools .wk-tools button:nth-last-child(3)')
      assert.equal(await q('.ds-outcome').innerText(),baseline)
      result.bends.push({state,baseline,cut,contribution,logits})
    }
    await tap('.ds-return-path')
    await at('flow')
    const play='.ds-bench .wk-transport button'
    await tap(play)
    await q('.wk-transport button[aria-label="'+(lang==='zh'?'暂停':'Pause')+'"]').waitFor()
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true})
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await wait(1970)
    assert.equal(await speed.inputValue(),'0')
    await page.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(()=>document.querySelector('.wk-transport input').value==='1')
    await tap(play)
    await wait(1900)
    assert.equal(await speed.inputValue(),'1')
    await tap(play)
    await page.waitForFunction(()=>document.querySelector('.wk-transport input').value==='2')
    await set(5)
    await wait(1900)
    assert.equal(await speed.inputValue(),'5')
    result.playback=true
    result.finished=true
    console.log(key,'complete',result.units.length,result.topics.length,result.points.length,result.ops.length,result.bends.length,JSON.stringify(result.warnings.slice(0,3)))
    if(result.warnings.length)issues.push({key,warning:result.warnings.slice(0,4)})
  } catch(e) {
    await frame('error').catch(()=>{})
    throw e
  } finally { await page.context().close() }
}
try {
  for(const args of all){
    try {await exercise(args)}
    catch(e){issues.push({tag:args.join('-'),error:e.stack.slice(0,900)});console.error(args.join('-'),e.stack.slice(0,650))}
    if(process.env.DS12_FAST && issues.length)break
  }
} finally {
  await report({results,frames})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
