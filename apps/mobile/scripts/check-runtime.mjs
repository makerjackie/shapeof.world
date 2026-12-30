/**
 * Plays every world in runtime-dist/www the way the app does, with no network at all, and writes down for each one:
 * the first frame, the frame rate, whether it can be walked to its last step, whether the picture answers a finger,
 * whether it closes, and everything that went wrong. Fails on
 *   any request for something that is not in the folder, any error in the page or in its drawing, any world that never
 *   appears, any picture larger than a phone can take (a desktop computer takes them all, so the limit is played here).
 *
 *   pnpm runtime:check [world…] [--shots <folder>] [--report <file.json>] [--at-once 2] [--www <folder>] [--slow 6]
 *
 * --slow only opens each world, on a processor that many times slower, and keeps the picture that is there when the
 * cover steps aside.
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { app, BRIDGE_VERSION, readJson, readPack, site } from './lib/pack.mjs'
import { changed, patience, place } from './lib/walk.mjs'

const { chromium } = createRequire(path.join(site, 'package.json'))('playwright')
const HOST = 'https://appassets.androidplatform.net'
const args = process.argv.slice(2), option = (name, fallback) => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1] }
const www = path.resolve(option('--www', path.join(app, 'runtime-dist/www')))
const slow = Number(option('--slow', '0'))
const shots = option('--shots'), reportFile = option('--report'), atOnce = Number(option('--at-once', '1'))
const { worlds } = await readPack(), all = worlds.map(({ id }) => id), chosen = args.length ? args : all
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', glb: 'model/gltf-binary', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', txt: 'text/plain' }
const listed = new Set(readJson(path.join(www, 'manifest.json')).files.map((file) => file.path))
if (shots) mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const report = [], used = new Set()

/** Frames drawn in two seconds, and how long the slowest of them took. */
const frames = () => new Promise((done) => {
  const gaps = []; let last = 0
  const step = (now) => { if (last) gaps.push(now - last); last = now; if (gaps.reduce((a, b) => a + b, 0) < 2000) requestAnimationFrame(step); else done({ fps: Math.round(1000 * gaps.length / gaps.reduce((a, b) => a + b, 0)), slowest: Math.round(Math.max(...gaps)) }) }
  requestAnimationFrame(step)
})
/** Some phones take no picture wider or higher than this. Says so in the console, as a phone would. */
function phoneLimits(limit) {
  for (const { prototype: gl } of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const ask = gl.getParameter
    gl.getParameter = function (name) { const answer = ask.call(this, name); return name === 0x0d33 || name === 0x851c ? Math.min(answer, limit) : answer }
    for (const [name, at] of [['texImage2D', 3], ['texStorage2D', 3], ['texImage3D', 3], ['texStorage3D', 3], ['compressedTexImage2D', 3]]) {
      const call = gl[name]
      if (call) gl[name] = function (...all) {
        const source = name === 'texImage2D' && all.length < 7 ? all.at(-1) : undefined
        const [w, h] = source ? [source.videoWidth ?? source.naturalWidth ?? source.width, source.videoHeight ?? source.naturalHeight ?? source.height] : [all[at], all[at + 1]]
        if (w > limit || h > limit) console.error(`picture of ${w} x ${h} is larger than a phone takes (${limit})`)
        return call.apply(this, all)
      }
    }
  }
}
const DRAWING = /GL ERROR|INVALID_(?:VALUE|OPERATION|ENUM|FRAMEBUFFER)|too many errors/u
async function visit(id, size, viewport) {
  const line = { id, size, problems: [] }, wrong = (text) => { if (!line.problems.includes(text)) line.problems.push(text) }
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', offline: true })
  const page = await context.newPage(), said = []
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
  page.on('pageerror', (error) => wrong(`error: ${error.message.slice(0, 240)}`))
  page.on('console', (message) => { if (message.type() === 'error' || DRAWING.test(message.text())) wrong(`console: ${message.text().replace(/\[\.WebGL-0x\w+\]/u, '').slice(0, 240)}`) })
  page.on('crash', () => wrong('the page crashed'))
  await page.exposeFunction('__said', (json) => { said.push(JSON.parse(json)) })
  await page.addInitScript(() => { window.ShapeOfWorldApp = { postMessage: (json) => window.__said(json) } })
  await page.addInitScript(phoneLimits, 4096)
  const heard = async (type, limit = 30_000) => {
    for (const end = Date.now() + limit; Date.now() < end; await page.waitForTimeout(50)) {
      const message = said.find((one) => one.type === type)
      if (message) return message
    }
    wrong(`never said "${type}"`)
  }
  const command = (type, payload) => page.evaluate((message) => window.ShapeOfWorldRuntime.command(message), { version: BRIDGE_VERSION, type, payload })
  const picture = async (name) => { const data = await page.screenshot({ timeout: 20_000 }); if (shots) writeFileSync(path.join(shots, `${id}-${size}-${name}.jpg`), await sharp(data).resize({ width: size === 'phone' ? 390 : 1180 }).jpeg({ quality: 76 }).toBuffer()); return data }
  try {
    await page.goto(`${HOST}/index.html`)
    await heard('runtimeReady')
    if (slow) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow })
    await command('open', { worldId: id, next: all[(all.indexOf(id) + 1) % all.length], locale: 'zh', muted: false, reducedMotion: false, tier: 'mid', insets: { top: 24, left: 0, right: 0 } })
    line.pictureMs = (await heard('poster'))?.payload.ms
    line.firstFrameMs = (await heard('ready'))?.payload.ms
    if (slow) { await picture('ready'); report.push(line); await context.close(); return console.log(`${id.padEnd(22)} ${size.padEnd(6)} first frame ${line.firstFrameMs} ms`) }
    await page.waitForTimeout(1500)
    const first = await picture('0')
    Object.assign(line, await page.evaluate(frames))

    let [x, y] = [viewport.width * 0.5, viewport.height * 0.42]
    const drag = async (by = 1) => {
      await page.mouse.move(x, y); await page.mouse.down()
      for (let i = 1; i <= 12; i++) await page.mouse.move(x + i * 9 * by, y + i * 3)
      await page.mouse.up()
      await page.touchscreen.tap(x, y)
    }
    // What the picture does by itself in this time, against what it does under a finger. Some pictures turn wherever
    // they are touched; in others there is one thing to take hold of, so several places are tried.
    await page.waitForTimeout(700)
    let before = await picture('still')
    const alone = await changed(first, before)
    line.touch = { alone: Number(alone.toFixed(3)), finger: 0, at: null }
    for (const [across, down] of [[0.5, 0.42], [0.5, 0.58], [0.88, 0.5], [0.3, 0.62], [0.62, 0.5], [0.12, 0.66]]) {
      ;[x, y] = [viewport.width * across, viewport.height * down]
      const heardBefore = said.filter((one) => one.type === 'haptic').length
      await drag()
      await page.waitForTimeout(500)
      const after = await picture('touched'), finger = Number((await changed(before, after)).toFixed(3))
      if (finger > line.touch.finger) Object.assign(line.touch, { finger, at: [across, down] })
      if (finger > alone + 0.008 || said.filter((one) => one.type === 'haptic').length > heardBefore || !(await page.evaluate(place)).bar && finger > 0.02) { line.touch.answered = true; break }
      before = after
    }

    // On the way through, play in the middle only: at the edges there are rails that would lead back.
    if (!line.touch.answered) [x, y] = [viewport.width * 0.5, viewport.height * 0.42]
    const over = () => said.some((one) => one.type === 'openWorld')
    let now = await page.evaluate(place)
    if (now.bar) {
      // Through the whole world with the button anybody would press, playing with the picture at every stop.
      const next = page.locator('.wk-next')
      let presses = 0, idle = 0, still = 0, chapter = 0
      while (presses < 120 && idle < 8 && !now.leave && !over()) {
        if (!await next.isVisible() || !await next.isEnabled()) { idle++; await drag(-1); await page.waitForTimeout(700); now = await page.evaluate(place); continue }
        await next.click({ timeout: 5000 }).then(() => { idle = 0 }, (error) => { idle++; wrong(`step ${now.step || now.chapter}: ${error.message.split('\n')[0]}`) })
        presses++
        await page.waitForTimeout(patience(still))
        const { step } = now
        now = await page.evaluate(place)
        if (!now.bar) break
        still = now.step === step ? still + 1 : 0
        if (still) continue
        // Where a drag moves along the same road as the button, it would lead back for ever.
        if (presses % 3 === 0 && presses < 30) await drag()
        await page.waitForTimeout(350)
        if (now.chapter !== chapter) { chapter = now.chapter; await picture(String(chapter)) }
      }
      // Some worlds end in a place of their own, where one plays on without the bar.
      if (!now.bar && !over()) { line.free = true; await page.waitForTimeout(900); await picture('last'); line.endFps = (await page.evaluate(frames)).fps }
      Object.assign(line, { chapters: now.of, presses, last: now.leave || !now.bar || over() })
      if (now.leave && !over()) {
        await page.waitForTimeout(900)
        await picture('last')
        line.endFps = (await page.evaluate(frames)).fps
        await next.click({ timeout: 5000 }).catch((error) => wrong(`the way to the next world: ${error.message.split('\n')[0]}`))
        await page.waitForTimeout(400)
        if (!over()) wrong('the last button does not lead to the next world')
      } else if (!line.last) wrong(`did not get to the last step: stopped at ${now.step || `chapter ${now.chapter}`} after ${presses} presses`)
    } else {
      // No bar: every view it offers, then every other button in sight, once.
      line.last = null
      const press = (button) => button.click({ timeout: 1500 }).then(() => page.waitForTimeout(450), () => {})
      const views = page.locator('.wk-modes button'), others = page.locator('.experience-stage button:visible:not(.wk-modes button)')
      line.views = await views.count()
      for (let i = 0; i < line.views && !over(); i++) { await press(views.nth(i)); await page.waitForTimeout(900); await picture(`view${i + 1}`); await drag() }
      line.buttons = Math.min(await others.count(), 14)
      for (let i = 0; i < line.buttons && !over(); i++) await press(others.nth(i))
      await picture('last')
      line.endFps = (await page.evaluate(frames)).fps
    }
    for (const one of said.filter((one) => one.type === 'error')) wrong(`reported ${one.payload.message}`)
    await command('pause'); await command('resume'); await command('close')
    line.closed = Boolean(await heard('closed', 8000))
  } catch (error) { wrong(`check stopped: ${error.message.split('\n')[0]}`) }
  line.haptics = Object.fromEntries(Object.entries(Object.groupBy(said.filter((one) => one.type === 'haptic'), (one) => one.payload.kind)).map(([kind, list]) => [kind, list.length]))
  await context.close()
  report.push(line)
  console.log(`${id.padEnd(22)} ${size.padEnd(6)} first frame ${String(line.firstFrameMs).padStart(5)} ms  ${String(line.fps).padStart(3)} fps  ${line.last === null ? `no bar, ${line.views} views, ${line.buttons} more buttons` : `${line.chapters} chapters, ${line.presses} presses, ${line.last ? 'to the end' : 'NOT to the end'}`}  touch ${line.touch?.finger ?? '?'} (alone ${line.touch?.alone ?? '?'}${line.touch?.answered ? '' : ', NO ANSWER'})  ${Object.entries(line.haptics).map(([kind, count]) => `${kind} ${count}`).join(' ') || '-'}${line.problems.length ? `  PROBLEMS: ${line.problems.join(' | ')}` : ''}`)
}

const waiting = [...chosen]
await Promise.all(Array.from({ length: atOnce }, async () => {
  for (let id; (id = waiting.shift());) {
    await visit(id, 'phone', { width: 390, height: 844 })
    await visit(id, 'tablet', { width: 1180, height: 820 })
  }
}))
await browser.close()

const idle = chosen.length === all.length ? [...listed].filter((name) => !used.has(name)) : []
if (chosen.length === all.length) console.log(`${used.size} of ${listed.size} files were asked for.`)
report.sort((a, b) => all.indexOf(a.id) - all.indexOf(b.id) || a.size.localeCompare(b.size))
if (reportFile) writeFileSync(reportFile, `${JSON.stringify({ worlds: report, idle }, null, 1)}\n`)
const bad = report.filter((line) => line.problems.length)
if (bad.length) {
  console.error(`\n${new Set(bad.map((line) => line.id)).size} of ${chosen.length} worlds have problems:\n  ${bad.map((line) => `${line.id} ${line.size}: ${line.problems.join(' | ')}`).join('\n  ')}`)
  process.exit(1)
}
console.log(`All ${chosen.length} worlds played without a network: no request left the folder.`)
