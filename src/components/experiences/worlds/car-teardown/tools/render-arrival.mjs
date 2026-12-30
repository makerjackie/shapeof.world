// Recreate the small loading images with CAR_BASE_URL set to the local dev server.
// Render extra floor around the optical axis for the different title clearances.
import { writeFile } from 'node:fs/promises'
import { launchBrowser, localPage, origin } from './car-browser.mjs'

const browser = await launchBrowser()
try {
	for (const [width, height, w, h, target, name] of [
		[1440, 900, 2800, 1620, 1584, 'arrival'],
		[390, 844, 480, 1200, 396, 'arrival-tall'],
	]) {
		const page = await localPage(browser, { viewport: { width, height }, reducedMotion: 'reduce' })
		try {
			await page.goto(origin + '/zh/car-teardown?qa=1&assets=origin')
			await page.locator('.ct-world[data-frame=true]').waitFor()
			await page.waitForFunction(() => window.__carScene && window.__carRenderer && window.__carCamera)
			const payload = await page.evaluate(({ width, height, w, h, target }) => {
				const gl = window.__carRenderer, camera = window.__carCamera.clone()
				camera.setViewOffset(width, height, (width - w) / 2, (height - h) / 2, w, h)
				gl.setPixelRatio(1)
				gl.setSize(w, h, false)
				gl.render(window.__carScene, camera)
				const frame = document.createElement('canvas')
				frame.width = target
				frame.height = Math.round(target * h / w)
				const g = frame.getContext('2d')
				g.imageSmoothingQuality = 'high'
				g.drawImage(gl.domElement, 0, 0, frame.width, frame.height)
				return frame.toDataURL('image/webp', .71).split(',')[1]
			}, { width, height, w, h, target })
			const image = Buffer.from(payload, 'base64')
			if (image.length < 3000 || image.length > 40000) throw Error(name + ' size ' + image.length)
			await writeFile(new URL('../art/' + name + '.webp', import.meta.url), image)
			console.log(name, image.length)
		} finally { await page.close() }
	}
} finally { await browser.close() }
