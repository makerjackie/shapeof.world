#!/usr/bin/env node
// Cold-start and full eye turn, from a local Vite dev server. The only
// audio allowed through is this world's own weather. Nothing is uploaded.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { worldPath } from '../../../../../lib/world-urls.ts'

const { chromium } = createRequire(resolve('package.json'))('playwright')
const base = 'http://127.0.0.1:47102'
const mobile = process.argv.includes('--mobile')
const out = resolve(process.env.QA_DIR || '.local/qa', mobile ? 'eye-mobile' : 'eye-desktop')
await mkdir(out, { recursive: true })
const report = { mobile, samples: {}, frames: [], errors: [], requested: [], responses: [] }
const browser = await chromium.launch({ channel: 'chromium', headless: true })
let page, allowImages, allowClips
const images = new Promise(resolve => { allowImages = resolve })
const clips = new Promise(resolve => { allowClips = resolve })

try {
  const ctx = await browser.newContext({
    serviceWorkers: 'block', locale: 'zh-CN', hasTouch: mobile, deviceScaleFactor: 1,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1120, height: 660 },
  })
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    const { pathname } = url
    const own = pathname.startsWith('/assets/typhoon-eye/')
    if (url.origin !== base || !['GET', 'HEAD'].includes(req.method())
      || /^\/(?:api|insights|analytics|events|beacon)(?:\/|$)/.test(pathname)
      || (!own && /\.(mp3|m4a|wav|ogg)$/i.test(pathname))) return route.fulfill({ status: 204 })
    if (own) {
      report.requested.push(pathname)
      if (pathname.endsWith('.mp3')) await clips
      else if (pathname.includes('/v1/')) await images
    }
    await route.continue()
  })
  if (mobile) await ctx.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }))
  page = await ctx.newPage()
  page.on('response', response => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/assets/typhoon-eye/')) report.responses.push({ path, status: response.status() })
  })
  page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', msg => { if (/Shader Error|VALIDATE_STATUS|CONTEXT_LOST_WEBGL|GL_INVALID/i.test(msg.text())) report.errors.push(msg.text().slice(0, 2048)) })
  const shot = name => page.screenshot({ path: resolve(out, name + '.jpg'), type: 'jpeg', quality: 90 })
  const wait = (fn, ms = 90_000) => page.waitForFunction(fn, null, { timeout: ms })
  const goto = packed => page.goto(base + worldPath('typhoon-eye', 'zh') + '?qa=1&s=' + packed, { waitUntil: 'domcontentloaded' })
  const tap = name => page.getByRole('button', { name, exact: true }).click()
  const probe = async r => {
    const [x, y] = await page.evaluate(r => {
      const extent = document.querySelector('.typhoon-probe .extent')
      const box = extent.ownerSVGElement.getBoundingClientRect()
      return [box.left + extent.cx.baseVal.value + r * extent.r.baseVal.value / 60, box.top + extent.cy.baseVal.value]
    }, r)
    await page.mouse.click(x, y)
  }
  const rms = async key => {
    report.samples[key] = await page.evaluate(async () => {
      const { sound, values } = window.__typhoon
      const data = new Float32Array(window.meter.fftSize)
      // The shell suspends the audio graph when hidden. An AnalyserNode
      // then returns its last buffer forever. Preserve that raw measurement
      // separately and count only fresh, advancing graph samples as output.
      let sum = 0, start = 0, changedBuffers = 0
      const first = new Float32Array(data.length)
      for (let i = 0; i < 12; i++) {
        await new Promise(r => setTimeout(r, 65))
        if (i < 4) continue
        window.meter.getFloatTimeDomainData(data)
        if (i === 4) { start = sound.context.currentTime; first.set(data) }
        else if (data.some((v, k) => v !== first[k])) changedBuffers++
        for (const v of data) sum += v * v
      }
      const rawRms = Math.sqrt(sum / (8 * data.length)), clockDelta = sound.context.currentTime - start
      const sources = Object.fromEntries([...sound.layers].map(([name, layer]) => [name, layer.playing.length]))
      return { radius: values.probe.radius, rawRms, rms: clockDelta > 0 ? rawRms : null, clockDelta, changedBuffers, sources, audio: sound.report }
    })
  }

  await goto('mode:wind,r:10,yard:480_0_ramp')
  await wait(() => window.__typhoon?.kit.storm?.frame > 0, 30_000)
  report.start = await page.evaluate(() => {
    const { sound, kit: { storm } } = window.__typhoon
    const { gl, picture } = storm
    const { width, height } = picture
    const pixels = new Uint8Array(4 * width * height)
    gl.readRenderTargetPixels(picture, 0, 0, width, height, pixels)
    let bright = 0
    for (let i = 2; i < pixels.length; i += 4) bright += pixels[i] > 70
    return { elapsedMs: Math.round(performance.now()), observed: storm.observed, bright: bright / (width * height), audio: sound.report }
  })
  await shot('cold-wind')
  const source = page.locator('.typhoon-gauge .wk-kicker')
  assert.ok(await source.isVisible() && (await source.textContent()).includes('示意'))
  assert.equal(report.start.observed, false)
  assert.ok(report.start.bright > 0.08, 'No clouds with delayed imagery')
  assert.equal(report.start.audio.state, 'none')
  assert.ok(!report.requested.some(p => p.endsWith('wide.webp') || p.endsWith('.mp3')))
  await probe(0)
  await wait(() => window.__typhoon.sound.report.state === 'running', 8000)
  await page.evaluate(() => {
    const { context, master } = window.__typhoon.sound
    window.meter = context.createAnalyser()
    master.connect(window.meter)
    const stream = context.createMediaStreamDestination()
    master.connect(stream)
    const recorder = window.recorder = new MediaRecorder(stream.stream)
    const data = []
    window.recording = new Promise(resolve => {
      recorder.ondataavailable = e => data.push(e.data)
      recorder.onstop = () => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob(data))
      }
    })
    recorder.start()
  })
  await rms('coldCalm')
  await probe(14); await rms('coldPeak'); await shot('cold-peak')
  assert.equal(report.samples.coldPeak.radius, 14)
  assert.ok(report.samples.coldPeak.rms > 0.001 && report.samples.coldPeak.rms > report.samples.coldCalm.rms * 1.5)
  assert.equal(report.samples.coldPeak.audio.preview, true)
  report.releaseMs = await page.evaluate(() => Math.round(performance.now()))
  allowClips(); allowImages()
  await wait(() => window.__typhoon.kit.storm.observed && document.querySelector('.typhoon-gauge .wk-kicker')?.textContent.includes('卫星'))
  report.observedMs = await page.evaluate(() => Math.round(performance.now()))
  assert.ok(await source.isVisible() && (await source.textContent()).includes('卫星'))
  await wait(() => window.__typhoon.sound.report.loaded.length >= 6 && !window.__typhoon.sound.report.preview)
  await rms('warmup')
  await rms('peak'); await shot('observed-peak')
  await probe(54); await rms('outer')
  await probe(0); await rms('centre')
  await tap('关闭风雨声'); await rms('muted')
  await tap('打开风雨声'); await probe(14); await rms('resumed')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await rms('simulatedHidden')
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
  await rms('visible')
  const { peak, outer, centre, muted, resumed, simulatedHidden, visible } = report.samples
  assert.ok(peak.rms > centre.rms && peak.rms > outer.rms)
  assert.ok(muted.rms !== null && muted.rms < 0.0005)
  assert.equal(simulatedHidden.audio.on, false)
  assert.equal(simulatedHidden.audio.state, 'suspended')
  assert.equal(simulatedHidden.clockDelta, 0)
  assert.equal(simulatedHidden.changedBuffers, 0)
  assert.equal(simulatedHidden.rms, null)
  assert.equal(simulatedHidden.audio.strikes, 0)
  assert.deepEqual(simulatedHidden.audio.playing, [])
  assert.ok(Object.values(visible.sources).every(count => count <= 1))
  assert.equal(visible.audio.state, 'running')
  assert.ok(resumed.rms > 0.001 && visible.rms > 0.001)
  await tap('飞进风眼')
  await wait(() => window.__typhoon.values.flight >= 0.86 && !window.__typhoon.values.wait)
  await shot('flight')
  await wait(() => window.__typhoon.values.flight === 1 && window.__typhoon.kit.plates.ready('eye', true) && !window.__typhoon.kit.plates.busy)
  await shot('sky')
  const bytes = await page.evaluate(() => { window.recorder.stop(); return window.recording })
  await writeFile(resolve(out, 'storm.webm'), Buffer.from(bytes, 'base64'))
  await tap('关闭风雨声')
  await wait(() => {
    const saved = new URL(location.href).searchParams.get('s')?.split(',')
    return saved?.includes('up:1') && saved.includes('at:1')
  }, 5000)
  report.url = page.url()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await wait(() => window.__typhoon?.values.sky && window.__typhoon.values.flight === 1 && window.__typhoon.kit.plates.ready('eye', true) && !window.__typhoon.kit.plates.busy && !window.__typhoon.kit.stage.changing)

  // The production world writes meshes into two depth targets. Inspect the
  // final composite, and sample the actual billow shader by world azimuth
  // before perspective can hide the lower strata. Do not drive its uniforms
  // directly: the live animation clock must advance the material.
  const wall = await page.evaluate(async () => {
    const { values, moving, kit, drag } = window.__typhoon
    const { stage, plates } = kit
    const { gl } = stage
    const { material } = plates.store.get('eye').mesh
    const { uniforms } = material
    const tau = 2 * Math.PI, dt = 1.5, span = 640, n = 48, bins = 2048
    const period = tau * 14000 / (75 * 2.4)
    const heights = [1, 6, 11, 16]
    const target = new stage.now.constructor(bins, heights.length, { depthBuffer: false })
    // Keep the billow functions but omit the ocean shader, which requires
    // interpolated mesh positions that a horizontal ring does not have.
    const prefix = material.fragmentShader.split('vec3 water(')[0].replace('in vec3 vPlace, vShell; in float vFar;', '')
    if (!prefix.includes('float eyeDetail(') || prefix.includes('void main(')) throw new Error('Eye sampling hook changed')
    const shader = new material.constructor({
      glslVersion: material.glslVersion, uniforms, vertexShader: stage.compose.vertexShader,
      fragmentShader: prefix + '\nvoid main(){\n'
        + 'float a=6.283185307*gl_FragCoord.x/' + bins + '.; float h=1.+5.*floor(gl_FragCoord.y);\n'
        + 'float v=eyeDetail(vec3(14.*cos(a),h,14.*sin(a))); color=vec4(vec3(v+.5),1.);}',
      depthTest: false, depthWrite: false,
    })
    const next = () => new Promise(done => requestAnimationFrame(done))
    const position = async (t, yaw, pitch) => {
      moving.clock = moving.wallTime = t
      moving.still = 0; drag.yaw = yaw; drag.pitch = pitch
      for (let i = 0; i < 10; i++) {
        await next()
        if (uniforms.uClock.value === t && i > 0) return uniforms.uView.value.elements.slice()
      }
      throw new Error('Unchanged eye clock ' + t)
    }
    const read = current => {
      const { width, height } = current
      const p = new Uint8Array(4 * width * height)
      gl.readRenderTargetPixels(current, 0, 0, width, height, p)
      return p
    }
    const rings = () => {
      stage.pass(shader, target)
      const p = read(target)
      gl.setRenderTarget(null)
      stage.mesh.material = stage.present
      for (const [row, height] of heights.entries()) {
        let lo = 255, hi = 0
        for (let i = 0; i < bins; i++) {
          const v = p[4 * (row * bins + i)]
          lo = Math.min(lo, v); hi = Math.max(hi, v)
        }
        if (hi - lo < 12) throw new Error('Missing texture contrast at ' + height + ' km; inspect shader log')
      }
      return p
    }
    // Positive lag means a feature east of the centre moved north.
    const lag = (a, b, layer) => {
      const diff = shift => {
        let sum = 0
        for (let k = 0; k < bins; k++) {
          const i = 4 * (layer * bins + k), j = 4 * (layer * bins + (k - shift + bins) % bins)
          sum += (a[i] - b[j]) ** 2
        }
        return sum / bins
      }
      let best = 0, error = diff(0)
      for (let k = -18; k <= 18; k++) {
        const d = diff(k)
        if (d < error) { error = d; best = k }
      }
      const left = diff(best - 1), right = diff(best + 1)
      const sub = 0.5 * (left - right) / (left + right - 2 * error || 1)
      return +((best + sub) * tau / bins / dt).toFixed(6)
    }
    const frame = (t, yaw, pitch, mobileCamera) => {
      const p = read(stage.now)
      let white = 0, black = 0, blue = 0, sum = 0, count = 0
      for (let i = 0; i < p.length; i += 4 * 7) {
        const y = (p[i] + 2 * p[i + 1] + p[i + 2]) / 4
        sum += y; white += y > 250; black += y < 3
        blue += p[i + 2] > p[i] + 32 && p[i] < 115 && p[i + 2] > 44
        count++
      }
      return { t, yaw, pitch, mobileCamera, mean: sum / count, white: white / count, black: black / count, blue: blue / count }
    }
    const compare = (a, b) => {
      let sum = 0, spikes = 0
      for (let i = 1; i < a.length; i += 4) {
        const diff = Math.abs(a[i] - b[i])
        sum += diff; spikes += diff > 24
      }
      return { delta: 4 * sum / a.length, spikes: 4 * spikes / a.length }
    }
    values.ambient = values.playing = false
    const frames = [], seams = [], poses = [], images = []
    const capture = name => {
      const { width, height } = stage.now, p = read(stage.now)
      const canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      const ctx = canvas.getContext('2d')
      for (let y = 0; y < height; y++) {
        const row = new Uint8ClampedArray(p.buffer, 4 * y * width, 4 * width)
        ctx.putImageData(new ImageData(row, width, 1), 0, height - y - 1)
      }
      images.push([name, canvas.toDataURL('image/jpeg', 0.91).split(',')[1]])
    }
    try {
      const fixed = await position(0, 0, 0)
      // Verify these bands actually affect the displayed material. A detached
      // diagnostic shader alone could still pass while the image froze.
      const eyeImage = () => {
        const main = plates.targets[0], normal = read(main)
        const saved = uniforms.uBands.value.clone()
        uniforms.uBands.value.addScalar(1.3)
        gl.setRenderTarget(main); gl.clear(true, true, false); gl.render(plates.scene, plates.camera)
        const varied = read(main)
        uniforms.uBands.value.copy(saved)
        gl.setRenderTarget(null)
        const signal = new Int16Array(normal.length / 4)
        for (let i = 0; i < signal.length; i++) signal[i] = normal[4 * i + 1] - varied[4 * i + 1]
        return { signal, width: main.width, height: main.height, view: uniforms.uView.value.clone(), influence: compare(normal, varied) }
      }
      const front = eyeImage(), influence = front.influence
      await position(0, 0.21, -0.075)
      const side = eyeImage()
      // Same eye position, same instant, new view direction. Project the
      // first view into the second and isolate billows by subtracting the
      // perturbed draw. A screen-bound texture follows the wrong pixels.
      const project = side.view.multiply(front.view.invert())
      const q = uniforms.uWindow.value.clone()
      const sample = (x, y) => {
        const col = Math.floor(x), row = Math.floor(y)
        const i = row * side.width + col, dx = x - col, dy = y - row
        const line = j => side.signal[j] * (1 - dx) + side.signal[j + 1] * dx
        return line(i) * (1 - dy) + line(i + side.width) * dy
      }
      let points = 0, raw = 0, aligned = 0
      for (let y = 4; y < front.height - 4; y += 4) {
        for (let x = 4; x < front.width - 4; x += 4) {
          const detail = front.signal[y * front.width + x]
          if (Math.abs(detail) < 2) continue
          const u = (x + 0.5) / front.width, v = (y + 0.5) / front.height
          q.set(2 * u - 1, 2 * v - 1, 0.5, 1).applyMatrix4(project)
          const rx = (q.x / q.w + 1) * side.width / 2 - 0.5, ry = (q.y / q.w + 1) * side.height / 2 - 0.5
          if (q.w <= 0 || rx < 1 || ry < 1 || rx >= side.width - 2 || ry >= side.height - 2) continue
          raw += Math.abs(detail - sample(u * side.width - 0.5, v * side.height - 0.5))
          aligned += Math.abs(detail - sample(rx, ry))
          points++
        }
      }
      const reprojection = { points, screenDelta: raw / points, worldDelta: aligned / points }
      for (const elevation of [18, 28, 35, 42, 56]) {
        const pitch = (elevation - 35) * Math.PI / 180
        await position(4, 0, pitch)
        poses.push({ elevation, ...frame(4, 0, pitch, false) })
        capture('pitch-' + elevation)
      }
      for (const mobileCamera of [false, true]) {
        for (let i = 0; i <= n; i++) {
          const angle = i / n * tau
          const yaw = mobileCamera ? angle : 0, pitch = mobileCamera ? -0.22 + 0.36 * Math.sin(2 * angle) : 0
          const t = i / n * span
          const before = await position(t, yaw, pitch)
          if (!mobileCamera && before.some((v, j) => v !== fixed[j])) throw new Error('Fixed camera drifted')
          const f = frame(t, yaw, pitch, mobileCamera), a = rings()
          if (i % 12 === 0) capture((mobileCamera ? 'moving-' : 'fixed-') + i)
          const after = await position(t + dt, mobileCamera ? yaw + (i % 2 ? -0.19 : 0.19) : 0, pitch)
          if (mobileCamera !== after.some((v, j) => v !== before[j])) throw new Error('Unexpected camera motion')
          const b = rings()
          frames.push({ ...f, radPerSecond: heights.map((_, j) => lag(a, b, j)) })
        }
      }
      for (const t of [2.8, 5.6, period, ...[1.16, 1.04, 0.92, 0.8].map(rate => period / rate)]) {
        await position(t - 0.001, 0, 0)
        const a = read(stage.now)
        await position(t + 0.001, 0, 0)
        seams.push({ t, ...compare(a, read(stage.now)) })
      }
      // The light map wraps due south. Look across that join at close range.
      await position(0, -2.8001, -0.31)
      const left = read(stage.now)
      await position(0, -2.7999, -0.31)
      seams.push({ t: 0, yaw: -2.8, ...compare(left, read(stage.now)) })
      capture('longitude-join')
      return { frames, seams, influence, reprojection, poses, images, span, bins, dt, heights, period, light: plates.light }
    } finally { target.dispose(); shader.dispose() }
  })
  for (const [name, bytes] of wall.images) await writeFile(resolve(out, name + '.jpg'), Buffer.from(bytes, 'base64'))
  delete wall.images
  Object.assign(report, wall)
  assert.deepEqual(report.errors, [])
  assert.equal(wall.light, mobile)
  assert.ok(wall.influence.delta > 0.15, 'Detached near-eye texture')
  const { points, worldDelta, screenDelta } = wall.reprojection
  assert.ok(points > 100 && worldDelta < 0.5 * screenDelta, 'Billows slipped with the camera')
  assert.ok(wall.frames.every(f => f.white < 0.45 && f.black < 0.01))
  assert.ok(wall.frames.filter(f => !f.mobileCamera).every(f => f.blue > 0.035 && f.blue < 0.85))
  for (const f of wall.frames) {
    for (const [i, rate] of f.radPerSecond.entries()) {
      assert.ok(rate * wall.span > 2 * Math.PI, 'Frozen, reversed or incomplete wall turn at ' + wall.heights[i] + ' km')
      if (i) assert.ok(f.radPerSecond[i - 1] - rate > 0.0008, 'Co-rotating eye layers')
    }
  }
  assert.ok(wall.seams.every(s => s.delta < 3 && s.spikes < 0.005), 'Discontinuity during renewal or longitude wrap')
  await tap('看回眼墙')
  await wait(() => !window.__typhoon.values.sky && !window.__typhoon.kit.stage.changing)
  await shot('horizon')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto('mode:wind,r:10,yard:480_0_ramp')
  await wait(() => window.__typhoon?.values.mode === 'wind' && !window.__typhoon.values.ambient)
  await tap('飞进风眼')
  await wait(() => window.__typhoon?.values.sky && window.__typhoon.values.flight === 1 && !window.__typhoon.values.playing && window.__typhoon.kit.plates.ready('eye') && !window.__typhoon.kit.stage.changing)
  await shot('reduced-sky')
  assert.deepEqual(report.errors, [])
  console.log('PASS', out, report.start, report.frames.length, 'eye frames')
} catch (error) {
  report.failure = String(error)
  if (page && !page.isClosed()) {
    report.last = await page.evaluate(() => {
      const api = window.__typhoon
      if (!api) return { url: location.href }
      const { values, moving, kit, sound } = api
      return {
        url: location.href, mode: values.mode, flight: values.flight, sky: values.sky,
        ambient: values.ambient, playing: values.playing, waiting: values.wait,
        volume: moving.volume, observed: kit.storm?.observed, changing: kit.stage.changing,
        busy: kit.plates.busy, light: kit.plates.light, audio: sound?.report,
        plates: [...kit.plates.store].map(([id, p]) => ({
          id, level: p.level, asked: p.asked, tries: p.tries, ready: kit.plates.ready(id),
          full: kit.plates.ready(id, true), visible: p.mesh.visible,
          geometry: !!p.mesh.geometry.index, texture: !!p.mesh.material.uniforms.uPicture.value,
          loadedFraction: p.mesh.material.uniforms.uFresh.value,
        })),
      }
    }).catch(() => null)
    await page.screenshot({ path: resolve(out, 'failure.jpg'), timeout: 4000 }).catch(() => {})
  }
  console.error(report.errors, report.last)
  throw error
} finally {
  allowClips(); allowImages()
  await writeFile(resolve(out, 'flight.json'), JSON.stringify(report, null, 2))
  await browser.close()
}
