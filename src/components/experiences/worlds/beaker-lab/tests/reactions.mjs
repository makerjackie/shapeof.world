/** Isolated browser walk. Exercise real controls and keys, never the model. */
import assert from 'node:assert/strict'
import { host, open, close, save, shot, report } from './browser.mjs'
const browser = await host(process.env.QA_BROWSER || 'chrome')
const cases = process.argv.slice(2)
if (!cases.length) cases.push('desk','touch','tour','small')
const ids = ['lime','copper','iron','silver','neutral','plate','chalk','oxygen']
const counts = [16,16,24,8,8,8,16,8]
const expected = ['0.000','0.080','0.080','0.080','7.00','0.080','0.080','0.040']
async function run(name) {
  const tour = name==='tour', small = name==='small'
  const mobile = name!=='desk'
  const locale = name==='touch' || small ? 'en' : 'zh'
  const dims = small ? {width:568,height:320} : mobile ? {width:390,height:844,dpr:2} : {width:1440,height:900}
  const page = await open(browser,{...dims,mobile,locale,reduce:tour||small,query:small?'quality=low':''})
  page.setDefaultTimeout(6500)
  const $ = s=>page.locator(s), hit = n=>mobile?n.tap():n.click()
  const wait=ms=>page.waitForTimeout(ms)
  const key=k=>page.keyboard.press(k)
  const state=(id,n)=>$('.bl-lab[data-state="'+id+'"]'+(n==null?'':'[data-n="'+n+'"]:not([data-busy])')).waitFor()
  const record=async label=>{
    await wait(170)
    const d=await shot(page,name+'-'+label)
    if(locale==='en') assert(!/[\u3400-\u9fff]/u.test(d.text),d.text)
    if(small)assert.equal(d.quality,'low')
    await save()
  }
  const tool=i=>hit($('.wk-tools button').nth(i))
  const action=i=>hit($('.wk-title .wk-action').nth(i))
  const next=()=>hit($('.wk-next'))
  const closeCard=()=>hit($('.wk-card-head button'))
  const pick=async id=>{ await hit($('.bl-choice-rx[data-rx="'+id+'"]')); await state(id,0) }
  try {
    await action(1)
    await record('picker')
    assert.equal(await $('.bl-choice-rx').count(),8)
    await pick('lime')
    if (tour) {
      for (let i=0;i<ids.length;i++) {
        const id=ids[i]
        if (i) { await next(); await state(id,0) }
        await next()
        if (!i) { await state(id,8);await record('peak');await next() }
        await state(id,counts[i])
        await record(id)
        assert((await $('.bl-sample').innerText()).includes(expected[i]),id)
        console.log(name,id,counts[i],await $('.bl-sample').innerText())
      }
      return
    }
    if (small) {
      for(const [i,id] of ids.entries()) {
        if(i){await action(1);await pick(id)}
        await action(0);await state(id,1)
        await record(id)
        await hit($('.bl-sample')); await record(id+'-facts'); await closeCard()
        await hit($('.wk-pin')); await $('.wk-transport').waitFor(); await record(id+'-micro')
        await action(0)
      }
      return
    }
    await next(); await $('.bl-lab[data-busy]').waitFor()
    await wait(600); await key('p')
    const n=await $('.bl-atlas').getAttribute('data-n')
    await wait(500);assert.equal(await $('.bl-atlas').getAttribute('data-n'),n)
    await key('p');await state('lime',8);await wait(450)
    await tool(3); await record('peak')
    await next(); await state('lime',16); await wait(1300)
    await key('p');await record('clear')
    const pair=mobile?$('.bl-swap'):$('.bl-sample')
    assert.match((await pair.allInnerTexts()).join('|'),/0\.000.*0\.080/s)
    if(mobile) {
      await hit($('.bl-swap button').last());await state('lime',8)
      await hit($('.bl-swap button').first());await state('lime',16)
    }
    await hit($('.wk-pin'));await $('.wk-transport').waitFor();await wait(870)
    await $('.wk-transport input').press('End');await record('ions')
    await action(0);await wait(840);await state('lime',16)
    await key('z');await state('lime',15);await record('undo')
    await tool(4)
    await record('facts')
    await hit($('.wk-card .wk-tabs').first().locator('button').last())
    assert.match(await $('.bl-reaction-equation').innerText(),/Ca\(HCO₃\)₂/)
    await $('.wk-card input[type="range"]').press('Home')
    await state('lime',0)
    for(let i=0;i<4;i++)await $('.wk-card input[type="range"]').press('ArrowRight')
    await state('lime',4)
    assert.match(await $('.bl-plot').innerText(),/0\.040/)
    await hit($('.wk-card .wk-tabs').last().locator('button').first())
    assert.equal(await $('.bl-atlas').getAttribute('data-stock'),'4')
    await closeCard();await wait(380)
    await page.reload({waitUntil:'domcontentloaded'});await state('lime',4)
    assert.equal(await $('.bl-atlas').getAttribute('data-stock'),'4')
    await action(1); await pick('neutral')
    await next(); await state('neutral',8)
    assert.match(await $('.bl-sample').innerText(),/7\.00/)
    await tool(4)
    await hit($('.wk-card button').filter({hasText:'BTB'}))
    assert.equal(await $('.bl-atlas').getAttribute('data-dye'),'false')
    await closeCard(); await key('d'); await state('neutral',9)
    assert.match(await $('.bl-sample').innerText(),/10\./)
    await record('no-dye')
    await action(1); await pick('plate')
    await next();await state('plate',8);await wait(1020);await record('plate')
    await page.goBack();await state('neutral',9)
    await page.goForward();await state('plate',8)
    await tool(0);await state('snow')
    await action(0);await $('.bl-sample').waitFor()
    await tool(0)
    await hit($('.wk-card .wk-action').last())
    await pick('chalk');await key('d');await state('chalk',1);await key('s');await record('gas')
    // Returning to a suspended flight resumes the drop at its original
    // location. Do not count that drop until it crosses the liquid surface.
    await tool(0);await state('snow')
    await $('.bl-lab:not([data-busy]) .bl-sample').waitFor()
    assert.match(await $('.bl-sample').innerText(),/2\.83/)
    console.log('PASS',name)
  } catch(err) {
    console.error(name,page.url(),(await $('.bl-lab').innerText()).slice(0,650))
    await shot(page,name+'-error')
    throw err
  } finally { await save(); await close(page) }
}
let failed=false
try {
  for(const c of cases) try {await run(c)} catch(e){failed=true;console.error(e)}
} finally {await browser.close();await save()}
console.log('problems',report.errors.slice(-5),'reporting',report.reporting,'outside',report.external)
assert.equal(report.errors.length+report.reporting.length+report.external.length,0)
assert(!failed)
