// Run against the development server. Scene inspection is intentionally absent from production.
// CAR_BASE_URL=http://127.0.0.1:3221 node .../tools/verify-replay.mjs
import { evidence as out, launchBrowser, localPage, origin as base } from './car-browser.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const browser = await launchBrowser()
const page = await localPage(browser, { viewport: { width: 1440, height: 900 }, locale: 'en-US', reducedMotion: 'no-preference' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
	if (m.type() === 'error') errors.push(m.text().slice(0, 320))
})
const steps = ['layers', 'spark', 'piston', 'bank', 'gear', 'shaft', 'tyre', 'turn', 'brake', 'workshop', 'restore', 'whole']

async function move(step, pause) {
	// The last Next may continue into another world. Keep the three
	// resource checks in one renderer through the local Start again action.
	await page.locator(step === 'whole' ? '.ct-world .wk-title .wk-actions button:first-child' : '.ct-world .wk-next').click({ timeout: 8000 })
	await page.waitForFunction((step) => {
		const state = document.querySelector('.ct-world').dataset
		return state.step === step
	}, step, { timeout: 8000 })
	await page.waitForTimeout(pause)
}

function inspect() {
	return page.evaluate(() => {
		const scene = window.__carScene
		const { memory, programs } = window.__carRenderer.info
		const engine = scene.getObjectByName('cad-engine')
		let engineVisible = false
		const gears = {}
		scene.traverseVisible((item) => {
			if (item === engine) engineVisible = true
			const id = item.userData.partId
			const mesh = item.children[0]
			if (id?.startsWith('gearbox-') && item.isGroup && mesh?.geometry?.attributes.color) {
				gears[id] = mesh.geometry.uuid
			}
		})
		return {
			gears, engine: engine?.uuid, engineVisible, crank: engine?.children[0]?.userData.crankAngle,
			resident: { ...memory, programs: programs.length },
		}
	})
}

// At 800 rpm the four plugs fire at 170, 350, 530 and 710 degrees.
// Wait until the gearbox hides the bank, allow one spark to pass, then
// press Next. At the first exposure there is heat, but no electrical arc.
async function checkWake() {
	await page.goto(base + '/car-teardown?qa=1&step=bank&paused=1&crank=500&rpm=800', { waitUntil: 'domcontentloaded' })
	await page.waitForFunction(() => window.__carScene?.getObjectByName('combustion-1')?.userData.phase === 500, null, {
		timeout: 45000,
	})
	await page.evaluate(() => {
		const scene = window.__carScene
		const original = scene.onBeforeRender
		const next = () => document.querySelector('.ct-world .wk-next').click()
		let hidden, target, requested = false
		scene.onBeforeRender = function (...args) {
			original.apply(this, args)
			if (args[0].getRenderTarget() || args[2] !== window.__carCamera) return
			const view = this.userData.carInspection
			const bank = this.getObjectByName('system-powertrain')
			if (!view || !bank) return
			const angle = view.input * 180 / Math.PI
			if (!bank.visible && view.place === 'gear') {
				if (hidden == null) {
					hidden = angle
					// Aim about 30° after the ignition angle. Do not depend on a
					// particular frame rate or on how long the dolly actually took.
					let ahead = 180 - ((angle + 10) % 180)
					if (ahead < 7) ahead += 180
					target = hidden + ahead + 26
				} else if (!requested && angle >= target) {
					requested = true
					queueMicrotask(next)
				}
			} else if (requested && bank.visible && view.place === 'shaft') {
				const chambers = [1, 3, 4, 2].map((cylinder) => {
					const { phase, heat, flash } = this.getObjectByName('combustion-' + cylinder).userData
					return { cylinder, phase, heat, flash }
				})
				window.wakeSample = { angle, hidden, rpm: view.rpm, chambers }
				this.onBeforeRender = original
			}
		}
		next()
	})
	await page.waitForFunction(() => window.wakeSample, null, { timeout: 12000 })
	return page.evaluate(() => window.wakeSample)
}

function assertWake({ angle, hidden, rpm, chambers }) {
	assert.equal(rpm, 800)
	assert.ok(angle - hidden > 20 && angle - hidden <= 240)
	const fired = chambers.find(({ phase }) => phase >= 10 && phase < 110)
	assert.ok(fired && fired.heat > 0.5)
	assert.ok(chambers.every(({ flash }) => flash === 0), 'A plug fired again when the hidden bank woke up')
}

const rounds = []
let wake
try {
	await page.goto(base + '/car-teardown?qa=1', { waitUntil: 'domcontentloaded' })
	await page.waitForSelector('.ct-world[data-frame=true]', { timeout: 45000 })
	assert.ok(await page.evaluate(() => window.__carScene && !!window.__carRenderer), 'Use the development server for verify-replay')
	for (let i = 0; i < 3; i++) {
		// Try both an unhurried tour and clicking through mid-preparation.
		const wait = {
			spark: 1150, piston: i === 0 ? 1550 : 100, bank: i === 1 ? 1750 : 280,
			gear: 1760, shaft: 1680,
			layers: 2100, workshop: 1540, restore: 1950, whole: 1450,
		}
		const row = {}
		rounds.push(row)
		for (const step of steps) {
			await move(step, wait[step] ?? 360)
			if (['bank', 'gear', 'shaft', 'whole'].includes(step)) row[step] = await inspect()
			if (step === 'gear') {
				await page.locator('.ct-world[data-shown=true]').waitFor()
				await page.waitForTimeout(650)
				row['gear-show'] = await inspect()
			}
		}
		assert.ok(row.bank.engine && row.bank.engineVisible)
		assert.equal(row.bank.engine, row.gear.engine)
		assert.equal(row.gear.engine, row.shaft.engine)
		assert.equal(row.gear.engineVisible, false)
		assert.equal(row.shaft.engineVisible, true)
		assert.ok(Number.isFinite(row.gear.crank))
		assert.equal(row.gear.crank, row['gear-show'].crank)
		assert.equal(Object.keys(row.gear.gears).length, 13)
		assert.deepEqual(row.gear.gears, row.shaft.gears)
		assert.deepEqual(row.whole.gears, {})
		// The next lift must already have a hidden, prepared engine.
		assert.ok(row.whole.engine)
		assert.equal(row.whole.engineVisible, false)
		assert.ok(Number.isFinite(row.whole.crank))
		// The first trip loads the shared CAD asset. Subsequent trips must
		// return to its warm footprint, allowing transient studio targets.
		const start = rounds[0].whole.resident
		for (const [key, count] of Object.entries(row.whole.resident)) assert.ok(count <= start[key] + 2, key + ' grew after replay')
		console.log('Tour', i + 1, row.whole.resident)
	}
	wake = await checkWake()
	console.log('Reactivated bank', wake)
	assertWake(wake)
	assert.deepEqual(errors, [])
} finally {
	await page.close()
	await browser.close()
	mkdirSync(out, { recursive: true })
	writeFileSync(join(out, 'replay.json'), JSON.stringify({ rounds, wake, errors }, null, 2) + '\n')
}
