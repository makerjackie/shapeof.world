/** Preload only for the repository's shared poster command, never the production runtime. */
import { basename } from 'node:path'
if (basename(process.argv[1] || '') === 'posters.mjs') {
  const { chromium } = await import('playwright')
  const launch = chromium.launch.bind(chromium)
  chromium.launch = async options => {
    const browser = await launch(options)
    const newPage = browser.newPage.bind(browser)
    browser.newPage = async options => {
      const page = await newPage(options)
      await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.hostname !== '127.0.0.1' || /^\/api\/(?:event|track|vitals|analytics)/.test(url.pathname))
          return route.fulfill({status:204})
        return route.continue()
      })
      await page.addInitScript(() => {
        sessionStorage.setItem('oneworld.analytics.qa', '1')
        navigator.sendBeacon = () => true
      })
      return page
    }
    return browser
  }
}
