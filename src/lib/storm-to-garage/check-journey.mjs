#!/usr/bin/env node
/**
 * Start the Vite dev server on loopback in the isolated repository.
 * Run with Node 24 from the root. Optional --en, --portrait, --landscape, --tiny, --short, --tablet.
 * No requests or clipboard writes escape the local test.
 */
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { worldPath } from '../world-urls.ts'
import { decodeShareState } from '../share-state.ts'

const language = process.argv.includes('--en') ? 'en' : 'zh'
const size = ['tiny', 'short', 'portrait', 'landscape', 'tablet'].find(name => process.argv.includes('--' + name)) ?? 'desktop'
const viewport = {
  tiny: { width: 320, height: 568 }, short: { width: 568, height: 320 },
  tablet: { width: 768, height: 512 }, portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 },
  desktop: { width: 1366, height: 820 },
}[size]
const mobile = size !== 'desktop'
const port = Number(process.env.QA_PORT || 47102)
assert(Number.isInteger(port) && port > 1024 && port <= 65535)
const origin = 'http://127.0.0.1:' + port
const root = resolve(process.env.QA_DIR || '.local/qa', 'journey-' + language + '-' + size)
await mkdir(root, { recursive: true })
const city = 'city-cutaway', garage = 'inside-a-neighborhood', eye = 'typhoon-eye'
const path = id => worldPath(id, language)
const report = { language, viewport, stops: [], shares: [], errors: [], blocked: [] }
const browser = await chromium.launch({
  channel: 'chromium', headless: true, args: ['--mute-audio', '--disable-background-networking', '--enable-precise-memory-info'],
})

try {
  const context = await browser.newContext({
    viewport, reducedMotion: 'reduce', locale: language === 'zh' ? 'zh-CN' : 'en-US',
    serviceWorkers: 'block', isMobile: mobile, hasTouch: mobile,
  })
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method())
      || /^\/(?:api|insights|analytics|events|beacon)(?:\/|$)|\.(mp3|m4a|wav|ogg)$/i.test(url.pathname)) {
      report.blocked.push(url.origin + url.pathname)
      return route.fulfill({ status: 204 })
    }
    return route.continue()
  })
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copiedMoment = text } },
    })
    sessionStorage.setItem('oneworld.analytics.qa', '1')
  })
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  page.on('pageerror', e => report.errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') report.errors.push({ url: page.url(), message: m.text().slice(0, 480) })
  })
  page.on('response', r => {
    if (r.status() >= 400) report.errors.push([r.status(), r.url()])
  })
  const slider = page.locator('.wk-transport input')
  const press = el => mobile ? el.tap() : el.click()
  const action = () => press(page.locator('.wk-title .wk-action').first())
  const rows = () => page.locator('.city-comparison tbody tr').evaluateAll(items =>
    items.map(row => Array.from(row.querySelectorAll('td'), cell => Number(cell.textContent))))
  const ready = async (id, selector) => {
    await page.waitForURL(url => url.pathname === path(id), { waitUntil: 'domcontentloaded' })
    await page.waitForSelector(selector)
    await page.waitForSelector('.wk-steps[data-step]')
    assert.equal(new URL(page.url()).searchParams.get('qa'), '1')
  }
  const seek = async value => {
    await slider.fill(String(value))
    assert.equal(await slider.inputValue(), String(value))
  }
  const visit = async (id, selector) => {
    const link = page.locator('.storm-journey a[href*="' + id + '"]')
    const next = new URL(await link.getAttribute('href'), origin)
    assert.equal(next.origin, origin)
    assert.equal(next.pathname, path(id))
    assert(next.href.length < 200)
    await press(link)
    await ready(id, selector)
  }
  const snap = async label => {
    await page.waitForTimeout(750)
    const title = await page.locator('.wk-title').innerText()
    const state = decodeShareState(new URL(page.url()).searchParams.get('s'))
    const browserStats = await page.evaluate(() => ({
      milliseconds: Math.round(performance.now()),
      heap: performance.memory?.usedJSHeapSize,
      canvases: [...document.querySelectorAll('.wk canvas')].map(c => [c.width, c.height]),
      // A centre-only test missed the step rail obscuring the bottom of
      // the garage links. Check the edges of each touch target as well.
      links: [...document.querySelectorAll('.storm-journey a, .wk-title .wk-action')].map(a => {
        const b = a.getBoundingClientRect()
        const exposed = b.width > 0 && b.height > 0 && [0.16, 0.5, 0.84].every(y =>
          a.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height * y)))
          && [...document.querySelectorAll('.wk-steps, .wk-transport')].every(el => {
            const r = el.getBoundingClientRect()
            return Math.min(b.right, r.right) - Math.max(b.left, r.left) <= 2
              || Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) <= 2
          })
        return { label: a.ariaLabel, text: a.innerText, length: a.href?.length, exposed }
      }),
    }))
    report.stops.push({ label, title, state, slider: await slider.inputValue(), browserStats })
    await page.screenshot({ path: resolve(root, label + '.jpg'), quality: 88 })
    for (const button of browserStats.links) {
      assert(button.exposed, label + ' covered action: ' + button.text)
    }
    console.log(label, state)
    return state
  }

  // The copy button writes to the in-page stub above. Reopen only its state
  // on loopback, without visiting the public URL or invoking native share.
  const copy = async id => {
    await page.evaluate(() => { window.copiedMoment = '' })
    await press(page.locator('.experience-share-button:visible').first())
    await press(page.locator('.moment-card-actions .btn-secondary').first())
    await page.waitForFunction(() => window.copiedMoment)
    const moment = new URL(await page.evaluate(() => window.copiedMoment))
    await press(page.locator('.moment-card-close'))
    const packed = moment.searchParams.get('s')
    assert(packed && packed.length <= 180)
    assert.equal(moment.pathname, path(id))
    report.shares.push({ id, length: packed.length, state: decodeShareState(packed) })
    return packed
  }
  const open = async (id, packed, selector) => {
    await page.goto(origin + path(id) + '?qa=1&s=' + packed, { waitUntil: 'domcontentloaded' })
    await ready(id, selector)
  }
  await open(city, 'step:storm', '.city-comparison')
  await seek(120)
  await snap('01-grate')
  await action()
  const clear = await rows()
  assert.equal(clear[0][0], clear[0][1])
  assert.deepEqual(clear[1], [22, 178])
  await snap('02-clear')
  await seek(300)
  const before = await rows()
  await press(page.locator('.wk-next'))
  await page.waitForSelector('.wk-steps[data-step=tide]')
  assert.equal((await rows())[0][0], before[0][1], 'The street jumped on entering the outfall')
  await action()
  const gate = await rows()
  assert.equal(gate[0][0], gate[0][1])
  assert.deepEqual(gate[1], [101, 235])
  await snap('03-outfall')
  await seek(540)
  const highLow = await rows()
  assert.deepEqual(highLow[0], [100, 36])
  assert.deepEqual(highLow[3], [6.5, 0])
  await snap('04-tide')
  const shared = await copy(city)
  const saved = decodeShareState(shared)
  assert.deepEqual([saved.c, saved.l, saved.t], ['120', '300', '540'])
  await open(city, shared, '.city-comparison')
  assert.deepEqual(await rows(), highLow)
  await visit(garage, '.nh-rain-table')
  assert.equal(await slider.inputValue(), '540')
  await snap('05-ramp')
  await seek(480)
  // At peak rain, the same button can return to the first overtopping or
  // the second pump starting. Neither jump may change the selected soil.
  const view = page.locator('.nh-rain-table .nh-pills button')
  const event = async (label, seconds, soil) => {
    await action()
    assert.equal(await slider.inputValue(), String(seconds))
    const saved = await snap(label)
    assert.equal(saved.soil || '0', soil)
    const note = await page.locator('.nh-rain-title').innerText()
    assert.match(note, /0\.25/)
    await action()
    assert.equal(await slider.inputValue(), '480')
    return note
  }
  await event('05a-ramp-spill', 169, '0')
  await press(view.first())
  const spill = await event('05b-site-spill', 169, '0')
  assert.match(spill, /41\.9 mm/)
  assert.match(spill, /15\.2 L\/s/)
  await press(view.nth(1))
  await press(page.locator('.nh-rain-table [role=group] > button').last())
  await snap('06-porous')
  await press(page.locator('.nh-rain-table .nh-pills button').last())
  const sump = await snap('07-sump')
  assert.deepEqual([sump.t, sump.soil, sump.spot], ['480', '1', 'sump'])
  const pump = await event('07a-second-pump', 263, '1')
  assert.match(pump, /20\.0 L\/s/)
  const garageShare = await copy(garage)
  const garageState = decodeShareState(garageShare)
  assert.deepEqual([garageState.t, garageState.soil, garageState.spot, garageState.road],
    [sump.t, sump.soil, sump.spot, sump.road])
  await open(garage, garageShare, '.nh-rain-table')
  assert.equal(await slider.inputValue(), '480')
  await visit(eye, '.wk-steps[data-step=peak]')
  assert.equal(await slider.inputValue(), '10')
  assert.doesNotMatch(await page.locator('.wk-title').innerText(), /75/)
  for (let i = 0; i < 8; i++) await slider.press('ArrowRight')
  assert.equal(await slider.inputValue(), '14')
  assert.match(await page.locator('.wk-title').innerText(), /75/)
  await snap('08-wind')
  await action()
  await page.waitForSelector('.wk-steps[data-step=fly-eye]')
  await page.waitForTimeout(1600)
  const sky = await snap('09-sky')
  assert.equal(sky.up, '1')
  const skyShare = await copy(eye)
  const eyeState = decodeShareState(skyShare)
  assert.deepEqual([eyeState.at, eyeState.up, eyeState.road, eyeState.yard],
    ['1', '1', sky.road, '480_1_sump'])
  await open(eye, skyShare, '.wk-steps[data-step=fly-eye]')
  await page.waitForSelector('.storm-journey a')
  await visit(garage, '.nh-rain-table')
  const yard = await snap('10-yard-return')
  assert.deepEqual([yard.t, yard.soil, yard.spot, yard.hold], ['480', '1', 'sump', '1'])
  assert.match(await page.locator('.storm-journey a').first().getAttribute('aria-label'), /09:00/)
  await visit(city, '.city-comparison')
  assert.deepEqual(await rows(), highLow)
  const street = await snap('11-street-return')
  assert.deepEqual([street.t, street.c, street.l], ['540', '120', '300'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(city, '.city-comparison')
  assert.deepEqual(await rows(), highLow)
  await snap('12-refresh')
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await ready(garage, '.nh-rain-table')
  assert.equal(await slider.inputValue(), '480')
  await page.goForward({ waitUntil: 'domcontentloaded' })
  await ready(city, '.city-comparison')
  assert.deepEqual(await rows(), highLow)
  // An active replay must survive reload even if no one pressed pause.
  // This also catches a stale 160 ms debounce that reset on every tick.
  await open(city, 'step:storm,t:40', '.city-comparison')
  await page.locator('.wk-transport button').first().press('Enter')
  await page.waitForFunction(() => Number(document.querySelector('.wk-transport input').value) > 50)
  await action()
  await page.waitForTimeout(1320)
  const live = decodeShareState(new URL(page.url()).searchParams.get('s'))
  const beforeReload = Number(await slider.inputValue())
  assert(Number(live.c) >= 50 && Number(live.t) > Number(live.c))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready(city, '.city-comparison')
  const afterReload = Number(await slider.inputValue())
  const restored = await snap('13-live-reload')
  assert.equal(restored.c, live.c)
  assert.equal(Number(restored.t), afterReload)
  assert(Math.abs(beforeReload - afterReload) <= 18)
  report.live = { beforeReload, afterReload, mark: live.c }
  report.measurements = { clear, gate, highLow }
  assert.deepEqual(report.errors, [])
  report.passed = true
} catch (error) {
  report.failure = String(error)
  const page = browser.contexts()[0]?.pages()[0]
  await page?.screenshot({ path: resolve(root, 'failure.jpg'), timeout: 10000 }).catch(() => {})
  throw error
} finally {
  await writeFile(resolve(root, 'report.json'), JSON.stringify(report, null, 2))
  await browser.close()
}
