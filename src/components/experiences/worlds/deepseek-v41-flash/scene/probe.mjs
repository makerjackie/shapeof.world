/**
 * Local QA only. Run from the repository root with a fresh output directory.
 * The synthetic host isolates the renderer from the site's UI and never serves the public app.
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { inspect, panel } from './inspect.mjs'
import { inspectDepth } from './inspect-depth.mjs'

const dir = process.argv[2]
const openingOnly = process.argv.includes('--opening-only')
const depthOnly = process.argv.includes('--depth-only')
const explore = process.argv.includes('--explore') || openingOnly
assert(dir, 'Pass an output directory')
await mkdir(dir, { recursive: true })
const origin = 'http://127.0.0.1:47112'
const server = await createServer({
  configFile: false, server: { host: '127.0.0.1', port: 47112, strictPort: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
})
const probes = [], errors = []
let browser
const samples = [
  ['tokens', 'token', 5],
  ['context', 'token', 1],
  ['ced', 'layer', 20],
  ['sparse', 'position', 42],
  ['moe', 'expert', 97],
  ['engram', 'token', 4],
  ['sample', 'candidate', 5275],
  ['vision', 'patch', 0],
  ['vision', 'slot', 0],
  ['vision', 'slot', 21],
  ['vision', 'slot', 295],
]

async function test(width, height, fallback) {
  const touch = width < 500
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, serviceWorkers: 'block' })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()) })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort()
    if (url.pathname === '/scene-probe') return route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><main tabindex="0" style="position:absolute;inset:0"></main>' })
    return route.continue()
  })
  await page.goto(origin + '/scene-probe?qa=1')
  const init = await page.evaluate(async fallback => {
    const counters = { made: 0, freed: 0, writes: 0, frames: 0, queued: 0, scale: null, times: [] }
    const gl = WebGL2RenderingContext.prototype
    const intercept = (proto, method, track) => {
      const f = proto[method]
      proto[method] = function (...args) {
        const value = f.apply(this, args)
        track(this, value, args)
        return value
      }
    }
    for (const kind of ['Buffer', 'Program', 'VertexArray', 'Texture', 'Shader']) {
      intercept(gl, 'create' + kind, () => counters.made++)
      intercept(gl, 'delete' + kind, () => counters.freed++)
    }
    intercept(window, 'requestAnimationFrame', () => counters.queued++)
    const scale = new WeakSet()
    intercept(gl, 'getUniformLocation', (_, loc, args) => {
      if (loc && args[1] === 'scale') scale.add(loc)
    })
    intercept(gl, 'uniform1f', (_, __, [loc, value]) => {
      if (loc && scale.has(loc)) counters.scale = value
    })
    intercept(gl, 'texImage2D', () => counters.writes++)
    const paint = ctx => {
      if (ctx.canvas.isConnected) {
        counters.frames++
        counters.times.push(performance.now())
      }
    }
    intercept(gl, 'clear', paint)
    intercept(CanvasRenderingContext2D.prototype, 'clearRect', paint)
    if (fallback) {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        return name.startsWith('webgl') ? null : get.call(this, name, ...args)
      }
    }
    const folder = '/src/components/experiences/worlds/deepseek-v41-flash/scene/'
    const [{ fixture }, { mountScene }, { assemble }, { fit, project }] = await Promise.all(
      ['fixture', 'viewer', 'assemble', 'space'].map(name => import(folder + name + '.ts')))
    const host = document.querySelector('main')
    const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const qa = window.probe = {
      host, counters, fixture, settle, assemble, fit, project, mountScene,
      set(stage, overrides = {}) {
        qa.hit = null
        qa.props = {
          ...fixture(stage), imageStep: 2, ...overrides, onPick: (...args) => { qa.hit = args },
        }
        if (qa.view) qa.view.update(qa.props)
        else qa.view = mountScene(host, qa.props)
      },
    }
    qa.set('tokens')
    qa.beforeDraw = qa.view.capture() === null
    await settle()
    return { ...host.querySelector('canvas').dataset }
  }, fallback)
  const result = { init, width, height, fallback, clicks: [], times: [] }
  probes.push(result)
  assert.equal(init.renderer, fallback ? 'canvas2d' : 'webgl2')
  if (depthOnly) {
    await inspectDepth(page,result,dir,errors)
    await page.close()
    return
  }
  if (explore) await inspect(page, result, dir, errors, openingOnly)
  if (openingOnly) { await page.close(); return }
  if (explore && width === 900 && !fallback) {
    await panel(page,result,dir,errors)
    await panel(page,result,dir,errors,'expanded')
  }
  if (explore && width === 390) await panel(page,result,dir,errors,'portrait')
  if (explore && fallback) await panel(page,result,dir,errors,'portraitSoft')
  result.capture = await page.evaluate(async explore => {
    const q = window.probe
    if (explore) q.set('tokens')
    // Wait until the initial layout/observer notifications have committed.
    await q.settle()
    await q.settle()
    const { frames, queued, scale } = q.counters
    const png = q.view.capture()
    if (!png) throw new Error('Empty capture ' + JSON.stringify({ frames, queued, scale }))
    const same = png === q.view.capture()
    const redraw = q.counters.frames === frames + 2
    const still = q.counters.queued === queued && q.counters.scale === scale
    const image = new Image()
    image.src = png
    await image.decode()
    const target = document.createElement('canvas')
    target.width = target.height = 48
    const ctx = target.getContext('2d')
    ctx.drawImage(image, 0, 0, 48, 48)
    const rgba = ctx.getImageData(0, 0, 48, 48).data
    const size = image.width === 1080 && image.height === 918
    const opaque = rgba.every((v, i) => i % 4 !== 3 || v === 255)
    const visible = rgba.some((v, i) => i % 4 === 0 && v > 175)
    const sky = rgba[2] > 15 && rgba[2] < 35 && rgba[2] > rgba[0]
    q.set('context', { reduced: false })
    const staleRejected = q.view.capture() === null
    await q.settle()
    const flightRejected = q.view.capture() === null
    return { beforeDraw: q.beforeDraw, same, redraw, still, size, opaque, visible, sky, staleRejected, flightRejected }
  }, explore)
  assert(Object.values(result.capture).every(Boolean), 'synchronous capture lifecycle')
  for (const [stage, what, id] of samples) {
    const spot = await page.evaluate(async ([stage, what, id]) => {
      const qa = window.probe
      qa.set(stage, stage === 'vision' && what === 'patch' ? {imageStep:0} : {})
      await qa.settle()
      const w = innerWidth, h = innerHeight
      const m = qa.assemble(qa.props, w / h)
      const frame = qa.fit(m, w, h)
      const blocks = m.blocks.filter(b => b.pick?.[0] === what && b.pick[1] === id)
      let b = blocks.find(b => b.mark) ?? blocks[0]
      if (what === 'layer') b = blocks.find(b => b.surface === 'board')
      if (!b) throw Error('No test target ' + stage + '/' + what + '/' + id)
      const at = [...b.at]
      at[2] += b.size[2] / 2
      if (what === 'patch') {
        at[0] += b.size[0] * (.5 / qa.props.grid.w - .5)
        at[1] += b.size[1] * (.5 - .5 / qa.props.grid.h)
      }
      return qa.project(frame, at).slice(0,2)
    }, [stage, what, id])
    if (touch) await page.touchscreen.tap(...spot)
    else await page.mouse.click(...spot)
    const got = await page.evaluate(() => window.probe.hit)
    result.clicks.push({stage, expected:[what,id], got})
    if (!got || got[0] !== what || got[1] !== id) errors.push({ width, fallback, stage, what, id, got })
  }
  const pause = await page.evaluate(async () => {
    const q = window.probe
    await q.settle()
    const before = q.counters.frames
    await q.settle()
    return q.counters.frames - before
  })
  assert.equal(pause, 0, 'reduced motion must idle')
  if (!fallback) {
    await page.locator('main').focus()
    const scale = () => page.evaluate(async () => {
      await window.probe.settle()
      return window.probe.counters.scale
    })
    const before = await scale()
    await page.keyboard.press('Equal')
    assert((await scale()) > before, 'keyboard zoom')
    await page.keyboard.press('Home')
    assert(Math.abs((await scale()) - before) < .001, 'keyboard reset')
    if (touch) {
      const session = await page.context().newCDPSession(page)
      const fingers = (type, dx) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: dx ? [{x: width/2 - dx, y:height/2}, {x:width/2 + dx, y:height/2}] : [],
      })
      await fingers('touchStart', 55)
      await fingers('touchMove', 78)
      await fingers('touchEnd', 0)
      await session.detach()
    } else {
      await page.mouse.move(width / 2, height / 2)
      await page.mouse.wheel(0, -130)
    }
    result.gestureRatio = (await scale()) / before
    assert(result.gestureRatio > 1, 'wheel or pinch zoom')
  }
  const stages = ['tokens', 'vision', 'moe', 'sparse']
  if (explore) stages.push('neurons', 'machine', 'flow', 'board')
  for (const stage of stages) {
    const sample = await page.evaluate(async ({stage, explore}) => {
      const q = window.probe
      q.set(stage, { ...(explore && (['neurons','machine','tokens','flow','board'].includes(stage)) ? q.sample(stage, stage === 'neurons' ? 'encQ' : 'head') : {}), reduced: false, reset: q.props.reset + 1 })
      await q.settle()
      const writes = q.counters.writes
      q.counters.times.length = 0
      await new Promise(resolve => setTimeout(resolve, 830))
      const dt = q.counters.times.slice(1).map((v, i) => v - q.counters.times[i]).sort((a,b) => a-b)
      const percentile = x => +(dt[Math.floor(dt.length * x)] ?? 0).toFixed(2)
      return {
        stage, intervals: dt.length, p50: percentile(.5), p95: percentile(.95),
        uploadsDuringPlayback: q.counters.writes - writes,
      }
    }, {stage, explore})
    result.times.push(sample)
    if (sample.uploadsDuringPlayback || sample.intervals < 1) errors.push({width, fallback, sample})
  }
  result.release = await page.evaluate(async () => {
    const q = window.probe
    // Simulated visibility event, not a claim of physical app switching.
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    const n = q.counters.frames
    await q.settle()
    const paused = q.counters.frames === n
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    await q.settle()
    const resumed = q.counters.frames > n
    q.view.dispose()
    const revoked = q.view.capture() === null
    q.view = null
    for (let i = 0; i < 3; i++) {
      q.set('moe')
      await q.settle()
      q.view.dispose()
      q.view = null
    }
    const frame = q.counters.frames
    await q.settle()
    return {
      paused, resumed, revoked, stopped: frame === q.counters.frames, canvases: q.host.querySelectorAll('canvas').length,
      made: q.counters.made, freed: q.counters.freed,
    }
  })
  const r = result.release
  assert(r.paused && r.resumed && r.revoked && r.stopped && !r.canvases && r.made === r.freed, 'resource lifecycle')
  await page.close()
}

try {
  await server.listen()
  const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({args}))
  for (const [w, h, weak] of [[900,700,false],[390,365,false],[900,700,true]]) await test(w, h, weak)
  if (explore || depthOnly) await test(375,200,false)
} catch (e) {
  errors.push(e.stack)
} finally {
  await browser?.close()
  await server.close()
  await writeFile(join(dir, 'probe.json'), JSON.stringify({ probes, errors }, null, 2))
}
console.log(JSON.stringify({ errors, timings: probes.map(p => p.times) }))
if (errors.length) process.exitCode = 1
