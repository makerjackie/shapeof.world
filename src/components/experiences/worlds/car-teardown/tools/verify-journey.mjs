// Run against a local build or dev server. Uses a fresh context per viewport.
// CAR_BASE_URL=http://127.0.0.1:3221 node .../tools/verify-journey.mjs 1440x900-zh 390x844-en
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const origin = new URL(process.env.CAR_BASE_URL || 'http://127.0.0.1:3221').origin
const output = process.env.CAR_EVIDENCE_DIR || '.local/car-evidence'
const chromiumPath = process.env.CAR_CHROMIUM
const browser = await chromium.launch(chromiumPath ? { executablePath: chromiumPath } : { channel: 'chrome' })
const devices = process.argv.slice(2)
if (!devices.length) devices.push('1440x900-zh', '390x844-en', '844x390-zh', '1366x820-en')
const steps = [
	'whole',
	'bay',
	'bay-show',
	'spark',
	'piston',
	'bank',
	'gear',
	'gear-show',
	'shaft',
	'diff',
	'diff-show',
	'tyre',
	'turn',
	'brake',
	'brake-show',
	'spring',
	'layers',
	'workshop',
	'restore',
]

/** Verify what was drawn. Counters and meshes alone cannot detect a missing
 * GPU draw after transitioning from the full steering assembly. */
async function inspectBrakeFrame(encoded) {
	const bytes = Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0))
	const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
	const canvas = document.createElement('canvas')
	const width = (canvas.width = image.width)
	const height = (canvas.height = image.height)
	const ctx = canvas.getContext('2d', { willReadFrequently: true })
	ctx.drawImage(image, 0, 0)
	image.close()
	const channels = 4
	const { data } = ctx.getImageData(0, 0, width, height)
	// An empty rotor may still have its grooves and guide pins. Inspect the
	// rendered image for BOTH the red casting and the broad, cool iron face.
	const tall = width < height
	const x0 = Math.floor(width * (tall ? 0.1 : 0.425))
	const y0 = Math.floor(height * (tall ? 0.22 : 0.12))
	const x1 = Math.ceil(width * (tall ? 0.91 : 0.89))
	const y1 = Math.ceil(height * (tall ? 0.74 : 0.7))
	let iron = 0,
		paint = 0
	for (let y = y0; y < y1; y++) {
		for (let x = x0; x < x1; x++) {
			const i = channels * (y * width + x)
			const r = data[i],
				g = data[i + 1],
				b = data[i + 2]
			if (b > 105 && g > 89 && b > r && b - g < 65) iron++
			if (r > 82 && r > g * 1.62 && r > b * 1.32 && b < 105 && g < 92) paint++
		}
	}
	const area = width * height
	return { paint: paint / area, iron: iron / area }
}

function layoutIssues() {
	const issues = []
	const controls = [
		'.ct-deck :is(button,select,input)',
		'.ct-systems button',
		'.ct-pickers select',
		'.wk-next',
		'.wk-steps-back',
		'.wk-steps-tab > button',
		'.wk-card-head button',
		'.wk-card-foot button',
		'.ct-segments button',
	]
	for (const el of document.querySelectorAll(controls.join(','))) {
		const r = el.getBoundingClientRect()
		if (el.disabled || !r.width || !r.height) continue
		// The shared stepper intentionally pages the chapter strip. Check
		// visible buttons now and exercise every chapter after the tour.
		const strip = el.closest('.wk-steps-tabs[data-paged]')?.getBoundingClientRect()
		if (strip && el.getAttribute('aria-current') !== 'step' && (r.left + r.width / 2 <= strip.left || r.left + r.width / 2 >= strip.right))
			continue
		const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
		if (!el.contains(top) || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
			issues.push({ control: el.ariaLabel || el.innerText, rect: r.toJSON(), coveredBy: top?.className })
		}
	}
	const title = document.querySelector('.wk-title')
	if (title) {
		const range = document.createRange()
		range.selectNodeContents(title)
		for (const r of range.getClientRects()) {
			if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
				issues.push({ title: title.innerText, rect: r.toJSON() })
				break
			}
		}
	}
	return issues
}

async function visit(device) {
	const [, w, h, language, reduce] = /^(\d+)x(\d+)-(en|zh)(-reduce)?$/.exec(device) || []
	assert(language, 'Expected a viewport such as 390x844-zh or 844x390-en-reduce')
	const width = Number(w),
		height = Number(h)
	const touch = Math.min(width, height) < 740
	const dir = join(output, device)
	mkdirSync(dir, { recursive: true })
	const page = await browser.newPage({
		viewport: { width, height },
		isMobile: touch,
		hasTouch: touch,
		deviceScaleFactor: touch ? 1.5 : 1,
		locale: language === 'zh' ? 'zh-CN' : 'en-US',
		reducedMotion: reduce ? 'reduce' : 'no-preference',
	})
	page.setDefaultTimeout(12000)
	const report = { steps: [], issues: [], errors: [], brake: [], tabs: [] }
	page.on('pageerror', (error) => report.errors.push(String(error)))
	page.on('response', (response) => {
		if (response.status() >= 400 && response.url().startsWith(origin + '/')) {
			report.errors.push(response.status() + ' ' + response.url())
		}
	})
	await page.route('**/*', (route) => {
		const target = route.request().url()
		if (target.startsWith(origin + '/') || /^(blob|data):/.test(target)) return route.continue()
		return route.abort()
	})
	const tap = (el) => (touch ? el.tap() : el.click())
	const shot = async (name) => {
		const issues = await page.evaluate(layoutIssues)
		if (issues.length) report.issues.push({ name, issues })
		const jpeg = await page.screenshot({ path: join(dir, name + '.jpg'), quality: 86, scale: 'css' })
		if (name === 'brake' || name === 'brake-show') {
			const colors = await page.evaluate(inspectBrakeFrame, jpeg.toString('base64'))
			report.brake.push({ name, ...colors })
			if (colors.iron < 0.009 || colors.paint < 0.001) report.errors.push(name + ' missing rotor or caliper')
		}
	}
	const stage = page.locator('.ct-world')
	const next = stage.locator('.wk-steps .wk-next')
	try {
		await page.goto(origin + (language === 'zh' ? '/zh/' : '/') + 'car-teardown', {
			waitUntil: 'domcontentloaded',
			timeout: 60000,
		})
		await page.waitForSelector('.ct-world[data-frame=true]', { timeout: 45000 })
		assert((await page.locator('html').getAttribute('lang')).startsWith(language))
		for (const expected of steps) {
			const { step, shown } = await stage.evaluate((el) => ({ ...el.dataset }))
			const actual = step + (shown === 'true' ? '-show' : '')
			assert.equal(actual, expected)
			assert.equal(await stage.locator('.wk-steps').getAttribute('data-step'), step)
			report.steps.push(actual)
			// Settle the actual flight for visual review. Reduced motion snaps to the final pose.
			const teardown = ['layers', 'workshop', 'restore'].includes(step)
			await page.waitForTimeout(reduce ? (teardown ? 720 : 420) : teardown ? 3100 : 2050)
			await shot(actual)
			if (step === 'workshop') {
				await stage.locator('.ct-pickers select').last().selectOption({ index: 2 })
				await stage.locator('.wk-card').waitFor()
				await page.waitForTimeout(reduce ? 300 : 1000)
				await shot('card')
				const part = await stage.getAttribute('data-selected-part')
				await tap(stage.locator('.wk-card-foot button').last())
				assert.notEqual(await stage.getAttribute('data-selected-part'), part)
				await tap(stage.locator('.wk-card-foot button').first())
				assert.equal(await stage.getAttribute('data-selected-part'), part)
				await tap(stage.locator('.wk-card-head button'))
				await stage.locator('.wk-card').waitFor({ state: 'hidden' })
			}
			if (step === 'restore') break
			await tap(next)
			await page.waitForFunction(
				({ step, shown }) => {
					const el = document.querySelector('.ct-world')
					return el && (el.dataset.step !== step || el.dataset.shown !== shown)
				},
				{ step, shown },
			)
		}
		const tabs = stage.locator('.wk-steps-tab > button')
		const strip = stage.locator('.wk-steps-tabs')
		const chapters = ['car', 'fire', 'drive', 'road', 'strip']
		assert.equal(await tabs.count(), chapters.length)
		if (touch && (await strip.evaluate((el) => el.hasAttribute('data-paged') && el.scrollLeft > 3))) {
			// Real horizontal pan, from the last tab back towards the first.
			const session = await page.context().newCDPSession(page)
			const before = await strip.evaluate((el) => el.scrollLeft)
			const box = await strip.boundingBox()
			for (let i = 0; i <= 9; i++) {
				const x = box.x + box.width * (0.1 + 0.085 * i),
					y = box.y + box.height * 0.4
				await session.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] })
				await page.waitForTimeout(20)
			}
			await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
			await page.waitForTimeout(440)
			const after = await strip.evaluate((el) => el.scrollLeft)
			report.swipe = { before, after }
			assert(after < before - 5, 'chapter strip did not pan')
			await session.detach()
		}
		for (const [idx, id] of chapters.entries()) {
			const tab = tabs.nth(idx)
			await tab.scrollIntoViewIfNeeded()
			await tap(tab)
			await page.waitForFunction((id) => document.querySelector('.ct-world .wk-steps')?.dataset.chapter === id, id)
			await page.waitForTimeout(470)
			assert.equal(await tab.getAttribute('aria-current'), 'step')
			assert(
				await tab.evaluate((el) => {
					const r = el.getBoundingClientRect()
					return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
				}),
				id + ' hidden after chapter change',
			)
			report.tabs.push(id)
		}
	} catch (error) {
		report.errors.push(String(error))
		await shot('error').catch(() => {})
	} finally {
		writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2))
		await page.close()
	}
	console.log(
		device,
		report.steps.length,
		'states,',
		report.tabs.length,
		'chapters,',
		report.issues.length,
		'layout issues,',
		report.errors.length,
		'errors',
	)
	if (report.errors.length || report.issues.length) process.exitCode = 1
}

try {
	for (const device of devices) await visit(device)
} finally {
	await browser.close()
}
