// BASE_URL=http://127.0.0.1:47103 OUT=/tmp/ev-qa node .../tools/verify-recovery.mjs [390x844-en-reduce]
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const { BASE_URL:base, OUT:out } = process.env
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base) && out, 'Set BASE_URL to the local preview and OUT to an evidence directory.')
const devices = process.argv.slice(2)
if (!devices.length) devices.push('1280x800-zh','320x568-en-reduce','568x320-zh-no-gl')

const args = [
  '--no-first-run','--no-pings','--no-default-browser-check','--disable-sync',
  '--disable-background-networking','--disable-component-update',
  ...(process.platform === 'darwin' ? ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'] :
    ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']),
]
const browser = await chromium.launch({ channel:'chrome',headless:true,args })
  .catch(()=>chromium.launch({ headless:true,args }))

async function check(device) {
  const [,w,h,lang,still,noGL] = /^(\d+)x(\d+)-(zh|en)(-reduce)?(-no-gl)?$/.exec(device) ?? []
  assert(lang,'Use 1280x800-zh, 390x844-en-reduce or 568x320-zh-no-gl')
  const viewport = { width:Number(w),height:Number(h) }
  const touch = Math.min(viewport.width,viewport.height)<700
  const folder = join(out,'ev-battery',device)
  mkdirSync(folder,{ recursive:true })
  const report = { device, errors:[], blocked:[], readings:{}, images:[] }
  const context = await browser.newContext({
    viewport, screen:viewport, colorScheme:'dark', locale:lang==='zh'?'zh-CN':'en-US',
    hasTouch:touch, isMobile:touch, deviceScaleFactor:1,
    serviceWorkers:'block', reducedMotion:still?'reduce':'no-preference',
  })
  await context.route('**/*',route=>{
    const req = route.request(), url = new URL(req.url())
    if (url.protocol==='data:' || url.protocol==='blob:') return route.continue()
    if (url.origin!==base || req.resourceType()==='media' ||
        /^\/(?:api|cdn-cgi|bgm|analytics|telemetry|collect)(?:\/|$)|\.(?:mp3|m4a|aac|ogg|wav|flac)$/i.test(url.pathname)) {
      report.blocked.push(url.origin+url.pathname)
      return route.fulfill({ status:204,headers:{'access-control-allow-origin':'*'} })
    }
    return route.continue()
  })
  await context.addInitScript(base=>{
    if (location.origin!==base) return
    sessionStorage.setItem('oneworld.analytics.qa','1')
    localStorage.setItem('oneworld.site-bgm.muted.v1','1')
  },base)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror',error=>report.errors.push(error.message))
  page.on('console',message=>{
    if (message.type()==='error') report.errors.push(message.text().slice(0,320))
  })
  page.on('response',r=>{
    if (r.status()>=400) report.errors.push(r.status()+' '+new URL(r.url()).pathname)
  })
  const prefix = lang==='zh'?'/zh/':'/'
  const url = new URL(prefix+'ev-battery?qa=1&ghost=0',base)
  const root = page.locator('.wk:has(> .ev-stage)')
  const step = id=>root.locator('.wk-steps[data-step="'+id+'"]').waitFor()
  const current = root.locator('.ev-probe')
  const ready = root.locator('.ev-stage canvas[data-ready=true]')
  const soc = root.locator('.wk-transport input[type=range]')
  const temp = current.locator('input[type=range]')
  const swap = current.locator('.wk-action.is-outline')
  const info = root.locator('.wk-tools button').first()
  const card = root.locator('.wk-card')
  const next = root.locator('.wk-steps .wk-next')
  const tap = node=>touch?node.tap():node.click()
  const load = async (state,id='regen')=>{
    url.searchParams.set('s',state)
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
    await ready.waitFor({timeout:60000})
    await step(id)
  }
  const picture = async (name,settle=260)=>{
    await page.waitForTimeout(settle)
    await page.screenshot({path:join(folder,name+'.jpg'),scale:'css',quality:91,timeout:30000})
    report.images.push(name)
  }
  const read = async name=>{
    const values = await root.evaluate(r=>{
      const number = s=>Number(s.match(/\d+(?:\.\d+)?/)?.[0])
      const [stored,disc,amps] = Array.from(r.querySelectorAll('.ev-probe dd'),d=>number(d.textContent))
      const label = r.querySelector('.ev-probe-at span')
      return {
        soc:Number(r.querySelector('.wk-transport input').value),
        temperature:Number(r.querySelector('.ev-probe input').value),
        wh:number(r.querySelector('.ev-probe h2').textContent),
        stored,disc,amps, limited:label.dataset.limited==='true',
        peak:r.querySelector('.ev-probe-at').textContent,
        text:r.querySelector('.ev-probe > p:not(.wk-kicker)').textContent,
      }
    })
    for (const key of ['wh','stored','disc','amps']) assert(values[key]>=0,name+' '+key)
    report.readings[name] = values
    return values
  }
  const trace = 'mode:charge,regen:1,p:0x27-42,soc:0.62,cellTemp:26'
  try {
    await load(trace+',wh:99999,metal:1')
    await picture('01-choice',650)
    assert.equal(await card.count(),0)
    assert.equal(await current.locator('.wk-action').count(),1)
    const warm = await read('warm')
    assert.equal(warm.soc,62)
    assert.equal(warm.temperature,26)
    assert.equal(warm.wh,82)
    assert.equal(warm.limited,false)
    assert.match(warm.text,/67\.2\s*Wh/)
    // Make sure the controls are actually reachable on the selected viewport.
    for (const handle of [temp,soc,swap,next,info]) {
      const hit = await handle.evaluate(node=>{
        const r = node.getBoundingClientRect()
        return r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
          node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
      assert(hit,'Blocked or clipped control '+await handle.evaluate(el=>el.outerHTML.slice(0,120)))
    }
    // A completely disabled GPU is handled by the shared site shell before
    // the world can mount. Lose only this canvas after the first good frame.
    let loss
    if (noGL) {
      loss = await ready.evaluateHandle(canvas=>canvas.getContext('webgl2').getExtension('WEBGL_lose_context'))
      await loss.evaluate(ext=>ext.loseContext())
      await root.locator('.ev-broken svg').waitFor()
      assert.deepEqual(await read('gpuLoss'),warm)
      await picture('01b-context-lost')
    }
    await tap(swap)
    await picture('02-near-full')
    const near = await read('near')
    assert.equal(near.soc,98)
    assert.equal(near.temperature,26)
    assert.equal(near.wh,14.7)
    assert.equal(near.limited,true)
    assert(near.stored<warm.stored && near.amps<warm.amps && near.disc>warm.disc)
    assert.equal(await card.count(),0,'No automatic explanation on input')
    await info.press('Enter')
    await card.waitFor()
    await page.waitForFunction(()=>document.activeElement?.matches('.wk-card-head button'))
    const [wheel,stored,disc,other] = await card.locator('.ev-braking-ledger dd').evaluateAll(items=>
      items.map(item=>Number.parseFloat(item.textContent)))
    assert(Math.abs(wheel-stored-disc-other)<.201,'Rounded wheel power did not balance')
    await picture('02b-wheel-balance')
    const link = new URL(await card.locator('a').first().getAttribute('href'),base)
    assert.equal(link.origin,base)
    assert.equal(link.pathname,prefix+'electric-car')
    assert.equal(link.searchParams.get('qa'),'1')
    assert(link.searchParams.get('s').split(',').includes('p:0x27-42'))
    assert(link.searchParams.get('s').split(',').includes('at:3'))
    report.destination = link.pathname+link.search
    await tap(card.locator('.wk-card-foot button').last())
    const limits = card.locator('.ev-limits')
    await limits.waitFor()
    const table = await limits.locator('tbody tr').evaluateAll(rows=>rows.map(row=>
      Array.from(row.querySelectorAll('td'),cell=>Number.parseFloat(cell.textContent))))
    report.limits = table
    assert.equal(table[0][0],table[0][1])
    assert(table[1][0]<table[1][1] && table[2][0]===table[2][1] && table[3][0]<table[3][1])
    await picture('03-limits')
    await page.keyboard.press('Escape')
    await card.waitFor({state:'hidden'})
    await page.waitForFunction(()=>document.activeElement?.matches('.wk-tools button'))
    assert.deepEqual(await read('afterCard'),near)
    await soc.press('ArrowLeft')
    assert.equal((await read('keyboard')).soc,97)
    await soc.press('End')
    const full = await read('full')
    assert.equal(full.soc,100)
    assert.equal(full.wh+full.stored+full.amps,0)
    await soc.press('Home')
    const empty = await read('empty')
    assert.equal(empty.soc,0)
    assert(empty.amps>0 && empty.wh>0)
    await tap(swap)
    await tap(swap)
    assert.deepEqual(await read('restoredByHand'),warm)
    await temp.press('Home')
    await picture('04-cold')
    const cold = await read('cold')
    assert.equal(cold.soc,warm.soc)
    assert.equal(cold.temperature,-20)
    assert.equal(cold.wh+cold.stored+cold.amps,0)
    assert(cold.limited && cold.disc>warm.disc)
    if (loss) {
      await loss.evaluate(ext=>ext.restoreContext())
      await loss.dispose()
      await ready.waitFor({timeout:60000})
      assert.deepEqual(await read('gpuRestored'),cold)
      await picture('04b-restored')
    }
    if (still && !noGL) {
      // Count draws only while idle, after the transition. No timings are
      // collected from instrumented frames in the ordinary animation path.
      report.idleDraws = await root.locator('.ev-stage canvas').evaluate(async canvas=>{
        const gl = canvas.getContext('webgl2'), draw = gl.drawArrays
        let count = 0
        gl.drawArrays = function(...args) { count++; return draw.apply(this,args) }
        try { await new Promise(resolve=>setTimeout(resolve,450)) }
        finally { gl.drawArrays = draw }
        return count
      })
      assert.equal(report.idleDraws,0,'The still mode kept drawing after input stopped')
    }
    await temp.press('End')
    const hot = await read('hot')
    assert.equal(hot.temperature,40)
    assert(hot.wh>cold.wh && hot.wh<warm.wh)
    // A hand-set value advances directly. On reentry the first Next must
    // instead demonstrate the one change and the second must move on.
    await tap(next)
    await step('protect')
    await tap(root.locator('.wk-steps-back'))
    await step('regen')
    assert.deepEqual(await read('guideEntry'),warm)
    await tap(next)
    await step('regen')
    assert.deepEqual(await read('guideDemo'),near)
    await tap(next)
    await step('protect')
    await load('mode:charge,regen:1,p:0x27-42,soc:0.62,cellTemp:-20,axis:temp,tried:1,wh:99999')
    assert.deepEqual(await read('directCold'),cold)
    await page.reload({waitUntil:'domcontentloaded'})
    await step('regen')
    assert.deepEqual(await read('reload'),cold)
    await load('mode:charge,regen:1,p:0,soc:0.98,cellTemp:26')
    const coast = await read('coasting')
    assert.equal(coast.wh+coast.stored+coast.amps+coast.disc,0)
    assert.equal(coast.limited,false)
    await load('mode:charge,regen:1,p:2,soc:0.98,cellTemp:26')
    const light = await read('gentle')
    assert(light.wh>0 && light.amps>0 && light.disc===0 && !light.limited)
    // Before the descent existed, mode:charge with a power meant the
    // unprotected specimen. It must still be reachable, including on mobile.
    await load('mode:charge,power:1','metal')
    assert.equal(await current.count(),0)
    await tap(root.locator('[data-action=protect]'))
    await step('protect')
    await tap(root.locator('[data-action=warm]'))
    await step('warm')
    await page.waitForFunction(()=>document.querySelector('.ev-facts dd')?.textContent.startsWith('35'))
    report.legacy = await root.locator('.ev-facts').innerText()
  } catch (error) {
    report.errors.push(String(error))
    await picture('failure',0).catch(()=>{})
  } finally {
    await context.close()
    writeFileSync(join(folder,'recovery.json'),JSON.stringify(report,null,2)+'\n')
  }
  if (report.errors.length) process.exitCode = 1
  console.log(device,report.images,report.errors)
}

try {
  for (const device of devices) await check(device)
} finally {
  await browser.close()
}
