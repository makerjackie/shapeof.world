// From the repository: node src/components/experiences/worlds/teeth/verify-browser.mjs <base-url> <output-directory> [desktop-zh,portrait-en,...]
// The browser is disposable. This suite stays inside the world and uses real
// controls. It neither follows the final outbound link nor shares anything.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, webkit } from 'playwright'

const [base, destination, selection] = process.argv.slice(2)
if (!base || !destination) throw Error('Supply a local preview URL and an output directory.')
const output = resolve(destination)
await mkdir(output, { recursive: true })
const types = {
  desktop: [1440, 900],
  portrait: [390, 844],
  landscape: [844, 390],
  compact: [667, 375],
  short: [375, 667],
  tablet: [1024, 768],
  mini: [320, 568],
  narrow: [360, 720],
  tall: [768, 1024],
}
const shots = [
  'whole',
  'fissure',
  'slice',
  'pulp',
  'canals',
  'socket',
  'mineral',
  'cavity',
  'filling',
  'endo',
  'cap',
  'implant',
  'arches',
  'contact',
]
const demos = new Set(['canals', 'mineral', 'cavity', 'filling', 'endo', 'cap', 'implant', 'arches', 'contact'])
const entries = [0, 2, 6, 8, 12]
const quick = process.env.REDUCED === '1'
const movie = process.env.RECORD === '1'
const web = process.env.BROWSER === 'webkit'
const suffix = (web ? '-webkit' : '') + (quick ? '-reduce' : '')
const all = ['desktop', 'portrait', 'landscape'].flatMap((k) => [k + '-zh', k + '-en'])
const cases = selection ? selection.split(',') : all
const browser = web
  ? await webkit.launch()
  : await chromium.launch({
      channel: process.platform === 'darwin' ? 'chrome' : undefined,
      args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
    })
let errors = 0

async function inspect(page) {
  return page.evaluate(() => {
    const el = (s) => document.querySelector(s)
    const root = el('.wk'),
      field = el('.teeth-field'),
      canvas = el('canvas.teeth-canvas')
    const rect = (node) => {
      if (!node) return null
      const { x, y, width, height } = node.getBoundingClientRect()
      if (!width || !height) return null
      return [x, y, width, height].map((n) => Math.round(n))
    }
    const bounds = Object.fromEntries(
      [
        '.wk-title',
        '.wk-card',
        '.wk-steps',
        '.wk-next',
        '.wk-tools',
        '.wk-transport',
        '.wk-slider',
        '.teeth-gauge span',
        '.wk-hint',
      ].map((s) => [s, rect(el(s))]),
    )
    const pins = [...root.querySelectorAll('.teeth-anchor:not([hidden])')].map((n) => [
      n.dataset.toothPin,
      rect(n.querySelector('span')),
      rect(n.querySelector('button')),
    ])
    const gl = canvas.getContext('webgl2'),
      debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      scene: field.dataset.scene,
      value: +field.dataset.stat,
      playing: field.dataset.playing === 'true',
      body: root.innerText,
      title: el('.wk-title h1,.wk-title h2,.wk-card h3')?.textContent,
      window: [innerWidth, innerHeight],
      canvas: [canvas.width, canvas.height],
      bounds,
      pins,
      gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'private',
      titleCount: root.querySelectorAll('.wk-title,.wk-card').length,
      error: !!el('.renderer-error,.teeth-error'),
      sound: window.__foley || [],
      frames: window.__paints || 0,
    }
  })
}

async function checkCase(name) {
  const [format, lang] = name.split('-'),
    [width, height] = types[format]
  const mobile = width < 1024
  const label = name + suffix
  const evidence = {
    date: new Date().toISOString(),
    label,
    engine: browser.version(),
    device: 'Playwright viewport',
    steps: [],
    checks: [],
    issues: [],
    network: [],
  }
  const check = (key, ok, detail) => {
    if (ok) {
      evidence.checks.push(key)
      return
    }
    evidence.issues.push({ key, detail })
    console.error('FAIL', label, key, JSON.stringify(detail)?.slice(0, 220))
  }
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(process.env.DPR) || (mobile ? 2 : 1),
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === 'zh' ? 'zh-CN' : 'en-US',
    reducedMotion: quick ? 'reduce' : 'no-preference',
  })
  await context.addInitScript(() => {
    localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
    localStorage.setItem('oneworld.guide.teeth.v1', 'done')
    window.__foley = []
    window.__paints = 0
    window.addEventListener('oneworld:guide-last-step', (e) => {
      window.__last = e.detail
    })
    if (window.AudioBufferSourceNode) {
      const play = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer) window.__foley.push([this.context.state, Math.round(this.buffer.duration * 1000)])
        return play.apply(this, args)
      }
    }
    if (window.WebGL2RenderingContext) {
      const api = WebGL2RenderingContext.prototype
      // Count display frames only. The optional depth-of-field pass also
      // clears an offscreen framebuffer while drawing a single frame.
      const framebuffers = new WeakMap(),
        bind = api.bindFramebuffer,
        clear = api.clear
      api.bindFramebuffer = function (target, framebuffer) {
        if (target === this.FRAMEBUFFER || target === this.DRAW_FRAMEBUFFER) framebuffers.set(this, framebuffer)
        return bind.apply(this, arguments)
      }
      api.clear = function (...args) {
        if (this.canvas.classList?.contains('teeth-canvas') && !framebuffers.get(this)) window.__paints++
        return clear.apply(this, args)
      }
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', (m) => {
    if (m.type() === 'error') check('console', false, m.text().slice(0, 550))
    if (m.type() === 'warning' && /WebGL|shader/i.test(m.text())) evidence.network.push(m.text().slice(0, 550))
  })
  page.on('pageerror', (e) => check('page', false, e.message.slice(0, 440)))
  page.on('response', (r) => {
    if (r.status() >= 400) check('HTTP', false, [r.status(), r.url()])
    if (/\.(mp3|ogg|m4a|wav)(\?|$)/i.test(r.url())) check('No background audio requests', false, r.url())
  })
  const loc = (s) => page.locator(s).first()
  const shoot = async (id) => page.screenshot({ path: join(output, label + '-' + id + '.jpg'), quality: 90, timeout: 10000 })
  const click = async (s) => {
    const l = typeof s === 'string' ? loc(s) : s
    if (mobile) await l.tap()
    else await l.click()
  }
  const slide = async (value) => {
    const slider = loc('.wk-slider')
    const box = await slider.boundingBox()
    if (!box?.width) throw Error('Slider has no width')
    const x = box.x + 8 + (box.width - 16) * value,
      y = box.y + box.height * 0.5
    if (mobile) await page.touchscreen.tap(x, y)
    else {
      await page.mouse.move(box.x + box.width * 0.3, y)
      await page.mouse.down()
      await page.mouse.move(x, y, { steps: 8 })
      await page.mouse.up()
    }
    await page.waitForTimeout(100)
  }
  function layout(s, key) {
    const [w, h] = s.window
    const b = s.bounds
    const intersects = (a, b) =>
      !!a && !!b && a[0] + a[2] > b[0] + 1 && b[0] + b[2] > a[0] + 1 && a[1] + a[3] > b[1] + 1 && b[1] + b[3] > a[1] + 1
    const inside = (a) => !a || (a[0] >= -1 && a[1] >= -1 && a[0] + a[2] <= w + 1 && a[1] + a[3] <= h + 1)
    const controls = ['.wk-title', '.wk-card', '.wk-steps', '.wk-transport', '.wk-tools']
    check(key + ' one title', s.titleCount === 1 && !!s.title, s.title)
    check(key + ' language', lang === 'zh' ? /[\u3400-\u9fff]/.test(s.title) : !/[\u3400-\u9fff]/.test(s.body), s.body)
    check(key + ' draws', !s.error && s.canvas[0] >= w - 2 && s.canvas[1] >= h - 2, s.canvas)
    for (let i = 0; i < controls.length; i++) {
      const k = controls[i],
        r = b[k]
      check(key + ' bounds ' + k, inside(r), r)
      if (!r) continue
      for (const j of controls.slice(i + 1)) {
        check(key + ' separation ' + k + ' ' + j, !intersects(r, b[j]), [r, b[j]])
      }
    }
    if (b['.wk-transport']) check(key + ' scrub width', b['.wk-slider']?.[2] >= 64, b['.wk-slider'])
    for (const [id, p] of s.pins) {
      check(
        key + ' pin ' + id,
        !!p &&
          inside(p) &&
          !intersects(p, b['.teeth-gauge span']) &&
          !controls.some((k) => intersects(p, b[k])) &&
          !s.pins.some(([other, q]) => other !== id && intersects(p, q)),
        p,
      )
    }
  }
  try {
    const href = new URL(lang === 'zh' ? '/zh/teeth' : '/teeth', base)
    const t0 = Date.now()
    await page.goto(href.href, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await loc('canvas.teeth-canvas[data-ready]').waitFor({ timeout: 35000 })
    evidence.loadMs = Date.now() - t0
    await page.waitForTimeout(780)
    const opening = await inspect(page)
    evidence.gpu = opening.gpu
    const start = Date.now()
    await page.waitForTimeout(1100)
    evidence.startFps = Math.round((1000 * ((await inspect(page)).frames - opening.frames)) / (Date.now() - start))
    check('motion preference', quick ? evidence.startFps <= 6 : evidence.startFps > 3, evidence.startFps)
    const sound = loc('[data-bgm-muted]:visible')
    check(
      'starts muted on request',
      opening.sound.length === 0 && (await sound.getAttribute('data-bgm-muted')) === 'true',
      opening.sound,
    )
    if (!web) await click(sound)
    for (const [i, id] of shots.entries()) {
      const state = () => loc('.teeth-field[data-scene="' + id + '"]')
      await state().waitFor({ state: 'attached' })
      // Let an actual flight settle, including the end of the long pull-back.
      if (i > 0) await page.waitForTimeout(quick ? 165 : i >= 12 ? 2270 : [1, 2, 3].includes(i) ? 1880 : 1480)
      const s = await inspect(page)
      layout(s, id)
      const { sound, body, ...entry } = s
      evidence.steps.push(entry)
      if (i === 2) {
        check('distance on section', !!s.bounds['.teeth-gauge span'], s.bounds)
        const labels = s.pins.map((p) => p[0]).sort()
        check('four tissues on section', labels.join(',') === 'cementum,dentin,enamel,pulp', labels)
      }
      if (movie || [0, 2, 6, 9, 11, 12, 13].includes(i)) await shoot(id)
      if (demos.has(id)) {
        if (id === 'endo') {
          await click('.wk-title .wk-action')
          await page.waitForTimeout(280)
        }
        await click('.wk-next')
        if (id === 'endo') check('guided view reopens cut', (await state().getAttribute('data-section')) === 'true', null)
        if (id === 'mineral')
          check('guided mineral recovery', (await loc('.teeth-field').getAttribute('data-protect')) === 'true', null)
        if (!quick) await loc('.teeth-field[data-playing=true]').waitFor({ state: 'attached' })
        if (movie && !quick) {
          await page.waitForTimeout(id === 'cavity' ? 4950 : id === 'endo' ? 4400 : 820)
          await shoot(id + '-anim')
        }
        if (!quick && !movie) {
          await page.waitForTimeout(320)
          await click('.wk-transport button')
          await slide(0.87)
          const moved = await inspect(page)
          check(id + ' scrubs', moved.value > 0.72 && !moved.playing, moved.value)
          await loc('.wk-slider').press('End')
        }
        await loc('.teeth-field[data-playing=false][data-stat="1.000"]').waitFor({ state: 'attached', timeout: 14500 })
        await page.waitForTimeout(110)
        const after = await inspect(page)
        check(id + ' demonstrate', after.scene === id && after.value === 1, after.value)
        layout(after, id + ' done')
        if (id === 'canals' && width >= 375 && height >= 390) {
          const pinned = after.pins.map((p) => p[0]).sort()
          check('marks the three distinct canals', pinned.join(',') === 'd,mb,ml', pinned)
        }
        if (movie || id === 'endo' || id === 'contact') await shoot(id + '-done')
        if (id === 'endo') {
          await click('.wk-title .wk-action')
          await loc('.teeth-field[data-through=true]').waitFor({ state: 'attached' })
          await page.waitForTimeout(quick ? 210 : 1130)
          const filled = await inspect(page)
          layout(filled, 'filled canals')
          if (width >= 375 && height >= 390)
            check(
              'all three fillings',
              filled.pins.filter((p) => ['mb', 'ml', 'd'].includes(p[0])).length === 3,
              filled.pins,
            )
          await shoot('third-canal')
        }
      }
      if (i < shots.length - 1) await click('.wk-next')
    }
    check('last event', await page.evaluate(() => window.__last?.stepCount === 14), null)
    const advanced = await inspect(page)
    evidence.sounds = advanced.sound
    if (!web) {
      check(
        'running sounds',
        advanced.sound.length > 7 && advanced.sound.every(([state]) => state === 'running'),
        advanced.sound.slice(-8),
      )
      await click(sound)
    }
    // Making worlds restart naturally. A later public release may point to another world.
    if ((await loc('.wk-next').getAttribute('data-leave')) !== 'true') {
      await click('.wk-next')
    } else {
      await click('.wk-title .wk-action')
      await loc('.teeth-field[data-scene=fissure]').waitFor({ state: 'attached' })
      await click('.wk-steps-back')
    }
    await loc('.teeth-field[data-scene=whole]').waitFor({ state: 'attached' })
    await page.waitForTimeout(140)
    check('mute after reset', (await inspect(page)).sound.length === advanced.sound.length, null)
    // Visit every chapter using the real scrollable tab strip.
    for (const [i, index] of entries.entries()) {
      const tab = page.locator('.wk-steps-tab > button').nth(i)
      await tab.scrollIntoViewIfNeeded()
      await click(tab)
      await loc('.wk-steps[data-chapter="' + ['look', 'inside', 'decay', 'repair', 'bite'][i] + '"]').waitFor({
        state: 'attached',
      })
      await page.waitForTimeout(245)
      check('tab ' + i, (await inspect(page)).scene === shots[index], (await inspect(page)).scene)
    }
    const tabTo = async (i) => {
      const tab = page.locator('.wk-steps-tab > button').nth(i)
      await tab.scrollIntoViewIfNeeded()
      await click(tab)
      await page.waitForTimeout(quick ? 230 : 2300)
    }
    await tabTo(1)
    await loc('.teeth-field[data-scene=slice]').waitFor({ state: 'attached' })
    const pin = loc('.teeth-anchor:not([hidden]) .wk-pin')
    check('pins on cut', await pin.isVisible(), (await inspect(page)).pins)
    await click(pin)
    await loc('.wk-card').waitFor()
    const card = await inspect(page)
    layout(card, 'card')
    await shoot('card')
    await click('.wk-card-foot button:last-child')
    check('cycles part', (await inspect(page)).title !== card.title, card.title)
    await click('.wk-card-head button')
    await click('.wk-tools button:first-child')
    check('remove pins', !(await pin.isVisible()), null)
    await click('.wk-tools button:first-child')
    await click('.wk-title .wk-action')
    await loc('.teeth-field[data-stat="0.000"]').waitFor({ state: 'attached' })
    check('close section', (await inspect(page)).value === 0, null)
    await click('.wk-title .wk-action')
    await slide(0.51)
    const hand = await inspect(page)
    check('slide half', hand.value > 0.35 && hand.value < 0.67, hand.value)
    await click('.wk-tools button:nth-last-child(2)')
    check('restore step', (await inspect(page)).value === 1, null)
    if (!mobile) {
      const canvas = loc('canvas.teeth-canvas')
      const pulse = async () => {
        const p = (await inspect(page)).pins.find((a) => a[0] === 'pulp')
        return p?.[2]?.slice(0, 2)
      }
      await page.waitForTimeout(quick ? 220 : 1030)
      const before = await pulse()
      await canvas.press('a')
      await canvas.press('=')
      await canvas.press('=')
      await page.waitForTimeout(230)
      const enlarged = await pulse()
      check(
        'keyboard orbit and zoom',
        before && enlarged && Math.hypot(before[0] - enlarged[0], before[1] - enlarged[1]) > 7,
        [before, enlarged],
      )
      await canvas.press('Home')
      await page.waitForTimeout(quick ? 145 : 770)
      const reset = await pulse()
      check('home resets the camera', reset && before && Math.hypot(reset[0] - before[0], reset[1] - before[1]) < 16, [
        reset,
        before,
      ])
      await canvas.press('ArrowRight')
      await loc('.teeth-field[data-scene=pulp]').waitFor({ state: 'attached' })
      await canvas.press('ArrowLeft')
      await loc('.teeth-field[data-scene=slice]').waitFor({ state: 'attached' })
      check('left and right navigate steps', (await inspect(page)).scene === 'slice', null)
    }
    await click('.wk-tools button:last-child')
    await loc('.wk-explain').waitFor()
    const sources = await page.locator('.teeth-citations a').allTextContents()
    check('sources', sources.length >= 8 && sources.every((s) => lang === 'zh' || !/[\u3400-\u9fff]/.test(s)), sources)
    await click('.wk-explain button')
    await tabTo(2)
    await click('.wk-title .wk-action')
    check('protect', (await loc('.teeth-field').getAttribute('data-protect')) === 'true', null)
    await click('.wk-title .wk-action')
    check('acid', (await loc('.teeth-field').getAttribute('data-protect')) === 'false', null)
    await click('.wk-steps-back')
    await page.waitForTimeout(110)
    check('previous', (await inspect(page)).scene === 'socket', null)
    await page.goto(href.href + '?s=shot:cavity,v:0.744,labels:0,part:lesion,cut:1,done:1,yaw:-0.16,zoom:1.18', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })
    await loc('canvas.teeth-canvas[data-ready]').waitFor({ timeout: 30000 })
    await loc('.wk-card').waitFor()
    const restored = await inspect(page)
    check('link restores part', restored.scene === 'cavity' && restored.value === 0.744 && !!restored.title, restored.title)
    await click('.wk-card-head button')
    check('link restores labels', (await page.locator('[data-tooth-pin]').count()) === 0, null)
    await click('.wk-next')
    check('link restores completion', (await inspect(page)).scene === 'filling', null)
  } catch (e) {
    check('run', false, String(e?.stack || e).slice(0, 900))
    await shoot('error').catch(() => {})
  } finally {
    await context.close()
    await writeFile(join(output, label + '.json'), JSON.stringify(evidence, null, 2) + '\n')
    console.log(
      label,
      evidence.checks.length,
      'checks,',
      evidence.steps.length,
      'views,',
      evidence.issues.length,
      'issues,',
      evidence.loadMs + 'ms,',
      evidence.startFps,
      'initial fps',
    )
    errors += evidence.issues.length
  }
}
try {
  for (const name of cases) await checkCase(name)
} finally {
  await browser.close()
}
if (errors) process.exitCode = 1
