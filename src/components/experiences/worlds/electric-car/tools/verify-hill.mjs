// BASE_URL=http://127.0.0.1:47103 OUT=/tmp/hill node .../tools/verify-hill.mjs [1440x900-zh 390x844-en-reduce]
// Uses real elapsed time. A manual attempt must never use Next, URL state or the replay slider to reach its first stop.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const { BASE_URL:base, OUT:out } = process.env
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base) && out, 'Set BASE_URL to a local preview and OUT to your evidence folder')
const profiles = process.argv.slice(2)
if (!profiles.length) profiles.push('1440x900-zh', '390x844-en-reduce', '844x390-zh')
const args = ['--disable-background-networking', '--disable-component-update', '--no-pings',
  '--disable-sync', '--no-first-run', '--no-default-browser-check', ...(process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])]
const browser = await chromium.launch({ channel:'chrome', headless:true, args })
  .catch(() => chromium.launch({ headless:true, args }))

async function check(profile) {
  const [, w, h, lang, calm] = /^(\d+)x(\d+)-(zh|en)(-reduce)?$/.exec(profile) ?? []
  assert(lang, 'Use 1440x900-zh, 390x844-en-reduce or 844x390-zh')
  const dir = join(out, 'electric-car', profile)
  mkdirSync(dir, { recursive:true })
  const report = { profile, errors:[], blocked:[], steps:{}, links:{} }
  const viewport = { width:+w, height:+h }, touch = Math.min(+w,+h) < 700
  const context = await browser.newContext({
    viewport, screen:viewport, isMobile:touch, hasTouch:touch, deviceScaleFactor:1,
    locale:lang === 'zh' ? 'zh-CN' : 'en-US', colorScheme:'dark',
    serviceWorkers:'block', reducedMotion:calm ? 'reduce' : 'no-preference',
  })
  await context.route('**/*', r => {
    const req = r.request(), url = new URL(req.url())
    if (['blob:', 'data:'].includes(url.protocol)) return r.continue()
    if (url.origin !== base || req.resourceType() === 'media' ||
        /^\/(?:api|cdn-cgi|bgm|analytics|collect)(?:\/|$)|\.(mp3|ogg|m4a|wav|aac|flac)$/i.test(url.pathname)) {
      report.blocked.push(url.origin+url.pathname)
      return r.fulfill({ status:204, headers:{ 'access-control-allow-origin':'*' } })
    }
    return r.continue()
  })
  await context.addInitScript(origin => {
    if (location.origin !== origin) return
    sessionStorage.setItem('oneworld.analytics.qa','1')
    localStorage.setItem('oneworld.site-bgm.muted.v1','1')
    // Capture only in this throwaway page. Never touch the computer's clipboard or invoke the OS share sheet.
    Object.defineProperty(navigator,'clipboard',{ value:{ writeText:async s => { window.__localCopy = s } }, configurable:true })
  },base)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => report.errors.push(e.message))
  page.on('console', m => { if (m.type()==='error') report.errors.push(m.text().slice(0,300)) })
  page.on('response', r => { if (r.status() >= 400) report.errors.push(r.status()+' '+new URL(r.url()).pathname) })
  const prefix = lang === 'zh' ? '/zh/' : '/'
  const start = new URL(prefix+'electric-car?qa=1&ghost=0',base)
  const root = page.locator('.ec-hill'), bar = page.locator('.wk-steps')
  const slider = root.locator('.wk-transport input[type=range]')
  const action = root.locator('.wk-title .wk-action'), tools = root.locator('.wk-tools button')
  const next = bar.locator('.wk-next')
  const hit = el => touch ? el.tap() : el.click()
  const nav = async url => {
    assert.equal(url.origin,base)
    assert.equal(url.searchParams.get('qa'),'1')
    await page.goto(url.href,{ waitUntil:'domcontentloaded', timeout:90000 })
    await bar.waitFor({ timeout:60000 })
    assert.equal(await bar.count(),1)
  }
  const shot = async (name, ms=120) => {
    if (ms) await page.waitForTimeout(ms)
    await page.screenshot({ path:join(dir,name+'.jpg'), quality:93, scale:'css', timeout:30000 })
  }
  const read = async name => {
    const value = await root.evaluate(el => {
      const a=el.dataset, b=el.querySelector('.ec-hill-gauge').dataset
      return { source:a.source, result:a.result, second:a.pair==='true', near:a.near==='true',
        playing:a.playing==='true', t:+a.time, x:+a.position, Wh:+b.recovered, discWh:+b.friction, temp:+b.temperature }
    })
    if (name) report.steps[name] = value
    return value
  }
  const comparable = ({ t,x,Wh,discWh,temp,result,near,second }) => ({ t,x,Wh,discWh,temp,result,near,second })
  const same = (actual,expected) => assert.deepEqual(comparable(actual),comparable(expected))
  const stopped = () => page.locator('.ec-hill:not([data-result="rolling"])').waitFor({ timeout:52000 })
  const cdp = await context.newCDPSession(page)
  const touchSlider = async values => {
    const b = await slider.boundingBox(), radius = +h <= 510 ? 8 : 10
    for (const [i,n] of values.entries()) {
      const x = b.x+radius+(b.width-2*radius)*n/100
      await cdp.send('Input.dispatchTouchEvent', { type:i?'touchMove':'touchStart', touchPoints:[{ x,y:b.y+b.height/2,id:1 }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] })
  }
  const choose = async value => {
    if (touch) {
      if (calm) await touchSlider([0,10,24,60,100,40,value])
      else await touchSlider([value])
    } else {
      await slider.focus()
      await slider.press('PageUp')
      await slider.press('PageUp')
      for (let n=20;n<value;n+=2) await slider.press('ArrowRight')
    }
    assert.equal(await slider.inputValue(),String(value))
    const state = await read()
    assert.equal(state.source,'hand')
    if (!touch || calm) assert.equal(state.x,0)
    if (calm) await hit(action)
    else if (!touch) await slider.press('Space')
  }
  const localLink = async (a,id) => {
    const url = new URL(await a.getAttribute('href'),base)
    assert.equal(url.origin,base)
    assert.equal(url.pathname,prefix+id)
    assert.equal(url.searchParams.get('qa'),'1')
    assert(url.searchParams.get('s').split(',').includes('p:26'))
    report.links[id] = url.pathname+url.search
    return url
  }
  try {
    const t0 = Date.now()
    await nav(start)
    await slider.waitFor()
    report.controlReadyMs = Date.now()-t0
    assert.equal((await read('ready')).source,'ready')
    await shot('00-top',calm?150:780)
    await choose(24)
    await stopped()
    const late = await read('miss')
    assert.equal(late.source,'hand')
    assert.equal(late.result,'late')
    assert(Math.abs(late.x-156.536)<.01)
    await shot('01-miss')
    await hit(action)
    assert.equal((await read()).source,'ready')
    assert((await root.locator('.ec-hill-previous').innerText()).includes(late.x.toFixed(1)))
    assert((await root.locator('.ec-hill-last-wh').textContent()).includes('24%'))
    await shot('01-retry')
    await choose(26)
    if (!calm) {
      await page.waitForFunction(() => Number(document.querySelector('.ec-hill')?.dataset.time) > 1.7)
      await shot('02-decision',0)
      await slider.press('Space')
      const paused = await read('paused')
      await page.waitForTimeout(380)
      same(await read(),paused)
      assert.equal(paused.playing,false)
      await hit(tools.first())
      await slider.press('Space')
      await page.waitForTimeout(820)
      await slider.press('Space')
      const half = (await read('half-speed')).t - paused.t
      assert(half > .05 && half < .8,'half speed advanced '+half)
      await hit(tools.first())
      await slider.press('Space')
    }
    await stopped()
    const parked = await read('parked')
    assert.equal(parked.source,'hand')
    assert.equal(parked.result,'parked')
    assert(Math.abs(parked.x-140.7773)<.001)
    assert(Math.abs(parked.Wh-129.3327)<.001)
    await shot('03-parked',320)
    await hit(action)
    if (!calm) {
      await page.waitForFunction(() => Number(document.querySelector('.ec-hill')?.dataset.time) > 2.7)
      await shot('04-limited',0)
    }
    await stopped()
    const near = await read('near')
    assert.equal(near.source,'hand')
    assert(near.near && near.second)
    assert.equal(near.x,parked.x)
    assert.equal(near.t,parked.t)
    assert(Math.abs(near.Wh-23.7250)<.001)
    assert(near.temp>parked.temp && near.discWh>parked.discWh)
    await shot('05-consequence',440)
    await slider.press('Home')
    assert.equal((await read()).Wh,0)
    await slider.press('PageUp')
    const instant = await read('scrub')
    assert(instant.t>0 && instant.t<near.t)
    await hit(action)
    const paired = await read('swap')
    assert.equal(instant.x,paired.x)
    assert.equal(instant.t,paired.t)
    assert(instant.Wh<paired.Wh)
    await hit(action)
    same(await read(),instant)
    await slider.press('End')
    same(await read(),near)
    await hit(root.locator('.ec-hill-gauge'))
    const ledger = root.locator('.ec-hill-ledger')
    await ledger.waitFor()
    report.ledger = await ledger.innerText()
    const terms = await ledger.locator('dd').evaluateAll(items=>items.map(e=>parseFloat(e.innerText)))
    assert.equal(terms.length,10)
    assert(Math.abs(terms[3]-terms.slice(4).reduce((a,b)=>a+b))<.4)
    await shot('06-ledger',300)
    const book = root.locator('.ec-hill-book')
    report.balanceHeight = await book.evaluate(el=>[el.clientHeight, el.scrollHeight])
    const [visible, total] = report.balanceHeight
    if (total > visible + 1) {
      // Tab reaches the figures before the two links. Space scrolls within
      // the card and must not advance the tour or move the parked car.
      await page.keyboard.press('Tab')
      assert(await book.evaluate(el=>el === document.activeElement))
      await page.keyboard.press('Space')
      await page.waitForFunction(()=>document.querySelector('.ec-hill-book')?.scrollTop > 0)
      await page.keyboard.press('End')
      await page.waitForFunction(()=>{
        const el = document.querySelector('.ec-hill-book')
        return el && el.scrollHeight - el.clientHeight - el.scrollTop <= 1
      })
      same(await read('balanceEnd'),near)
      await shot('06b-destinations')
      await page.keyboard.press('Home')
      await page.waitForFunction(()=>document.querySelector('.ec-hill-book')?.scrollTop === 0)
    }
    await page.keyboard.press('Tab')
    assert(await root.locator('.ec-hill-related a').first().evaluate(el=>el === document.activeElement))
    await page.keyboard.press('Escape')
    await ledger.waitFor({state:'hidden'})
    await hit(next)
    await page.locator('.wk-steps[data-step=car]').waitFor()
    await hit(bar.locator('.wk-steps-back'))
    await page.locator('.wk-steps[data-step=compare]').waitFor()
    same(await read('returned'),near)
    await page.waitForTimeout(950)
    await hit(page.locator('.experience-share-button:visible').first())
    const modal = page.locator('.moment-card[open]')
    const card = modal.locator('.moment-card-preview img:not(.moment-card-placeholder)')
    await card.waitFor()
    const data = await card.getAttribute('src')
    assert(data.startsWith('data:image/jpeg;base64,'))
    writeFileSync(join(dir,'07-shared-card.jpg'), Buffer.from(data.split(',')[1],'base64'))
    await hit(modal.locator('.moment-card-actions .btn-secondary').first())
    await page.waitForFunction(()=>window.__localCopy)
    const copied = new URL(await page.evaluate(()=>window.__localCopy))
    const state = copied.searchParams.get('s')
    assert.equal(copied.pathname,start.pathname)
    assert(state.split(',').includes('step:compare') && state.split(',').includes('p:26'))
    assert(state.length<120)
    report.links.shared = state
    await nav(copied)
    same(await read('shared'),near)
    assert.equal(report.steps.shared.source,'link')
    await page.reload({ waitUntil:'domcontentloaded' })
    await root.waitFor({ timeout:60000 })
    same(await read('reloaded'),near)
    const related = root.locator('.ec-hill-compare-links a')
    const battery = await localLink(related.first(),'ev-battery')
    const ice = await localLink(related.last(),'car-teardown')
    await hit(related.first())
    await page.locator('.ev-stage canvas[data-ready=true]').waitFor({ timeout:60000 })
    assert.equal(new URL(page.url()).pathname,battery.pathname)
    const pack = page.locator('.ev-probe')
    await pack.locator('.ev-probe-at span[data-limited=true]').waitFor()
    assert((await pack.locator('h2').innerText()).includes(near.Wh.toFixed(1)))
    report.pack = await pack.innerText()
    await shot('08-pack',690)
    await hit(page.locator('.wk:has(> .ev-stage) .wk-tools button').first())
    const toPeak = page.locator('.wk-card:has(.ev-braking-ledger) a').first()
    const peakLink = await localLink(toPeak,'electric-car')
    assert(peakLink.searchParams.get('s').split(',').includes('at:0'))
    await hit(toPeak)
    await root.waitFor({ timeout:60000 })
    const fromCell = await read('from-pack')
    assert.equal(fromCell.t,0)
    assert.equal(fromCell.near,true)
    assert.equal(fromCell.playing,false)
    await slider.press('End')
    same(await read('pack-to-end'),near)
    await nav(ice)
    const rig = page.locator('.ct-descent')
    await page.locator('.ct-world[data-frame=true]').waitFor({ timeout:60000 })
    assert.equal(await rig.getAttribute('data-ev-start'),'98%')
    assert.equal(Number(await rig.getAttribute('data-ev-disc-wh')),near.discWh)
    assert.equal(Number(await rig.getAttribute('data-metres')),near.x)
    await rig.locator('.ct-speed [role=status]').waitFor()
    const fuel = await rig.evaluate(el=>({ x:+el.dataset.metres,discWh:+el.dataset.discWh,engineWh:+el.dataset.engineWh }))
    assert.equal(fuel.x,near.x)
    assert(fuel.engineWh>0 && fuel.discWh>parked.discWh)
    report.fuel = fuel
    await shot('09-engine',600)
    const back = await localLink(rig.locator('.ct-matched-ev'),'electric-car')
    await nav(back)
    same(await read('from-engine'),near)
    await slider.press('Home')
    await slider.press('PageUp')
    await hit(action)
    const mid = await read('ev-62-at-cursor')
    await hit(related.last())
    await page.locator('.ct-world[data-frame=true]').waitFor({ timeout:60000 })
    assert.equal(await rig.getAttribute('data-ev-start'),'62%')
    assert.equal(Number(await rig.getAttribute('data-ev-disc-wh')),mid.discWh)
    assert.equal(Number(await rig.getAttribute('data-metres')),mid.x)
    await hit(rig.locator('.ct-matched-ev'))
    await root.waitFor({ timeout:60000 })
    same(await read('matched-62-at-cursor'),mid)
    await hit(tools.last())
    assert.equal((await read()).source,'ready')
    if (touch) await touchSlider([0,6,80,40,90,0,28])
    else await slider.press('End')
    await hit(next)
    await page.locator('.wk-steps[data-step=compare]').waitFor()
    assert.equal((await read('held')).source,'held')
    await hit(tools.last())
    await hit(next)
    assert.equal((await read('demo')).source,'demo')
    await slider.press('End')
    const demo = await read('demo-stop')
    assert(Math.abs(demo.x-149.2326)<.001 && Math.abs(demo.Wh-81.9842)<.001)
    await hit(next)
    await page.locator('.ec-hill[data-pair=true]').waitFor()
    await slider.press('End')
    assert(Math.abs((await read('demo-limit')).Wh-14.7466)<.001)
    // End must reach the actual stopped frame, even if it falls between
    // two hundredths of a second. A single arrow must move exactly one tick.
    const offGrid = new URL(start)
    offGrid.searchParams.set('s','step:compare,p:0x27-46')
    await nav(offGrid)
    const precise = await read('off-grid')
    assert.equal(precise.result,'parked')
    await slider.press('Home')
    await slider.press('End')
    same(await read('end-key'),precise)
    await slider.press('ArrowLeft')
    assert.equal((await read()).result,'rolling')
    await slider.press('ArrowRight')
    same(await read('arrow-right'),precise)
    const legacy = new URL(start)
    legacy.searchParams.set('s','step:brake,full:1,soc:1')
    await nav(legacy)
    await page.locator('.wk-steps[data-step=brake]').waitFor()
    assert.equal(await root.count(),0)
    report.legacy = await page.locator('.ec-title').innerText()
    assert.deepEqual(report.errors,[])
    console.log(profile, 'manual miss, stop, comparison, seek, share, links, hand-off and demo passed',report.controlReadyMs,'ms')
  } catch (e) {
    report.fatal = String(e.stack).slice(0,1200)
    await shot('ERROR').catch(()=>{})
    console.error(profile,report.fatal)
    process.exitCode=1
  } finally {
    writeFileSync(join(dir,'result.json'), JSON.stringify(report,null,2)+'\n')
    await context.close()
  }
}

try {
  for (const profile of profiles) await check(profile)
} finally { await browser.close() }
