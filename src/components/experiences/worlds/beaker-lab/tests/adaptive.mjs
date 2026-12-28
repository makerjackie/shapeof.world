/** Simulate sparse animation opportunities without slowing the system or
 * changing the lab clock. Inspect the backing store during one quality change. */
import assert from 'node:assert/strict'
import { host, open, shot, close, report, save } from './browser.mjs'

function probe() {
  const stats=window.labGap={armed:false,count:0,slow:0,cleared:0,empty:0}
  const draw=CanvasRenderingContext2D.prototype.setTransform
  CanvasRenderingContext2D.prototype.setTransform=function(...args) {
    if(this.canvas.classList.contains('bl-stage')) stats.count++
    return draw.apply(this,args)
  }
  const proto=HTMLCanvasElement.prototype
  const width=Object.getOwnPropertyDescriptor(proto,'width')
  Object.defineProperty(proto,'width',{...width,set(value) {
    const before=stats.count
    width.set.call(this,value)
    if(stats.armed && this.classList.contains('bl-stage')) {
      stats.cleared++
      queueMicrotask(()=>{if(stats.count===before)stats.empty++})
    }
  }})
  const ask=window.requestAnimationFrame.bind(window)
  const cancel=window.cancelAnimationFrame.bind(window)
  const scheduled=new Map()
  let handle=0
  window.requestAnimationFrame=callback=>{
    const id=++handle
    const start=performance.now()
    const tick=now=>{
      if(stats.armed && now-start<44) {
        stats.slow++
        scheduled.set(id,ask(tick))
      } else {
        scheduled.delete(id)
        callback(now)
      }
    }
    scheduled.set(id,ask(tick))
    return id
  }
  window.cancelAnimationFrame=id=>{
    if(scheduled.has(id))cancel(scheduled.get(id))
    scheduled.delete(id)
  }
}
const browser=await host(process.env.QA_BROWSER)
try {
  const page=await open(browser,{width:390,height:844,mobile:true,dpr:3,muted:true,
    query:'quality=high&s=step:limit,pair:snapshot,start:n1,a:n1x11,age:1.32,ref:1.32,hold:1',before:probe})
  page.setDefaultTimeout(8500)
  const read=()=>page.evaluate(()=>{
    const canvas=document.querySelector('.bl-stage')
    return {quality:canvas.dataset.quality,pixels:[canvas.width,canvas.height],
      readings:document.querySelector('.bl-swap').innerText,log:history.state.beakerLab.log,
      stats:{...window.labGap}}
  })
  await page.locator('.bl-lab[data-paused]').waitFor()
  await page.waitForTimeout(350)
  const before=await read()
  assert.equal(before.quality,'high')
  assert.match(before.readings,/23\.93 mg/)
  assert.match(before.readings,/2\.83 mg/)
  await shot(page,'before')
  await page.evaluate(()=>{window.labGap.armed=true})
  await page.waitForTimeout(900)
  assert.equal((await read()).quality,'high')
  await page.keyboard.press('p')
  await page.locator('.bl-stage[data-quality=low]').waitFor()
  await page.evaluate(()=>{window.labGap.armed=false})
  await page.waitForTimeout(420)
  await page.keyboard.press('p')
  await page.locator('.bl-lab[data-paused]').waitFor()
  await page.waitForTimeout(330)
  const after=await read()
  await shot(page,'after')
  report.adaptive={before,after}
  console.log('Adaptive',before.pixels,after.pixels,after.stats,after.readings)
  assert.equal(after.quality,'low')
  assert(after.pixels[0]<before.pixels[0])
  assert(after.stats.slow>20)
  assert(after.stats.cleared>0)
  assert.equal(after.stats.empty,0)
  assert.equal(after.readings,before.readings)
  assert.deepEqual(after.log,before.log)
  await close(page)
} finally { await browser.close(); await save() }
assert.deepEqual(report.errors,[])
assert.deepEqual(report.external,[])
assert.deepEqual(report.reporting,[])
