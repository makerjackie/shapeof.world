// Small first frames used only while the 3D models are in flight. Run with
// BROWSER_WS set to a Playwright endpoint and pass the preview origin.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = new URL(process.argv[2])
const browser = await chromium.connect(process.env.BROWSER_WS)
try {
  for (const [width, height, target, name] of [[1440, 900, 504, 'arrival'], [390, 844, 234, 'arrival-tall']]) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 720 })
    try {
      const page = await ctx.newPage()
      await page.route(/\/api\/(event|track)|cloudflareinsights|google-analytics/, route => route.abort())
      await page.addInitScript(() => {
        const context = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, options) {
          return context.call(this, kind, kind.startsWith('webgl') ? { ...options, preserveDrawingBuffer: true } : options)
        }
      })
      const zoom = .6
      await page.goto(new URL(`/zh/phone-elements?qa=1&assets=origin&s=mode:rock,rock:one,intro:1,zoom:${zoom}`, origin).href)
      await page.locator('.pe-stage[data-pit]:not(:has(+ .pe-loading)) canvas').waitFor()
      const frame = await page.locator('.pe-stage canvas').evaluate(async (canvas, { target, zoom }) => {
        await document.fonts.ready
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        // Measure the same free rectangle as the live camera in the dev preview.
        const { StageRoom, pitFrame } = await import('/src/components/experiences/worlds/phone-elements/frame.ts')
        const stage = new StageRoom(canvas)
        const crop = pitFrame(stage.room, zoom)
        stage.dispose()
        const sx = canvas.width / canvas.clientWidth, sy = canvas.height / canvas.clientHeight
        if (crop.x < 0 || crop.y < 0 || crop.x + crop.width > canvas.clientWidth || crop.y + crop.height > canvas.clientHeight)
          throw Error('Widen the capture to include the full opening frame. ' + JSON.stringify(crop))
        const small = document.createElement('canvas')
        small.width = target
        small.height = Math.round(target * crop.height / crop.width)
        const g = small.getContext('2d')
        g.imageSmoothingQuality = 'high'
        g.drawImage(canvas, crop.x * sx, crop.y * sy, crop.width * sx, crop.height * sy, 0, 0, small.width, small.height)
        return small.toDataURL('image/webp', .57).split(',')[1]
      }, { target, zoom })
      const image = Buffer.from(frame, 'base64')
      if (image.length < 3000 || image.length > 40000) throw Error('Check ' + name + ' size ' + image.length)
      await writeFile(new URL('../art/' + name + '.webp', import.meta.url), image)
      console.log(name, image.length)
    } finally { await ctx.close() }
  }
} finally { await browser.close() }
