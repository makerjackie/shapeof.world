#!/usr/bin/env node
/**
 * C0 spike measurements in a real browser (system Chrome, GPU on).
 *
 *   BASE_URL=http://127.0.0.1:3104 OUT=~/sow/tmp/soe/run node src/components/experiences/worlds/scale-of-everything/tools/spike-measure.mjs [all|hold|perf|shots|sink|list s1,s2,…]
 *
 * hold   at every integer decade −5…21: hold 60 frames, read back the eight probe markers
 *        (readPixels around the predicted position, coverage-weighted centroid) and report the
 *        max deviation from the double-precision prediction and the per-probe std-dev over time.
 * perf   autopilot 0 → 21 → 0 → −5 → 0 at 0.8 decades/s: rAF frame times (p50/p95/p99, > 50 ms)
 *        and renderer.info calls / triangles.
 * shots  one 1440×900 screenshot per decade, plus three 390×844 @2x phone shots.
 * sink   contact sheet frames every 0.1 decade from −3.0 to −5.2 (the focus sink).
 * list   screenshots at the given s values.
 * naive  the same views through the dbg:naive control (absolute metres, logarithmic depth).
 * Writes results.json and PNGs into OUT.
 */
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

async function open(viewport, extra = '', mobile = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile })
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
      localStorage.setItem('oneworld.guide.scale-of-everything.v1', 'done')
    } catch {}
  })
  const page = await ctx.newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('https://music-cdn.shapeof.world/**', (r) => r.abort())
  await page.goto(`${BASE}/scale-of-everything?ghost=0&s=probe:1,z:0.25${extra}`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => window.__scaleProbe?.ready && window.__scaleProbe.frames > 5, undefined, { timeout: 180_000 })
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

async function hold() {
  const { ctx, page } = await open({ width: 1440, height: 900 })
  const rows = []
  for (let s = -5; s <= 21; s++) {
    await setS(page, s)
    await page.evaluate(() => window.__scaleProbe.measure(true))
    await frames(page, 62)
    const samples = await page.evaluate(() => window.__scaleProbe.takeSamples())
    await page.evaluate(() => window.__scaleProbe.measure(false))
    const per = new Map()
    let maxErr = 0
    let missing = 0
    for (const smp of samples.slice(2)) {
      for (const p of smp.probes) {
        const k = `${p.key}@${p.pred[0].toFixed(2)},${p.pred[1].toFixed(2)}`
        if (!per.has(k)) per.set(k, [])
        if (p.meas) {
          per.get(k).push(p.meas)
          maxErr = Math.max(maxErr, p.err)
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
    const st = await page.evaluate(() => window.__scaleProbe.state())
    const row = { s, frames: samples.length, probes: per.size, maxErrPx: +maxErr.toFixed(3), maxStdPx: +maxStd.toFixed(4), missing, keys: [...new Set([...per.keys()].map((k) => k.split('@')[0]))].join(' '), slices: st.slices?.length }
    rows.push(row)
    console.log(JSON.stringify(row))
  }
  results.hold = rows
  await ctx.close()
}

async function perf() {
  const { ctx, page } = await open({ width: 1440, height: 900 })
  await setS(page, 0)
  await frames(page, 30)
  await page.evaluate(() => {
    window.__scaleProbe.record(true)
    window.__scaleProbe.autopilot(
      [
        { s: 21, dwell: 0 },
        { s: 0, dwell: 0 },
        { s: -5, dwell: 0 },
        { s: 0, dwell: 0 },
      ],
      0.8,
    )
  })
  await page.waitForFunction(() => !window.__scaleProbe.playing(), undefined, { timeout: 300_000, polling: 500 })
  const fr = await page.evaluate(() => window.__scaleProbe.takeFrames())
  const dts = []
  for (let i = 1; i < fr.length; i++) dts.push(fr[i].t - fr[i - 1].t)
  const st = await page.evaluate(() => window.__scaleProbe.state())
  results.perf = {
    viewport: '1440x900',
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
    worst: fr
      .map((f, i) => ({ s: +f.s.toFixed(2), dt: i ? +(f.t - fr[i - 1].t).toFixed(1) : 0, calls: f.calls, tris: f.triangles }))
      .sort((a, b) => b.dt - a.dt)
      .slice(0, 8),
  }
  console.log(JSON.stringify(results.perf, null, 1))
  await ctx.close()
}

async function shotsAt(list, prefix, viewport = { width: 1440, height: 900 }, mobile = false, extra = '') {
  const { ctx, page } = await open(viewport, extra, mobile)
  for (const s of list) {
    await setS(page, s)
    await frames(page, 20)
    const name = `${prefix}${s < 0 ? 'm' : ''}${Math.abs(s).toFixed(2)}.png`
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

async function sink() {
  const list = []
  for (let s = -3.0; s >= -5.21; s -= 0.1) list.push(+s.toFixed(2))
  await shotsAt(list, 'sink_')
}

try {
  if (mode === 'all' || mode === 'hold') await hold()
  if (mode === 'all' || mode === 'perf') await perf()
  if (mode === 'all' || mode === 'shots') await shots()
  if (mode === 'all' || mode === 'sink') await sink()
  if (mode === 'list') await shotsAt(process.argv[3].split(',').map(Number), 'at_')
  // The control: absolute metres + logarithmic depth, same scenes.
  if (mode === 'naive') await shotsAt([7, 4, 0.25, -1, -2, -3, -4.4], 'naive_', undefined, false, ',dbg:naive')
} finally {
  results.errors = errors.slice(0, 20)
  writeFileSync(resolve(OUT, `results-${mode}.json`), JSON.stringify(results, null, 1))
  if (errors.length) console.log('console errors:', errors.slice(0, 10))
  await browser.close()
}
