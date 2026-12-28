/**
 * Walks the money page in a real browser: every step, old and new share links, keyboard, touch, less motion, sound,
 * and whether every label has a place of its own at six page sizes.
 * Needs a server that is already running on this computer:
 * BASE_URL=http://127.0.0.1:47324 SOW_OUT=... node .../verify-browser.mjs      (FTM_CASE=walk,links runs only those; FTM_SIZES=low,small limits the last check)
 */
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { worldPath } from '../../../../lib/world-urls.ts'

const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:47324').origin, id = 'follow-the-money'
assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/)
const out = resolve(process.env.SOW_OUT || '.local/money-qa', 'verify'); await mkdir(out, { recursive: true })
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
    localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
    window.cues = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) { window.cues++; return start.apply(this, a) }
  })
  await visit(p, lang, query); return p
}
async function visit(p, lang, query = '') {
  const url = new URL(worldPath(id, lang), base); url.searchParams.set('qa', '1'); url.searchParams.set('assets', 'origin'); url.searchParams.set('ghost', '0'); if (query) url.searchParams.set('s', query)
  await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 }); await p.locator('.ftm[data-shape], .ftm[data-at="stack"]').first().waitFor({ timeout: 70000 })
}
const at = (p, step) => p.locator(`.ftm[data-at="${step}"]`).waitFor(), next = p => p.locator('.wk-next').click(), packed = p => new URL(p.url()).searchParams.get('s') ?? ''
const says = (p, part) => p.waitForFunction(part => (new URL(location.href).searchParams.get('s') ?? '').includes(part), part), shot = (p, name) => p.screenshot({ path: resolve(out, name + '.png') })
const title = p => p.locator('.wk-title :is(h1, h2)').first().innerText()

/** The whole way through with the one big button. */
async function walk(size, lang, options) {
  const p = await open(size, lang, '', options); await at(p, 'note'); await next(p); await at(p, 'first'); assert(await p.locator('.ftm[data-cutting]').count(), 'nothing is cut yet')
  await next(p); await says(p, 'cuts:1'); await next(p); await at(p, 'rest'); await next(p); await says(p, 'cuts:4')
  await next(p); await at(p, 'whole'); const sum = (await p.locator('.ftm-mark b').allInnerTexts()).reduce((a, b) => a + Number(b), 0); assert(Math.abs(sum - 100) < .001, `the five amounts make ${sum}`)
  await next(p); await at(p, 'swap'); assert.equal(await p.locator('.ftm-heap:visible, .ftm-heap-tool:visible').count(), 0, 'nothing extra before something is bought')
  await next(p); await says(p, 'buy:fuel'); const pile = p.locator('.ftm-heap:visible, .ftm-heap-tool:visible'); assert.equal(await pile.count(), 1, 'one way to the stack')
  await pile.click(); await at(p, 'stack'); await p.waitForTimeout(1200); await shot(p, `stack-${size[0]}-${lang}`); if (lang === 'en') assert(!/\p{Script=Han}/u.test(await p.locator('.wk').innerText()), 'left in Chinese')
  await p.locator('.ftm-back').click(); await at(p, 'swap'); assert.equal(await p.evaluate(() => window.cues), 0, 'silent while the page is muted'); await p.close()
}

/** By hand: the scissors, the keyboard, the browser's own back button. */
async function hands() {
  const p = await open([1365, 850], 'zh', 'at:first'), pull = async () => {
    const r = await p.evaluate(() => { const s = document.querySelector('.ftm').style, g = n => parseFloat(s.getPropertyValue('--note-' + n)); return { x: g('x'), y: g('y'), w: g('w'), h: g('h') } })
    await p.waitForTimeout(900); await p.mouse.move(r.x + r.w * .28, r.y + r.h + 30); await p.mouse.down(); for (let i = 1; i <= 24; i++) { await p.mouse.move(r.x + r.w * .28, r.y + r.h + 30 - r.h * 1.1 * i / 24); await p.waitForTimeout(20) } await p.mouse.up()
  }
  await pull(); await says(p, 'cuts:1'); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('ArrowRight'); await at(p, 'rest')
  await p.locator('.ftm-cut').focus(); await p.keyboard.press('Enter'); await says(p, 'cuts:4'); await p.locator('.wk-tools button:visible').nth(1).click(); await says(p, 'cuts:3')
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('ArrowLeft'); await at(p, 'first'); await p.goBack(); await at(p, 'rest')
  await visit(p, 'zh', 'at:swap'); const seen = new Set([await title(p)]); for (const goods of ['fuel', 'phone', 'meal']) { await p.locator(`.ftm-shop [data-goods=${goods}]`).focus(); await p.keyboard.press('Enter'); await says(p, 'buy:' + goods); seen.add(await title(p)) } assert.equal(seen.size, 4)
  await p.locator('.wk-tools button:visible').first().click(); await p.locator('.wk-card').waitFor(); await p.locator('.wk-card-head button').click(); assert.equal(await p.locator('.wk-card').count(), 0); await p.close()
  const t = await open([390, 844], 'zh', 'at:swap'); await t.locator('.ftm-shop [data-goods=phone]').tap(); await says(t, 'buy:phone'); await t.close()
}

async function links() {
  const p = await open([1280, 800], 'zh', 'step:3'); await at(p, 'note')
  for (const old of ['at:tax,cuts:99', 'at:constructor', 'view:flow,item:meal']) { await visit(p, 'zh', old); await at(p, 'note') }
  await visit(p, 'zh', 'at:rest,cuts:99'); await at(p, 'rest'); await visit(p, 'zh', 'at:stack'); await at(p, 'stack')
  await visit(p, 'zh', 'at:swap,buy:phone,land:us'); const words = await title(p); assert.equal(await p.locator('.ftm').getAttribute('data-land'), 'us')
  await p.locator('.experience-share-button:visible').first().click(); await p.locator('.moment-card-actions button.btn-secondary').first().click(); await p.waitForFunction(() => window.copied)
  const link = new URL(await p.evaluate(() => window.copied)).searchParams.get('s'); assert(link && link.length < 100 && link.includes('buy:phone') && link.includes('land:us'), link); await shot(p, 'share')
  await p.goto('about:blank'); await visit(p, 'zh', link); await at(p, 'swap'); assert.equal(await title(p), words); await p.close()
}

/** With less motion the hands are simply there, and nothing on the table moves by itself. */
async function calm() {
  const p = await open([1280, 800], 'zh', 'at:rest,cuts:2', { reduced: true }); await p.waitForTimeout(1500); const look = () => p.locator('.ftm-table').screenshot(), one = await look(); await p.waitForTimeout(900); assert(one.equals(await look()), 'the table stands still')
  await next(p); await says(p, 'cuts:4'); await p.close(); await walk([667, 375], 'en', { reduced: true })
}

async function sound() {
  const p = await open([1280, 800], 'zh', 'at:first'), mute = p.locator('[data-bgm-muted]:visible').first(); assert.equal(await mute.getAttribute('data-bgm-muted'), 'true')
  await mute.click(); await next(p); await p.waitForFunction(() => window.cues > 0, null, { timeout: 20000 }); await says(p, 'cuts:1'); await mute.click(); await p.waitForTimeout(1500)
  const heard = await p.evaluate(() => window.cues); await next(p); await at(p, 'rest'); await next(p); await says(p, 'cuts:4'); assert.equal(await p.evaluate(() => window.cues), heard, 'quiet again'); await p.close()
}

/** Every label, button and line of words has a place of its own, inside the page. */
async function fit() {
  const wrong = []
  for (const [name, size] of Object.entries({ desktop: [1440, 900], laptop: [1024, 700], phone: [390, 844], small: [360, 640], landscape: [844, 390], low: [667, 375] }).filter(([name]) => !process.env.FTM_SIZES || process.env.FTM_SIZES.split(',').includes(name))) for (const lang of ['zh', 'en']) {
    const p = await open(size, lang, ''), look = async state => {
      await p.waitForTimeout(state === 'cut' ? 3400 : 1500)
      const found = await p.evaluate(() => {
        const items = [], add = (n, el, pad = 0) => { const r = el.getBoundingClientRect(); if (r.width > 2 && r.height > 2) items.push({ n, l: r.left + pad, r: r.right - pad, t: r.top + pad, b: r.bottom - pad }) }
        for (const el of document.querySelectorAll('.ftm-mark')) if (+el.style.opacity > .5) add('label ' + el.innerText.replace(/\s+/g, ' '), el, 1)
        for (const el of document.querySelectorAll('.wk-title :is(h1, h2, p)')) add('words', el, 1)
        for (const [n, s] of [['source', '.ftm-basis'], ['shop', '.ftm-shop button'], ['stack', '.ftm-heap'], ['bar', '.wk-steps'], ['round button', '.wk-tools button'], ['header', '.experience-header button, .experience-header a']]) for (const el of document.querySelectorAll(s)) add(n, el)
        const bad = []; items.forEach((a, i) => { if (a.l < 0 || a.r > innerWidth || a.t < 0 || a.b > innerHeight) bad.push(a.n + ' leaves the page'); items.slice(i + 1).forEach(b => { if (a.n !== b.n && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) bad.push(a.n + ' x ' + b.n) }) })
        const s = document.querySelector('.ftm').style, top = parseFloat(s.getPropertyValue('--note-y')), left = parseFloat(s.getPropertyValue('--note-x')); for (const a of items) if (a.n === 'words' && a.b > top + 2 && a.r > left + 2) bad.push('words on the note')
        return bad
      }); if (found.length) wrong.push(`${name} ${lang} ${state}: ${[...new Set(found)].join('; ')}`)
    }
    await look('note'); await visit(p, lang, 'at:rest,cuts:4'); await look('cut'); await visit(p, lang, 'at:whole'); await look('whole'); await visit(p, lang, 'at:swap'); await look('meal')
    for (const goods of ['fuel', 'phone']) { await p.locator(`.ftm-shop [data-goods=${goods}]`).click(); await look(goods) } await p.close()
  }
  assert(!wrong.length, '\n' + wrong.join('\n'))
}

const only = process.env.FTM_CASE?.split(','), run = async (name, work) => {
  if (only && !only.includes(name)) return
  try { await work(); console.log('PASS', name) } catch (e) { errors.push(name + ': ' + e.message.slice(0, 200)); console.log('FAIL', name, e.message.slice(0, 4000)); for (const c of browser.contexts()) { for (const p of c.pages()) await shot(p, 'failed-' + name).catch(() => {}); await c.close() } }
}
await run('walk', () => walk([1440, 900], 'zh')); await run('phone', () => walk([390, 844], 'en')); await run('hands', hands); await run('links', links)
await run('calm', calm); await run('sound', sound); await run('fit', fit)
await browser.close(); assert.deepEqual(errors, []); console.log('Verified', out)
