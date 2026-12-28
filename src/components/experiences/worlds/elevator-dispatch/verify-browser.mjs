/**
 * Walks the lift page in a real browser: every step, old and new share links, keyboard, touch, less motion, sound.
 * Needs a server that is already running on this computer:
 * BASE_URL=http://127.0.0.1:47110 SOW_OUT=... node .../verify-browser.mjs      (ED_CASE=walk,links runs only those)
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { worldPath } from '../../../../lib/world-urls.ts'

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:47110').origin, id = 'elevator-dispatch'
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/)
const out = resolve(process.env.SOW_OUT || '.local/elevator-qa', 'verify'); await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] }).catch(() => chromium.launch())
const errors = []

async function open(size, lang, query = '', { reduced = false } = {}) {
  const [width, height] = size, touch = Math.min(width, height) < 600
  const p = await browser.newPage({ viewport: { width, height }, locale: lang === 'zh' ? 'zh-CN' : 'en-US', isMobile: touch, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' })
  p.setDefaultTimeout(30000)
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text().slice(0, 200)) })
  await p.route('**/*', async route => { const u = new URL(route.request().url()); if (u.origin === base && !u.pathname.startsWith('/api/') || ['data:', 'blob:'].includes(u.protocol)) return route.continue(); await route.fulfill({ status: 204 }) })
  await p.addInitScript(() => {
    if (location.protocol !== 'http:') return
    localStorage.setItem('oneworld.site-bgm.muted.v1', '1'); localStorage.setItem('oneworld.guide.elevator-dispatch.v1', 'done')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
    window.cues = 0; window.closed = 0
    const start = AudioBufferSourceNode.prototype.start, close = AudioContext.prototype.close
    AudioBufferSourceNode.prototype.start = function (...a) { window.cues++; return start.apply(this, a) }; AudioContext.prototype.close = function () { window.closed++; return close.call(this) }
  })
  await visit(p, lang, query); return p
}
async function visit(p, lang, query = '') {
  const url = new URL(worldPath(id, lang), base); url.searchParams.set('qa', '1'); url.searchParams.set('assets', 'origin'); url.searchParams.set('ghost', '0'); if (query) url.searchParams.set('s', query)
  await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 }); await p.locator('.el-world[data-ready]').waitFor({ timeout: 70000 })
}
const at = (p, step) => p.locator(`.el-world[data-step="${step}"]`).waitFor(), next = p => p.locator('.wk-next').click(), data = (p, name) => p.locator('.el-world').getAttribute('data-' + name)
const numbers = async p => (await p.locator('.el-sum b').allInnerTexts()).map(Number), end = async p => { await p.locator('.wk-transport input, .wk-transport [role=slider]').first().focus(); await p.keyboard.press('End'); await p.waitForTimeout(300) }
const shot = (p, name) => p.screenshot({ path: resolve(out, name + '.png') })

/** The whole way through with the one big button. */
async function walk(size, lang, options) {
  const p = await open(size, lang, '', options); await at(p, 'lobby')
  assert.equal(await p.locator('.el-lift, .el-sum').count(), 0, 'the opening only shows the house')
  await next(p); await at(p, 'pick'); assert.equal(await p.locator('.el-lift:enabled').count(), 3); assert.equal(await data(p, 'sent'), null)
  await next(p); await at(p, 'pick'); assert.equal(await data(p, 'sent'), 'A', 'the button shows an answer before it goes on')
  await next(p); await at(p, 'compare'); await end(p); const [near, total] = await numbers(p); assert(near > total + 15, `nearest ${near}, total ${total}`)
  await next(p); await at(p, 'forgot'); assert.equal(await data(p, 'fair'), null); await next(p); assert.equal(await data(p, 'fair'), 'true')
  await next(p); await at(p, 'ask'); await end(p); const [without, asked] = await numbers(p); assert(asked > without + 15, `delivered ${without}, asked first ${asked}`)
  await next(p); await at(p, 'lab'); const before = await p.locator('.el-now b').innerText(); await p.locator('.wk-tabs button').last().click(); await p.waitForTimeout(300); const after = await p.locator('.el-now b').innerText(); assert(Number(after) < Number(before) * .7, `queue ${before}, asked first ${after}`)
  await next(p); await at(p, 'end'); if (lang === 'en') assert(!/\p{Script=Han}/u.test(await p.locator('.wk').innerText()), 'left in Chinese')
  assert.equal(await p.evaluate(() => window.cues), 0, 'silent while the page is muted'); await shot(p, `end-${size[0]}-${lang}`); await p.close()
}

/** Send each lift by hand, by keyboard, by touch. */
async function send() {
  const p = await open([1365, 850], 'zh', 'step:pick'), titles = new Set()
  for (const [i, name] of ['A', 'B', 'C'].entries()) { await p.locator('.el-choices button').nth(i).click(); assert.equal(await data(p, 'sent'), name); titles.add(await p.locator('.wk-title h2, .wk-title h1').first().innerText()) }
  assert.equal(titles.size, 3); await p.locator('.wk-tools button').last().click(); assert.equal(await data(p, 'sent'), null)
  await p.locator('.el-lift').nth(1).focus(); await p.keyboard.press('Enter'); assert.equal(await data(p, 'sent'), 'B')
  await p.locator('.el-stage canvas').focus().catch(() => {}); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('ArrowRight'); await at(p, 'compare'); await p.keyboard.press('ArrowLeft'); await at(p, 'pick'); await p.close()
  const t = await open([390, 844], 'zh', 'step:pick'); await t.locator('.el-lift').nth(2).tap(); assert.equal(await data(t, 'sent'), 'C'); await t.close()
}

async function links() {
  const p = await open([1280, 800], 'zh', 'seed:27,step:ride,at:6,floor:3'); await at(p, 'pick')
  await visit(p, 'zh', 'seed:27,step:report'); await at(p, 'compare')
  await visit(p, 'zh', 'step:lab,rule:zone,seed:24'); await at(p, 'lab'); assert.equal(await p.locator('.wk-tabs [aria-pressed="true"]').innerText(), '先问几楼')
  await visit(p, 'zh', 'step:nowhere,sent:99,rush:9000,rule:fake'); await at(p, 'lobby')
  await visit(p, 'zh', 'step:lab,rule:nearest,rush:100'); const chosen = () => p.locator('.wk-tabs [aria-pressed="true"]').innerText(), rush = () => p.locator('.wk-transport output, .wk-transport').last().innerText(), words = [await chosen(), await rush()]
  await p.locator('.experience-share-button:visible').first().click(); await p.locator('.moment-card-actions button.btn-secondary').first().click(); await p.waitForFunction(() => window.copied)
  const packed = new URL(await p.evaluate(() => window.copied)).searchParams.get('s'); assert(packed && packed.length < 100 && packed.includes('rush:100') && packed.includes('rule:nearest'), packed); await shot(p, 'share')
  await p.goto('about:blank'); await visit(p, 'zh', packed); await at(p, 'lab'); assert.deepEqual([await chosen(), await rush()], words); await p.close()
}

async function sound() {
  const p = await open([1280, 800], 'zh'), mute = p.locator('[data-bgm-muted]:visible').first(); assert.equal(await mute.getAttribute('data-bgm-muted'), 'true')
  await mute.click(); await p.waitForFunction(() => window.cues > 0, null, { timeout: 20000 }); await mute.click(); await p.waitForTimeout(400); const heard = await p.evaluate(() => window.cues); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => window.cues), heard, 'quiet again'); await p.close()
}

/** The number of people waiting, the words and the lifts keep out of each other's way, and the chart stands over its minutes. */
async function fit() {
  const wrong = []
  for (const [name, size] of Object.entries({ desktop: [1440, 900], phone: [390, 844], small: [360, 640], landscape: [844, 390], low: [667, 375] })) for (const lang of ['zh', 'en']) {
    const p = await open(size, lang, 'step:lab,rush:120'); await p.locator('.wk-tabs button').last().click(); await p.locator('.wk-tabs button').first().click(); await p.waitForTimeout(700)
    const clash = await p.evaluate(() => {
      const box = s => [...document.querySelectorAll(s)].map(e => { const r = document.createRange(); r.selectNodeContents(e); const q = e.matches('.wk-tabs, .wk-transport > *') ? e.getBoundingClientRect() : r.getBoundingClientRect(); return { s, l: q.left, r: q.right, t: q.top + 2, b: q.bottom - 2 } }).filter(b => b.r - b.l > 2)
      const now = box('.el-now')[0], bad = now.l < 0 || now.r > innerWidth ? ['off the page'] : []
      for (const o of [...box('.wk-title :is(h1, h2)'), ...box('.wk-title > p'), ...box('.wk-tabs'), ...box('.wk-transport > *')]) if (Math.min(now.r, o.r) - Math.max(now.l, o.l) > 1 && Math.min(now.b, o.b) - Math.max(now.t, o.t) > 1) bad.push(o.s)
      const parts = box('.el-now > *'); parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 5) bad.push('itself') }))
      return bad
    }); if (clash.length) wrong.push(`${name} ${lang} queue on ${clash}`)
    await visit(p, lang, 'step:pick'); await p.waitForTimeout(500)
    const near = await p.evaluate(() => { const c = [...document.querySelectorAll('.el-lift')].map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2] }); return c.some((a, i) => c.slice(i + 1).some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2])) }); if (near) wrong.push(`${name} ${lang} lifts overlap`)
    if (name === 'desktop' || name === 'phone') {
      await visit(p, lang, 'step:compare'); await p.locator('.wk-tools button:visible').first().click(); await p.locator('.el-spread svg').first().waitFor()
      const off = await p.evaluate(() => { const r = document.querySelector('.el-spread svg').getBoundingClientRect(), m = document.querySelector('.el-spread svg').getScreenCTM(); return [...document.querySelectorAll('.el-spread > p i')].map((e, n) => Math.abs(e.getBoundingClientRect().left + 4 - (m.e + m.a * n * 40))).concat(Math.abs(m.a * 220 - r.width)) }); if (Math.max(...off) > 4) wrong.push(`${name} ${lang} minutes off by ${off.map(Math.round)}`)
      await shot(p, `spread-${name}-${lang}`)
    }
    await p.close()
  }
  assert.deepEqual(wrong, [])
}

const only = process.env.ED_CASE?.split(','), run = async (name, work) => {
  if (only && !only.includes(name)) return
  try { await work(); console.log('PASS', name) } catch (e) { errors.push(name + ': ' + e.message); console.log('FAIL', name, e.message.slice(0, 500)); for (const c of browser.contexts()) { for (const p of c.pages()) await shot(p, 'failed-' + name).catch(() => {}); await c.close() } }
}
await run('walk', () => walk([1440, 900], 'zh')); await run('phone', () => walk([390, 844], 'en')); await run('calm', () => walk([667, 375], 'en', { reduced: true }))
await run('send', send); await run('links', links); await run('sound', sound); await run('fit', fit)
await browser.close(); assert.deepEqual(errors, []); console.log('Verified', out)
