// Run with the site's existing preview and a Playwright browser service.
// node scripts/bee-swarm/bake.mjs [port] [browser websocket]
// pnpm assets:shrink src/components/experiences/worlds/bee-swarm/art/workers.webp
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(import.meta.dirname, '../..')
const sharp = createRequire(resolve(root, 'node_modules/.pnpm/sharp@0.34.5/node_modules/sharp/package.json'))('sharp')
const art = resolve(root, 'src/components/experiences/worlds/bee-swarm/art')
const out = resolve(root, 'out/studio')
await mkdir(out, { recursive: true })
const browser = await chromium.connect(process.argv[3] ?? 'ws://127.0.0.1:9377/sow')
try {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    const local = 'http://127.0.0.1:' + (process.argv[2] ?? '4841')
    // A blank document on the Vite origin prevents the site itself from mounting.
    await page.route('**/bee-swarm-studio.html', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await page.goto(local + '/bee-swarm-studio.html')
    const result = await page.evaluate(async () => (await import('/scripts/bee-swarm/studio.ts')).photograph())
    if (errors.length) throw Error(errors.join('\n'))
    const decode = source => Buffer.from(source.split(',')[1], 'base64')
    await writeFile(resolve(out, 'worker.png'), decode(result.detail))
    if (!process.argv.includes('--flight')) await sharp(decode(result.atlas)).resize(384,384).webp({ quality: 86, alphaQuality: 94, effort: 6, smartSubsample: true }).toFile(resolve(art,'workers.webp'))
    const info = await sharp(decode(result.airborne)).resize(752,752).webp({ quality: 88, alphaQuality: 96, effort: 6, smartSubsample: true }).toFile(resolve(art,'airborne.webp'))
    console.log(result.faces, 'triangles per scout /', info.size, 'bytes for 16 flying views')
  } finally { await context.close() }
} finally { await browser.close() }
