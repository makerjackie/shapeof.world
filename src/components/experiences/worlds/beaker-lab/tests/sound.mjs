/** Observe real Web Audio output at the final gain. No playback recordings or microphone. */
import assert from 'node:assert/strict'
import { host, open, shot, next, report, save } from './browser.mjs'

function probe() {
  const state = window.labAudio = { started:0, byType:{}, samples:[], taps:[], events:[], master:null, ac:null, peak:0, peakRms:0 }
  const connect = AudioNode.prototype.connect
  const start = AudioScheduledSourceNode.prototype.start
  AudioScheduledSourceNode.prototype.start = function(...args) {
    state.started++
    const kind = this.constructor.name
    state.byType[kind] = (state.byType[kind] ?? 0) + 1
    return start.apply(this, args)
  }
  AudioNode.prototype.connect = function(to,...rest) {
    if (this instanceof GainNode && to === this.context.destination) {
      const ac = state.ac = this.context
      state.master = this
      const meter = ac.createAnalyser()
      meter.fftSize = 2048
      connect.call(this, meter)
      const buf = new Float32Array(meter.fftSize)
      state.taps.push(performance.now())
      const timer = setInterval(()=>{
        if (ac.state === 'closed') { clearInterval(timer); return }
        meter.getFloatTimeDomainData(buf)
        let sum = 0
        for (let i=0; i<buf.length; i++) {
          state.peak = Math.max(state.peak,Math.abs(buf[i]))
          sum += buf[i]*buf[i]
        }
        state.peakRms = Math.max(state.peakRms,Math.sqrt(sum/buf.length))
      },9)
    }
    return connect.call(this,to,...rest)
  }
  for (const event of ['pagehide','pageshow','visibilitychange']) {
    window.addEventListener(event,()=>state.events.push([event,document.hidden]),true)
  }
}
const browser = await host(process.env.QA_BROWSER)
const page = await open(browser,{locale:'zh',before:probe,muted:false})
const wait = ms => page.waitForTimeout(ms)
const sel = x=>page.locator(x)
const mute = sel('[data-bgm-muted]:visible').first()
const tool = name=>sel('.wk-tools').getByRole('button',{name,exact:true}).click()
const key = name=>page.keyboard.press(name)
const chapter = i=>sel('.wk-steps-tab > button').nth(i).click()
page.setDefaultTimeout(9500)
report.sound=[]
async function measure(name,act,time) {
  const started = await page.evaluate(()=>{
    const p=window.labAudio
    p.peak=p.peakRms=0
    return p.started
  })
  if (act) await act()
  await wait(time)
  const m = await page.evaluate(()=>{
    const p=window.labAudio
    return {count:p.taps.length,state:p.ac?.state, gain:p.master?.gain.value,events:p.events,
      started:p.started, byType:p.byType,peak:p.peak,rms:p.peakRms,clock:history.state?.beakerLab?.clock}
  })
  m.sources = m.started-started
  report.sound.push({name,...m})
  console.log(name, {state:m.state, sources:m.sources,peak:+m.peak.toFixed(4),rms:+m.rms.toFixed(4)})
  await save()
  return m
}
try {
  const before = await measure('before gesture',null,650)
  assert.equal(before.count,0)
  assert.equal(before.started,0)
  assert.equal(await mute.getAttribute('data-bgm-muted'),'false')
  const signals = []
  signals.push(await measure('drop',()=>next(page),880))
  signals.push(await measure('stir',()=>key('s'),1080))
  signals.push(await measure('glass',()=>tool('复位'),850))
  await mute.click()
  assert.equal(await mute.getAttribute('data-bgm-muted'),'true')
  await wait(320)
  const silent = await measure('muted drop',()=>next(page),1750)
  assert.equal(silent.sources,0)
  assert.equal(silent.gain,0)
  assert(silent.peak<.00001)
  assert.match(await sel('.bl-sample').innerText(),/2\.83 mg/)
  await shot(page,'silent-drop')
  await mute.click()
  await wait(240)
  signals.push(await measure('lens',()=>sel('.wk-pin').click(),1020))
  await chapter(1)
  await wait(810)
  signals.push(await measure('gas additions',()=>next(page),2060))
  signals.push(await measure('bubbles alone',null,1650))
  for (const m of signals) {
    assert.equal(m.count,1)
    assert(m.sources>0 && m.peak>.0001 && m.peak<1 && m.rms>.00001)
  }
  await sel('.bl-lab[data-micro]').waitFor({state:'detached'})
  const ctx = await page.context().newCDPSession(page)
  const cover = await page.context().newPage()
  await cover.bringToFront()
  await cover.waitForTimeout(200)
  let mode = 'tab switch'
  let which
  if (!await page.evaluate(()=>document.hidden)) {
    mode = 'minimized browser'
    try {
      which = await ctx.send('Browser.getWindowForTarget')
      await ctx.send('Browser.setWindowBounds',{windowId:which.windowId,bounds:{windowState:'minimized'}})
    } catch { /* Headless shells can have no browser window. */ }
    await wait(150)
  }
  if (!await page.evaluate(()=>document.hidden)) {
    mode = 'simulated visibility event'
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true})
      document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))
    })
  }
  report.background = mode
  const suspended = await page.evaluate(()=>({
    clock:history.state.beakerLab.clock,
    gain:window.labAudio.master.gain.value,started:window.labAudio.started,
  }))
  await wait(1360)
  assert.equal(suspended.gain,0)
  assert.equal(await page.evaluate(()=>history.state.beakerLab.clock),suspended.clock)
  assert.equal(await page.evaluate(()=>window.labAudio.started),suspended.started)
  if (which) await ctx.send('Browser.setWindowBounds',{windowId:which.windowId,bounds:{windowState:'normal'}})
  await page.bringToFront()
  await cover.close()
  if (mode==='simulated visibility event') {
    await page.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange',{bubbles:true}))
    })
  }
  const resume = await measure(mode,null,340)
  assert(resume.events.some(([kind,hidden])=>kind==='visibilitychange' && hidden))
  assert((resume.clock-suspended.clock)<1.25)
  assert.equal(await page.evaluate(()=>document.hidden),false)
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await wait(200)
  assert.equal(await page.evaluate(()=>window.labAudio.master.gain.value),0)
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await wait(240)
  assert((await page.evaluate(()=>window.labAudio.master.gain.value))>.1)
  await key('p')
  await wait(490)
  const after = await measure('paused gas',null,900)
  assert.equal(after.sources,0)
  await shot(page,'paused-gas')
} finally {
  console.log('issues',report.errors.slice(0,5),'analytics',report.reporting,'outside',[...new Set(report.external)])
  await browser.close()
  await save()
}
assert.equal(report.errors.length,0)
assert.equal(report.external.length,0)
