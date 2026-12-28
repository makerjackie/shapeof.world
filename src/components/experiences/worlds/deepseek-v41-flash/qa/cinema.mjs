/** Let the site's own timer advance every step at its actual speed, then take control. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, report, rects, traffic, issues } from './browser.mjs'

const browser=await launch()
const frames={}, timeline=[]
const page=await prepare(browser,'desktop',{lang:'zh',fresh:true})
const q=sel=>page.locator(sel)
page.setDefaultTimeout(8000)
try {
  await openWorld(page,'zh')
  await shot(page,'first-arrival',1100)
  await q('.experience-overlay-toggle:visible').first().click()
  await q('.experience-page[data-overlays-hidden="true"]').waitFor()
  await shot(page,'still',700)
  await q('.experience-cinema-toggle:visible').click()
  const start=Date.now()
  for (const at of ['tokens','context','crop','merge','machine','board','ced','sparse','moe','engram','flow','neurons','sample','again']) {
    for (const shown of [false,true]) {
      const key=at+'-'+Number(shown)
      await q('.experience-page[data-guide-autoplay=true] .ds41[data-at='+at+'][data-shown='+shown+']').waitFor({timeout:15000})
      await shot(page,key,1020)
      const reading=await rects(page)
      assert.ok(await q('.wk-title .ds-cinema').first().isVisible())
      assert.equal(await q('.ds-bench').isVisible(),false)
      assert.equal(await q('.wk-steps').isVisible(),false)
      assert.ok(reading.scene[2]>250 && reading.scene[3]>250)
      assert.doesNotMatch(reading.text,/undefined|NaN|Infinity/)
      timeline.push({at,shown,seconds:(Date.now()-start)/1000})
      frames[key]=reading
    }
    console.log(at,'auto',Math.round((Date.now()-start)/1000),'s')
  }
  await q('.experience-page[data-guide-autoplay=false]').waitFor({timeout:11000})
  assert.equal(await q('.ds41').getAttribute('data-at'),'again')
  await page.keyboard.press('Escape')
  await q('.wk-next').waitFor()
  await q('.ds41-tools .wk-tools button:nth-last-child(2)').click()
  await q('.experience-overlay-toggle:visible').first().click()
  await q('.experience-cinema-toggle:visible').click()
  await q('.experience-page[data-guide-autoplay=true]').waitFor()
  const canvas=await q('.ds41 canvas').boundingBox()
  await page.mouse.move(canvas.x+90,canvas.y+80)
  await page.mouse.down()
  await page.mouse.move(canvas.x+140,canvas.y+80,{steps:7})
  await page.mouse.up()
  await q('.experience-page[data-guide-autoplay=false]').waitFor({timeout:1200})
  await page.keyboard.press('Escape')
  await q('.ds-sentence [data-end]').click()
  await q('.ds-runline .wk-tabs button').nth(1).click()
  await q('.ds41[data-at=context][data-shown=true]').waitFor()
  await shot(page,'takeover',1050)
  assert.equal(await q('.ds-results button').nth(1).getAttribute('aria-pressed'),'true')
} catch(e) {
  issues.push({error:e.message.slice(0,500)})
  await shot(page,'error').catch(()=>{})
} finally {
  await report({timeline,frames})
  await browser.close()
}
assert.equal(timeline.length,28)
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
