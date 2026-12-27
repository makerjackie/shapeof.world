/** Integration harness. Point at a dedicated loopback server, always in QA mode. */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit, firefox } from 'playwright'
import { worldPath } from '../../../../../lib/world-urls.ts'

export const out = process.env.QA_OUT
export const base = process.env.QA_BASE || 'http://127.0.0.1:47111'
if (new URL(base).hostname !== '127.0.0.1') throw new Error('Use only the dedicated loopback QA server')
export const report = { base, errors: [], external: [], reporting: [], visits: [], renders: [] }
export const shots = new Map()
export const host = async (browser = 'chromium') => {
  await mkdir(out, { recursive: true })
  return ({ chromium, webkit, firefox, chrome: chromium })[browser].launch(browser === 'chrome'
    ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] } : {})
}
export async function open(browser, { width = 1440, height = 900, locale = 'zh', query = '',
  mobile = width < 980, reduce = false, dpr = 1, muted = true, before } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile && browser.browserType().name() !== 'firefox',
    deviceScaleFactor: dpr, hasTouch: mobile, locale: locale === 'zh' ? 'zh-CN' : 'en-US',
    reducedMotion: reduce ? 'reduce' : 'no-preference', serviceWorkers: 'block',
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base) {
      report.external.push(url.hostname)
      return route.fulfill({ status: 204 })
    }
    if (/^\/(?:api\/(?:event|track|analytics|vitals)|cdn-cgi\/rum)/.test(url.pathname)) {
      report.reporting.push(url.pathname)
      return route.fulfill({ status: 204 })
    }
    return route.continue()
  })
  await context.addInitScript(({ muted }) => {
    localStorage.setItem('oneworld.site-bgm.muted.v1', muted ? '1' : '0')
    localStorage.setItem('oneworld.guide.beaker-lab.v1', 'done')
    sessionStorage.setItem('oneworld.analytics.qa', '1')
    navigator.sendBeacon = () => true
  }, { muted })
  if (before) await context.addInitScript(before)
  const page = await context.newPage()
  const id = locale + '-' + width + 'x' + height
  page.on('pageerror', error => report.errors.push({id, kind:'page', message: error.stack?.slice(0,1800) || error.message}))
  page.on('console', item => {
    if (item.type() === 'error' || item.type() === 'warning')
      report.errors.push({id,kind:item.type(),message:item.text().slice(0,500)})
  })
  page.on('response', res => {
    if (res.status() >= 400) report.errors.push({id,kind: res.status(),message: res.url().slice(0,250)})
  })
  const url = base + worldPath('beaker-lab',locale) + '?qa=1&ghost=0' + (query ? '&' + query : '')
  const start = Date.now()
  await page.goto(url, { waitUntil:'domcontentloaded', timeout:90000 })
  try {
    await page.locator('.bl-stage[data-quality]').waitFor({state:'visible',timeout:50000})
    await page.locator('.wk-next').waitFor({ state:'visible', timeout:5000 })
  } catch (error) {
    console.log('Failed to load',page.url(),(await page.locator('body').innerText()).slice(0,900),report.errors.slice(0,6))
    await page.screenshot({path:join(out,'failure-'+id+'.jpg'),quality:90})
    throw error
  }
  report.visits.push({ id, query, loaded: Date.now()-start, url:page.url() })
  await page.evaluate(() => document.fonts.ready)
  return page
}
export async function shot(page, name) {
  await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:92,timeout:20000})
  const data = await page.locator('.bl-lab').evaluate(el=>{
    const text = el.innerText
    const bounds = {}
    for(const node of el.querySelectorAll('.wk-title,.wk-card,.wk-steps,.wk-tools,.wk-transport,.bl-tracks,.bl-swap,.bl-sample,.bl-state,.wk-actions,.bl-alert')) {
      const {x,y,width,height} = node.getBoundingClientRect()
      if(width && height) bounds[node.className]=[x,y,width,height].map(Math.round)
    }
    return { step:el.dataset.state, text, bounds, size:[innerWidth,innerHeight], href:location.href, quality:el.querySelector('canvas').dataset.quality }
  })
  report.renders.push({name,...data})
  shots.set(name,data)
  return data
}
export const save = async () => writeFile(join(out,'report.json'),JSON.stringify(report,null,2))
export const next = (page) => page.locator('.wk-next').click()
export const step = (page) => page.locator('.wk-steps').getAttribute('data-step')
export const close = (page) => page.context().close()
