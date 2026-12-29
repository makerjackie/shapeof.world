// Rebuild the watch's in-world loading frames from the live 3D model.
// Set BROWSER_WS to a Playwright endpoint and pass the local preview origin.
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const address = new URL('/zh/watch-movement?qa=1&assets=origin', process.argv[2])
const output = new URL('../../src/components/experiences/worlds/watch-movement/art/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.connect(process.env.BROWSER_WS)
try {
  for (const [width, height, target, name] of [
    [1440, 900, 960, 'arrival'], [390, 844, 400, 'arrival-tall'], [844, 390, 740, 'arrival-wide'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: width < 1000 ? 2 : 1, hasTouch: width < 1000,
      reducedMotion: 'reduce', timezoneId: 'UTC',
    })
    try {
      const page = await ctx.newPage()
      await page.route(/\/api\/(event|track)|cloudflareinsights|google-analytics/, route => route.abort())
      await page.clock.setFixedTime(new Date('2026-01-01T10:10:39Z'))
      await page.addInitScript(() => {
        const context = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, options) {
          return context.call(this, kind, kind.startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options)
        }
      })
      const loaded = page.waitForResponse(response => response.url().includes('/watch-movement/v1/movement.bin') && response.ok())
      await page.goto(address.href)
      await (await loaded).finished()
      await page.waitForFunction(() => {
        // The dial, skin and sleeve must have appeared before we copy a frame.
        const canvas = document.querySelector('.wk canvas')
        if (!canvas?.width) return false
        const probe = document.createElement('canvas')
        probe.width = 32; probe.height = 32
        const g = probe.getContext('2d')
        g.drawImage(canvas, 0, 0, 32, 32)
        const pixels = g.getImageData(0, 0, 32, 32).data
        let warm = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > pixels[i + 2] + 42) warm++
        return warm > 38
      })
      const payload = await page.locator('.wk canvas').evaluate(async (canvas, w) => {
        await document.fonts.ready
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
        const sample = document.createElement('canvas')
        sample.width = w; sample.height = Math.round(w * canvas.height / canvas.width)
        const g = sample.getContext('2d')
        g.imageSmoothingQuality = 'high'
        g.drawImage(canvas, 0, 0, sample.width, sample.height)
        return sample.toDataURL('image/webp', .72).split(',')[1]
      }, target)
      const image = Buffer.from(payload, 'base64')
      if (image.length < 3000 || image.length > 50000) throw Error('Unexpected frame size for ' + name)
      await writeFile(new URL(name + '.webp', output), image)
      console.log(name, image.length)
    } finally { await ctx.close() }
  }
} finally { await browser.close() }
