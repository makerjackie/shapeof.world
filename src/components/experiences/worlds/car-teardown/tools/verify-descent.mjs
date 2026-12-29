// CAR_BASE_URL=http://127.0.0.1:3221 node .../tools/verify-descent.mjs 1440x900-zh 390x844-en
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidence, launchBrowser, localPage, origin } from './car-browser.mjs'

const devices = process.argv.slice(2)
if (!devices.length) devices.push('1440x900-zh', '390x844-en', '844x390-zh', '320x568-en-reduce')
const browser = await launchBrowser()

async function check(device) {
	const [, w, h, language, reduced] = /^(\d+)x(\d+)-(en|zh)(-reduce)?$/.exec(device) || []
	assert(language, 'Expected a viewport such as 390x844-zh or 844x390-en-reduce')
	const width = Number(w), height = Number(h), touch = Math.min(width, height) < 740
	const path = language === 'zh' ? '/zh/' : '/'
	const url = new URL(path + 'car-teardown?qa=1&ghost=0', origin)
	const folder = join(evidence, 'descent', device)
	mkdirSync(folder, { recursive: true })
	const page = await localPage(browser, {
		viewport: { width, height }, screen: { width, height }, isMobile: touch, hasTouch: touch,
		locale: language === 'zh' ? 'zh-CN' : 'en-US', reducedMotion: reduced ? 'reduce' : 'no-preference',
	})
	page.setDefaultTimeout(12000)
	const report = { device, errors: [], pictures: [], readings: {}, focus: [] }
	page.on('pageerror', error => report.errors.push(error.message))
	page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text().slice(0, 360)) })
	page.on('response', response => {
		if (response.status() >= 400 && response.url().startsWith(origin + '/')) report.errors.push(response.status() + ' ' + new URL(response.url()).pathname)
	})
	const stage = page.locator('.ct-world')
	const panel = stage.locator('.ct-descent')
	const close = panel.locator('.wk-card-head button')
	const slider = stage.locator('.ct-deck input[type=range]')
	const tap = el => touch ? el.tap() : el.click()
	const meter = part => panel.locator('[data-look="' + part + '"]')
	const step = (id, shown) => page.locator('.ct-world[data-step="' + id + '"][data-shown="' + shown + '"]').waitFor()
	const shot = async (name, ms = 0) => {
		if (ms) await page.waitForTimeout(ms)
		await page.screenshot({ path: join(folder, name + '.jpg'), quality: 90, scale: 'css' })
		report.pictures.push(name)
	}
	const load = async packed => {
		url.searchParams.set('s', packed)
		await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 })
		await page.locator('.ct-world[data-frame=true]').waitFor({ timeout: 60000 })
	}
	const read = async name => {
		const values = await panel.evaluate(el => ({
			metres: Number(el.dataset.metres), discWh: Number(el.dataset.discWh), engineWh: Number(el.dataset.engineWh),
		}))
		assert(Object.values(values).every(v => Number.isFinite(v) && v >= 0))
		report.readings[name] = values
		return values
	}
	const trace = '0x27-42'
	const stop = async name => {
		await slider.press('End')
		await stage.locator('.ct-deck [role=status]').waitFor()
		return read(name)
	}
	try {
		await load('step:descent,p:' + trace + ',at:3,done:1,look:engine')
		await step('descent', true)
		await close.waitFor()
		await shot('direct-engine', 460)
		const peak = await read('onset')
		assert(peak.metres > 60 && peak.metres < 65 && peak.discWh === 0 && peak.engineWh === 0)
		await page.keyboard.press('Escape')
		await meter('engine').waitFor()
		await shot('onset', reduced ? 180 : 1700)
		const baseline = await stop('finish')
		assert(baseline.metres >= 136 && baseline.metres <= 152)
		assert(baseline.discWh > baseline.engineWh && baseline.engineWh > 0)
		const gap = await panel.evaluate(el => ({
			evDiscWh: Number(el.dataset.evDiscWh), deltaWh: Number(el.dataset.heatGapWh),
		}))
		assert(gap.evDiscWh > 0 && gap.deltaWh > 0)
		assert.equal(baseline.discWh - gap.evDiscWh, gap.deltaWh)
		assert((await panel.locator('.wk-title').innerText()).includes(gap.deltaWh.toFixed(1) + ' Wh'))
		report.heat = { gasolineWh: baseline.discWh, ...gap }
		await shot('finish', 200)
		// The way to the electric car waits at the end of the energy card.
		await tap(meter('energy'))
		await close.waitFor()
		const ev = new URL(await panel.locator('.ct-matched-ev').getAttribute('href'), origin)
		assert.equal(ev.origin, origin)
		assert.equal(ev.pathname, path + 'electric-car')
		assert.equal(ev.searchParams.get('qa'), '1')
		assert(ev.searchParams.get('s').split(',').includes('p:' + trace))
		report.destination = ev.pathname + ev.search
		await page.keyboard.press('Escape')
		await close.waitFor({ state: 'hidden' })
		await slider.press('Home')
		assert.deepEqual(await read('rewound'), { metres: 0, discWh: 0, engineWh: 0 })
		// PageUp is a native range input gesture. Move into the active phase
		// with enough integrated work to see a difference from the onset.
		for (let i = 0; i < 6; i++) await slider.press('PageUp')
		const work = await read('partway')
		assert(work.metres > peak.metres && work.metres < baseline.metres && work.engineWh > 0)
		for (const part of ['engine', 'axle', 'disc', 'energy']) {
			await tap(meter(part))
			await close.waitFor()
			assert(await close.evaluate(el => el === document.activeElement), part + ' did not receive focus')
			await shot(part, reduced ? 300 : 1750)
			if (part === 'engine') {
				const name = await panel.locator('h3').innerText()
				await tap(panel.locator('.wk-card-foot button').last())
				assert.notEqual(await panel.locator('h3').innerText(), name)
				assert.deepEqual(await read('same-instant'), work)
				await tap(panel.locator('.wk-card-foot button').first())
				assert.equal(await panel.locator('h3').innerText(), name)
			}
			if (part === 'disc') {
				const rows = panel.locator('.ct-heat tbody tr')
				assert.equal(await rows.count(), 2)
				assert((await rows.first().innerText()).includes(work.discWh.toFixed(1) + ' Wh'))
				assert((await rows.last().innerText()).includes('62%'))
				for (const row of [rows.first(), rows.last()]) assert((await row.innerText()).includes('°C'))
				await slider.focus()
			}
			if (part === 'energy') await tap(close)
			else await page.keyboard.press('Escape')
			await close.waitFor({ state: 'hidden' })
			assert(await meter(part).evaluate(el => el === document.activeElement), part + ' did not restore focus')
			assert.deepEqual(await read('after-' + part), work)
			report.focus.push(part)
		}
		assert.deepEqual(await stop('again'), baseline)
		await tap(stage.locator('.wk-steps .wk-next'))
		await step('workshop', false)
		await tap(stage.locator('.wk-steps .wk-next'))
		await step('restore', false)
		await tap(stage.locator('.wk-actions .wk-action').last())
		await tap(stage.locator('.wk-step-choices button').filter({ hasText: language === 'zh' ? '谁在推活塞' : 'What moves the pistons' }))
		await step('descent', false)
		assert.deepEqual(await read('tour-entry'), report.readings.rewound)
		await tap(stage.locator('.wk-steps .wk-next'))
		await step('descent', true)
		if (reduced) assert.deepEqual(await read('reduced'), baseline)
		else {
			await page.waitForFunction(() => Number(document.querySelector('.ct-descent')?.dataset.metres) > 1)
			await tap(stage.locator('.ct-deck button').first())
			await page.locator('.ct-world[data-paused=true]').waitFor()
			const position = await read('pause')
			await page.waitForTimeout(350)
			assert.deepEqual(await read('held'), position)
		}
		await tap(stage.locator('.wk-steps .wk-next'))
		await step('workshop', false)
		await load('step:descent,p:' + trace + ',at:20,look:energy,done:1,discWh:99999')
		await close.waitFor()
		assert.deepEqual(await read('reopened'), baseline)
		await shot('share', 360)
		// Inspect the same run from the energy card. The optional comparison
		// does not add another control to a compact landscape or short phone.
		for (let i = 0; i < 2; i++) await tap(panel.locator('.wk-card-foot button').last())
		const jump = panel.locator('.ct-cutoff button')
		const shaft = panel.locator('.ct-shaft')
		await shaft.waitFor()
		if (width >= 360 && height >= 650) {
			const edge = async (engaged, name) => {
				await tap(jump)
				await panel.locator('.ct-clutch[data-engaged=' + engaged + ']').waitFor()
				await shot(name, reduced ? 220 : 950)
				const [shaftRpm, crankRpm, pressureBar] = await shaft.locator('dd').evaluateAll(cells => cells.map(c => parseFloat(c.innerText)))
				return { ...await read(name), shaftRpm, crankRpm, pressureBar }
			}
			const before = await edge(true, 'clutch-before')
			const after = await edge(false, 'clutch-after')
			assert(before.shaftRpm >= 800 && before.crankRpm === before.shaftRpm)
			assert(after.shaftRpm > 0 && after.shaftRpm <= 800 && after.crankRpm === 0)
			assert(after.pressureBar > before.pressureBar && after.metres > before.metres)
			report.cutoff = { before, after }
			await tap(jump)
			assert.deepEqual(await read('clutch-return'), report.readings['clutch-before'])
		} else assert(!(await jump.isVisible()))
	} catch (error) {
		report.errors.push(String(error))
		await shot('error').catch(() => {})
	} finally {
		writeFileSync(join(folder, 'descent.json'), JSON.stringify(report, null, 2) + '\n')
		await page.close()
	}
	if (report.errors.length) process.exitCode = 1
	console.log(device, report.readings.finish, report.focus, report.errors)
}

try {
	for (const device of devices) await check(device)
} finally {
	await browser.close()
}
