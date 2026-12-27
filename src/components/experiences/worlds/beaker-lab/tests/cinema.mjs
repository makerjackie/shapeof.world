/** Watch the complete shared StepBar with the real clock. Then interrupt it at the glass. */
import assert from 'node:assert/strict'
import { host, open, shot, step, close, report, save } from './browser.mjs'

const browser = await host(process.env.QA_BROWSER)
let page
try {
  const start = async () => {
    page = await open(browser)
    page.setDefaultTimeout(8000)
    await page.locator('.experience-header-actions--desktop .experience-overlay-toggle').click()
    await page.locator('.experience-page[data-overlays-hidden=true]').waitFor()
    await page.locator('.experience-cinema-toggle').click()
    await page.locator('.experience-page[data-guide-autoplay=true]').waitFor()
  }
  if (!process.argv.includes('--takeover-only')) {
    await start()
    const clock = Date.now()
    report.playback = []
    const story = ['snow','ions','limit','supply','gas','carbon','balance','ph','dilute','blank']
    for (const label of story) {
      await page.locator('.bl-lab[data-state='+label+']').waitFor({timeout:26000})
      const t = Math.round((Date.now()-clock)/100)/10
      if (label === 'snow') await page.locator('.bl-lab[data-paused]').waitFor()
      if (['ions','carbon'].includes(label)) await page.waitForTimeout(5800)
      else if (label === 'balance') await page.waitForFunction(()=>document.querySelector('.bl-weigh output')?.value === '63.00000 g',null,{timeout:12500})
      else if (label !== 'snow') {
        await page.locator('.bl-lab[data-busy=true]').waitFor({timeout:12500})
        await page.locator('.bl-lab:not([data-busy])').waitFor({timeout:12000})
        await page.waitForTimeout(300)
      }
      assert.equal(await step(page),label)
      const record = await shot(page,'autoplay-'+label)
      const sample = await page.locator('.bl-lab').textContent()
      if (label==='snow') assert.match(sample,/2\.83 mg/)
      if (label==='limit') assert.match(sample,/23\.93 mg/)
      if (label==='supply') assert.match(sample,/32\.7\d mg/)
      if (label==='ph') assert.match(sample,/8\.12/)
      if (label==='blank') assert.match(sample,/3\.00 mmol\/L/)
      report.playback.push({label,t,href:record.href})
      console.log('cinema',label,t)
      await save()
    }
    await page.locator('.experience-page[data-guide-autoplay=false]').waitFor({timeout:11500})
    assert.equal(await step(page),'blank')
    assert.equal(new URL(page.url()).pathname,'/zh/beaker-lab')
    report.duration = (Date.now()-clock)/1000
    console.log('finished, no following world',report.duration)
    await close(page)
  }
  await start()
  await page.waitForTimeout(650)
  const box = await page.locator('.bl-stage').boundingBox()
  const position = [box.x+box.width*.65,box.y+box.height*.61]
  assert(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.matches('.bl-stage'),position))
  await page.mouse.click(...position)
  await page.locator('.experience-page[data-guide-autoplay=false]').waitFor()
  await page.locator('.bl-lab[data-paused]').waitFor()
  await page.waitForTimeout(4200)
  assert.equal(await step(page),'snow')
  assert.equal((await page.evaluate(()=>history.state?.beakerLab.log)).length,1)
  await shot(page,'takeover')
  await page.keyboard.press('Escape')
  await page.locator('.experience-page[data-overlays-hidden=false]').waitFor()
  await page.locator('.wk-next').waitFor({state:'visible'})
  await shot(page,'returned')
  console.log('manual takeover preserved the drop')
} catch (error) {
  if (page && !page.isClosed()) {
    console.log('current',page.url(),await page.locator('.bl-lab').textContent())
    await shot(page,'failure')
  }
  throw error
} finally {
  console.log('issues',report.errors.slice(0,4),report.external,report.reporting)
  await browser.close()
  await save()
}
assert(!report.errors.length && !report.external.length && !report.reporting.length)
