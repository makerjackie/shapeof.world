// Development-only geometry checks using the same public controls a visitor uses.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evidence, launchBrowser, localPage, origin } from './car-browser.mjs'

const browser = await launchBrowser()
const page = await localPage(browser, { viewport: { width: 1440, height: 900 }, locale: 'en-US', reducedMotion: 'no-preference' })
const report = { gears: [], brakes: [], positions: [], errors: [] }
page.on('pageerror', e => report.errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text().slice(0, 360)) })
page.setDefaultTimeout(12000)
const stage = page.locator('.ct-world')
const next = stage.locator('.wk-next')
const slider = stage.locator('.ct-deck input[type=range]')
const gearButton = name => stage.locator('.ct-gears').getByRole('button', { name, exact: true })
const wait = async step => {
	await page.locator('.ct-world[data-frame=true][data-step=' + step + '][data-busy=false]').waitFor({ timeout: 60000 })
	await page.waitForFunction(step => window.__carScene?.userData.carInspection?.place === step, step)
	if (step === 'descent' || step === 'shaft') {
		// A brake or gear deep link does not mount the lazy CAD component.
		// data-frame belongs to the first shot, not the new Suspense boundary.
		await page.waitForFunction(() => {
			const engine = window.__carScene.getObjectByName('cad-engine')
			return engine?.children.some(node => Number.isFinite(node.userData.crankAngle))
		}, null, { timeout: 30000 })
	}
}
async function load(step, settings) {
	await page.goto(origin + '/car-teardown?qa=1&s=step:' + step + ',' + settings, { waitUntil: 'domcontentloaded', timeout: 90000 })
	await wait(step)
}

async function gear(request) {
	await page.waitForFunction(request => window.__carScene.userData.carInspection.gear === request, request)
	const measured = await page.evaluate(() => {
		const { gear, wheelRpm, rpm } = window.__carScene.userData.carInspection
		return { gear, wheelRpm, rpm }
	})
	report.gears.push(measured)
	if (request === 'R') assert(measured.wheelRpm < 0)
	if (request === 'N') assert.equal(measured.wheelRpm, 0)
	if (request === 4) assert(Math.abs(measured.wheelRpm - measured.rpm * 11 / 41) < 1e-7)
}
async function pedal(key) {
	await slider.press(key)
	const force = key === 'End' ? 400 : 0
	await page.waitForFunction(force => window.__carScene.userData.carInspection.brake.pedalForceN === force, force)
	const measured = await page.evaluate(() => {
		const scene = window.__carScene
		const { speedKmh, pressureBar, distanceM } = scene.userData.carInspection.brake
		let footAngle
		scene.traverseVisible(o => { if (o.userData.partId === 'brake-pedal') footAngle = o.rotation.z })
		return { speedKmh, pressureBar, distanceM, footAngle }
	})
	report.brakes.push(measured)
	assert(force ? measured.pressureBar > 0 && measured.footAngle > 0 : measured.pressureBar === 0 && measured.footAngle === 0)
	return measured
}

async function position(name, key, count = 1) {
	for (let i = 0; i < count; i++) await slider.press(key)
	await page.waitForFunction(() => {
		const v = window.__carScene.userData.carInspection
		return v.descent && v.descent.metres === Number(document.querySelector('.ct-descent')?.dataset.metres)
	})
	const measured = await page.evaluate(() => {
		const scene = window.__carScene
		const { brake, output, angle, descent } = scene.userData.carInspection
		const rotations = {}
		scene.traverseVisible(o => {
			const id = o.userData.partId
			if (/^(disc-[1-4]|differential|halfshaft-[12])$/.test(id)) rotations[id] = o.rotation.z
			if (/^Wheel(Front|Rear)L-spin$/.test(o.name)) rotations[o.name] = o.rotation.z
			if (id === 'final-drive-pinion') rotations.pinion = o.rotation.x
			// Read the rotation of the visible hardware, independent of the
			// order in which the GLB and its surrounding trim were mounted.
			if (o.userData.kind === 'crank' && o.userData.teardownId === 'crankshaft') rotations.crank = o.rotation.x
		})
		const { speedKmh, wheelAngle, distanceM, discC, pressureBar } = brake
		return { time: descent.time, angle, output, wheelAngle, speedKmh, distanceM, discC, pressureBar, rotations }
	})
	report.positions.push({ name, ...measured })
	assert(Math.abs(measured.distanceM - .383759 * measured.wheelAngle) < 1e-7)
	assert(Math.abs(measured.output - measured.wheelAngle * 41 / 11) < 1e-7)
	assert.equal(measured.rotations.pinion, measured.output)
	assert(Math.abs(measured.rotations.crank - measured.angle * Math.PI / 180) < 1e-7, 'Visible crankshaft phase mismatch')
	// All wheels roll toward +X. The hidden tyre pair leaves its rotors visible.
	for (const id of ['disc-1', 'disc-2', 'disc-3', 'disc-4', 'differential', 'halfshaft-1', 'halfshaft-2', 'WheelFrontL-spin', 'WheelRearL-spin']) {
		assert(Math.abs(measured.rotations[id] + measured.wheelAngle) < 1e-7, 'Axle mismatch: ' + id)
	}
	return measured
}

try {
	await load('gear', 'rpm:800,slow:40')
	await gear(1)
	const start = await page.evaluate(() => performance.now())
	for (const requested of ['5', 'R', 'N', '2', '4']) await gearButton(requested).click()
	report.selectionMs = (await page.evaluate(() => performance.now())) - start
	await gear(4)
	await gearButton('R').click()
	await gear('R')
	await stage.locator('.ct-deck button').first().click()
	await page.locator('.ct-world[data-paused=true]').waitFor()
	await gearButton('N').click()
	await gear('N')
	await gearButton('4').click()
	await gear(4)
	await next.click()
	await wait('shaft')
	// Keep the selected forward gear as the camera opens out to the rear wheels.
	await gear(4)

	await load('brake', 'alt:1,bspd:80,slow:10')
	for (let i = 0; i < 3; i++) {
		const pressed = await pedal('End')
		await page.waitForTimeout(110)
		const released = await pedal('Home')
		assert(released.distanceM > pressed.distanceM && released.speedKmh < pressed.speedKmh)
	}
	await stage.locator('.ct-deck').getByRole('button', { name: 'Again', exact: true }).click()
	await page.waitForFunction(() => {
		const b = window.__carScene.userData.carInspection.brake
		return b.speedKmh === 80 && b.distanceM === 0 && b.pressureBar === 0
	})
	await pedal('End')
	await next.click()
	await wait('workshop')
	await next.click()
	await wait('restore')
	await stage.locator('.wk-actions .wk-action').last().click()
	await stage.locator('.wk-step-choices button').filter({ hasText: 'What moves the pistons?' }).click()
	await wait('descent')
	const active = await position('loaded', 'PageUp', 6)
	assert(active.pressureBar > 0 && active.discC > 23 && active.speedKmh > 0)
	const stopped = await position('stopped', 'End')
	assert(stopped.speedKmh === 0 && stopped.discC > active.discC)
	const top = await position('rewound', 'Home')
	assert(top.distanceM === 0 && top.pressureBar === 0 && top.discC === 23)
	assert.deepEqual(await position('loaded-again', 'PageUp', 6), active)
	assert.deepEqual(report.errors, [])
	console.log('Rapid shifts (ms)', report.selectionMs, 'pedal samples', report.brakes.length, 'repeat position', active.distanceM)
} catch (error) {
	report.errors.push(String(error))
	throw error
} finally {
	await page.close()
	await browser.close()
	mkdirSync(evidence, { recursive: true })
	writeFileSync(join(evidence, 'controls.json'), JSON.stringify(report, null, 2) + '\n')
}
