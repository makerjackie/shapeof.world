#!/usr/bin/env node
// Run in the repo root with its Vite dev server at 127.0.0.1:47102.
// QA_DIR=/tmp/typhoon node src/components/experiences/worlds/typhoon-eye/tools/check-typhoon.mjs [--mobile] [--baseline] [--live | --orbit]
// Measure actual WebGL textures. No debug shader or pixel reads ship to visitors.
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { worldPath } from '../../../../../lib/world-urls.ts'
import { strict as assert } from 'node:assert'

const { chromium } = createRequire(resolve('package.json'))('playwright')
const origin = 'http://127.0.0.1:47102'
const baseline = process.argv.includes('--baseline')
const mobile = process.argv.includes('--mobile')
const orbit = process.argv.includes('--orbit')
const live = orbit || process.argv.includes('--live')
const out = resolve(process.env.QA_DIR || '.local/qa', (orbit ? 'clouds-orbit-' : live ? 'clouds-live-' : 'clouds-') + (mobile ? 'mobile' : 'desktop'))
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', headless: true })
const errors = []
try {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 944, height: 560 },
    hasTouch: mobile, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block',
  })
  await context.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method())
      || /^\/(?:api|insights|analytics|events|beacon)(?:\/|$)|\.(?:mp3|m4a|ogg|wav)$/i.test(url.pathname)) {
      return route.fulfill({ status: 204 })
    }
    return route.continue()
  })
  if (mobile) await context.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }))
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.text().startsWith('[cloud orbit]')) console.log(message.text())
    if (/Shader Error|VALIDATE_STATUS|CONTEXT_LOST_WEBGL|GL_INVALID/i.test(message.text())) errors.push(message.text().slice(0, 2048))
  })
  page.on('response', response => {
    if (response.status() >= 400 && response.url().includes('/assets/typhoon-eye/')) errors.push(response.status() + ' ' + response.url())
  })
  await page.goto(origin + worldPath('typhoon-eye', 'zh') + '?s=mode:look,close:1&qa=1', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__typhoon?.kit.storm?.frame > 8 && window.__typhoon.kit.storm.observed !== false && !window.__typhoon.kit.stage.changing, null, { timeout: 90_000 })
  await page.screenshot({ path: resolve(out, 'opening.png') })

  // Hold the camera still. Reuse the compiled scene's texture bindings, not a
  // reference image or model.ts. Sample the actual values used by density()
  // and outline(), before opaque anvils can hide the lower clouds.
  const report = await page.evaluate(async ({ live, orbit }) => {
    const { kit, values, drag, moving } = window.__typhoon
    const engine = kit.storm
    const { gl, passes, uniforms } = engine
    const old = passes.clouds
    const bins = 2048
    const rings = [14, 50, 110, 360].flatMap(r => [1, 8, 14, 16.4].map(h => [r, h]))
    let prefix = old.fragmentShader.split('void main()')[0]
    function patch(from, to) {
      if (!prefix.includes(from)) throw new Error('Sampling hook changed in cloud shader: ' + from)
      prefix = prefix.replace(from, to)
    }
    patch('layout(location=1) out vec4 outDepth;', '')
    patch('float outline(', 'vec4 probedCell, probedWeather;\nfloat outline(')
    patch('vec4 w = atlas(flow);', 'vec4 w = atlas(flow); probedWeather=w;')
    patch('lump = (n.a', 'probedCell=n; lump = (n.a')
    const rows = rings.map(([r, h]) => 'vec2(' + r.toFixed(1) + ',' + h.toFixed(1) + ')').join(',')
    const shader = new old.constructor({
      glslVersion: old.glslVersion, uniforms, vertexShader: old.vertexShader,
      fragmentShader: prefix + '\nvoid main(){\n'
        + 'const vec2 ring[] = vec2[](' + rows + ');\n'
        + 'vec2 p = ring[int(gl_FragCoord.y)]; float r = p.x; float up = R+p.y;\n'
        + 'float a = 6.283185307*vUv.x; float body, h, top, wet;\n'
        + 'vec3 xyz = vec3(r*cos(a),sqrt(up*up-r*r)-R,r*sin(a));\n'
        + 'float d = density(xyz,1.5,1,body,h,top,wet);\n'
        + 'outColor = vec4(probedCell.a,d,probedWeather.b,probedWeather.a); }',
      depthWrite: false, depthTest: false,
    })
    const target = new engine.picture.constructor(bins, rings.length, { depthBuffer: false })
    const next = () => new Promise(done => requestAnimationFrame(done))
    const tau = 2 * Math.PI
    const dt = 0.9
    // Includes the slowest measured annulus. This is a time-sampled
    // replay in simulated seconds; coverage is checked against the slowest
    // measured (rather than intended) displacement of every layer below.
    const span = 900
    const checks = []
    // Backtracing takes a positive angle. A feature east of the centre must
    // move north, towards smaller angles on this east/south grid.
    function track(a, b, row, channel, interval = dt) {
      const left = new Float32Array(bins), right = new Float32Array(bins)
      let al = 0, ar = 0
      for (let i = 0; i < bins; i++) {
        const j = 4 * (row * bins + i) + channel
        al += left[i] = a[j]
        ar += right[i] = b[j]
      }
      let ll = 0, rr = 0
      for (let i = 0; i < bins; i++) {
        left[i] -= al / bins; right[i] -= ar / bins
        ll += left[i] ** 2; rr += right[i] ** 2
      }
      if (ll < bins || rr < bins) return null
      const corr = shift => {
        let dot = 0
        for (let i = 0; i < bins; i++) dot += left[i] * right[(i - shift + bins) % bins]
        return dot / Math.sqrt(ll * rr)
      }
      let shift = 0, peak = -Infinity
      for (let s = -56; s <= 56; s++) {
        const c = corr(s)
        if (c > peak) { shift = s; peak = c }
      }
      const l = corr(shift - 1), r = corr(shift + 1)
      const offset = 0.5 * (l - r) / (l + r - 2 * peak || 1)
      return { radPerSecond: +((shift + offset) * tau / bins / interval).toFixed(5), correlation: +peak.toFixed(4) }
    }
    // The same motion field exists in clear air and under solid overcast.
    // Report cloud-water displacement separately where the post-erosion
    // density has enough structure to track a feature, including near gaps.
    function cloud(a, b, row, interval = dt) {
      let count = 0
      for (let i = 0; i < bins; i++) count += a[4 * (row * bins + i) + 1] > 8
      return {
        coverage: +(count / bins).toFixed(4),
        motion: count >= 16 ? track(a, b, row, 1, interval) : null,
      }
    }
    let camera
    window.__film = frame => { camera = frame.camera }
    if (!live) { values.playing = false; values.ambient = false }
    const moveTo = async (seconds, yaw = 0) => {
      moving.clock = seconds
      moving.still = 0
      drag.yaw = yaw
      engine.clock = seconds
      engine.forget()
      for (let i = 0; i < 60; i++) {
        await next()
        if (camera && engine.frame > 0) return
      }
      throw new Error('No frame submitted at ' + seconds)
    }
    const texture = async (seconds, yaw) => {
      await moveTo(seconds, yaw)
      return readTexture()
    }
    const readTexture = () => {
      const buffer = new Uint8Array(4 * bins * rings.length)
      engine.draw(shader, target)
      gl.readRenderTargetPixels(target, 0, 0, bins, rings.length, buffer)
      gl.setRenderTarget(null)
      return buffer
    }
    const frames = [], samples = [], joins = [], images = []
    const geometry = () => camera.matrixWorld.elements.slice()
    // The final render is read separately. Ignore overlays and collect global
    // luminance, black/white dropout and a small set of visual keyframes.
    const picture = (t, label) => {
      const current = kit.stage.now, { width, height } = current
      const p = new Uint8Array(4 * width * height)
      gl.readRenderTargetPixels(current, 0, 0, width, height, p)
      let sum = 0, white = 0, black = 0, count = 0
      for (let i = 0; i < p.length; i += 4 * 13) {
        const y = (p[i] + 2 * p[i + 1] + p[i + 2]) / 4
        sum += y; white += y >= 250; black += y <= 3; count++
      }
      frames.push({ t, label, luma: +(sum / count).toFixed(2), black: +(black / count).toFixed(4), white: +(white / count).toFixed(4) })
      if (label) {
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        const ctx = canvas.getContext('2d')
        const row = width * 4
        for (let i = 0; i < height; i++) {
          const pixels = new Uint8ClampedArray(p.buffer, i * row, row)
          ctx.putImageData(new ImageData(pixels, width, 1), 0, height - i - 1)
        }
        images.push([label, canvas.toDataURL('image/jpeg', 0.91).split(',')[1]])
      }
    }
    try {
      if (live) {
        // No seeks, pauses, time multiplier or manual clock changes. A skipped
        // cloud submission is distinct from a skipped browser animation frame.
        if (!values.ambient) throw new Error('Clouds are paused')
        for (let i = 0; !camera && i < 10; i++) await next()
        if (!camera) throw new Error('No live camera')
        const profile = [], initial = geometry()
        const duration = orbit ? span : 78
        const sampleStep = orbit ? 9 : 3
        const run = async turn => {
          const began = performance.now(), start = engine.clock
          const raf = [], draws = [], memory = []
          let prev = began, prevDraw = began, last = start, due = 0, pair = null, number = 0
          const mark = tag => memory.push({
            tag, elapsed: +(0.001 * (performance.now() - began)).toFixed(3), simulated: +(engine.clock - start).toFixed(3),
            heapBytes: performance.memory?.usedJSHeapSize ?? null, ...gl.info.memory,
            budget: engine.budget, dpr: gl.getPixelRatio(),
          })
          mark('start')
          for (;;) {
            await next()
            const now = performance.now(), elapsed = (now - began) / 1000
            const t = engine.clock - start
            if (elapsed > duration + 400 || now - prevDraw > 10_000) throw new Error('Live cloud clock stalled at ' + t)
            raf.push(now - prev); prev = now
            if (turn) {
              drag.yaw = 1.4 * Math.sin(0.14 * t)
              drag.pitch = -0.25 + 0.25 * Math.cos(0.19 * t)
            } else if (geometry().some((v, i) => v !== initial[i])) throw new Error('Fixed camera drifted')
            if (engine.clock === last) continue
            draws.push(now - prevDraw); prevDraw = now; last = engine.clock
            if (!pair && t >= due) {
              const keyframe = number % (orbit ? 10 : 5) === 0 || t >= duration
              const label = keyframe ? (turn ? 'moving-' : 'fixed-') + number : ''
              if (orbit && label) console.info('[cloud orbit]', label, t.toFixed(2), 's')
              pair = { t, elapsed, yaw: drag.yaw, before: geometry(), a: readTexture() }
              picture(t, label)
              if (label) mark(label)
              number++
            } else if (pair && t - pair.t >= 0.8) {
              const interval = t - pair.t, b = readTexture(), a = pair.a
              const item = { t: pair.t, elapsed: pair.elapsed, dt: interval }
              if (turn) {
                const before = pair.before
                checks.push({ ...item, yaw: pair.yaw, moved: geometry().some((v, i) => v !== before[i]),
                  cells: rings.map((_, i) => track(a, b, i, 0, interval)), clouds: rings.map((_, i) => cloud(a, b, i, interval)) })
              } else {
                samples.push({ ...item, layers: rings.map(([radius, height], i) => ({
                  radius, height, cell: track(a, b, i, 0, interval), cloud: cloud(a, b, i, interval),
                  atlas: track(a, b, i, height >= 14 || radius === 14 ? 3 : 2, interval),
                })) })
              }
              if (pair.t >= duration) break
              due = pair.t + sampleStep; pair = null
            }
          }
          mark('end')
          const times = list => {
            list.sort((a, b) => a - b)
            const value = p => +list[Math.floor(p * (list.length - 1))].toFixed(2)
            return { count: list.length, medianMs: value(0.5), p95Ms: value(0.95), maxMs: value(1) }
          }
          profile.push({
            view: turn ? 'moving' : 'fixed', elapsed: memory.at(-1).elapsed, simulated: memory.at(-1).simulated,
            raf: times(raf), cloudDraw: times(draws), memory,
          })
        }
        await run(false)
        await run(true)
        return { samples, joins, frames, images, profile, moving: checks, budget: engine.budget, steps: engine.steps, light: engine.light, bins }
      }
      await moveTo(0)
      const fixedCamera = geometry()
      const wallPeriod = tau / 0.136, farPeriod = tau / 0.011
      const times = [0, 3, 8, 10.2, 15, 19.95, 23, 30, 35, 40.35, wallPeriod, 281.2, 312.05, farPeriod - 0.45, farPeriod,
        ...Array.from({ length: 35 }, (_, i) => (i + 2) * span / 36)].sort((a, b) => a - b)
      for (const [k, t] of times.entries()) {
        const a = await texture(t)
        if (geometry().some((n, i) => n !== fixedCamera[i])) throw new Error('Fixed camera drifted')
        picture(t, [0, 3, 5, 10, 25, times.length - 1].includes(k) ? 'fixed-' + k : '')
        const b = await texture(t + dt)
        samples.push({
          t, layers: rings.map(([radius, height], i) => ({
            radius, height, cell: track(a, b, i, 0), cloud: cloud(a, b, i),
            atlas: track(a, b, i, height >= 14 || radius === 14 ? 3 : 2),
          })),
        })
      }
      for (const t of [20.4, 40.8, wallPeriod, 312.5, farPeriod]) {
        const a = await texture(t - 0.0005), b = await texture(t + 0.0005)
        let diff = 0, spikes = 0
        for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); diff += d; spikes += d > 24 }
        joins.push({ t, meanByteDelta: +(diff / a.length).toFixed(3), spikes })
      }
      for (let i = 0; i <= 36; i++) {
        const t = span * i / 36
        // Move against the wind, then with it. In either case the material
        // coordinates must advance in the same direction over the ground.
        const angle = Math.PI * Math.sin(i * Math.PI / 12)
        const a = await texture(t, angle), before = geometry()
        const b = await texture(t + dt, angle + 0.22 * (i % 2 ? 1 : -1))
        picture(t + dt, i % 8 === 0 ? 'moving-' + i : '')
        checks.push({ t, yaw: angle, moved: geometry().some((n, j) => n !== before[j]), cells: rings.map((_, j) => track(a, b, j, 0)), clouds: rings.map((_, j) => cloud(a, b, j)) })
      }
      return { samples, joins, frames, images, span, moving: checks, budget: engine.budget, steps: engine.steps, light: engine.light, dt, bins, wallPeriod, farPeriod }
    } finally {
      delete window.__film
      shader.dispose(); target.dispose()
    }
  }, { live, orbit })
  for (const [name, bytes] of report.images) await writeFile(resolve(out, name + '.jpg'), Buffer.from(bytes, 'base64'))
  delete report.images
  const stats = report.samples[0].layers.map(({ radius, height }, i) => {
    const layers = report.samples.map(s => s.layers[i])
    const fixed = layers.map(l => l.cell), moved = report.moving.map(s => s.cells[i])
    const rates = cells => cells.map(c => c?.radPerSecond || 0).sort((a, b) => a - b)
    const median = values => values[Math.floor(values.length / 2)]
    const fixedRates = rates(fixed), movingRates = rates(moved)
    const cells = fixed.concat(moved), all = rates(cells)
    const atlas = rates(layers.map(l => l.atlas))
    const clouds = layers.map(l => l.cloud).concat(report.moving.map(s => s.clouds[i]))
    const densityRates = parts => rates(parts.map(s => s.motion).filter(m => m && m.correlation >= 0.75))
    const fixedWater = densityRates(clouds.slice(0, fixed.length))
    const movingWater = densityRates(clouds.slice(fixed.length))
    const water = fixedWater.concat(movingWater).sort((a, b) => a - b)
    const coverage = clouds.reduce((sum, s) => sum + s.coverage, 0) / clouds.length
    const turns = (r, samples) => +(r * (samples.at(-1).t - samples[0].t) / (2 * Math.PI)).toFixed(3)
    return {
      radius, height, min: all[0], median: median(fixedRates), max: all.at(-1), moving: median(movingRates),
      fixedTurns: turns(fixedRates[0], report.samples), movingTurns: turns(movingRates[0], report.moving),
      minCorr: Math.min(...cells.map(c => c?.correlation || 0)), medianAtlas: median(atlas),
      cloudFraction: +coverage.toFixed(4), cloudPairs: water.length, cloudVelocity: median(water) ?? null,
      fixedDensity: median(fixedWater) ?? null, movingDensity: median(movingWater) ?? null,
      densityPairs: Math.min(fixedWater.length, movingWater.length),
    }
  })
  console.table(stats)
  if (live) console.log(JSON.stringify(report.profile))
  else console.table(report.joins)
  const failures = []
  for (const s of stats) {
    if ((!live || orbit || s.radius === 14) && (s.fixedTurns < 1 || s.movingTurns < 1)) failures.push('Incomplete turn at ' + s.radius + ' km, height ' + s.height)
    // A moving texture coordinate alone cannot establish that the final
    // density moves too. The observed outer band has structure at all four
    // sampled heights, even where the inner circle is clear or saturated.
    if (s.radius === 360 && (s.densityPairs < 4 || !(s.fixedDensity > 0 && s.movingDensity > 0)
      || Math.abs(s.fixedDensity / s.median - 1) > 0.15 || Math.abs(s.movingDensity / s.moving - 1) > 0.15
      || Math.abs(s.movingDensity / s.fixedDensity - 1) > 0.1)) {
      failures.push('Outer cloud density missing, stalled or camera-dependent at height ' + s.height)
    }
    if (Math.abs(s.moving / s.median - 1) > 0.04) failures.push('Camera-dependent velocity')
    if (s.min <= 0 || s.minCorr < 0.78 || s.max > 1.22 * s.min) failures.push('Stalled, reversed or discontinuous cells at ' + s.radius + ' km, height ' + s.height)
    if (!(s.medianAtlas > 0 && Math.abs(s.medianAtlas / s.median - 1) < 0.07)) failures.push('Atlas and cell velocity disagree')
  }
  for (const radius of [14, 50, 110, 360]) {
    const [low, mid, high, ice] = stats.filter(s => s.radius === radius)
    for (const k of ['median', 'moving']) {
      if (!(low[k] > mid[k] * 1.03 && mid[k] > high[k] * 1.03 && high[k] > ice[k] * 1.003)) {
        failures.push('Layers co-rotate at ' + radius + ' km (' + k + ')')
      }
    }
  }
  if (report.joins.some(j => j.meanByteDelta > 0.8 || j.spikes > 12)) failures.push('Material renewal edge')
  if (report.frames.some(f => f.black > 0.8 || f.white > 0.5)) failures.push('Black/white frame')
  if (!report.moving.every(s => s.moved)) failures.push('Camera did not move')
  if (report.light !== mobile) failures.push('Unexpected quality branch')
  await writeFile(resolve(out, 'samples.json'), JSON.stringify({ baseline, mobile, live, orbit, stats, failures, errors, ...report }, null, 2))
  console.log(JSON.stringify({ out, frames: report.frames.length, pairs: report.samples.length, failures, errors }))
  assert.deepEqual(errors, [])
  if (!baseline) assert.deepEqual(failures, [])
} catch (error) {
  console.error('Browser errors:', errors)
  throw error
} finally {
  await browser.close()
}
