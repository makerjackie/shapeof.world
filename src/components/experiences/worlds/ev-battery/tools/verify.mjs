// BASE_URL=http://127.0.0.1:47313 OUT=/tmp/ev-qa node .../tools/verify.mjs [390x844-en-reduce]
// Walks the whole world the way a visitor does: the dive, one slider per step, cards, keys, links old and new, a lost 3D context.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const { BASE_URL: base, OUT: out } = process.env
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base) && out, 'Set BASE_URL to the local preview and OUT to an evidence directory.')
const devices = process.argv.slice(2)
if (!devices.length) devices.push('1280x800-zh', '360x640-en-reduce', '667x375-zh-no-gl')
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--disable-sync', '--no-pings', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] })

async function check(device) {
  const [, w, h, lang, still, noGL] = /^(\d+)x(\d+)-(zh|en)(-reduce)?(-no-gl)?$/.exec(device) ?? []
  assert(lang, 'Use 1280x800-zh, 390x844-en-reduce or 667x375-zh-no-gl')
  const viewport = { width: Number(w), height: Number(h) }, touch = Math.min(viewport.width, viewport.height) < 700, folder = join(out, device), report = { device, errors: [], readings: {}, images: [] }
  mkdirSync(folder, { recursive: true })
  const context = await browser.newContext({ viewport, screen: viewport, locale: lang === 'zh' ? 'zh-CN' : 'en-US', hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: still ? 'reduce' : 'no-preference' })
  await context.route('**/*', route => { const url = new URL(route.request().url()); return url.protocol === 'data:' || url.protocol === 'blob:' || url.origin === base && !/^\/(?:api|cdn-cgi|bgm|analytics)(?:\/|$)/.test(url.pathname) ? route.continue() : route.fulfill({ status: 204 }) })
  await context.addInitScript(base => { if (location.origin !== base) return; sessionStorage.setItem('oneworld.analytics.qa', '1'); localStorage.setItem('oneworld.site-bgm.muted.v1', '1') }, base)
  const page = await context.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text().slice(0, 300)) })
  const prefix = lang === 'zh' ? '/zh/' : '/', root = page.locator('.wk:has(> .ev-stage)'), slider = root.locator('.wk-transport input[type=range]'), next = root.locator('.wk-next'), info = root.locator('.wk-tools button').first(), card = root.locator('.wk-card'), ready = root.locator('.ev-stage canvas[data-ready=true]')
  const step = id => root.locator('.wk-steps[data-step="' + id + '"]').waitFor(), tap = node => touch ? node.tap() : node.click()
  const load = async (state, id) => { await page.goto(base + prefix + 'ev-battery?qa=1&ghost=0' + (state ? '&s=' + state : ''), { waitUntil: 'domcontentloaded', timeout: 90000 }); await ready.waitFor({ timeout: 60000 }); await step(id) }
  const facts = () => root.locator('.ev-facts dd').evaluateAll(all => all.map(d => Number(d.textContent.match(/\d+(?:\.\d+)?/)?.[0])))
  const picture = async name => { await page.waitForTimeout(500); await page.screenshot({ path: join(folder, name + '.jpg'), scale: 'css', quality: 88, timeout: 30000 }); report.images.push(name) }
  const reach = async () => { for (const node of [slider, next, info]) assert(await node.evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }), 'A control is covered or cut off') }
  try {
    // From the car down to the lithium, with the one button.
    await load('', 'pack'); assert.equal(await slider.count(), 0)
    for (const id of ['open', 'module', 'cell', 'roll', 'layers', 'home']) { await tap(next); await step(id); await reach() }
    await slider.press('Home'); await step('pack'); assert.equal(await slider.count(), 1, 'The slider must not vanish under the hand'); await slider.press('End'); await step('home')
    // Each step moves one thing, and the readings follow.
    await tap(next); await step('move'); if (!still) await page.waitForFunction(() => Number(document.querySelector('.wk-transport input').value) > .9, null, { timeout: 20000 })
    const full = await facts(); for (let k = 0; k < 6; k++) await slider.press('ArrowLeft'); const less = await facts(); assert(less[0] < full[0]); report.readings.move = [full, less]
    await load('step:winter', 'winter'); await reach(); const warm = await facts(); await slider.press('Home'); const cold = await facts(); const lost = await root.locator('.wk-title h2').innerText(); assert(warm.every(n => n === 0) && cold[0] > 50 && cold[2] > 20 && lost.includes(String(cold[0] + cold[1] + cold[2])), 'The missing kilometres do not add up'); report.readings.winter = [warm, cold]; await picture('winter')
    await load('step:fast', 'fast'); await reach(); const start = await facts(); await slider.press('End'); const end = await facts(); assert(end[0] > 95 && end[1] < start[1] / 5); report.readings.fast = [start, end]
    await load('step:age', 'age'); await reach(); const young = await facts(); await slider.press('End'); const old = await facts(); assert(old[0] < young[0] * .8); report.readings.age = [young, old]; await picture('age')
    // The card: by key, page by page, and back to the button it came from.
    await info.press('Enter'); await card.waitFor(); await page.waitForFunction(() => document.activeElement?.matches('.wk-card-head button')); await tap(card.locator('.wk-card-foot button').last()); await picture('card')
    await page.keyboard.press('Escape'); await card.waitFor({ state: 'hidden' }); await page.waitForFunction(() => document.activeElement?.matches('.wk-tools button'))
    if (still) { const draws = await root.locator('.ev-stage canvas').evaluate(async canvas => { const gl = canvas.getContext('webgl2'), draw = gl.drawElements; let count = 0; gl.drawElements = function (...args) { count++; return draw.apply(this, args) }; await new Promise(done => setTimeout(done, 600)); gl.drawElements = draw; return count }); assert.equal(draws, 0, 'A still picture must not keep drawing') }
    // Links from before.
    for (const [state, id] of [['mode:miles,way:city,temp:-7', 'winter'], ['mode:inside,deep:0.66', 'roll'], ['mode:charge,power:1', 'fast'], ['mode:night', 'winter']]) await load(state, id)
    // The braking run brought here from the downhill challenge.
    const trace = 'mode:charge,regen:1,p:0x27-42,'
    await load(trace + 'soc:0.62,cellTemp:26', 'regen'); await reach(); const title = () => root.locator('.ev-probe h2').innerText()
    assert.match(await title(), /82\.0\s*Wh/); assert.match(await root.locator('.ev-probe').innerText(), /67\.2\s*Wh/); const room = await facts(); await picture('regen')
    await load(trace + 'soc:0.98,cellTemp:26', 'regen'); assert.match(await title(), /14\.7\s*Wh/); await root.locator('.ev-probe-at span[data-limited=true]').waitFor(); const tight = await facts(); assert(tight[0] < room[0] && tight[1] > room[1] && tight[2] < room[2]); report.readings.regen = [room, tight]
    await tap(info); const [wheel, stored, disc, rest] = await card.locator('.ev-braking-ledger dd').evaluateAll(all => all.map(d => Number.parseFloat(d.textContent))); assert(Math.abs(wheel - stored - disc - rest) < .201, 'The braking power does not add up')
    const link = new URL(await card.locator('a').first().getAttribute('href'), base); assert.equal(link.pathname, prefix + 'electric-car'); assert(link.searchParams.get('s').split(',').includes('p:0x27-42')); await page.keyboard.press('Escape')
    await slider.press('End'); assert.equal((await facts())[2], 0)
    if (noGL) {
      await load('step:winter,temp:-20', 'winter'); const before = await facts(), loss = await ready.evaluateHandle(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context'))
      await loss.evaluate(e => e.loseContext()); await root.locator('.ev-broken').waitFor(); assert.deepEqual(await facts(), before); await picture('no-gl'); await slider.press('End'); assert((await facts())[0] < before[0])
      await loss.evaluate(e => e.restoreContext()); await ready.waitFor({ timeout: 60000 }); await picture('restored')
    }
  } catch (error) { report.errors.push(String(error.stack ?? error).slice(0, 700)); await picture('failure').catch(() => {}) }
  await context.close(); writeFileSync(join(folder, 'report.json'), JSON.stringify(report, null, 2) + '\n'); if (report.errors.length) process.exitCode = 1; console.log(device, JSON.stringify(report.readings), report.errors)
}
try { for (const device of devices) await check(device) } finally { await browser.close() }
