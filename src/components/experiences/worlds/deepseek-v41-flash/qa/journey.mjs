/** Play the actual UI. All files and clipboard targets are transient fixtures. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, rects, report, issues, traffic, id, origin } from './browser.mjs'

const browser = await launch()
const frames = {}, results = {}
async function journey(device, lang, weak) {
  const touch = device !== 'desktop', en = lang === 'en'
  const page = await prepare(browser,device,{lang, muted:true, weak, reduced:true, dpr:touch?2:1})
  page.setDefaultTimeout(6500)
  const key = device+'-'+lang+(weak?'-fallback':'')
  const checks = results[key] = {}
  const writeTraffic = []
  page.on('request',req=>{if(!['GET','HEAD'].includes(req.method())) writeTraffic.push({method:req.method(),path:new URL(req.url()).pathname})})
  await page.addInitScript(()=>{
    window.copied = ''
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText:async s=>{window.copied=s}}})
    window.reads = []
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (source,...args) {
      if (source instanceof HTMLCanvasElement && source.closest('.ds41')) {
        window.reads.push(['drawImage', source.closest('.ds41').dataset.local || 'public',this.canvas.width,this.canvas.height])
      }
      return draw.call(this,source,...args)
    }
    for (const method of ['toDataURL','toBlob','captureStream']) {
      const encode = HTMLCanvasElement.prototype[method]
      if (!encode) continue
      HTMLCanvasElement.prototype[method] = function (...args) {
        if (this.closest('.ds41')) window.reads.push([method, this.closest('.ds41').dataset.local || 'public'])
        return encode.apply(this,args)
      }
    }
  })
  const q = sel => page.locator(sel)
  const tap = async (sel,n=0) => {
    const el = q(sel).nth(n)
    if (touch) await el.tap()
    else await el.click()
  }
  const text = sel => q(sel).innerText()
  const range = async (value,n=0) => {
    const input = q('.ds-bench input[type=range]').nth(n)
    await input.fill(String(value))
    assert.equal(await input.inputValue(),String(value))
  }
  const frame = async (name,delay=170) => {
    const tag = key+'-'+name
    await shot(page,tag,delay)
    frames[tag]=await rects(page)
  }
  const stage = async (at,shown) => {
    await q('.ds41[data-at="'+at+'"]'+(shown===undefined?'':'[data-shown="'+shown+'"]')).waitFor()
    checks.stages = [...(checks.stages || []),at]
  }
  const next = async (at,shown=false) => {await tap('.wk-next'); await stage(at,shown)}
  const inspect = async () => {await tap('.ds-caption button:not(.wk-pin)');await q('dialog.ds-dialog[open]').waitFor()}
  const esc = async () => {await page.keyboard.press('Escape');await q('dialog.ds-dialog[open],dialog.moment-card[open]').waitFor({state:'hidden'})}
  const state = () => new URL(page.url()).searchParams.get('s') || ''
  const snapshots = checks.captures = []
  const share = async name=>{
    const baseline = await page.evaluate(()=>window.reads.length)
    await page.evaluate(()=>{window.copied=''})
    await tap('.experience-share-button:visible')
    await q('.moment-card-preview img:not(.moment-card-placeholder)').waitFor({timeout:14000})
    await frame(name)
    await tap('.moment-card-actions .btn-secondary')
    await page.waitForFunction(()=>!!window.copied)
    const url = new URL(await page.evaluate(()=>window.copied))
    assert.equal(url.pathname,(en?'/':'/zh/')+id)
    assert.equal(url.origin,origin)
    assert.equal(url.searchParams.get('utm_campaign'),id)
    const stamps = await page.evaluate(i=>window.reads.slice(i), baseline)
    snapshots.push({name,stamps})
    const local = (await q('.ds41').getAttribute('data-local')) === 'true'
    if(local) assert.deepEqual(stamps,[], 'a private canvas reached capture')
    else assert.ok(stamps.some(([type,kind,w,h])=>type==='drawImage' && kind==='public' && w===1080 && h===918),
      'public image should reach the share card, got '+JSON.stringify(stamps))
    const packed=url.searchParams.get('s')
    assert.equal(url.searchParams.get('qa'),'1')
    await esc()
    return packed
  }

  try {
    await openWorld(page,lang)
    await stage('tokens',false)
    await page.waitForTimeout(550)
    checks.renderer = await q('.ds41 canvas').getAttribute('data-renderer')
    assert.equal(checks.renderer, weak?'canvas2d':'webgl2')
    const sharedId = en?6939:19416
    await tap('.ds-sentence [data-index="0"]')
    assert.doesNotMatch(await text('.ds-peek'),new RegExp(String(sharedId)))
    await tap('.ds-sentence [data-end]')
    await stage('tokens',true)
    assert.match(await text('.ds-peek'),new RegExp('ID '+sharedId))
    await tap('.ds-peek')
    const detail = await text('.ds-dialog')
    assert.ok(detail.includes(en?'20 62 61 6E 6B':'E8 8B B9 E6 9E 9C'))
    if(en) assert.ok(detail.includes('29762'))
    await frame('01-span')
    await page.keyboard.press('ArrowRight')
    await stage('tokens',true)
    await esc()
    await tap('.ds-bench .wk-tabs button',1)
    await stage('context',true)
    const label = () => q('.ds-reference').textContent()
    assert.equal(await label(),en?'River':'果篮')
    await frame('02-changed')
    const top = checks.first = await q('.ds-results button').allInnerTexts()
    assert.match(top[0],en?/downstream[\s\S]*47\.5%/:/派[\s\S]*36\.7%/)
    assert.match(top[1],en?/branch[\s\S]*41\.9%/:/公司[\s\S]*39\.4%/)
    await inspect()
    assert.match(await text('.ds-dialog'),new RegExp('ID '+sharedId))
    assert.match(await text('.ds-dialog'),/ΔE = 0\.000000/)
    assert.doesNotMatch(await text('.ds-dialog'),/ΔH = 0\.000000/)
    await frame('03-weights')
    const coordinates = async () => {
      await tap('.ds-coordinates summary')
      const values = await q('.ds-coordinates tbody tr').evaluateAll(rows => rows.map(row =>
        Array.from(row.querySelectorAll('td'),cell=>Number(cell.textContent))))
      assert.equal(values.length,12)
      for(const [a,b,d] of values) assert.ok(Math.abs(Math.abs(a-b)-d) < .00101)
      return values
    }
    const different = await coordinates()
    assert.ok(different.some(([a,b])=>a!==b))
    await q('.ds-coordinates table').evaluate(el=>el.scrollIntoView({block:'center'}))
    await frame('03b-coordinates')
    const vectors = await q('.ds-dialog code:visible').allInnerTexts()
    await esc()
    await tap('.ds-runline .ds-inline')
    assert.equal(await label(),en?'Before “.”':'加句号前')
    await frame('04-future')
    assert.deepEqual(await q('.ds-results button').allInnerTexts(),top)
    await inspect()
    assert.match(await text('.ds-dialog'),/ΔH = 0\.00000000/)
    assert.deepEqual(await q('.ds-dialog code:visible').allInnerTexts(),vectors)
    const matching = await coordinates()
    assert.ok(matching.every(([a,b,d],i)=>a===b && d===0 && different[i][0]===a))
    checks.reference={different,matching}
    await esc()
    await tap('.ds-runline .ds-inline')
    await q('.ds-bench .wk-slider').press('Home')
    await stage('context',true)
    assert.match(await text('.ds-caption'),/ΔH 0\.00/)
    const equal = await q('.ds-results button b').allInnerTexts()
    assert.equal(equal[0],equal[1])
    await frame('05-no-prefix')
    await tap('.ds41-tools button',1)
    assert.deepEqual(await q('.ds-results button').allInnerTexts(),top)
    await tap('.ds-results button',0)
    assert.deepEqual(await q('.ds-results button').allInnerTexts(),top)
    await tap('.ds-sentence button',1)
    assert.equal(await q('.ds-reference').count(),0)
    assert.doesNotMatch(await text('.ds-caption'),/ΔH/)
    await inspect()
    assert.equal(await q('.ds-coordinates').count(),0)
    const weights = await q('.ds-weights b').allInnerTexts()
    assert.ok(weights.slice(2).every(x=>x==='0.0%'))
    await esc()
    await tap('.ds-sentence [data-end]')
    checks.share = await share('06-share')
    assert.equal(checks.share,state())
    await next('crop')
    const previousState = checks.share
    await page.goBack({waitUntil:'domcontentloaded'})
    await stage('context',true)
    assert.equal(state(),previousState)
    await page.goForward({waitUntil:'domcontentloaded'})
    await stage('crop')
    assert.match(await text('.ds-measure'),/296/)
    await range(60)
    assert.match(await text('.ds-measure'),/184/)
    await range(58)
    assert.match(await text('.ds-measure'),/197/)
    await frame('07-crop')
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('crop',true)
    assert.equal(await q('.ds-bench .wk-slider').inputValue(),'58')
    await next('merge')
    assert.match(await text('.ds-formula'),/15 × \(12 \+ 1\) \+ 2/)
    await tap('.ds-bench .wk-action')
    await stage('merge',true)
    await range(180)
    for (const [i,slot] of [[0,0],[1,194],[2,195],[3,196]]) {
      await tap('.ds-bench .wk-tabs button',i)
      const value = await text('.ds-measure')
      assert.ok(value.includes('#'+slot)&&value.includes('type '+i)&&value.includes('129264'),value)
    }
    await frame('08-boundary')
    await inspect()
    assert.match(await text('.ds-dialog'),/Y′/)
    await frame('09-grid')
    await esc()
    await tap('.ds-bench .wk-tabs button',1)
    assert.match(await text('.ds-effect'),/ΔH [0-9.]+/)
    await tap('.ds-effect')
    assert.match(await text('.ds-dialog'),/ΔE 0\.0000/)
    assert.doesNotMatch(await text('.ds-dialog'),/ΔH 0\.0000/)
    await frame('09b-image-effect')
    await esc()
    await next('machine')
    await tap('.ds-jump button[data-unit="17"]')
    await stage('machine',true)
    await frame('09c-weights')
    await inspect()
    await tap('.ds-inventory-table > summary')
    assert.match(await text('.ds-inventory-table'),/247,726,080/)
    await esc()
    await next('board')
    await range(7)
    await stage('board',true)
    await tap('.ds-operators')
    await tap('.ds-dialog button[data-topic="silu"]')
    await q('.ds-probe[data-probe=transfer]').waitFor()
    await q('.ds-probe input').fill('0')
    assert.match(await text('.ds-probe'),/f\(0\) = 0/)
    await frame('09d-silu')
    await esc()
    await next('ced')
    const boundary = q('.ds-bench input[type=range]')
    assert.equal(await boundary.getAttribute('min'),'197')
    await boundary.press('Home')
    assert.equal(await boundary.inputValue(),'197')
    await tap('.ds-bench .wk-tabs button',1)
    assert.equal(await boundary.getAttribute('min'),'1')
    for (const n of [127,128,129]) {
      await range(n)
      assert.deepEqual(await q('.ds-measure b').allInnerTexts(),[String(Math.min(n,128)),String(Math.max(0,n-128))])
    }
    await range(4095)
    await tap('.ds-bench > .ds-inline')
    await frame('10-replay')
    await inspect()
    const visits = await text('.ds-dialog')
    assert.ok(visits.includes('3,071')&&visits.includes('163,800')&&visits.includes('552B')&&visits.includes('196B'))
    await esc()
    await next('sparse')
    const modes = checks.modes = []
    for (let i=0; i<4; i++) {
      await tap('.ds-bench .wk-tabs button',i)
      modes.push([await q('.ds-needle b').getAttribute('data-hit'),await q('.ds-measure b').allInnerTexts()])
    }
    assert.deepEqual(modes.map(x=>x[1]),[['128','–','–'],['128','L20','L20'],['128','L20','L24'],['128','L20','L24']])
    assert.deepEqual(modes.map(x=>x[0]),['false','true','false','false'])
    await frame('11-reuse')
    await range(1048576)
    await range(1,1)
    await range(42)
    assert.equal(await q('.ds-needle b').getAttribute('data-hit'),'false')
    await tap('.ds-needle button')
    assert.equal(await q('.ds-needle b').getAttribute('data-hit'),'true')
    await range(170)
    assert.equal(await q('.ds-needle b').getAttribute('data-hit'),'true')
    await range(171)
    assert.equal(await q('.ds-needle b').getAttribute('data-hit'),'false')
    await next('moe')
    const ranks = checks.ranks = []
    for (const b of [0,1,-2,2]) {
      await range(b)
      const ids = await q('.ds-experts b').allInnerTexts()
      const ws = (await q('.ds-experts small').allInnerTexts()).map(Number)
      assert.equal(new Set(ids).size,6)
      assert.ok(Math.abs(ws.reduce((s,v)=>s+v,0)-1.5)<.0031)
      ranks.push(ids)
    }
    assert.notDeepEqual(ranks[0],ranks[2])
    await tap('.ds-experts button',2)
    await inspect()
    await q('.ds-dialog input[type=range]').fill('37')
    assert.match(await text('.ds-dialog'),/#37/)
    assert.match(await text('.ds-dialog'),/Σw = 1\.500000/)
    await frame('12-gate')
    await esc()
    await next('engram')
    const address = () => text('.ds-bench .ds-runline b')
    const first = await address()
    if(!en) assert.ok(first.includes('6,457,894'),first)
    await tap('.ds-runline .wk-tabs button',1)
    const second = await address()
    assert.notEqual(second,first)
    if(!en) assert.ok(second.includes('911,829'),second)
    await tap('.ds-runline .wk-tabs button',3)
    const other = await address()
    assert.notEqual(other,second)
    checks.addresses = [first,second,other]
    await frame('13-engram')
    await next('flow')
    await range(6)
    await stage('flow',true)
    await inspect()
    assert.equal(await q('.ds-dialog .ds-data tbody tr[data-on=true]').count(),2)
    await frame('13c-active')
    await esc()
    await next('neurons')
    const term=await text('.ds-wire')
    await tap('.ds-cut')
    await stage('neurons',true)
    assert.notEqual(await text('.ds-wire'),term)
    await frame('13d-cut')
    await inspect()
    assert.equal(await q('.ds-dialog .ds-terms tbody tr').count(),13)
    assert.equal(await q('.ds-dialog .ds-before-after tbody tr').count(),6)
    await esc()
    await tap('.ds-cut')
    assert.equal(await text('.ds-wire'),term)
    await next('sample')
    const logits = async () => {
      await inspect()
      const lines = await q('.ds-dialog .ds-fact b').allInnerTexts()
      const map = await q('.ds-dialog .ds-fact').evaluateAll(nodes=>Object.fromEntries(nodes.slice(0,6).map(e=>[e.firstElementChild.textContent,e.lastElementChild.textContent.split(' →')[0]])))
      await esc()
      assert.ok(lines.includes('1.00000000'))
      return map
    }
    const original = await logits()
    await range(.05)
    checks.lowTemperature = await q('.ds-choice-grid button span').allInnerTexts()
    assert.ok(checks.lowTemperature.includes('<0.1%'))
    assert.ok(!checks.lowTemperature.includes('0.0%'))
    await frame('13b-tiny-probability')
    await range(0)
    const selection = await q('.ds-choice-grid button span').allInnerTexts()
    assert.deepEqual(selection,['100.0%',...Array(5).fill('0.0%')])
    await range(1.65)
    await q('.ds-seed input').fill('42')
    assert.deepEqual(await logits(),original)
    await tap('.ds-bench .ds-inline')
    const chosen = () => q('.ds-choice-grid [aria-pressed=true]').getAttribute('data-candidate')
    const c = await chosen()
    await tap('.ds-bench .ds-inline')
    assert.equal(await chosen(),c)
    await tap('.ds-choice-grid button',3)
    const manual = await chosen()
    const manualText = await text('.ds-choice-grid [aria-pressed=true] b')
    checks.picked = {manual,manualText,seed42:c}
    await frame('14-picked')
    const wire = await share('15-pick-share')
    assert.match(wire,/seed:42/)
    assert.match(wire,/m:1/)
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('sample',true)
    assert.equal(await chosen(),manual)
    await next('again')
    await tap('.ds-bench .wk-action')
    await stage('again',true)
    assert.equal((await text('.ds-joined [data-fresh]')).trim(),manualText.replace(/^▁/,''))
    const split = await q('.ds-measure b').allInnerTexts()
    assert.ok(+split[0] >= 197 && split[1]==='1', split.join('/'))
    await frame('16-appended')
    await tap('.ds-bench .wk-action')
    await stage('sample',false)
    await next('sample',true)
    await next('again')
    await next('again',true)
    assert.equal(await q('.ds-joined [data-fresh]').count(),2)
    await frame('17-twice')
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('again',true)
    assert.equal(await q('.ds-joined [data-fresh]').count(),2)
    assert.equal(await q('.ds-measure b').first().innerText(),'0')
    await frame('18-reloaded')
    await tap('.ds41-tools button',1)
    await stage('tokens',false)
    if (!touch) {
      await page.evaluate(()=>document.activeElement.blur())
      await page.keyboard.press('Space')
      await stage('tokens',true)
      await page.keyboard.press('ArrowRight')
      await stage('context',false)
      await q('.ds-bench .wk-slider').press('ArrowLeft')
      await stage('context',true)
      await page.evaluate(()=>document.activeElement.blur())
      await page.keyboard.press('ArrowLeft')
      await stage('tokens',false)
    }
    // Opening the structural map and adding an image now share a visual style.
    // Check the actual image action so a changed layout cannot silently redirect this path.
    const addImage = '.ds-gateways .ds-quiet'
    assert.equal(await q(addImage).count(),1)
    assert.match(await q(addImage).innerText(),/在前面加张图|Add an image/)
    await tap(addImage)
    await stage('crop')
    const file = q('.ds-runline input[type=file]')
    await file.setInputFiles({name:'private-file-name.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')})
    await page.waitForFunction(()=>/无法读取|Could not decode/.test(document.querySelector('.ds-bench [role=status]').textContent))
    const png = await page.evaluate(()=>{
      const c=document.createElement('canvas')
      c.width=624;c.height=416
      const ctx=c.getContext('2d')
      ctx.fillStyle='#fa00fa';ctx.fillRect(0,0,624,416)
      return c.toDataURL('image/png').split(',')[1]
    })
    await file.setInputFiles({name:'private-file-name.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
    await q('.ds41[data-local=true]').waitFor()
    await range(41)
    await frame('19-transient')
    const safe = checks.redacted = await share('20-redacted')
    assert.equal(safe,state())
    assert.doesNotMatch(safe,/private|crop:|patch:|blob:|base64|\.png|\.svg|\.jpg/)
    await tap('.wk-steps-tab > button',4)
    await stage('sample')
    await tap('.ds-choice-grid button',1)
    await next('again')
    await next('again',true)
    await page.waitForTimeout(150)
    const appended = checks.privateAppend = await share('21-local-append')
    assert.doesNotMatch(appended,/(?:^|,)(?:m|c|t|shown|patch|crop|split|expert):/)
    assert.equal(await q('.ds41').getAttribute('data-local'),'true')
    await tap('.wk-steps-tab > button',1)
    await stage('crop')
    const privacy = await page.evaluate(()=>({
      read:window.reads,
      residue:/private-file-name|blob:|data:image/.test(JSON.stringify([localStorage,sessionStorage])),
      file:document.querySelector('input[type=file]').value,
    }))
    assert.ok(!privacy.read.some(([,kind])=>kind==='true'))
    assert.equal(snapshots.length,4)
    assert.equal(privacy.residue,false)
    assert.equal(privacy.file,'')
    checks.privacy=privacy
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('crop')
    assert.equal(await q('.ds41').getAttribute('data-local'),null)
    assert.equal(await q('.ds-bench .wk-slider').inputValue(),'100')
    assert.match(await text('.ds-measure'),/296/)
    assert.deepEqual(writeTraffic,[])
    console.log(key,checks.stages.join(' → '),'ok')
    checks.complete=true
  } catch(e) {
    checks.error=e.stack
    console.error(key,e.message.slice(0,600),page.url())
    await frame('error').catch(()=>{})
    issues.push({key,error:e.message.slice(0,500)})
  } finally {
    await page.context().close()
  }
}
try {
  const runs = [['desktop','zh',false],['phone','en',false],['short','zh',true]]
  for (const args of runs) {
    await journey(...args)
    if (process.env.DS12_FAST && issues.length) break
  }
} finally {
  await report({results,frames})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
