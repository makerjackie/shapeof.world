/**
 * Every picture a world needs, in one go:
 *
 *   pnpm dev                                   (in another terminal)
 *   pnpm posters <world-id> [more ids]
 *
 * Opens the world, hides the controls the way the full-screen button does, and
 * photographs it twice: once wide, once on a phone. The other sizes (desktop,
 * card, planet, share image) are cut from the wide one.
 *
 *   --base http://localhost:3110   another dev server (default http://localhost:3000)
 *   --query 's=...'                start from a shared view instead of the opening one
 *   --wait 6000                    let the scene run longer before the photo (ms)
 *   --cut-only                     keep both photos, only remake the other sizes
 */
import { existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { worldPath } from '../src/lib/world-urls.ts'

const { values, positionals: ids } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: 'string', default: process.env.BASE_URL ?? 'http://localhost:3000' },
    query: { type: 'string', default: '' },
    wait: { type: 'string', default: '4000' },
    'cut-only': { type: 'boolean', default: false },
  },
})
if (ids.length === 0) throw new Error('Usage: pnpm posters <world-id> [--base http://localhost:3000]')

const root = resolve(import.meta.dirname, '..')
const folder = join(root, 'public/assets/posters')
const largest = 320_000
const shots = [
  { file: id => join(folder, `${id}.webp`), size: '2560x1600', viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.6 },
  { file: id => join(folder, 'mobile', `${id}.webp`), size: '1170x2532', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
]

function run(command, args, env = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} ${args[0]} failed`)
}

/** Draws with the real graphics chip where there is one; a headless CI box falls back to software. */
async function openBrowser() {
  const args = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader']
  return chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
}

if (!values['cut-only']) {
  mkdirSync(join(folder, 'mobile'), { recursive: true })
  const browser = await openBrowser()
  for (const id of ids) {
    for (const { file, size, ...device } of shots) {
      const page = await browser.newPage(device)
      await page.addInitScript(world => {
        localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
        localStorage.setItem(`oneworld.guide.${world}.v1`, 'done')
      }, id)
      const problems = []
      page.on('pageerror', error => problems.push(error.message))
      await page.goto(`${values.base}${worldPath(id)}?${values.query || 'ghost=0'}`, { waitUntil: 'load', timeout: 90_000 })
      await page.waitForFunction(() => {
        const stage = document.querySelector('.experience-stage')
        if (!stage || stage.querySelector('.canvas-loading, .renderer-error')) return false
        const scoped = stage.querySelector('.scoped-world-stage')?.shadowRoot
        return Boolean((scoped ?? stage).querySelector('canvas, svg, video'))
      }, undefined, { timeout: 60_000 })
      await page.evaluate(() => {
        document.querySelector('.experience-page')?.setAttribute('data-overlays-hidden', 'true')
        const style = document.createElement('style')
        style.textContent = '.experience-header,.guide-tour,.ghost-hint,.follow-stay,[data-experience-overlay=true]{display:none!important}'
        document.head.append(style)
      })
      await page.waitForTimeout(Number(values.wait))
      const png = file(id).replace(/\.webp$/, '.png')
      await page.screenshot({ path: png })
      await page.close()
      if (problems.length) throw new Error(`${id}: ${problems[0]}`)
      for (const quality of ['88', '80', '70', '58']) {
        run('magick', [png, '-resize', `${size}!`, '-strip', '-define', 'webp:method=6', '-quality', quality, file(id)])
        if (statSync(file(id)).size <= largest) break
      }
      unlinkSync(png)
      console.log(`${id} ${size} ${Math.round(statSync(file(id)).size / 1024)} KB`)
    }
  }
  await browser.close()
}

for (const id of ids) if (!existsSync(join(folder, `${id}.webp`))) throw new Error(`${id}: no wide photo yet, run without --cut-only`)
const selected = { ONEWORLD_POSTER_IDS: ids.join(',') }
for (const script of ['generate-desktop-posters.mjs', 'generate-thumb-posters.mjs', 'generate-social-cards.mjs']) run(process.execPath, [`scripts/${script}`], selected)
