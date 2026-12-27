/** Run using NODE_OPTIONS only for the project poster command. Preserve the
 * standard photographer and stop test traffic before it leaves loopback. */
if (process.argv[1]?.endsWith('/scripts/posters.mjs')) {
  const { chromium } = await import('playwright')
  const launch = chromium.launch.bind(chromium)
  chromium.launch = async options => {
    const browser = await launch(options)
    const open = browser.newPage.bind(browser)
    browser.newPage = async options => {
      const page = await open({ ...options, serviceWorkers:'block' })
      await page.route('**/*', route => {
        const u = new URL(route.request().url())
        if (u.pathname.startsWith('/api/event')) return route.fulfill({status:204})
        if (u.origin !== 'http://127.0.0.1:47112' && !['blob:','data:'].includes(u.protocol)) return route.abort()
        return route.continue()
      })
      await page.addInitScript(()=>localStorage.setItem('oneworld.analytics.disabled','1'))
      console.info('Poster QA guard active for loopback.')
      return page
    }
    return browser
  }
}
