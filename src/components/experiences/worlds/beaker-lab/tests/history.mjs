/** Real URL writes in slow motion and through repeated microscope visits.
 * Uses no application internals and records any History API rejection. */
import assert from 'node:assert/strict'
import { host, open, shot, report, save } from './browser.mjs'

const browser = await host(process.env.QA_BROWSER)
const before = ()=>{
  const counts=window.historyMetrics={saved:0,pushed:0,failed:0,firstError:''}
  for(const name of ['pushState','replaceState']){
    const original=history[name]
    history[name]=function(...args){
      try{
        const done=original.apply(this,args)
        counts.saved++
        if(name==='pushState') counts.pushed++
        return done
      }catch(e){
        counts.failed++
        if(!counts.firstError) counts.firstError=String(e)
        throw e
      }
    }
  }
}
const page = await open(browser,{before,reduce:true,query:'s=step:snow,a:n1,age:4,slow:1'})
page.setDefaultTimeout(6000)
const key = k=>page.keyboard.press(k)
const sample = ()=>page.evaluate(()=>({ ...window.historyMetrics,s:new URL(location.href).searchParams.get('s'),length:history.length }))
const wait = ms=>page.waitForTimeout(ms)
const shown = sel=>page.locator(sel).waitFor()
try {
  const init = await sample()
  await wait(2380)
  const slow = await sample()
  assert(slow.saved-init.saved<=4,'clock was writing URL snapshots at display rate')
  await key('p')
  await shown('.bl-lab[data-paused]')
  await wait(180)
  const paused=await sample()
  assert.match(paused.s,/hold:1/)
  const loopCount=56
  for(let i=0;i<loopCount;i++){
    await key('m')
    await shown('.bl-lab[data-micro]')
    await key('m')
    await shown('.bl-lab:not([data-micro])')
  }
  await key('d')
  await shown('.bl-lab:not([data-busy])')
  await key('p')
  await shown('.bl-lab[data-paused]')
  await wait(650)
  const after=await sample()
  report.history={init,slow,paused,after,loopCount}
  console.log('writes & browser response',JSON.stringify(report.history))
  await shot(page,'after')
  await save()
  assert.equal(after.failed,0)
  assert(after.pushed<loopCount,'rapid lens pairs should be coalesced')
  assert.match(after.s,/n1x2/)
  await page.reload({waitUntil:'domcontentloaded'})
  await shown('.bl-lab[data-paused]:not([data-micro])')
  const log=await page.evaluate(()=>history.state?.beakerLab?.log)
  assert.equal(log.filter(e=>e.type==='add').length,2)
  await shot(page,'restored')
} finally {
  await browser.close()
  await save()
}
assert(!report.errors.length && !report.external.length && !report.reporting.length)
