/** Observe real Web Audio at the final gain. Optional listening copy from
 * this gain alone, with no microphone or operating-system capture. */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { host, open, shot, next, report, save } from './browser.mjs'

function probe() {
  const state = window.labAudio = { paints:0, started:0, byType:{}, samples:[], taps:[], output:[], events:[], master:null, ac:null, peak:0, peakRms:0 }
  const transform = CanvasRenderingContext2D.prototype.setTransform
  CanvasRenderingContext2D.prototype.setTransform = function(...args) {
    if (this.canvas.classList.contains('bl-stage')) state.paints++
    return transform.apply(this,args)
  }
  const connect = AudioNode.prototype.connect
  // Buffer sources override start(when, offset, duration). Observe both
  // implementations, including procedural transients and filtered noise.
  for (const proto of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
    if (!Object.hasOwn(proto, 'start')) continue
    const start = proto.start
    proto.start = function(...args) {
      const result = start.apply(this,args)
      state.started++
      const kind = this.constructor.name
      state.byType[kind] = (state.byType[kind] ?? 0) + 1
      return result
    }
  }
  AudioNode.prototype.connect = function(to,...rest) {
    if (this instanceof GainNode && to === this.context.destination) {
      const ac = state.ac = this.context
      state.output.push([performance.now(),ac.state])
      ac.addEventListener('statechange',()=>state.output.push([performance.now(),ac.state]))
      state.master = this
      if (state.listen && !state.stopListening) {
        // Capture only the lab's private second output. Chrome may stop
        // producing frames during silence. Preserve those gaps by timestamp.
        const tap = ac.createMediaStreamDestination()
        connect.call(this, tap)
        const track = tap.stream.getAudioTracks()[0]
        const reader = new MediaStreamTrackProcessor({track}).readable.getReader()
        const began = performance.now()
        let rate, base, end = 0
        const pieces = []
        const receive = (async () => {
          for (;;) {
            const {value:p, done} = await reader.read()
            if (done) break
            try {
              if (!pieces.length) {
                rate = p.sampleRate
                base = p.timestamp - Math.max(0, (performance.now()-began) * 1000 - p.duration)
              }
              const expected = Math.round((p.timestamp-base) * rate / 1e6)
              if (expected-end > rate*.035) end = expected
              if (end > rate*45) return
              const count = p.numberOfFrames
              const pcm = new Int16Array(2 * count)
              const floats = new Float32Array(count)
              for(let c=0; c<2; c++) {
                p.copyTo(floats,{planeIndex:c,format:'f32-planar'})
                for(let i=0; i<count; i++)
                  pcm[2*i+c] = Math.round(Math.max(-1, Math.min(1,floats[i])) * 32767)
              }
              pieces.push({start:end, pcm})
              end += count
            } finally { p.close() }
          }
        })()
        state.stopListening = async () => {
          await reader.cancel()
          await receive
          this.disconnect(tap)
          track.stop()
          const samples = Math.max(end, Math.round((performance.now()-began)*rate/1000))
          const bytes = new Int16Array(samples*2)
          for (const {start,pcm} of pieces) bytes.set(pcm,start*2)
          const data = await new Promise((resolve,reject)=>{
            const file = new FileReader()
            file.onload = () => resolve(file.result.split(',')[1])
            file.onerror = () => reject(file.error)
            file.readAsDataURL(new Blob([bytes]))
          })
          return {rate, samples, data}
        }
      }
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
const mobile = process.argv.includes('touch')
const page = await open(browser,{locale:'zh',before:probe,muted:false,
  ...(mobile ? {width:390,height:844,dpr:2,mobile:true} : {})})
report.input = mobile ? 'emulated touch' : 'mouse and keyboard'
const listen = process.argv.includes('listen')
if (listen) await page.evaluate(()=>{ window.labAudio.listen=true })
const wait = ms => page.waitForTimeout(ms)
const sel = x=>page.locator(x)
const mute = sel('[data-bgm-muted]:visible').first()
const hit = button=>mobile ? button.tap() : button.click()
const tool = name=>hit(sel('.wk-tools').getByRole('button',{name,exact:true}))
const proceed = ()=>mobile ? sel('.wk-next').tap() : next(page)
const drop = ()=>mobile ? page.touchscreen.tap(231,259) : next(page)
const key = name=>page.keyboard.press(name)
const chapter = i=>hit(sel('.wk-steps-tab > button').nth(i))
const stir = async () => {
  if (!mobile) return key('s')
  const ptr = await page.context().newCDPSession(page)
  const send = (type,x)=>ptr.send('Input.dispatchTouchEvent',{
    type, touchPoints:type==='touchEnd'?[]:[{x,y:552,id:1,radiusX:4,radiusY:4}],
  })
  await send('touchStart',130)
  for (const x of [140,150,160,175,190]) await send('touchMove',x)
  await send('touchEnd')
  await ptr.detach()
}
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
    return {count:p.taps.length, audioTime:p.ac?.currentTime,state:p.ac?.state, gain:p.master?.gain.value,events:p.events,output:p.output,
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
  signals.push(await measure('drop',drop,880))
  signals.push(await measure('stir',stir,1080))
  signals.push(await measure('glass',()=>tool('复位'),850))
  await hit(mute)
  assert.equal(await mute.getAttribute('data-bgm-muted'),'true')
  await wait(320)
  const silent = await measure('muted drop',drop,1750)
  assert.equal(silent.sources,0)
  assert.equal(silent.gain,0)
  assert(silent.peak<.00001)
  assert.match(await sel('.bl-sample').innerText(),/2\.83 mg/)
  await shot(page,'silent-drop')
  await hit(mute)
  await wait(240)
  signals.push(await measure('lens',()=>hit(sel('.wk-pin')),1020))
  await chapter(1)
  await wait(810)
  signals.push(await measure('gas additions',proceed,2060))
  signals.push(await measure('bubbles alone',null,1650))
  assert(signals.at(-1).byType.AudioBufferSourceNode>0,'Expected to observe noise or transients')
  for (const m of signals) {
    assert.equal(m.count,1)
    assert(m.sources>0 && m.peak>.0001 && m.peak<1 && m.rms>.00001)
  }
  if (listen) {
    const {rate,samples,data} = await page.evaluate(()=>window.labAudio.stopListening())
    const pcm = Buffer.from(data, 'base64')
    assert.equal(pcm.length, samples*4)
    assert(samples/rate > 9 && samples/rate < 45)
    const header = Buffer.alloc(44)
    header.write('RIFF',0)
    header.writeUInt32LE(36 + pcm.length,4)
    header.write('WAVEfmt ',8)
    header.writeUInt32LE(16,16)
    header.writeUInt16LE(1,20)
    header.writeUInt16LE(2,22)
    header.writeUInt32LE(rate,24)
    header.writeUInt32LE(rate*4,28)
    header.writeUInt16LE(4,32)
    header.writeUInt16LE(16,34)
    header.write('data',36)
    header.writeUInt32LE(pcm.length,40)
    await writeFile(join(process.env.QA_OUT,'signals.wav'), Buffer.concat([header,pcm]), {flag:'wx'})
    console.log('Listening sample',rate,'Hz',samples/rate,'seconds')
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
    clock:history.state.beakerLab.clock, paints:window.labAudio.paints,
    readout:document.querySelector('.bl-sample')?.innerText,
    gain:window.labAudio.master.gain.value,started:window.labAudio.started,
  }))
  await wait(1360)
  report.suspended=suspended
  assert.equal(suspended.gain,0)
  assert.equal(await page.evaluate(()=>window.labAudio.paints),suspended.paints)
  assert.equal(await sel('.bl-sample').first().innerText(),suspended.readout)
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
  assert(await page.evaluate(()=>window.labAudio.paints)>suspended.paints)
  assert.equal(await page.evaluate(()=>document.hidden),false)
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
  const hidden=await page.evaluate(()=>[history.state.beakerLab.clock,window.labAudio.paints])
  await wait(1050)
  assert.deepEqual(await page.evaluate(()=>[history.state.beakerLab.clock,window.labAudio.paints]),hidden)
  assert.equal(await page.evaluate(()=>window.labAudio.master.gain.value),0)
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
  await wait(240)
  assert((await page.evaluate(()=>window.labAudio.master.gain.value))>.1)
  if (mobile) await tool('暂停')
  else await key('p')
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
