// Compare the same running rigs on two local development builds. Run twice
// with distinct CAR_BASE_URL and CAR_EVIDENCE_DIR. Add --descent only on the new build.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidence, launchBrowser, localPage, origin } from './car-browser.mjs'

const args = process.argv.slice(2)
const mobile = args.includes('--mobile')
const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
const settings = {
	viewport, screen: viewport, locale: 'en-US', reducedMotion: 'no-preference',
	isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 1.5 : 1,
}
const scenes = [
	['whole', 'step:whole'],
	['bank', 'step:bank,rpm:1200,slow:40'],
	['shaft', 'step:shaft,gear:4,rpm:1800,slow:40'],
	['brake', 'step:brake,bspd:80,pedal:300,slow:10'],
]
if (args.includes('--descent')) scenes.push(['descent', 'step:descent,p:0x27-42,at:3,done:1,slow:2'])
const browser = await launchBrowser()
const report = { origin, settings, browser: browser.version(), scenes: [], errors: [] }
const dir = join(evidence, 'profile')
mkdirSync(dir, { recursive: true })

// The development hook counts all passes, including shadow and reflection.
// Time only the renderer's on-screen submission. This wall time may include
// driver stalls. Neither it nor the frame interval measures GPU duration.
async function sample() {
	const renderer = window.__carRenderer
	const native = renderer.render
	const screen = renderer.getContext()
	const info = screen.getExtension('WEBGL_debug_renderer_info')
	const samples = []
	const state = () => {
		const v = window.__carScene.userData.carInspection
		return { place: v.place, input: v.input, rpm: v.rpm, gear: v.gear, speedKmh: v.brake?.speedKmh, time: v.descent?.time }
	}
	const start = state()
	try {
		renderer.render = function(scene, camera) {
			if (scene !== window.__carScene || camera !== window.__carCamera || this.getRenderTarget()) {
				return native.apply(this, arguments)
			}
			const at = performance.now()
			const result = native.apply(this, arguments)
			const renderMs = performance.now() - at
			const { calls, triangles } = this.info.render
			samples.push({ at, renderMs, calls, triangles })
			return result
		}
		await new Promise(resolve => setTimeout(resolve, 4000))
	} finally {
		renderer.render = native
	}
	const { memory, programs } = renderer.info
	return {
		backend: screen.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : screen.RENDERER),
		buffer: [screen.drawingBufferWidth, screen.drawingBufferHeight],
		objects: { ...memory, programs: programs.length }, samples, start, end: state(),
	}
}

function summary(values) {
	const sorted = values.toSorted((a, b) => a - b)
	const at = p => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2))
	return { p50: at(.5), p95: at(.95), max: at(1) }
}

async function profile([step, packed]) {
	const page = await localPage(browser, settings)
	const errors = report.errors
	page.on('pageerror', e => errors.push(step + ' ' + e.message))
	page.on('console', m => { if (m.type() === 'error') errors.push(step + ' ' + m.text().slice(0, 360)) })
	const cdp = await page.context().newCDPSession(page)
	try {
		await page.goto(origin + '/car-teardown?qa=1&s=' + packed, { waitUntil: 'domcontentloaded', timeout: 90000 })
		await page.locator('.ct-world[data-frame=true][data-step=' + step + ']').waitFor({ timeout: 60000 })
		const readyMs = await page.evaluate(() => performance.now())
		assert(await page.evaluate(() => !!window.__carRenderer && !!window.__carScene?.userData.carInspection), 'Use a development server')
		await page.locator('.ct-world[data-busy=false]').waitFor()
		if (step === 'descent') await page.locator('.ct-deck button').first().click()
		await page.locator('.ct-world[data-paused=false]').waitFor()
		await page.waitForTimeout(2000)
		const { samples, ...data } = await page.evaluate(sample)
		assert(samples.length >= 3, 'No steady main render stream at ' + step)
		const intervals = samples.slice(1).map(({ at }, i) => at - samples[i].at)
		const seconds = (samples.at(-1).at - samples[0].at) / 1000
		const heap = await cdp.send('Runtime.getHeapUsage')
		// Only the isolated page target, after timing has finished.
		await cdp.send('HeapProfiler.collectGarbage')
		const live = await cdp.send('Runtime.getHeapUsage')
		const row = {
			step, packed, readyMs, ...data,
			frames: samples.length, seconds, rendersPerSecond: Number((intervals.length / seconds).toFixed(2)),
			intervalMs: summary(intervals), over33ms: intervals.filter(v => v > 33.33).length,
			renderMs: summary(samples.map(x => x.renderMs)),
			calls: summary(samples.map(x => x.calls)), triangles: summary(samples.map(x => x.triangles)),
			heapBytes: heap.usedSize, afterGCBytes: live.usedSize,
		}
		report.scenes.push(row)
		console.log(step, row.intervalMs, row.rendersPerSecond, row.objects, 'JS MiB after GC', (live.usedSize / 1048576).toFixed(1))
		assert.equal(row.start.place, step)
		assert.equal(row.end.place, step)
		assert(row.calls.p50 > 0 && row.triangles.p50 > 0)
		if (step === 'bank' || step === 'shaft') assert(row.end.input > row.start.input)
		if (step === 'brake') assert(row.start.speedKmh > row.end.speedKmh && row.end.speedKmh > 0)
		if (step === 'descent') assert(row.end.time > row.start.time && row.end.speedKmh > 0)
	} finally {
		await page.close()
	}
}

try {
	for (const scene of scenes) await profile(scene)
	assert.deepEqual(report.errors, [])
} catch (error) {
	report.errors.push(String(error))
	throw error
} finally {
	await browser.close()
	writeFileSync(join(dir, mobile ? 'mobile.json' : 'desktop.json'), JSON.stringify(report, null, 2) + '\n')
}
