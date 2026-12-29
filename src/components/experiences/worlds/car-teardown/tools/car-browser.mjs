import { chromium } from 'playwright'

const base = new URL(process.env.CAR_BASE_URL || 'http://127.0.0.1:3221')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) || !['http:', 'https:'].includes(base.protocol))
	throw Error('Use a loopback CAR_BASE_URL with local car assets')
export const origin = base.origin
export const evidence = process.env.CAR_EVIDENCE_DIR || '.local/car-evidence'

export function launchBrowser() {
	if (process.env.CAR_BROWSER_WS) return chromium.connect(process.env.CAR_BROWSER_WS)
	const exe = process.env.CAR_CHROMIUM
	const args = ['--disable-background-networking', '--disable-component-update', '--no-default-browser-check', '--no-first-run', '--no-pings', '--disable-sync']
	if (process.platform === 'darwin') args.push('--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist')
	if (exe) return chromium.launch({ executablePath: exe, args })
	return chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }))
}

export async function localPage(browser, options) {
	const page = await browser.newPage({ ...options, serviceWorkers: 'block' })
	await page.route('**/*', (route) => {
		const target = new URL(route.request().url())
		if (['blob:', 'data:'].includes(target.protocol)) return route.continue()
		if (target.origin !== origin || /\/(?:api\/(?:track|analytics|events|metrics)|cdn-cgi|bgm)\b|\.(mp3|m4a|ogg)$/.test(target.pathname)) {
			return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
		}
		return route.continue()
	})
	await page.addInitScript((allowed) => {
		if (location.origin !== allowed) return
		sessionStorage.setItem('oneworld.analytics.qa', '1')
		localStorage.setItem('oneworld.site-bgm.muted.v1', '1')
	}, origin)
	return page
}
