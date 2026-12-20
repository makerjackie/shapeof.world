#!/usr/bin/env node
/**
 * C0 spike measurements in a real browser (system Chrome, GPU on).
 *
 *   BASE_URL=http://127.0.0.1:3104 OUT=~/sow/tmp/soe/run node src/components/experiences/worlds/scale-of-everything/tools/spike-measure.mjs [all|hold|perf|shots|sink|list s1,s2,…]
 *
 * hold   at every integer decade −5…21 plus fractional stops (4.33, 4.37, −0.72, 5.76): hold 60 frames,
 *        read back the eight probe markers (readPixels around the predicted position,
 *        coverage-weighted centroid) and report the max deviation from the double-precision
 *        prediction, the float32-emulated error at the same probes (probes are the worst-emulated
 *        points of each frame), the readback floor (measured error where emulation says < 0.005 px)
 *        and the per-probe std-dev over time. VIEW=4k: 2560×1440 CSS at dpr 1.5 (3840×2160 canvas).
 * motion the same readback while the autopilot zooms 0 → 7 → −3 → 0 at 0.8 decades/s.
 * bigmesh positive control: the whole Earth sphere forced in at s = 0.25 and 1 (dbg:bigmesh);
 *        the readback must see it fail (> 20 px), or the hold numbers prove nothing.
 * pairs  band-edge pairs: a screenshot 0.002 decade on each side of every band edge and of each
 *        sky ↔ 3D switch, straight down and orbited; the pixel difference of each pair is compared
 *        with a control pair 0.004 decade apart away from any edge (what the zoom alone changes).
 * keys   with the intro panel open, ArrowDown and '-' must leave s and the view unchanged.
 * input  first visit (no guide flag): the first drag tilts and stops the tour; the first pinch on a
 *        phone (CDP touch) zooms.
 * perf   autopilot 0 → 21 → 0 → −5 → 0 at 0.8 decades/s (PERF_ROUTE=inward: −2 → −14 → −2 at 0.5): rAF frame times (p50/p95/p99, > 50 ms)
 *        and renderer.info calls / triangles.
 * shots  one 1440×900 screenshot per decade, plus three 390×844 @2x phone shots.
 * sink   contact sheet frames every 0.1 decade from −3.0 to −5.2 (the focus sink).
 * list   screenshots at the given s values (YAW, PITCH env: orbited view).
 * naive  the same views through the dbg:naive control (absolute metres, logarithmic depth).
 * state  the draw list (key, representation, kEff, px) at the given s values.
 * sweep  the image-diff gate over SWEEP="s0,s1" every STEP decades (see sweep() below).
 * VIEW=hero: 1920×1080, VIEW=4k: 2560×1440 @1.5, VIEW=small: 960×540, else 1440×900.
 * Writes results.json and PNGs into OUT.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3104'
const OUT = resolve(process.env.OUT ?? 'spike-out')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const mode = process.argv[2] ?? 'all'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const errors = []

const VIEW4K = process.env.VIEW === '4k'
const DESK = VIEW4K ? { width: 2560, height: 1440 } : process.env.VIEW === 'phone' ? { width: 390, height: 844 } : process.env.VIEW === 'uhd' ? { width: 3840, height: 2160 } : process.env.VIEW === 'hero' ? { width: 1920, height: 1080 } : process.env.VIEW === 'small' ? { width: 960, height: 540 } : { width: 1440, height: 900 }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function open(viewport, extra = '', mobile = false, { query, guideDone = true } = {}) {
  // DSF overrides the device scale factor (e.g. DSF=3 with VIEW=phone MOBILE=1 for a 390×844 phone at 3×).
  const dsf = process.env.DSF ? Number(process.env.DSF) : mobile ? 2 : viewport.width === 2560 ? 1.5 : 1
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile })
  await ctx.addInitScript((gd) => {
    try {
      localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
      if (gd) localStorage.setItem('oneworld.guide.scale-of-everything.v1', 'done')
    } catch {}
  }, guideDone)
  const page = await ctx.newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('https://music-cdn.shapeof.world/**', (r) => r.abort())
  await page.goto(`${BASE}/scale-of-everything${query ?? `?ghost=0&s=probe:1,z:0.25${extra}`}`, { waitUntil: 'load', timeout: 180_000 })
  if (query === undefined) await page.waitForFunction(() => window.__scaleProbe?.ready && window.__scaleProbe.frames > 5, undefined, { timeout: 180_000 })
  else await page.waitForSelector('.soe-world[data-ready="true"]', { timeout: 180_000 })
  return { ctx, page }
}

const frames = (page, n) =>
  page.evaluate(
    (n) =>
      new Promise((res) => {
        const f0 = window.__scaleProbe.frames
        const tick = () => (window.__scaleProbe.frames >= f0 + n ? res() : requestAnimationFrame(tick))
        tick()
      }),
    n,
  )

const setS = async (page, s, yaw = 0, pitch = 0) => {
  await page.evaluate(([s, y, p]) => window.__scaleProbe.setS(s, y, p), [s, yaw, pitch])
  await frames(page, 12)
}

const pct = (arr, p) => {
  const a = [...arr].sort((x, y) => x - y)
  return a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]
}

const results = { base: BASE, when: new Date().toISOString() }

/** Reduce probe samples: measured error, emulated error, readback floor, temporal std-dev. */
function summarise(samples) {
  const per = new Map()
  let maxErr = 0
  let maxEmu = 0
  let missing = 0
  const floor = []
  let worst = ''
  for (const smp of samples) {
    for (const p of smp.probes) {
      const k = `${p.key}@${p.pred[0].toFixed(2)},${p.pred[1].toFixed(2)}`
      if (!per.has(k)) per.set(k, [])
      maxEmu = Math.max(maxEmu, p.emu ?? 0)
      if (p.meas) {
        per.get(k).push(p.meas)
        if (p.err > maxErr) {
          maxErr = p.err
          worst = `${p.key} kEff ${Math.round(p.kEff ?? 0)} emu ${(p.emu ?? 0).toFixed(3)}`
        }
        if ((p.emu ?? 0) < 0.005) floor.push(p.err)
      } else missing++
    }
  }
  let maxStd = 0
  for (const list of per.values()) {
    if (list.length < 2) continue
    const mx = list.reduce((a, m) => a + m[0], 0) / list.length
    const my = list.reduce((a, m) => a + m[1], 0) / list.length
    const sd = Math.sqrt(list.reduce((a, m) => a + (m[0] - mx) ** 2 + (m[1] - my) ** 2, 0) / list.length)
    maxStd = Math.max(maxStd, sd)
  }
  return {
    probes: per.size,
    maxErrPx: +maxErr.toFixed(3),
    maxEmuPx: +maxEmu.toFixed(4),
    floorP95Px: floor.length ? +pct(floor, 95).toFixed(3) : null,
    maxStdPx: +maxStd.toFixed(4),
    missing,
    worst,
    keys: [...new Set([...per.keys()].map((k) => k.split('@')[0]))].join(' '),
  }
}

async function holdAt(page, s) {
  await setS(page, s)
  await page.evaluate(() => window.__scaleProbe.measure(true))
  await frames(page, 62)
  const samples = await page.evaluate(() => window.__scaleProbe.takeSamples())
  await page.evaluate(() => window.__scaleProbe.measure(false))
  const st = await page.evaluate(() => window.__scaleProbe.state())
  return { s, frames: samples.length, ...summarise(samples.slice(2)), slices: st.slices?.length, canvas: `${st.width}x${st.height}` }
}

async function hold() {
  const { ctx, page } = await open(DESK)
  const list = []
  for (let s = -5; s <= 21; s++) list.push(s)
  list.push(4.33, 4.37, -0.72, 5.76, -2.6)
  const rows = []
  for (const s of list) {
    const row = await holdAt(page, s)
    rows.push(row)
    console.log(JSON.stringify(row))
  }
  results.hold = rows
  await ctx.close()
}

async function motion() {
  const { ctx, page } = await open(DESK)
  await setS(page, 0)
  await page.evaluate(() => {
    window.__scaleProbe.measure(true)
    window.__scaleProbe.autopilot([{ s: 7, dwell: 0 }, { s: -3, dwell: 0 }, { s: 0, dwell: 0 }], 0.8)
  })
  await page.waitForFunction(() => !window.__scaleProbe.playing(), undefined, { timeout: 300_000, polling: 500 })
  const samples = await page.evaluate(() => window.__scaleProbe.takeSamples())
  await page.evaluate(() => window.__scaleProbe.measure(false))
  results.motion = { frames: samples.length, ...summarise(samples) }
  console.log(JSON.stringify(results.motion))
  await ctx.close()
}

async function bigmesh() {
  const { ctx, page } = await open(DESK, ',dbg:bigmesh')
  const rows = []
  for (const s of [0.25, 1]) rows.push(await holdAt(page, s))
  await ctx.close()
  const { ctx: c2, page: p2 } = await open(DESK)
  for (const s of [0.25, 1]) rows.push({ real: true, ...(await holdAt(p2, s)) })
  await c2.close()
  const control = rows.filter((r) => !r.real)
  results.bigmesh = { rows, controlFails: control.every((r) => r.maxErrPx > 20) }
  console.log(JSON.stringify(results.bigmesh, null, 1))
}

/** Pixel difference of two PNG screenshots, decoded in a blank page (no image library on the host, no CSP). */
async function diffPng(page, a, b) {
  return page.evaluate(
    async ([a, b]) => {
      const load = async (b64) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
        const c = new OffscreenCanvas(img.width, img.height)
        const g = c.getContext('2d')
        g.drawImage(img, 0, 0)
        return g.getImageData(0, 0, img.width, img.height).data
      }
      const A = await load(a)
      const B = await load(b)
      let sum = 0
      let max = 0
      let over = 0
      for (let i = 0; i < A.length; i += 4) {
        const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]))
        sum += d
        max = Math.max(max, d)
        if (d > 24) over++
      }
      return { mean: +(sum / (A.length / 4)).toFixed(3), max, over24: over }
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

async function pairs() {
  const { ctx, page } = await open(DESK)
  const blank = await ctx.newPage()
  // Hide the HUD (its numbers change with s) so the pair compares the picture only.
  await page.addStyleTag({ content: '.soe-readout,.soe-debug,.soe-tools,.experience-header,.soe-badge{visibility:hidden!important}' })
  const clip = { x: 0, y: 0, width: DESK.width, height: DESK.height }
  const shot = async (s, yaw, pitch) => {
    await setS(page, s, yaw, pitch)
    await frames(page, 8)
    return page.screenshot({ clip })
  }
  const edges = [
    ['control (no edge)', 2.0],
    ['control (no edge)', 17.3],
    ['skin band end', 1.2],
    ['hand band end', 2.5],
    ['person band end', 3.4],
    ['ground band end', 10],
    ['heliosphere band start', 8],
    ['earth band end', 13],
    ['solar-neighbourhood sky → 3D', 12.124],
    ['milky-way sky → 3D', 12.522],
    ['andromeda band start', 19],
    ['observable-universe band start', 21.5],
  ]
  const rows = []
  for (const [yaw, pitch] of [[0, 0], [0.6, 0.9]]) {
    for (const [what, e] of edges) {
      // The straddling pair against the same-size pairs just below and just above the edge
      // (what the zoom alone changes there): a hidden edge has ratio ≈ 1.
      const sh = []
      for (const ds of [-0.006, -0.002, 0.002, 0.006]) sh.push(await shot(e + ds, yaw, pitch))
      const below = await diffPng(blank, sh[0], sh[1])
      const d = await diffPng(blank, sh[1], sh[2])
      const above = await diffPng(blank, sh[2], sh[3])
      const ref = Math.max(below.mean, above.mean)
      const row = { what, edge: e, yaw, pitch, mean: d.mean, over24: d.over24, belowMean: below.mean, aboveMean: above.mean, ratio: ref > 0 ? +(d.mean / ref).toFixed(2) : d.mean > 0 ? 'inf' : 1 }
      rows.push(row)
      console.log(JSON.stringify(row))
    }
  }
  results.pairs = rows
  await ctx.close()
}

async function keys() {
  const { ctx, page } = await open({ width: 1440, height: 900 }, '', false, { query: '?s=z:0.25' })
  await sleep(1500)
  const state = () =>
    page.evaluate(() => ({
      s: document.querySelector('.soe-world')?.dataset.s,
      reset: [...document.querySelectorAll('.soe-tools button')][2]?.disabled,
      panel: document.querySelector('[data-panel-open]')?.getAttribute('data-panel-open'),
    }))
  await page.locator('button[aria-controls="experience-more-scale-of-everything"]:visible').first().click()
  await sleep(500)
  await page.locator('.experience-more-action:visible').first().click()
  await sleep(800)
  const before = await state()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down('ArrowDown')
    await sleep(120)
    await page.keyboard.up('ArrowDown')
  }
  for (let i = 0; i < 5; i++) {
    await page.keyboard.down('-')
    await sleep(200)
    await page.keyboard.up('-')
  }
  for (let i = 0; i < 4; i++) {
    await page.keyboard.down('ArrowLeft')
    await sleep(150)
    await page.keyboard.up('ArrowLeft')
  }
  await sleep(1200)
  const after = await state()
  results.keys = { before, after, unchanged: before.s === after.s && before.reset === after.reset && !!before.panel }
  console.log(JSON.stringify(results.keys))
  await ctx.close()
}

async function input() {
  const getS = (page) => page.$eval('.soe-world', (e) => +e.dataset.s)
  const resetOn = (page) => page.$eval('.soe-tools button:nth-child(3)', (b) => !b.disabled)
  const drag = async (page) => {
    await page.mouse.move(600, 400)
    await page.mouse.down()
    await page.mouse.move(800, 600, { steps: 30 })
    await page.mouse.up()
    await sleep(700)
  }
  const out = {}
  for (let rep = 0; rep < 2; rep++) {
    const { ctx, page } = await open({ width: 1440, height: 900 }, '', false, { query: '?s=z:0.25' })
    await sleep(1500)
    await drag(page)
    ;(out.firstInputDragTilts ||= []).push(await resetOn(page))
    await ctx.close()
  }
  {
    const { ctx, page } = await open({ width: 1440, height: 900 }, '', false, { query: '', guideDone: false })
    await sleep(1500)
    const a = await getS(page)
    await sleep(800)
    const b = await getS(page)
    await drag(page)
    const c = await getS(page)
    await sleep(1500)
    const d = await getS(page)
    out.firstVisitFirstDrag = { tourMoving: Math.abs(b - a) > 0.05, tilted: await resetOn(page), tourStopped: Math.abs(d - c) < 0.02 }
    await ctx.close()
  }
  {
    const { ctx, page } = await open({ width: 390, height: 844 }, '', true, { query: '', guideDone: false })
    await sleep(1500)
    const cdp = await ctx.newCDPSession(page)
    const pinch = async (d0, d1) => {
      const pts = (d) => [{ x: 195 - d / 2, y: 422, id: 0 }, { x: 195 + d / 2, y: 422, id: 1 }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) })
      for (let i = 1; i <= 20; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + ((d1 - d0) * i) / 20) })
        await sleep(16)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const a = await getS(page)
    await sleep(600)
    const b = await getS(page)
    await pinch(60, 300)
    await sleep(300)
    const c = await getS(page)
    await sleep(1200)
    const d = await getS(page)
    await sleep(1500)
    const e = await getS(page)
    // Spreading the fingers zooms in (s decreases by about log10(300/60) ≈ 0.7), then the release
    // velocity glides on (inertia, τ = 0.35 s) in the same direction; after that s must stay put.
    out.phoneFirstVisitFirstPinch = { tourMoving: Math.abs(b - a) > 0.05, sBefore: b, sAfter: c, sGlide: d, sLater: e, zoomed: b - c > 0.4, glideSameWay: d <= c, tourStopped: Math.abs(e - d) < 0.02 }
    await ctx.close()
  }
  results.input = out
  console.log(JSON.stringify(out, null, 1))
}

/**
 * Continuity sweep (human lane): one screenshot every SWEEP_STEP (0.01) decade from SWEEP_FROM to
 * SWEEP_TO, each reduced to 96×54 in the page; reports the mean and the largest per-cell change
 * between neighbours (0…255). A pop shows as a spike over the zoom's own steady change.
 */
async function sweepK() {
  const from = Number(process.env.SWEEP_FROM ?? -1.5)
  const to = Number(process.env.SWEEP_TO ?? 3.3)
  const step = Number(process.env.SWEEP_STEP ?? 0.01)
  const { ctx, page } = await open(DESK, process.env.EXTRA ?? '')
  // the canvas only: HUD text would change with s
  await page.addStyleTag({ content: '.soe-debug,body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' })
  let prev = null
  const rows = []
  const kMax = {}
  for (let s = from; s <= to + 1e-9; s += step) {
    await setS(page, +s.toFixed(4))
    await frames(page, 3)
    // the largest drawn k per node over the sweep (keys are node ids, tiles carry a suffix)
    const draws = await page.evaluate(() => window.__scaleProbe.state().draws)
    for (const d of draws) {
      const id = String(d.key).split(/[:/#@]/)[0]
      if (Number.isFinite(d.kEff) && !(kMax[id]?.kEff >= d.kEff)) kMax[id] = { kEff: d.kEff, s: +s.toFixed(3) }
    }
    const buf = await page.screenshot({ type: 'jpeg', quality: 90 })
    const small = await page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = 96
      c.height = 54
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0, 96, 54)
      return Array.from(g.getImageData(0, 0, 96, 54).data)
    }, buf.toString('base64'))
    if (prev) {
      let sum = 0
      let mx = 0
      for (let i = 0; i < small.length; i += 4) {
        const d = (Math.abs(small[i] - prev[i]) + Math.abs(small[i + 1] - prev[i + 1]) + Math.abs(small[i + 2] - prev[i + 2])) / 3
        sum += d
        mx = Math.max(mx, d)
      }
      rows.push({ s: +s.toFixed(3), mean: +(sum / (small.length / 4)).toFixed(2), max: +mx.toFixed(1) })
    }
    prev = small
  }
  const byMean = [...rows].sort((a, b) => b.mean - a.mean)
  const means = rows.map((r) => r.mean)
  results.sweepK = { from, to, step, steps: rows.length, kMax, p50: +pct(means, 50).toFixed(2), p95: +pct(means, 95).toFixed(2), worst: byMean.slice(0, 12), rows }
  console.log(JSON.stringify({ ...results.sweepK, rows: undefined }, null, 1))
  await ctx.close()
}

/** Frame times held at fixed scales (human lane: hero, hand, field, streets): PERF_S=0.35,-0.6,2.2,3.3 */
async function perfAt() {
  const list = (process.env.PERF_S ?? '0.35,-0.6,1.2,2.2,3.3').split(',').map(Number)
  const { ctx, page } = await open(DESK)
  const out = []
  for (const s of list) {
    await setS(page, s)
    await frames(page, 30)
    await page.evaluate(() => window.__scaleProbe.record(true))
    // PROFILE=1: a JS CPU profile over the held frames; the heaviest functions by self time.
    const cdp = process.env.PROFILE ? await ctx.newCDPSession(page) : null
    if (cdp) {
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.start')
    }
    await frames(page, 120)
    let top
    if (cdp) {
      const { profile } = await cdp.send('Profiler.stop')
      const dt = profile.timeDeltas ?? []
      const self = new Map()
      const byId = new Map(profile.nodes.map((n) => [n.id, n]))
      profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (dt[i] ?? 0)))
      const agg = new Map()
      for (const [id, us] of self) {
        const cf = byId.get(id).callFrame
        const k = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}`
        agg.set(k, (agg.get(k) ?? 0) + us)
      }
      top = [...agg].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, us]) => `${(us / 1000).toFixed(0)}ms ${k}`)
    }
    const fr = await page.evaluate(() => window.__scaleProbe.takeFrames())
    const dts = []
    for (let i = 1; i < fr.length; i++) dts.push(fr[i].t - fr[i - 1].t)
    out.push({ s, frames: fr.length, p50: +pct(dts, 50).toFixed(2), p95: +pct(dts, 95).toFixed(2), max: +Math.max(...dts).toFixed(1), ...(top ? { top } : {}) })
  }
  const st = await page.evaluate(() => window.__scaleProbe.state())
  results.perfAt = { viewport: `${DESK.width}x${DESK.height}`, dpr: st.dpr, canvas: `${st.width}x${st.height}`, at: out }
  console.log(JSON.stringify(results.perfAt, null, 1))
  await ctx.close()
}

async function perf() {
  const { ctx, page } = await open(DESK, '', process.env.MOBILE === '1')
  // CPU_THROTTLE=4: an emulated mid phone's CPU (Chrome DevTools throttling).
  if (process.env.CPU_THROTTLE) {
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_THROTTLE) })
  }
  // PERF_TOUR=1: the whole default tour (person → edge → person → carbon-12 → person) at its own
  // pace, after the lazily loaded levels have been visited once (PRELOAD=0 skips that).
  if (process.env.PERF_TOUR) {
    if (process.env.PRELOAD !== '0') {
      for (const s of [-6, -13.7, 7.3, 21.3, 25]) {
        await setS(page, s)
        if (s < -5) await page.waitForFunction(() => window.__soeInwardReady === true, undefined, { timeout: 120_000 })
        await page.waitForLoadState('networkidle').catch(() => {})
        await sleep(2500)
      }
    }
    await setS(page, 0.35)
    await frames(page, 30)
    await page.evaluate((v) => {
      window.__scaleProbe.record(true)
      window.__scaleProbe.playTour(v)
    }, Number(process.env.PERF_SPEED ?? 0.2))
  } else {
  // PERF_ROUTE=inward: −2 → −14 → −2 at 0.5 decades/s (inward assets loaded first).
  // PERF_PATH="a,b,c": the scales to fly through (default 0 → 21 → 0 → −5 → 0). PERF_SPEED: decades/s.
  const inward = process.env.PERF_ROUTE === 'inward'
  const path = inward ? [-2, -14, -2] : (process.env.PERF_PATH ?? '0,21,0,-5,0').split(',').map(Number)
  const speed = Number(process.env.PERF_SPEED ?? (inward ? 0.5 : 0.8))
  if (inward || Math.min(...path) < -5) {
    await setS(page, -6)
    await page.waitForFunction(() => window.__soeInwardReady === true, undefined, { timeout: 120_000 })
  }
  await setS(page, path[0])
  await frames(page, 30)
  await page.evaluate(
    ([p, v]) => {
      window.__scaleProbe.record(true)
      window.__scaleProbe.autopilot(
        p.slice(1).map((s) => ({ s, dwell: 0 })),
        v,
      )
    },
    [path, speed],
  )
  }
  await page.waitForFunction(() => !window.__scaleProbe.playing(), undefined, { timeout: 1_800_000, polling: 1000 })
  const fr = await page.evaluate(() => window.__scaleProbe.takeFrames())
  const dts = []
  for (let i = 1; i < fr.length; i++) dts.push(fr[i].t - fr[i - 1].t)
  const st = await page.evaluate(() => window.__scaleProbe.state())
  results.perf = {
    viewport: `${DESK.width}x${DESK.height}`,
    dpr: st.dpr,
    canvas: `${st.width}x${st.height}`,
    frames: fr.length,
    seconds: +((fr.at(-1).t - fr[0].t) / 1000).toFixed(1),
    p50: +pct(dts, 50).toFixed(2),
    p95: +pct(dts, 95).toFixed(2),
    p99: +pct(dts, 99).toFixed(2),
    max: +Math.max(...dts).toFixed(1),
    over50ms: dts.filter((d) => d > 50).length,
    maxCalls: Math.max(...fr.map((f) => f.calls)),
    maxTriangles: Math.max(...fr.map((f) => f.triangles)),
    maxSlices: Math.max(...fr.map((f) => f.slices)),
    // Median and p95 frame time per whole decade of s.
    byDecade: Object.fromEntries(
      [...new Set(fr.slice(1).map((f) => Math.floor(f.s)))]
        .sort((a, b) => a - b)
        .map((k) => {
          const ds = dts.filter((_, i) => Math.floor(fr[i + 1].s) === k)
          return [k, `${pct(ds, 50).toFixed(1)}/${pct(ds, 95).toFixed(1)}`]
        }),
    ),
    worst: fr
      .map((f, i) => ({ s: +f.s.toFixed(2), dt: i ? +(f.t - fr[i - 1].t).toFixed(1) : 0, calls: f.calls, tris: f.triangles }))
      .sort((a, b) => b.dt - a.dt)
      .slice(0, 8),
  }
  console.log(JSON.stringify(results.perf, null, 1))
  await ctx.close()
}

// cold: open each share state ?s=z:S fresh (no probe, no setS), wait, screenshot cold_S.png.
async function cold(list) {
  for (const s of list) {
    const { ctx, page } = await open(DESK, '', process.env.MOBILE === '1', { query: `?s=z:${s}` })
    await page.waitForLoadState('networkidle').catch(() => {})
    await sleep(Number(process.env.WAIT_MS ?? 6000))
    if (process.env.CLEAN) await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' })
    await sleep(300)
    await page.screenshot({ path: resolve(OUT, `cold_${s.toFixed(3)}.png`) })
    await ctx.close()
  }
}

// transfer: bytes fetched by a first open (default start), media files listed by size. On the dev
// server the scripts are unminified, so only the media numbers carry over to production.
async function transfer() {
  const ctx = await browser.newContext({ viewport: DESK })
  const page = await ctx.newPage()
  const sizes = new Map()
  page.on('requestfinished', async (r) => {
    const s = await r.sizes().catch(() => null)
    if (s) sizes.set(r.url(), s.responseBodySize + s.responseHeadersSize)
  })
  await page.route('https://music-cdn.shapeof.world/**', (r) => r.abort())
  await page.goto(`${BASE}/scale-of-everything`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForLoadState('networkidle').catch(() => {})
  await sleep(Number(process.env.WAIT_MS ?? 8000))
  const all = [...sizes.entries()]
  const media = all.filter(([u]) => /\.(webp|bin|jpg|png|ktx2|mp3|ogg|woff2?)(\?|$)/.test(u)).sort((a, b) => b[1] - a[1])
  const mb = (n) => +(n / 1e6).toFixed(2)
  results.transfer = { totalMb: mb(all.reduce((t, [, n]) => t + n, 0)), mediaMb: mb(media.reduce((t, [, n]) => t + n, 0)), media: media.map(([u, n]) => `${mb(n)} ${u.replace(BASE, '')}`) }
  console.log(JSON.stringify(results.transfer, null, 1))
  await ctx.close()
}

async function shotsAt(list, prefix, viewport = { width: 1440, height: 900 }, mobile = false, extra = '') {
  const { ctx, page } = await open(viewport, extra, mobile)
  const yaw = Number(process.env.YAW ?? 0)
  const pitch = Number(process.env.PITCH ?? 0)
  const tag = yaw || pitch ? `y${yaw}p${pitch}_` : ''
  // CLEAN=1: hide the probe/debug readout (look stills); CLEAN=2: hide all page chrome too (canvas only).
  if (process.env.CLEAN) await page.addStyleTag({ content: process.env.CLEAN === '2' ? '.soe-debug,body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' : '.soe-debug{display:none!important}' })
  // HIDE=id,id: leave these nodes out of the drawing (finding which visual draws a defect).
  if (process.env.HIDE) await page.evaluate((ids) => (window.__soeHide = new Set(ids.split(','))), process.env.HIDE)
  for (const s of list) {
    await setS(page, s, yaw, pitch)
    if (s < -5) await page.waitForFunction(() => window.__soeInwardReady === true, undefined, { timeout: 120_000 })
    // WAIT_MS: let lazily loaded textures arrive and their load fades finish before the still.
    if (process.env.WAIT_MS) {
      await page.waitForLoadState('networkidle').catch(() => {})
      await sleep(Number(process.env.WAIT_MS))
    }
    await frames(page, 20)
    const name = `${prefix}${tag}${s < 0 ? 'm' : ''}${Math.abs(s).toFixed(3)}.png`
    await page.screenshot({ path: resolve(OUT, name) })
  }
  await ctx.close()
}

async function shots() {
  const decades = []
  for (let s = -5; s <= 27; s++) decades.push(s)
  await shotsAt(decades, 'decade_')
  await shotsAt([0.25, -4.4, 21.5], 'phone_', { width: 390, height: 844 }, true)
}

/**
 * sweep  the image-diff gate: one frame every STEP decades (default 0.01) over SWEEP="s0,s1",
 * each compared with the one before. Zooming alone changes the picture smoothly, so a pop shows
 * as a spike: a step whose mean difference is > 3× the median of the ten steps around it
 * (and > 0.4 grey levels). Reports every spike and the largest ratios.
 */
async function sweep() {
  const [s0, s1] = (process.env.SWEEP ?? '3.3,27').split(',').map(Number)
  const step = Number(process.env.STEP ?? 0.01)
  const yaw = Number(process.env.YAW ?? 0)
  const pitch = Number(process.env.PITCH ?? 0)
  const { ctx, page } = await open(DESK)
  const blank = await ctx.newPage()
  await page.addStyleTag({ content: '.soe-debug,body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' })
  if (s0 < -5 || s1 < -5) {
    await setS(page, -6)
    await page.waitForFunction(() => window.__soeInwardReady === true, undefined, { timeout: 120_000 })
  }
  await setS(page, s0, yaw, pitch)
  await page.waitForLoadState('networkidle').catch(() => {})
  await sleep(Number(process.env.WAIT_MS ?? 2500))
  const clip = { x: 0, y: 0, width: DESK.width, height: DESK.height }
  const rows = []
  let prev = null
  const n = Math.round((s1 - s0) / step)
  for (let i = 0; i <= n; i++) {
    const s = +(s0 + i * step).toFixed(4)
    await setS(page, s, yaw, pitch)
    const png = await page.screenshot({ clip })
    if (prev) rows.push({ s, ...(await diffPng(blank, prev, png)) })
    prev = png
  }
  const spikes = []
  for (let i = 0; i < rows.length; i++) {
    const around = rows.slice(Math.max(0, i - 5), i).concat(rows.slice(i + 1, i + 6)).map((r) => r.mean)
    const med = pct(around, 50) ?? 0
    const ratio = rows[i].mean / Math.max(med, 0.05)
    rows[i].ratio = +ratio.toFixed(2)
    if (ratio > 3 && rows[i].mean > 0.4) spikes.push(rows[i])
  }
  // re-render every spike and the step before it, so each can be looked at (SWEEP_SAVE=0 skips)
  if (process.env.SWEEP_SAVE !== '0') {
    for (const sp of [...spikes].sort((a, b) => b.ratio - a.ratio).slice(0, 16)) {
      for (const [tag, v] of [['a', +(sp.s - step).toFixed(4)], ['b', sp.s]]) {
        await setS(page, v, yaw, pitch)
        await page.screenshot({ path: resolve(OUT, `spike_${sp.s < 0 ? 'm' : ''}${Math.abs(sp.s).toFixed(3)}_${tag}.png`), clip })
      }
    }
  }
  results.sweep = {
    range: [s0, s1],
    yaw,
    pitch,
    step,
    steps: rows.length,
    maxMean: Math.max(...rows.map((r) => r.mean)),
    spikes,
    topRatios: [...rows].sort((a, b) => b.ratio - a.ratio).slice(0, 12),
    topMeans: [...rows].sort((a, b) => b.mean - a.mean).slice(0, 8),
    ...(process.env.SWEEP_ROWS ? { rows } : {}),
  }
  console.log(JSON.stringify({ ...results.sweep }, null, 1))
  await ctx.close()
}

/**
 * clip  the tour as a video, by deterministic stepping (no screencast, no dropped frames): for
 * frame i the world's own autopilot plan gives s(i / FPS); the harness sets it, lets two frames
 * render and screenshots the page (canvas + in-world labels; CLIP_UI=1 keeps the whole UI).
 * Frames are piped to ffmpeg (H.264). CLIP_FROM / CLIP_TO (seconds of the tour) limit the range;
 * the default runs from the person out to the edge, back, and in to the carbon-12 nucleus (the
 * end of the dwell there). Lazily loaded assets are fetched first so no fade starts mid-clip.
 */
async function clip() {
  const fps = Number(process.env.FPS ?? 30)
  const vp = { width: Number(process.env.CLIP_W ?? 1280), height: Number(process.env.CLIP_H ?? 720) }
  const { ctx, page } = await open(vp, process.env.EXTRA ?? '')
  const hide = process.env.CLIP_UI
    ? '.soe-debug{display:none!important}'
    : '.soe-debug,body *:not(canvas):not(:has(canvas)):not(.soe-labels):not(.soe-label){visibility:hidden!important}'
  await page.addStyleTag({ content: hide })
  for (const s of [-6, -13.7, 3.3, 7.3, 21.3, 25, 27.05, 0.35]) {
    await setS(page, s)
    if (s < -5) await page.waitForFunction(() => window.__soeInwardReady === true, undefined, { timeout: 120_000 })
    await page.waitForLoadState('networkidle').catch(() => {})
    await sleep(Number(process.env.WAIT_MS ?? 3000))
  }
  const tour = await page.evaluate(() => window.__scaleProbe.tour())
  // end of the dwell at the deepest key (the last segment returns to the person)
  const deep = tour.segments.reduce((a, g) => (g.to < a.to ? g : a))
  const t0 = Number(process.env.CLIP_FROM ?? 0)
  const t1 = Number(process.env.CLIP_TO ?? deep.t0 + deep.moveT + deep.dwell)
  const n = Math.round((t1 - t0) * fps)
  const out = resolve(OUT, process.env.CLIP_NAME ?? 'clip.mp4')
  const ff = spawn('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF ?? '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
  const log = []
  const started = Date.now()
  for (let i = 0; i <= n; i++) {
    const t = t0 + i / fps
    const s = await page.evaluate((t) => window.__scaleProbe.tourAt(t), t)
    await page.evaluate((s) => window.__scaleProbe.setS(s, 0, 0), s)
    await frames(page, 2)
    const jpg = await page.screenshot({ type: 'jpeg', quality: 93 })
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r))
    log.push(+s.toFixed(5))
    if (i % 300 === 0) console.error(`clip ${i}/${n} t=${t.toFixed(1)} s=${s.toFixed(3)} ${((Date.now() - started) / 1000).toFixed(0)}s`)
  }
  ff.stdin.end()
  await new Promise((r) => ff.on('close', r))
  results.clip = { out, fps, frames: n + 1, from: t0, to: t1, tourDuration: tour.duration, viewport: vp, s: log }
  writeFileSync(resolve(OUT, 'clip-s.json'), JSON.stringify(results.clip))
  console.log(JSON.stringify({ ...results.clip, s: undefined }, null, 1))
  await ctx.close()
}

async function sink() {
  const list = []
  const step = Number(process.env.SINK_STEP ?? 0.1)
  for (let s = -3.0; s >= -5.21; s -= step) list.push(+s.toFixed(3))
  await shotsAt(list, 'sink_')
}

try {
  if (mode === 'all' || mode === 'hold') await hold()
  if (mode === 'all' || mode === 'motion') await motion()
  if (mode === 'all' || mode === 'bigmesh') await bigmesh()
  if (mode === 'all' || mode === 'perf') await perf()
  if (mode === 'perfat') await perfAt()
  if (mode === 'all' || mode === 'pairs') await pairs()
  if (mode === 'all' || mode === 'keys') await keys()
  if (mode === 'all' || mode === 'input') await input()
  if (mode === 'all' || mode === 'shots') await shots()
  if (mode === 'all' || mode === 'sink') await sink()
  if (mode === 'sweep') await sweep()
  if (mode === 'sweepk') await sweepK()
  if (mode === 'clip') await clip()
  if (mode === 'transfer') await transfer()
  // labels: the readout's name and the in-world labels every LABEL_STEP (0.02) decade over SWEEP;
  // prints each change of the readout name (a flash shows as a short run).
  if (mode === 'labels') {
    const [s0, s1] = (process.env.SWEEP ?? '-14,27').split(',').map(Number)
    const step = Number(process.env.LABEL_STEP ?? 0.02)
    const { ctx, page } = await open(DESK)
    const runs = []
    for (let i = 0; i <= Math.round((s1 - s0) / step); i++) {
      const s = +(s0 + i * step).toFixed(3)
      await setS(page, s)
      await sleep(260)
      const r = await page.evaluate(() => ({
        name: document.querySelector('.soe-object b')?.textContent ?? '',
        world: [...document.querySelectorAll('.soe-label')].filter((e) => e.style.visibility !== 'hidden' && Number(e.style.opacity) > 0.05).map((e) => e.textContent).join(' | '),
      }))
      const last = runs[runs.length - 1]
      if (last && last.name === r.name && last.world === r.world) last.to = s
      else runs.push({ from: s, to: s, ...r })
    }
    results.labels = runs
    console.log(JSON.stringify(runs))
    await ctx.close()
  }
  if (mode === 'cold') await cold(process.argv[3].split(',').map(Number))
  // state: the frame's draw list (key, representation, px) at each listed s, for debugging.
  if (mode === 'state') {
    const { ctx, page } = await open(DESK)
    results.state = []
    for (const s of process.argv[3].split(',').map(Number)) {
      await setS(page, s)
      results.state.push(await page.evaluate(() => window.__scaleProbe.state()))
    }
    console.log(JSON.stringify(results.state, null, 1))
    await ctx.close()
  }
  if (mode === 'list') await shotsAt(process.argv[3].split(',').map(Number), process.env.PREFIX ?? 'at_', DESK, process.env.MOBILE === '1', process.env.EXTRA ?? '')
  // The control: absolute metres + logarithmic depth, same scenes.
  if (mode === 'naive') await shotsAt([7, 4, 0.25, -1, -2, -3, -4.4], 'naive_', undefined, false, ',dbg:naive')
} finally {
  results.errors = errors.slice(0, 20)
  writeFileSync(resolve(OUT, `results-${mode}.json`), JSON.stringify(results, null, 1))
  if (errors.length) console.log('console errors:', errors.slice(0, 10))
  await browser.close()
}
