/** Run against the disposable QA_RESOURCE_TEST=1 build. Exercise actual
 * React cleanup and live Web Audio, reading native counters after explicit GC.
 * Counters hold no observer, browser element, canvas or audio context references. */
import assert from 'node:assert/strict'
import { host, open, shot, report, save } from './browser.mjs'

function probe() {
  const state = window.labLife = {
    created:0, closed:0, starts:0, resize:0, mutation:0, paints:0, detached:0, history:0, failures:0,
  }
  for (const [name,key] of [['ResizeObserver','resize'],['MutationObserver','mutation']]) {
    window[name] = class extends window[name] {
      owned = false
      observe(el,...args) {
        if (!this.owned && el.matches?.('.bl-lab,.bl-stage,.experience-page')) {
          this.owned = true
          state[key]++
        }
        return super.observe(el,...args)
      }
      disconnect() {
        if (this.owned) { this.owned = false; state[key]-- }
        return super.disconnect()
      }
    }
  }
  window.AudioContext = class extends window.AudioContext {
    constructor(...args) {
      super(...args)
      state.created++
    }
    async close() { await super.close(); state.closed++ }
  }
  for (const proto of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
    if (!Object.hasOwn(proto, 'start')) continue
    const start = proto.start
    proto.start = function(...args) {
      state.starts++
      return start.apply(this,args)
    }
  }
  const transform = CanvasRenderingContext2D.prototype.setTransform
  CanvasRenderingContext2D.prototype.setTransform = function(...args) {
    if (this.canvas.classList.contains('bl-stage')) {
      state.paints++
      if (!this.canvas.isConnected) state.detached++
    }
    return transform.apply(this,args)
  }
  for (const name of ['replaceState','pushState']) {
    const write = history[name]
    history[name] = function(...args) {
      state.history++
      try { return write.apply(this,args) }
      catch (e) { state.failures++; throw e }
    }
  }
}
const browser = await host(process.env.QA_BROWSER)
const page = await open(browser,{width:1280,height:800,before:probe,muted:false,reduce:true})
const session = await page.context().newCDPSession(page)
await session.send('Performance.enable')
const wait = ms=>page.waitForTimeout(ms)
const find = selector=>page.locator(selector)
const press = key=>page.keyboard.press(key)
const state = ()=>page.evaluate(()=>window.labLife)
const tool = label=>find('.wk-tools').getByRole('button',{name:label,exact:true}).click()
page.setDefaultTimeout(6000)
report.samples=[]
const measure=async name=>{
  await wait(250)
  await session.send('HeapProfiler.collectGarbage')
  const {metrics}=await session.send('Performance.getMetrics')
  const {documents,nodes,jsEventListeners}=await session.send('Memory.getDOMCounters')
  const memory=+(metrics.find(e=>e.name==='JSHeapUsedSize').value/1048576).toFixed(2)
  const point={name,memory,documents,nodes,jsEventListeners,...await state()}
  report.samples.push(point)
  console.log(name, JSON.stringify(point))
  await save()
  return point
}
async function loop() {
  await press('d')
  await find('.bl-lab:not([data-busy]):not([data-open])').waitFor()
  assert.match(await find('.bl-sample').innerText(),/2\.83 mg/)
  await press('s')
  await press('p')
  await find('.bl-lab[data-paused]').waitFor()
  await press('m')
  await find('.bl-lab[data-micro]').waitFor()
  assert.equal(await find('.wk-transport input').inputValue(),'1')
  await find('.bl-tracks .wk-tabs button').nth(2).click()
  await find('.bl-tracks .wk-round').click()
  await find('.wk-card').waitFor()
  await press('Escape')
  await press('m')
  await find('.bl-lab:not([data-micro])').waitFor()
  await tool('复位')
  await find('.bl-lab[data-open]').waitFor()
  await page.waitForFunction(()=>history.state?.beakerLab?.log.length===0,null,{timeout:950})
  assert.equal(await page.evaluate(()=>history.state.beakerLab.log.length),0)
  assert.equal(await find('canvas.bl-stage').count(),1)
}
try {
  assert(await page.evaluate(()=>typeof window.labMount==='function'),'Build review with QA_RESOURCE_TEST=1')
  const init=await measure('before')
  assert.equal(init.created,0)
  await wait(600)
  assert.equal((await state()).paints,init.paints,'reduced motion paints while idle')
  const n=Number(process.argv[2] || 36)
  let start,end
  for(let i=1; i<=n; i++) {
    await loop()
    if (i===6 || i%12===0 || i===n) {
      const point=await measure('reset-'+i)
      start ??= point
      end=point
      assert.equal(point.created-point.closed,1)
    }
  }
  assert(end.memory<start.memory+4,'retained more than 4 MiB after warmup')
  assert(end.nodes<start.nodes+80,'DOM growth at identical state')
  assert(end.jsEventListeners<start.jsEventListeners+12,'listener growth at identical state')
  const mounts=8
  for(let i=1; i<=mounts; i++) {
    // Tear down during a live stir and an active continuous stream.
    await press('s')
    await tool('自由加料')
    await find('.bl-actions button').nth(1).click()
    await find('.bl-lab[data-busy]').waitFor()
    await page.evaluate(()=>window.labMount(false))
    await find('.bl-stage').waitFor({state:'detached'})
    await page.waitForFunction(()=>window.labLife.closed===window.labLife.created)
    const point=await measure('unmount-'+i)
    assert.equal(point.resize,0)
    assert.equal(point.mutation,0)
    assert.equal(point.detached,0)
    await press('d')
    await press('s')
    await wait(420)
    const later=await state()
    assert.equal(later.created,point.created)
    assert.equal(later.starts,point.starts)
    assert.equal(later.paints,point.paints)
    if (i<mounts) {
      await page.evaluate(()=>window.labMount(true))
      await find('.bl-stage[data-quality]').waitFor()
      await tool('复位')
      await find('.bl-lab[data-open]').waitFor()
    }
  }
  const last=report.samples.at(-1)
  assert(last.created>=mounts)
  assert.equal(last.failures,0)
  console.log('cycles complete',n,'resets and',mounts,'unmounts')
} catch (e) {
  if (!page.isClosed() && await find('.bl-lab').count()) await shot(page,'failure')
  throw e
} finally {
  console.log(report.errors.slice(0,4),report.external,report.reporting)
  await browser.close()
  await save()
}
assert(!report.errors.length && !report.external.length && !report.reporting.length)
