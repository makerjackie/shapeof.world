/** Press only the actual StepBar action. Keep a filmstrip and check the hit targets. */
import assert from 'node:assert/strict'
import { host, open, shot, next, step, close, report, save } from './browser.mjs'

const tour = [
  ['open','snow'], ['drop','snow'], ['ions','ions'], ['return','limit'],
  ['plateau','limit'], ['supply','supply'], ['grow','supply'],
  ['gas','gas'], ['foam','gas'], ['carbon','carbon'], ['loss','balance'], ['total','balance'],
  ['red','ph'], ['yellow','ph'], ['water','dilute'], ['diluted','dilute'], ['clear','blank'], ['control','blank'],
]
const cases = process.argv.slice(2)
if (!cases.length) cases.push('zh-1440x900','en-390x844','zh-844x390')
const browser = await host(process.env.QA_BROWSER)
try {
  for (const id of cases) {
    const [locale,size] = id.split('-'), [width,height] = size.split('x').map(Number)
    const mobile = width < 980
    const page = await open(browser,{width,height,locale,mobile,reduce:!!process.env.QA_REDUCE})
    page.setDefaultTimeout(14000)
    for (const [name, expected] of tour) {
      const key = id + '-' + name
      if (name !== 'open') {
        const target = page.locator('.wk-next')
        assert(!await target.getAttribute('data-leave'), 'Must not go to another world')
        if (mobile) await target.tap()
        else await next(page)
      }
      await page.locator('.bl-lab[data-state="'+expected+'"]:not([data-busy])').waitFor({ state:'visible' })
      if (name === 'drop') await page.locator('.bl-lab[data-paused]').waitFor()
      await page.waitForTimeout(['ions','carbon'].includes(name) ? 1350 : ['return','loss'].includes(name) ? 1060 : 420)
      const data = await shot(page,key)
      assert.equal(await step(page),expected,key)
      if (['ions','carbon'].includes(name) && !process.env.QA_REDUCE) {
        await page.waitForTimeout(5400)
        await shot(page,key+'-end')
      }
      if (locale === 'en' && /\p{Script=Han}/u.test(data.text)) report.errors.push({key,kind:'translation',text:data.text})
      const problems = await page.locator('.bl-lab').evaluate(el=>{
        const bad=[]
        for (const node of el.querySelectorAll('button:not([disabled]),input,select')) {
          if (node.closest('.wk-steps-tabs')) continue // scrollable chapter rail
          const {x,y,width:w,height:h} = node.getBoundingClientRect()
          if (!w || !h || getComputedStyle(node).visibility === 'hidden') continue
          const top = document.elementFromPoint(x+w/2,y+h/2)
          if (node.contains(top)) continue
          bad.push([node.getAttribute('aria-label') || node.innerText,top?.closest('button,[class]')?.className?.toString(),...[x,y,w,h].map(Math.round)])
        }
        return bad
      })
      if (problems.length) report.errors.push({key,kind:'occluded',problems})
      if (name === 'drop') assert.match(data.text,/2\.83 mg/)
      if (name === 'plateau') assert.match(data.text,/23\.9\d mg/)
      if (name === 'grow') assert.match(data.text,/32\.\d+ mg/)
      if (name === 'total') assert.match(data.text,/63\.00000 g/)
      if (name === 'yellow') assert.match(data.text,/pH 8\.12/)
      if (name === 'control') assert.match(data.text,/3\.00 mmol\/L/)
      await save()
    }
    console.log('tour',id,'18 states',report.errors.length,'issues')
    await close(page)
  }
} finally {
  console.log('QA',report.visits,'problems',JSON.stringify(report.errors.slice(0,6)),'beacons',report.reporting,'outside',[...new Set(report.external)])
  await browser.close()
  await save()
}
assert(!report.errors.length && !report.external.length)
