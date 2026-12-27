// Run against the development server. Scene inspection is intentionally absent from production.
// CAR_BASE_URL=http://127.0.0.1:3221 node .../tools/verify-replay.mjs
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const base = new URL(process.env.CAR_BASE_URL || 'http://127.0.0.1:3221').origin
const out = process.env.CAR_EVIDENCE_DIR || '.local/car-evidence'
const exe = process.env.CAR_CHROMIUM
const browser = await chromium.launch(exe ? { executablePath: exe } : { channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US', reducedMotion: 'no-preference' })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
	if (m.type() === 'error') errors.push(m.text().slice(0, 320))
})
const steps = [
	'bay', 'bay-show', 'spark', 'piston', 'bank', 'gear', 'gear-show', 'shaft', 'diff', 'diff-show',
	'tyre', 'turn', 'brake', 'brake-show', 'spring', 'layers', 'workshop', 'restore', 'whole',
]

async function move(step, pause) {
	await page.locator('.ct-world .wk-next').click({ timeout: 8000 })
	await page.waitForFunction((step) => {
		const state = document.querySelector('.ct-world').dataset
		return state.step + (state.shown === 'true' ? '-show' : '') === step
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

const rounds = []
try {
	await page.goto(base + '/car-teardown', { waitUntil: 'domcontentloaded' })
	await page.waitForSelector('.ct-world[data-frame=true]', { timeout: 45000 })
	assert.ok(await page.evaluate(() => window.__carScene && !!window.__carRenderer), 'Use the development server for verify-replay')
	for (let i = 0; i < 3; i++) {
		// Try both an unhurried tour and clicking through mid-preparation.
		const wait = {
			bay: 1150, spark: 1150, piston: i === 0 ? 1550 : 100, bank: i === 1 ? 1750 : 280,
			gear: 2100, 'gear-show': 780, shaft: 1460, diff: 1700, spring: 1200,
			layers: 2100, workshop: 1540, restore: 1950, whole: 1450,
		}
		const row = {}
		rounds.push(row)
		for (const step of steps) {
			await move(step, wait[step] ?? 360)
			if (['bank', 'gear', 'gear-show', 'shaft', 'whole'].includes(step)) row[step] = await inspect()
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
		assert.equal(row.whole.engine, undefined)
		// The first trip loads the shared CAD asset. Subsequent trips must
		// return to its warm footprint, allowing transient studio targets.
		const start = rounds[0].whole.resident
		for (const [key, count] of Object.entries(row.whole.resident)) assert.ok(count <= start[key] + 2, key + ' grew after replay')
		console.log('Tour', i + 1, row.whole.resident)
	}
	assert.deepEqual(errors, [])
} finally {
	await browser.close()
	mkdirSync(out, { recursive: true })
	writeFileSync(join(out, 'replay.json'), JSON.stringify({ rounds, errors }, null, 2) + '\n')
}
