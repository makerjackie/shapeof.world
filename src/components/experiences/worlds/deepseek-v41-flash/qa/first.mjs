import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, rects, report, traffic, issues } from './browser.mjs'

const browser = await launch()
const frames={}
try {
  const runs = process.env.DS12_LAYOUTS?.split(',').map(entry=>entry.split('-')) ??
    [['desktop','zh'],['phone','zh'],['wide','en'],['desktop','en'],['phone','en'],['short','zh']]
  for (const [device,lang] of runs) {
    const page = await prepare(browser,device,{lang,muted:true,reduced:true})
    const key = device+'-'+lang
    try {
      await openWorld(page,lang)
      for (let i=0;i<20;i++) {
        const at = await page.locator('.ds41').getAttribute('data-at')
        const name = key+'-'+String(i).padStart(2,'0')+'-'+at
        await shot(page,name,i?110:650)
        frames[name] = await rects(page)
        if(i<19) {
          const button = page.locator('.wk-next')
          if (['desktop','laptop','widescreen'].includes(device)) await button.click({timeout:4000})
          else await button.tap({timeout:4000})
        }
      }
      assert.equal(await page.locator('.ds41').getAttribute('data-at'),'again')
      assert.equal(await page.locator('.ds41').getAttribute('data-shown'),'true')
      console.log(key,'complete')
    } catch(error) {
      await shot(page,key+'-error')
      console.log('Failure',key,error.message,(await page.locator('body').innerText()).slice(0,700))
      throw error
    } finally { await page.context().close() }
  }
} finally {
  await report({frames,browser:browser.browserType().name(),version:browser.version()})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
