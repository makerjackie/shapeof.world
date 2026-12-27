/**
 * Run from a fresh, generated checkout with a loopback server already listening.
 * BASE_URL=http://127.0.0.1:47110 SOW_OUT=... node .../verify-browser.mjs
 * Browser emulation only. No real clipboard, external navigation or analytics.
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { worldPath } from '../../../../lib/world-urls.ts'

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:47110').origin
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/)
const out = resolve(process.env.SOW_OUT || '.local/elevator-qa', process.env.ED_ROUND || 'review')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const errors = []
const id = 'elevator-dispatch'
const screenshot = async (p, name) => {
  await p.waitForTimeout(480)
  await p.screenshot({ path: resolve(out, name + '.png'), timeout: 30000 })
}
const phase = (p, value) => p.locator('.ed-world[data-phase="' + value + '"]').waitFor()
const next = p => p.locator('.wk-next').click()
const clickTab = (p, n) => p.locator('.wk-steps-tab>button').nth(n).click()
const value = (p, name) => p.locator('.ed-world').getAttribute('data-' + name)
const body = p => p.locator('.ed-content').innerText()
const centre = async button => {
  const { x, y, width, height } = await button.boundingBox()
  return [x + width / 2, y + height / 2]
}

async function page(width, height, language, reduced = false) {
  const p = await browser.newPage({ viewport: { width, height }, locale: language === 'zh' ? 'zh-CN' : 'en-US',
    isMobile: width < 900, hasTouch: width < 900, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' })
  p.setDefaultTimeout(30000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0, 180)) })
  p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().slice(0, 170)) })
  await p.route('**/*', async route => {
    const u = new URL(route.request().url())
    const safe = u.origin === base && !u.pathname.startsWith('/api/') && !/^\/assets\/[^/]+\/v\d+\//.test(u.pathname)
    if (safe || ['data:', 'blob:'].includes(u.protocol)) return route.continue()
    await route.fulfill({ status: 204 })
  })
  await p.addInitScript(() => {
    if (location.protocol !== 'http:') return // about:blank has an opaque origin on exit.
    localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
    localStorage.setItem('oneworld.guide.elevator-dispatch.v1', 'done')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.snapshotLink = text } } })
    window.qaAudio = { cues: [], closed: 0, pans: [] }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function(...args) {
      window.qaAudio.cues.push([this.buffer?.duration, this.context.state])
      return start.apply(this, args)
    }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function(node, ...args) {
      if (this instanceof StereoPannerNode) window.qaAudio.pans.push(this.pan.value)
      return connect.call(this, node, ...args)
    }
    const close = AudioContext.prototype.close
    AudioContext.prototype.close = function() { window.qaAudio.closed++; return close.call(this) }
  })
  return p
}
async function go(p, lang, params = '', legacy = false) {
  const url = new URL(worldPath(id, lang, { legacy }), base)
  url.searchParams.set('qa', '1')
  url.searchParams.set('ghost', '0')
  if (params) url.searchParams.set('s', params)
  await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.locator('.ed-world').waitFor({ timeout: 70000 })
  assert.equal(await p.locator('.wk-steps').count(), 1)
  assert.equal(await p.locator('.wk-next').count(), 1)
}
async function geometry(p, label) {
  const boxes = await p.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect()
    const b = rect('.ed-building'), bar = rect('.wk-steps'), tools = rect('.ed-tools')
    const n = document.querySelector('.ed-narrative')
    const overlap = Math.min(b.right, tools.right) - Math.max(b.left, tools.left) > 1 &&
      Math.min(b.bottom, tools.bottom) - Math.max(b.top, tools.top) > 1
    return { building: [b.width, b.height].map(Math.round), overlap,
      rail: Math.round(bar.top - b.bottom), overflow: [n.scrollWidth - n.clientWidth, n.scrollHeight - n.clientHeight] }
  })
  console.log(label, boxes)
  assert(!boxes.overlap && boxes.rail >= -1 && boxes.building[1] > 145, label)
  assert(boxes.overflow.every(size => size <= 2), label + ' controls overflow')
}

async function watch(width, height, lang) {
  const p = await page(width, height, lang)
  const key = lang + '-' + width
  try {
    await go(p, lang)
    await screenshot(p, key + '-lobby')
    if (await value(p, 'phase') === 'lobby') await next(p)
    await phase(p, 'pick')
    await geometry(p, key + ' decision')
    await screenshot(p, key + '-pick')
    if (lang === 'en') assert(!/\p{Script=Han}/u.test(await body(p)))
    await next(p)
    assert.equal(await value(p, 'method'), 'demo')
    await next(p)
    await phase(p, 'report')
    await geometry(p, key + ' report')
    assert.match(await body(p), /54/)
    await screenshot(p, key + '-report')
    await next(p)
    await phase(p, 'lab')
    await geometry(p, key + ' lab')
    await screenshot(p, key + '-lab')
    await next(p)
    assert.equal(await value(p, 'method'), 'mean')
    await next(p)
    await phase(p, 'report')
    assert.equal(await p.locator('.wk-steps').getAttribute('data-step'), 'end')
    assert.equal((await p.evaluate(() => window.qaAudio.cues)).length, 0)
    await next(p)
    await p.waitForFunction(() => !document.querySelector('.ed-world') || document.querySelector('.ed-world[data-phase="lobby"]'))
    console.log('watch complete', key)
  } finally { await p.close() }
}

async function hand() {
  const p = await page(1365, 850, 'zh')
  await go(p, 'zh')
  await p.locator('[data-car="0"]').focus()
  await p.keyboard.press('Enter')
  assert.match(await p.locator('.wk-card').innerText(), /满载/)
  await screenshot(p, 'full')
  await p.keyboard.press('ArrowRight')
  await phase(p, 'pick')
  await p.locator('[data-floor="5"]').click()
  assert.match(await p.locator('.wk-card').innerText(), /没有可接/)
  assert.equal(await value(p, 'assignment'), null)
  await p.locator('.wk-card-head button').click()
  const lift = p.locator('[data-car="1"]'), target = p.locator('[data-floor="7"]')
  const drag = async () => {
    await p.mouse.move(...await centre(lift))
    await p.mouse.down()
    await p.mouse.move(...await centre(target), { steps: 10 })
  }
  await drag()
  await p.keyboard.press('Escape')
  await p.mouse.up()
  assert.equal(await value(p, 'phase'), 'pick')
  await drag()
  await screenshot(p, 'decision')
  await p.mouse.up()
  assert.equal(await value(p, 'method'), 'hand')
  assert.equal(await value(p, 'assignment'), '7')
  await next(p)
  await phase(p, 'report')
  console.log('hand 7', await body(p))
  await screenshot(p, 'consequence')
  await p.locator('.ed-actions button').last().click()
  assert.match(await p.locator('.wk-card').innerText(), /P90[\s\S]*25/)
  await screenshot(p, 'distribution')
  await p.locator('.wk-card-head button').click()
  await p.locator('.ed-actions button').first().click()
  await phase(p, 'pick')
  await lift.focus()
  await p.keyboard.press('ArrowUp')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.floor), '1')
  await p.keyboard.press('Enter')
  assert.equal(await value(p, 'assignment'), '1')
  await p.keyboard.press('ArrowRight')
  await phase(p, 'report')
  assert.match(await body(p), /13 秒/)
  await p.keyboard.press('ArrowLeft')
  await phase(p, 'pick')
  await p.locator('[data-floor="3"]').dblclick()
  await next(p)
  await phase(p, 'report')
  assert.match(await body(p), /每个人的等待/)
  await next(p)
  await p.locator('.ed-lab .ed-actions button').last().click()
  assert.equal(await value(p, 'seed'), '27')
  await p.locator('[data-floor="1"]').click()
  await next(p)
  await phase(p, 'report')
  const original = await body(p)
  assert.match(original, /18 秒/)
  assert.match(original, /−0.4 秒/)
  await screenshot(p, 'mean-versus-person')
  await p.locator('.experience-share-button:visible').first().click()
  await p.locator('.moment-card-actions button.btn-secondary').first().click()
  await p.waitForFunction(() => window.snapshotLink)
  const link = new URL(await p.evaluate(() => window.snapshotLink))
  const packed = link.searchParams.get('s')
  assert(packed?.length < 100 && packed.includes('floor:1') && packed.includes('seed:27'))
  console.log('share', packed)
  await screenshot(p, 'share')
  await p.locator('.moment-card-close').click()
  await p.goto('about:blank')
  await go(p, 'zh', packed)
  assert.equal(await body(p), original)
  await p.reload()
  await phase(p, 'report')
  assert.equal(await body(p), original)
  await clickTab(p, 3)
  await p.locator('.ed-lab .ed-actions button').last().click()
  assert.equal(await value(p, 'seed'), '24')
  for (const index of [0, 1]) {
    await p.locator('.ed-lab .wk-tabs button').nth(index).click()
    await p.locator('.ed-lab .ed-actions button').first().click()
    await next(p)
    await phase(p, 'report')
    assert.match(await body(p), index ? /46 秒/ : /59 秒/)
    await screenshot(p, index ? 'zones' : 'nearest')
    await p.locator('.ed-actions button').first().click()
  }
  await p.locator('.ed-goals button').last().click()
  assert.equal(await value(p, 'assignment'), '7')
  await next(p)
  await p.locator('.ed-tools > .wk-round').click()
  await phase(p, 'lobby')
  for (const i of [1, 2, 3, 0]) {
    await clickTab(p, i)
    await phase(p, ['lobby', 'pick', 'report', 'lab'][i])
  }
  await go(p, 'zh', 'seed:wrong,step:ride,at:6,floor:99,rule:fake')
  await phase(p, 'pick')
  assert.equal(await value(p, 'seed'), '10')
  assert.equal(await value(p, 'assignment'), null)
  await go(p, 'en', 'seed:27,step:pick', true)
  console.log('legacy path', p.url(), await value(p, 'phase'))
  await p.close()
}

async function phone() {
  const p = await page(390, 844, 'en', true)
  await go(p, 'en', 'step:pick,seed:27')
  const client = await p.context().newCDPSession(p)
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const touch = async (type, target) => {
    const [x, y] = await centre(target)
    await client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  }
  await touch('touchStart', p.locator('[data-car="1"]'))
  await touch('touchMove', p.locator('[data-floor="1"]'))
  await touch('touchEnd', p.locator('[data-floor="1"]'))
  await phase(p, 'ride')
  assert.equal(await value(p, 'assignment'), '1')
  await p.locator('.wk-transport button').tap()
  const slider = p.locator('.wk-slider')
  await slider.focus()
  await p.keyboard.press('End')
  await p.keyboard.press('ArrowLeft')
  assert.equal(await value(p, 'phase'), 'ride')
  await p.locator('.wk-transport button').tap()
  await phase(p, 'report')
  assert.match(await body(p), /−0.4 s/)
  await screenshot(p, 'phone-hand')
  await p.locator('.ed-actions button').first().tap()
  await p.locator('[data-floor="7"]').tap()
  await next(p)
  await phase(p, 'report')
  await screenshot(p, 'phone-retry')
  assert.equal(await value(p, 'assignment'), '7')
  await p.close()
  console.log('touch + reduced motion + CPU 4x slowdown passed')
}

async function performanceAndSound() {
  const p = await page(1280, 800, 'zh')
  await go(p, 'zh')
  const client = await p.context().newCDPSession(p)
  await client.send('Performance.enable')
  const metrics = async () => Object.fromEntries((await client.send('Performance.getMetrics')).metrics
    .filter(m => ['JSHeapUsedSize', 'Nodes', 'TaskDuration', 'LayoutCount'].includes(m.name)).map(m => [m.name, m.value]))
  const audio = () => p.evaluate(() => window.qaAudio)
  const sound = p.locator('[data-bgm-muted]:visible').first()
  assert.equal(await sound.getAttribute('data-bgm-muted'), 'true')
  await sound.click()
  assert.equal(await sound.getAttribute('data-bgm-muted'), 'false')
  await client.send('HeapProfiler.collectGarbage')
  const before = await metrics()
  await p.evaluate(() => {
    const canvas = document.querySelector('.lift-cutaway canvas:last-of-type')
    const ctx = canvas.getContext('2d'), clear = ctx.clearRect
    window.frameTimes = []
    ctx.clearRect = function(...args) { window.frameTimes.push(performance.now()); clear.apply(this, args) }
  })
  await phase(p, 'pick')
  await p.locator('[data-floor="7"]').click()
  await p.waitForTimeout(3400)
  const active = await audio()
  console.log('audio', active)
  assert(active.cues.some(c => c[0] > 0 && c[1] === 'running'))
  await sound.click()
  await p.waitForTimeout(200)
  const muted = await audio()
  assert(muted.closed > 0)
  console.log('mute closed contexts', muted.closed)
  assert(active.pans.some(x => x > 0) && active.pans.some(x => x < 0))
  await p.waitForTimeout(1000)
  assert.equal((await audio()).cues.length, muted.cues.length)
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.waitForTimeout(250)
  const slider = p.locator('.wk-slider')
  const paused = await slider.inputValue()
  await p.waitForTimeout(480)
  assert.equal(await slider.inputValue(), paused)
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
  await p.locator('.ed-world[data-phase="report"]').waitFor({ timeout: 78000 })
  await screenshot(p, 'natural-end')
  const samples = await p.evaluate(() => {
    const times = window.frameTimes
    const dt = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b)
    return { updates: times.length, medianIntervalMs: dt[Math.floor(dt.length * .5)],
      p95IntervalMs: dt[Math.floor(dt.length * .95)], elapsedMs: times.at(-1) - times[0] }
  })
  const peak = await metrics()
  await client.send('HeapProfiler.collectGarbage')
  console.log('real-time smoke', samples, 'before', before, 'at report', peak, 'after GC', await metrics())
  assert.match(await body(p), /54 秒/)
  await p.close()
}

const scope = process.env.ED_CASE || 'all'
const runCase = async (name, action) => {
  if (scope !== 'all' && !scope.split(',').includes(name)) return
  try { await action(); console.log('PASS', name) }
  catch (error) {
    errors.push(name + ' ' + error.stack)
    console.log('FAIL', name, error.message)
    for (const context of browser.contexts()) {
      for (const p of context.pages()) {
        await screenshot(p, 'failure-' + name).catch(() => {})
        console.log('state', p.url(), await body(p).catch(() => 'n/a'))
      }
      await context.close()
    }
  }
}
try {
  await runCase('hand', hand)
  await runCase('phone', phone)
  for (const [w, h] of [[1365, 850], [390, 844], [844, 390]]) {
    for (const lang of ['zh', 'en']) await runCase(lang + w, () => watch(w, h, lang))
  }
  await runCase('compact', async () => {
    for (const [width, height] of [[320, 568], [568, 320], [667, 375], [375, 667]]) {
      const p = await page(width, height, 'en')
      await go(p, 'en', 'step:lab,seed:24')
      await geometry(p, width + ' lab')
      await screenshot(p, 'compact-' + width)
      await p.locator('.ed-goals button').last().click()
      await next(p)
      await phase(p, 'report')
      await geometry(p, width + ' report')
      await screenshot(p, 'compact-report-' + width)
      await p.locator('.ed-actions button').first().click()
      await p.locator('[data-floor="1"]').tap()
      assert.equal(await value(p, 'assignment'), '1')
      await p.close()
    }
  })
  await runCase('natural', performanceAndSound)
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
console.log('Verified', scope, out)
