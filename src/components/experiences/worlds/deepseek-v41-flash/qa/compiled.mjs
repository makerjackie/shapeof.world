/** Exercise the compiled site, optionally recording a read-only, two-document
 * loopback review. Pages are original HTTP responses. No source server is exposed. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launch, prepare, openWorld, shot, report, issues, traffic, id, folder, origin } from './browser.mjs'

const archive = process.env.DS12_RECORD === '1'
const allowed = ['/'+id,'/zh/'+id]
const responses = new Map(), network=[], boot=[], pending=[], seen=new Set()
const browser = await launch()

async function save(response) {
  const url = new URL(response.url())
  if (url.origin!==origin || !response.ok() || response.request().method()!=='GET') return
  // The site router can refresh the immutable world metadata on popstate.
  // Preserve only the exact GET request for this model, including its query.
  const route=/^\/_serverFn\/[a-f0-9]{64}$/.test(url.pathname)
  const payload=url.searchParams.get('payload') || ''
  if(url.pathname.startsWith('/_serverFn/') && (!route || !payload.includes(id) || !payload.includes('worldId'))) return
  const path=route ? url.pathname+url.search : url.pathname
  const headers=response.headers()
  const type=headers['content-type'] || ''
  const record={path,type,status:response.status(),kind:response.request().resourceType()}
  if(!seen.has(path)){network.push(record);seen.add(path)}
  if(!archive || responses.has(path))return
  if(!allowed.includes(path) && (/(?:^\/(?:api|@|__|src|node_modules)|\.map$|\.html?$)/.test(path) || type.includes('text/html'))) return
  if(path.startsWith('/assets/posters/')&&!path.includes(id))return
  if (!type || !/^[\w\-+]+\/[\w\-+.]+/.test(type))return
  const raw=await response.body()
  if(route) {
    assert.ok(raw.includes(id) && raw.includes('making'), 'only record the making world metadata')
    assert.ok(!type.includes('text/html'))
  }
  const digest=createHash('sha256').update(raw).digest('hex')
  if(responses.has(path))return
  const protocol=Object.fromEntries(Object.entries(headers).filter(([key])=>key.startsWith('x-tss-')))
  responses.set(path,{type,sha256:digest,bytes:raw.length,...(route?{protocol}:{})})
  await writeFile(join(folder,'files',digest),raw)
}

async function exercise(device,lang) {
  const page=await prepare(browser,device,{lang,muted:true,dpr:device==='phone'?2:1})
  page.setDefaultTimeout(9500)
  const tag=device+'-'+lang
  page.on('response',response=>{
    pending.push(save(response).catch(e=>issues.push({where:'save response',path:response.url(),error:e.message})))
  })
  await page.addInitScript(()=>{
    const old=WebGL2RenderingContext.prototype.viewport
    WebGL2RenderingContext.prototype.viewport=function(...args){
      if(this.canvas.dataset?.renderer && !window.frame12) window.frame12=performance.now()
      return old.apply(this,args)
    }
  })
  const q=sel=>page.locator(sel)
  try {
    await openWorld(page,lang)
    await shot(page,tag+'-opening',800)
    boot.push(await page.evaluate(tag=>{
      const all=performance.getEntriesByType('resource')
      const nav=performance.getEntriesByType('navigation')[0]
      return {tag,firstSceneDraw:window.frame12, response:nav.responseStart,dom:nav.domContentLoadedEventEnd,resources:all.length,
        bytes:nav.transferSize+all.reduce((sum,x)=>sum+x.transferSize,0),
        paints:performance.getEntriesByType('paint').map(p=>[p.name,p.startTime]),
        renderer:document.querySelector('.ds41 canvas').dataset.renderer}
    },tag))
    assert.equal(await q('.ds41').getAttribute('data-language'),lang)
    if (archive || process.env.DS12_VALIDATE_ROUTE) {
      // History navigation sometimes refreshes route data only after a delay.
      // Request the site's own loader now as well, so the read-only review
      // always has the same GET reply, even with a newly built document.
      const loaded=page.waitForResponse(response=>
        new URL(response.url()).pathname.startsWith('/_serverFn/') && response.url().includes(id),
        {timeout:12000})
      const [,response]=await Promise.all([page.evaluate(async()=>{
        await window.__TSR_ROUTER__.invalidate({sync:true})
      }),loaded])
      assert.equal(response.status(),200)
      await q('.ds41 canvas[data-renderer]').waitFor()
    }
    const end=q('.ds-sentence [data-end]')
    await end.click()
    assert.ok((await q('.ds-peek').innerText()).includes(lang==='zh'?'19416':'6939'))
    await q('.ds-bench .wk-tabs button').nth(1).click()
    await q('.ds41[data-at=context][data-shown=true]').waitFor()
    await shot(page,tag+'-context',1050)
    assert.match(await q('.ds-results').innerText(),lang==='zh'?/39\.4%/:/41\.9%/)
    await q('.ds-caption button:not(.wk-pin)').click()
    await q('.ds-dialog[open]').waitFor()
    await q('.ds-match').click()
    const matched=await q('.ds-contrast').innerText()
    assert.match(matched,/ΔE = 0\.000000/)
    assert.doesNotMatch(matched,/ΔH = 0\.000000/)
    await q('.ds-contrast summary').click()
    assert.equal(await q('.ds-contrast tbody tr').count(),6)
    await q('.ds-contrast summary').scrollIntoViewIfNeeded()
    await shot(page,tag+'-same-position',240)
    await page.keyboard.press('Escape')
    const count=()=>q('.ds-sentence button[data-index]:not([data-cut])').count()
    assert.equal(await count(),2)
    await q('.ds-results button').first().click()
    assert.equal(await count(),2)
    await q('.ds-runline .ds-inline').click()
    assert.match(await q('.ds-caption').innerText(),/ΔH 0\.000/)
    await q('.wk-next').click()
    await q('.ds41[data-at=crop]').waitFor()
    await page.goBack({waitUntil:'domcontentloaded'})
    await q('.ds41[data-at=context][data-shown=true]').waitFor()
    await q('.ds-results button').first().waitFor()
    assert.match(await q('.ds-caption').innerText(),/ΔH 0\.000/)
    await page.goForward({waitUntil:'domcontentloaded'})
    await q('.ds41[data-at=crop]').waitFor()
    await page.waitForTimeout(520)
    assert.match(await q('.ds-measure').innerText(),/296/)
    await q('.ds-bench input[type=range]').fill('58')
    await shot(page,tag+'-crop',760)
    await page.reload({waitUntil:'domcontentloaded'})
    await q('.ds41[data-at=crop][data-shown=true]').waitFor({timeout:20000})
    assert.equal(await q('.ds-bench input[type=range]').inputValue(),'58')
    for(const at of ['merge','machine','board','ced','sparse','moe','engram','flow','neurons','sample','again']){
      await q('.wk-next').click()
      await q('.ds41[data-at='+at+'][data-shown=false]').waitFor()
      await q('.wk-next').click()
      await q('.ds41[data-at='+at+'][data-shown=true]').waitFor()
    }
    await shot(page,tag+'-again',1000)
    await q('.experience-share-button:visible').first().click()
    await q('.moment-card-preview img:not(.moment-card-placeholder)').waitFor({timeout:12000})
    await shot(page,tag+'-card',150)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(180)
    console.log(tag,'compiled world ok')
  } catch(e) {
    issues.push({tag,error:e.message.slice(0,640)})
    console.log(tag,e.message.slice(0,420))
    await shot(page,tag+'-error').catch(()=>{})
  } finally {
    await Promise.all(pending)
    await page.context().close()
  }
}

try {
  if(archive)await mkdir(join(folder,'files'),{recursive:true})
  for(const [device,lang] of [['desktop','zh'],['phone','en'],['phone','zh'],['desktop','en']]) {
    await exercise(device,lang)
    if(issues.length && process.env.DS12_FAST)break
  }
} finally {
  await Promise.all(pending)
  console.log('boot',JSON.stringify(boot))
  if(archive) {
    const paths = Object.fromEntries([...responses].sort(([a],[b])=>a.localeCompare(b)))
    await writeFile(join(folder,'manifest.json'),JSON.stringify({id,paths},null,2))
    console.log('Read-only review',Object.keys(paths).length,'paths',Object.values(paths).reduce((n,r)=>n+r.bytes,0),'bytes')
  }
  await report({network,boot})
  await browser.close()
}

if (archive) {
  for (const path of allowed)assert.ok(responses.get(path)?.type.includes('text/html'))
  assert.ok(![...responses.keys()].some(path=>path.includes('@vite')||path.includes('src/components/')))
  assert.ok([...responses.keys()].some(path=>path.startsWith('/_serverFn/')), 'missing world route metadata')
}
assert.deepEqual(traffic,{metrics:0,outside:0})
assert.equal(issues.length,0)
