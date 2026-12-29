// From the repository: node src/components/experiences/worlds/teeth/verify-browser.mjs <base-url> <output-directory> [desktop-zh,portrait-en,...]
// The browser is disposable. This suite stays inside the world and uses real
// controls. It neither follows the final outbound link nor shares anything.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, webkit } from 'playwright'

const [base, destination, selection] = process.argv.slice(2)
if (!base || !destination) throw Error('Supply a local preview URL and an output directory.')
const local = new URL(base)
if (!['localhost', '127.0.0.1', '[::1]'].includes(local.hostname) || !['http:', 'https:'].includes(local.protocol))
  throw Error('Use a loopback preview only.')
const output = resolve(destination)
await mkdir(output, { recursive: true })
const types = {
  desktop: [1440, 900],
  portrait: [390, 844],
  landscape: [844, 390],
  compact: [667, 375],
  low: [568, 320],
  short: [375, 667],
  tablet: [1024, 768],
  mini: [320, 568],
  narrow: [360, 720],
  tall: [768, 1024],
}
const shots = ['pit', 'slice', 'predict', 'cavity', 'filling', 'endo', 'contact']
const extras = ['whole', 'fissure', 'pulp', 'canals', 'socket', 'mineral', 'cap', 'implant', 'arches']
const demos = new Set(['predict', 'canals', 'mineral', 'cavity', 'filling', 'endo', 'cap', 'implant', 'arches', 'contact'])
const entries = ['pit', 'slice', 'predict', 'filling', 'contact']
const predictOnly = process.env.PREDICT_ONLY === '1'
const quick = process.env.REDUCED === '1'
const movie = process.env.RECORD === '1'
const web = process.env.BROWSER === 'webkit'
const suffix = (web ? '-webkit' : '') + (quick ? '-reduce' : '') + (predictOnly ? '-predict' : '')
const all = ['desktop', 'portrait', 'landscape'].flatMap((k) => [k + '-zh', k + '-en'])
const cases = selection ? selection.split(',') : all
const browser = process.env.BROWSER_WS ? await chromium.connect(process.env.BROWSER_WS) : web
  ? await webkit.launch()
  : await chromium.launch({
      headless: true,
      channel: process.env.BROWSER === 'chrome' ? 'chrome' : undefined,
      args: [
        '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-sync', '--mute-audio',
        ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : []),
      ],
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
      phase: field.dataset.predict,
      guess: field.dataset.guess ? Number(field.dataset.guess) : null,
      rulers: [...root.querySelectorAll('.teeth-width:not([hidden])')].map((n) => [
        n.dataset.width,
        n.textContent,
        rect(n.querySelector('span')),
      ]),
      cardOverflow: el('.wk-card') ? el('.wk-card').scrollHeight - el('.wk-card').clientHeight : 0,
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
    serviceWorkers: 'block',
    viewport: { width, height },
    deviceScaleFactor: Number(process.env.DPR) || (mobile ? 2 : 1),
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === 'zh' ? 'zh-CN' : 'en-US',
    reducedMotion: quick ? 'reduce' : 'no-preference',
  })
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
    const suppress = /^(\/api\/.*(metric|analytics|insight|event|visit|track|vital)|\/cdn-cgi|\/assets\/[\w-]+\/v\d+\/|\/.*\.(mp3|m4a|aac|ogg)$)/i
    if (url.origin === local.origin && !suppress.test(url.pathname)) return route.continue()
    evidence.network.push({ blockedOrigin: url.origin, path: url.pathname })
    return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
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
  page.setDefaultTimeout(20000)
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
  const shoot = async (id) => page.screenshot({ path: join(output, label + '-' + id + '.jpg'), quality: 90, timeout: 30000 })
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
    if (s.phase === 'result') check(key + ' full result visible', s.cardOverflow <= 1, s.cardOverflow)
    for (const [name, text, p] of s.rulers) {
      if (!text) continue
      check(
        key + ' ruler ' + name,
        !!p && inside(p) && !controls.some((k) => intersects(p, b[k])) &&
          !s.rulers.some(([other, , q]) => other !== name && intersects(p, q)),
        [p, s.rulers],
      )
    }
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
  async function exercisePrediction(href) {
    const ready = async (phase) => {
      await loc('.teeth-field[data-predict="' + phase + '"][data-playing=false]').waitFor({ state: 'attached', timeout: 20000 })
      const key = phase === 'guess' ? 'guess' : 'interior'
      for (const width of ['entrance', key]) {
        const label = '.teeth-width[data-width="' + width + '"][data-side]:not([hidden]) span'
        await loc(label).waitFor({ state: 'visible', timeout: 20000 })
      }
      await page.waitForTimeout(quick ? 120 : 480)
    }
    // Real pointer input on the crown. Where Chromium exposes touch emulation
    // we use touch events. A WebKit run exercises mouse drag and tap controls.
    const drag = async (target, dx, dy) => {
      const box = await loc('.teeth-width[data-width="' + target + '"]').boundingBox()
      if (!box) throw Error('Missing ' + target + ' ruler')
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      if (mobile && !web) {
        const session = await context.newCDPSession(page)
        const finger = (type, t) => session.send('Input.dispatchTouchEvent', {
          type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * t, y: y + dy * t }],
        })
        try {
          await finger('touchStart', 0)
          for (let n = 1; n <= 8; n++) await finger('touchMove', n / 8)
          await finger('touchEnd', 1)
        } finally {
          await session.detach()
        }
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + dx, y + dy, { steps: 8 })
        await page.mouse.up()
      }
      await page.waitForTimeout(160)
    }
    evidence.decisions = []
    await click('.wk-next')
    await click('.wk-next')
    await ready('guess')
    const first = await inspect(page)
    layout(first, 'before estimating')
    check('same opening before estimating', first.guess === null && first.value === 0 && first.rulers.length === 2, first)
    await drag('entrance', 68, 0)
    const moved = await inspect(page)
    check('dragging the model changes the estimate only', moved.guess > 1.7 && moved.value === 0 && moved.phase === 'guess', moved)
    check('target depth remains visible after dragging', /1\.5\s*(mm|毫米)/.test(await loc('.wk-title').innerText()), moved.body)
    const slider = loc('.wk-slider')
    for (const [name, mm, end, key, count] of [
      ['narrow', 1.2, 'Home', 'ArrowRight', 7],
      ['wide', 3.5, 'End', 'ArrowLeft', 5],
    ]) {
      await slider.press(end)
      for (let i = 0; i < count; i++) await slider.press(key)
      await page.waitForTimeout(130)
      const before = await inspect(page)
      check(name + ' estimate from keyboard', before.guess === mm && before.value === 0, before)
      check(name + ' both decision rulers remain visible', before.rulers.length === 2, before.rulers)
      if (format === 'desktop' && name === 'wide') {
        const side = await loc('.teeth-width[data-width="entrance"]').getAttribute('data-side')
        check('wide estimate leaves opening label to one side', side === 'left' || side === 'right', side)
      }
      layout(before, name + ' decision')
      await shoot(name + '-decision')
      if (name === 'wide') {
        await drag('entrance', 0, 65)
        const firstCut = await inspect(page)
        check('manual reveal begins without autoplay', firstCut.guess === mm && firstCut.phase === 'cut' && firstCut.value > 0 && !firstCut.playing, firstCut)
        await slider.press('End')
      } else await click('.wk-title .wk-action')
      await ready('result')
      const after = await inspect(page)
      layout(after, name + ' outcome')
      const expected = name === 'narrow' ? /宽|above/ : /窄|below/
      check(name + ' comparison', after.guess === mm && after.value === 1 && expected.test(after.title), after)
      check(name + ' rulers', after.rulers.length === 3, after.rulers)
      check(name + ' muted', after.sound.length === 0, after.sound)
      await shoot(name + '-outcome')
      const reading = (id) => after.rulers.find(([type]) => type === id)?.[1]
      evidence.decisions.push({ mm, title: after.title, entrance: reading('entrance'), interior: reading('interior'), text: after.body })
      if (name === 'narrow') {
        await drag('interior', 0, -60)
        const partly = await inspect(page)
        check('dragging the exposed section changes only the cut', partly.value < 0.95 && partly.value > 0 && partly.guess === mm, partly)
        await slider.press('End')
        await ready('result')
        await click('.wk-card .wk-action')
        await ready('guess')
        const again = await inspect(page)
        check('same starting conditions', again.guess === null && again.value === 0 && again.rulers.length === 2 &&
          again.rulers.every(([type, text], index) => type === first.rulers[index]?.[0] && text === first.rulers[index]?.[1]), again)
        // Observe at least two idle layout refreshes after the return flight.
        if (!quick) {
          const sample = await page.evaluate(async () => {
            const until = performance.now() + 1100
            let frames = 0, missing = 0
            while (performance.now() < until) {
              await new Promise((resolve) => requestAnimationFrame(resolve))
              frames++
              const labels = Array.from(document.querySelectorAll('.teeth-width:not([hidden]) span'))
              if (labels.length !== 2 || labels.some((el) => !el.getClientRects().length)) missing++
            }
            return { frames, missing }
          })
          evidence.idleRulers = sample
          check('both rulers persist while idle after retry', sample.frames > 1 && sample.missing === 0, sample)
        }
      }
    }
    const [a, b] = evidence.decisions
    check('different decisions, same model', a.entrance === b.entrance && a.interior === b.interior && a.title !== b.title, [a, b])
    await click('.wk-next')
    check('shown bypasses replay', (await inspect(page)).scene === 'cavity', null)
    await click('.wk-steps-back')
    await ready('guess')
    await click('.wk-next')
    await ready('result')
    const demo = await inspect(page)
    check('plain Next demonstrates without making a guess', demo.guess === null && /里面却更宽|Wider under/.test(demo.title), demo)
    await click('.wk-card .wk-action')
    await ready('guess')
    await click('.wk-title .wk-action')
    await click('.wk-next')
    await click('.wk-steps-back')
    await ready('guess')
    const returned = await inspect(page)
    check('interrupted reveal leaves no stale cut', !returned.playing && returned.guess === null && returned.value === 0, returned)
    const link = href.href + '&s=shot:predict,guess:3.5,v:1,done:1'
    await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await ready('result')
    const restored = await inspect(page)
    check('shared cut reproduces comparison', restored.guess === b.mm && restored.title === b.title, restored)
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 })
    await ready('result')
    check('refresh keeps the comparison', (await inspect(page)).title === b.title, null)
    if (!mobile && !web) {
      // Use genuine Tab traversal from the shared result. No click, focus()
      // or locator.press() may put the keyboard on a hard-to-reach control.
      const key = (name) => page.keyboard.press(name)
      const reachByTab = async (selector) => {
        const target = loc(selector)
        for (let i = 0; i < 40; i++) {
          if (await target.evaluate((node) => node === document.activeElement)) return i
          await key('Tab')
        }
        throw Error('Tab could not reach ' + selector)
      }
      const toRetry = await reachByTab('.wk-card .wk-action')
      await key('Enter')
      await ready('guess')
      const toEstimate = await reachByTab('.wk-slider')
      await key('End')
      for (let i = 0; i < 15; i++) await key('ArrowLeft')
      const estimate = await inspect(page)
      check('keyboard retry and adjustment stay on surface', estimate.phase === 'guess' && estimate.guess === 2.5 &&
        estimate.value === 0 && await slider.getAttribute('aria-valuetext') === '2.5 mm', estimate)
      await key('Shift+Tab')
      check('Shift+Tab reaches the cut button', await loc('.wk-title .wk-action').evaluate((node) => node === document.activeElement), null)
      await key('Enter')
      await ready('result')
      const equal = await inspect(page)
      check('keyboard exact match', equal.guess === 2.5 && equal.value === 1 && /与预测一样宽|Matches your estimate/.test(equal.title), equal)
      evidence.keyboard = { toRetry, toEstimate, mm: equal.guess, title: equal.title }
      await shoot('keyboard-match')
      await key('ArrowRight')
      check('keyboard Next bypasses replay', (await inspect(page)).scene === 'cavity', null)
    }
  }
  try {
    const href = new URL(lang === 'zh' ? '/zh/teeth' : '/teeth', base)
    href.searchParams.set('qa', '1')
    href.searchParams.set('assets', 'origin')
    const t0 = Date.now()
    await page.goto(href.href, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await loc('canvas.teeth-canvas[data-ready]').waitFor({ timeout: 75000 })
    evidence.loadMs = Date.now() - t0
    await page.waitForTimeout(780)
    const opening = await inspect(page)
    evidence.gpu = opening.gpu
    const start = Date.now()
    await page.waitForTimeout(1100)
    evidence.startFps = Math.round((1000 * ((await inspect(page)).frames - opening.frames)) / (Date.now() - start))
    check('opening rests once ready', evidence.startFps <= 3, evidence.startFps)
    const sound = loc('[data-bgm-muted]:visible')
    check(
      'starts muted on request',
      opening.sound.length === 0 && (await sound.getAttribute('data-bgm-muted')) === 'true',
      opening.sound,
    )
    if (predictOnly) {
      await exercisePrediction(href)
      return
    }
    if (!web) await click(sound)
    const tab = (i) => page.locator('.wk-steps-tab > button').nth(i)
    const more = async id => {
      await click(tab(0))
      await loc('.teeth-field[data-scene=pit]').waitFor({ state: 'attached' })
      await click('.wk-title .wk-action')
      const choices = page.locator('.wk-step-choices button')
      check('all extra options', await choices.count() === extras.length, await choices.count())
      await click(choices.nth(extras.indexOf(id)))
    }
    for (const [i, id] of [...shots, ...extras].entries()) {
      if (extras.includes(id)) await more(id)
      const state = () => loc('.teeth-field[data-scene="' + id + '"]')
      await state().waitFor({ state: 'attached' })
      // Let an actual flight settle, including the end of the long pull-back.
      if (i > 0) await page.waitForTimeout(quick ? 165 : ['arches', 'contact'].includes(id) ? 2270 : ['fissure', 'slice', 'pulp'].includes(id) ? 1880 : 1480)
      const s = await inspect(page)
      layout(s, id)
      const { sound, body, ...entry } = s
      evidence.steps.push(entry)
      if (id === 'slice') {
        check('distance on section', !!s.bounds['.teeth-gauge span'], s.bounds)
        const labels = s.pins.map((p) => p[0]).sort()
        check('four tissues on section', labels.join(',') === 'cementum,dentin,enamel,pulp', labels)
      }
      if (movie || ['pit', 'whole', 'predict', 'slice', 'mineral', 'endo', 'implant', 'arches', 'contact'].includes(id)) await shoot(id)
      if (demos.has(id)) {
        if (extras.includes(id) || id === 'predict') await click('.wk-next')
        if (id === 'endo') check('guided view reopens cut', (await state().getAttribute('data-section')) === 'true', null)
        if (id === 'mineral')
          check('guided mineral recovery', (await loc('.teeth-field').getAttribute('data-protect')) === 'true', null)
        if (!quick && s.value < 1) await loc('.teeth-field[data-playing=true]').waitFor({ state: 'attached' })
        if (movie && !quick) {
          await page.waitForTimeout(id === 'cavity' ? 4950 : id === 'endo' ? 4400 : 820)
          await shoot(id + '-anim')
        }
        if (!quick && !movie && id !== 'predict') {
          await page.waitForTimeout(220)
          if ((await inspect(page)).playing) await click('.wk-transport button')
          await slide(0.87)
          const moved = await inspect(page)
          check(id + ' scrubs', moved.value > 0.72 && !moved.playing, moved.value)
          await loc('.wk-slider').press('End')
        }
        await loc('.teeth-field[data-playing=false][data-stat="1.000"]').waitFor({ state: 'attached', timeout: 14500 })
        await page.waitForTimeout(110)
        const after = await inspect(page)
        check(id + ' demonstrate', after.scene === id && after.value === 1, after.value)
        if (id === 'predict') check('demonstration has no visitor estimate', after.guess === null && after.phase === 'result', after)
        layout(after, id + ' done')
        if (id === 'canals' && width >= 375 && height >= 390) {
          const pinned = after.pins.map((p) => p[0]).sort()
          check('marks the three distinct canals', pinned.join(',') === 'd,mb,ml', pinned)
        }
        if (movie || id === 'predict' || id === 'endo' || id === 'contact') await shoot(id + '-done')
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
      if (i === shots.length - 1) check('last event', await page.evaluate(() => window.__last?.stepCount) === shots.length, null)
      if (i < shots.length - 1) await click('.wk-next')
    }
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
    await click(tab(0))
    await loc('.teeth-field[data-scene=pit]').waitFor({ state: 'attached' })
    await page.waitForTimeout(140)
    check('mute after reset', (await inspect(page)).sound.length === advanced.sound.length, null)
    // Visit every chapter using the real scrollable tab strip.
    for (const [i, entry] of entries.entries()) {
      const tab = page.locator('.wk-steps-tab > button').nth(i)
      await tab.scrollIntoViewIfNeeded()
      await click(tab)
      await loc('.wk-steps[data-chapter="' + ['look', 'inside', 'decay', 'repair', 'bite'][i] + '"]').waitFor({
        state: 'attached',
      })
      await page.waitForTimeout(245)
      check('tab ' + i, (await inspect(page)).scene === entry, (await inspect(page)).scene)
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
      await loc('.teeth-field[data-scene=predict]').waitFor({ state: 'attached' })
      await canvas.press('ArrowLeft')
      await loc('.teeth-field[data-scene=slice]').waitFor({ state: 'attached' })
      check('left and right navigate steps', (await inspect(page)).scene === 'slice', null)
    }
    await click('.wk-tools button:last-child')
    await loc('.wk-explain').waitFor()
    const sources = await page.locator('.teeth-citations a').allTextContents()
    check('sources', sources.length >= 8 && sources.every((s) => lang === 'zh' || !/[\u3400-\u9fff]/.test(s)), sources)
    await click('.wk-explain button')
    await more('mineral')
    await click('.wk-title .wk-action')
    check('protect', (await loc('.teeth-field').getAttribute('data-protect')) === 'true', null)
    await click('.wk-title .wk-action')
    check('acid', (await loc('.teeth-field').getAttribute('data-protect')) === 'false', null)
    await click('.wk-steps-back')
    await page.waitForTimeout(110)
    check('previous', (await inspect(page)).scene === 'predict', null)
    await page.goto(href.href + '&s=shot:cavity,v:0.744,labels:0,part:lesion,cut:1,done:1,yaw:-0.16,zoom:1.18', {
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
    await page.goto(href.href, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await loc('canvas.teeth-canvas[data-ready]').waitFor({ timeout: 35000 })
    await exercisePrediction(href)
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
