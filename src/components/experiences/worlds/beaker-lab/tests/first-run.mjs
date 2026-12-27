import { host, open, shot, next, close, report, save } from './browser.mjs'

const browser = await host()
try {
  for (const [width,height,locale] of [[1440,900,'zh'],[390,844,'zh'],[844,390,'en'],[390,844,'en']]) {
    const id = locale + '-' + width
    const page = await open(browser, { width,height,locale })
    await page.waitForTimeout(550)
    await shot(page,id+'-open')
    await next(page)
    await page.waitForTimeout(2100)
    await shot(page,id+'-snow')
    await next(page)
    await page.waitForTimeout(1340)
    await shot(page,id+'-micro')
    await next(page)
    await page.waitForTimeout(1260)
    await shot(page,id+'-limit')
    await page.locator('.wk-tools button').first().click()
    await shot(page,id+'-lab')
    console.log('first path', id, page.url())
    await close(page)
    await save()
  }
} finally {
  console.log('Problems',report.errors.slice(0,8),'analytics',report.reporting,'outside', [...new Set(report.external)])
  await browser.close()
  await save()
}
