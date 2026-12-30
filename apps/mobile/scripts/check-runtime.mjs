/**
 * Plays every world in runtime-dist/www the way the app does, with no network at all, and fails on
 *   any request for something that is not in the folder, any error in the page, and any world that never appears.
 *
 *   pnpm runtime:check [world…] [--shots <folder>]
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { app, BRIDGE_VERSION, readJson, readPack, site } from './lib/pack.mjs'

const { chromium } = createRequire(path.join(site, 'package.json'))('playwright')
const www = path.join(app, 'runtime-dist/www'), HOST = 'https://appassets.androidplatform.net'
const args = process.argv.slice(2), at = args.indexOf('--shots'), shots = at < 0 ? null : args.splice(at, 2)[1]
const all = readPack().worlds.map(({ id }) => id), chosen = args.length ? args : all
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', woff2: 'font/woff2', glb: 'model/gltf-binary', mp3: 'audio/mpeg' }
const listed = new Set(readJson(path.join(www, 'manifest.json')).files.map((file) => file.path))
if (shots) mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const problems = [], used = new Set()

async function visit(id, size, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', offline: true })
  const page = await context.newPage(), wrong = (text) => problems.push(`${id} ${size}: ${text}`), said = []
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue()
    if (url.origin !== HOST) { wrong(`asked the network for ${url.href}`); return route.abort() }
    const name = decodeURIComponent(url.pathname).slice(1) || 'index.html', file = path.join(www, name)
    if (!existsSync(file) || !(listed.has(name))) { wrong(`missing file ${url.pathname}`); return route.fulfill({ status: 404, body: '' }) }
    used.add(name)
    return route.fulfill({ status: 200, contentType: types[path.extname(name).slice(1)] ?? 'application/octet-stream', body: readFileSync(file) })
  })
  page.on('websocket', (socket) => wrong(`opened a socket to ${socket.url()}`))
  page.on('pageerror', (error) => wrong(`error: ${error.message}`))
  page.on('console', (message) => { if (message.type() === 'error') wrong(`console: ${message.text().slice(0, 240)}`) })
  await page.exposeFunction('__said', (json) => { said.push(JSON.parse(json)) })
  await page.addInitScript(() => { window.ShapeOfWorldApp = { postMessage: (json) => window.__said(json) } })
  const heard = async (type, limit = 30_000) => {
    for (const end = Date.now() + limit; Date.now() < end; await page.waitForTimeout(50)) {
      const message = said.find((one) => one.type === type)
      if (message) return message
    }
    wrong(`never said "${type}"`)
  }
  const command = (type, payload) => page.evaluate((message) => window.ShapeOfWorldRuntime.command(message), { version: BRIDGE_VERSION, type, payload })
  await page.goto(`${HOST}/index.html`)
  await heard('runtimeReady')
  await command('open', { worldId: id, next: all[(all.indexOf(id) + 1) % all.length], locale: 'zh', muted: false, reducedMotion: false, tier: 'mid', insets: { top: 24, left: 0, right: 0 } })
  const poster = await heard('poster'), ready = await heard('ready')
  await page.waitForTimeout(1500)
  const picture = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${id}-${size}-${name}.png`) }) }
  await picture('0')
  const drag = async () => {
    const x = viewport.width * 0.5, y = viewport.height * 0.42
    await page.mouse.move(x, y); await page.mouse.down()
    for (let i = 1; i <= 12; i++) await page.mouse.move(x + i * 9, y + i * 3)
    await page.mouse.up()
    await page.touchscreen.tap(x, y)
  }
  // Through the whole world with the button a child would press, playing with the picture at every stop.
  const next = page.locator('.wk-next'), over = () => said.some((one) => one.type === 'openWorld')
  const place = () => page.evaluate(() => { const now = document.querySelector('.wk-steps [aria-current]'); return now ? `${[...document.querySelectorAll('.wk-steps button')].indexOf(now)} ${now.textContent}` : '' })
  const seen = [await place()]
  // The last button offers the next world, starts over or stays where it is.
  for (let still = 0; still < 5 && seen.length < 20 && !over();) {
    await drag()
    await page.waitForTimeout(500)
    if (!still && seen.length > 1) await picture(String(seen.length - 1))
    if (!await next.isVisible() || !await next.isEnabled()) { still++; await page.waitForTimeout(600); continue }
    await next.click({ timeout: 5000 }).catch((error) => wrong(`after ${seen.at(-1)}: ${error.message.split('\n')[0]}`))
    await page.waitForTimeout(700)
    const now = await place()
    if (seen.includes(now)) still++
    else { still = 0; seen.push(now) }
  }
  const failed = said.filter((one) => one.type === 'error')
  for (const one of failed) wrong(`reported ${one.payload.message}`)
  await command('pause'); await command('resume'); await command('close')
  await heard('closed')
  const haptics = said.filter((one) => one.type === 'haptic').map((one) => one.payload.kind)
  console.log(`${id.padEnd(18)} ${size.padEnd(6)} picture ${String(poster?.payload.ms).padStart(5)} ms   first frame ${String(ready?.payload.ms).padStart(5)} ms   ${String(seen.length).padStart(2)} stops${over() ? ', then the next world' : ''}   touch: ${[...new Set(haptics)].join(' ') || '-'} (${haptics.length})`)
  await context.close()
}

for (const id of chosen) {
  await Promise.all([visit(id, 'phone', { width: 390, height: 844 }), visit(id, 'tablet', { width: 1180, height: 820 })])
}
await browser.close()

if (chosen.length === all.length) {
  const idle = [...listed].filter((name) => !used.has(name))
  console.log(`${used.size} of ${listed.size} files were asked for. Not asked for: ${idle.join(', ') || 'none'}`)
}
if (problems.length) {
  console.error(`\n${problems.length} problems:\n  ${[...new Set(problems)].join('\n  ')}`)
  process.exit(1)
}
console.log('Every world played without a network: no request left the folder.')
