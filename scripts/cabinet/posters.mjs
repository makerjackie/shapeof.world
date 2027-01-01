// Regenerate only when the case or the camera changes. This uses the
// running development preview and a connected Chromium, no authoring assets.
// node scripts/cabinet/posters.mjs 4857 ws://127.0.0.1:9377/sow
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
const [port, endpoint] = process.argv.slice(2)
if (!port || !endpoint) throw Error('Supply a preview port and a Playwright browser endpoint')
const browser = await chromium.connect(endpoint)
try {
  // The camera fits by height on a wide screen and by width on a narrow
  // one. Cropping instead of stretching preserves the position of each stile.
  for (const [id, width, height, scale] of [
    ['case', 2472, 824, 0.231],
    ['square', 1160, 1260, 0.238],
    ['upright', 580, 1480, 0.28],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      timezoneId: 'Asia/Shanghai',
    })
    try {
      await context.route(
        (u) => /\/api\/(event|track)|cloudflareinsights|google-analytics|googletagmanager/.test(u.href),
        (r) => r.abort(),
      )
      const page = await context.newPage()
      await page.clock.setFixedTime(new Date('2027-01-01T08:30:00+08:00'))
      await page.goto('http://127.0.0.1:' + port + '/zh/cabinet?fill=0&qa=1', { waitUntil: 'domcontentloaded' })
      await page.locator('canvas[data-ready=true]').waitFor({ timeout: 45000 })
      await page.addStyleTag({
        content: '.cabinet-walk, .cabinet-first, .cabinet-switch, .experience-header {display: none !important;}',
      })
      const frame = await page.locator('canvas').screenshot()
      const data = await page.evaluate(
        async ([png, scale]) => {
          const image = new Image()
          image.src = 'data:image/png;base64,' + png
          await image.decode()
          const c = document.createElement('canvas'),
            g = c.getContext('2d')
          c.width = Math.round(image.width * scale)
          c.height = Math.round(image.height * scale)
          g.imageSmoothingQuality = 'high'
          g.filter = 'blur(.86px)'
          g.drawImage(image, 0, 0, c.width, c.height)
          return c.toDataURL('image/webp', 0.51).split(',')[1]
        },
        [frame.toString('base64'), scale],
      )
      const bytes = Buffer.from(data, 'base64')
      await writeFile(new URL('../../src/components/cabinet/art/' + id + '.webp', import.meta.url), bytes)
      console.log(id, bytes.length)
    } finally {
      await context.close()
    }
  }
} finally {
  await browser.close()
}
