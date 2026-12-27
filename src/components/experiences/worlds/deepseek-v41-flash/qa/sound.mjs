/** Live browser Web Audio probe. No microphone or system sound controls.
 * Analyser taps read digital output. They do not change gains or the device volume. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, report, issues, traffic } from './browser.mjs'

function audioMeter() {
  const NativeContext=window.AudioContext
  const data=window.audioProbe={created:[], sources:[], marks:[], lastGesture:0, phase:'arrival', hidden:[]}
  const taps = new WeakMap()
  for(const cause of ['pointerdown','pointerup','keydown']) addEventListener(cause,e=>{
    if(e.isTrusted) data.lastGesture=performance.now()
  },true)
  document.addEventListener('visibilitychange',()=>data.hidden.push([document.visibilityState,performance.now()]))
  if(!NativeContext) return
  window.AudioContext=class extends NativeContext {
    constructor(...args) {
      super(...args)
      const entry={rate:this.sampleRate,phase:data.phase,created:performance.now(),gesture:data.lastGesture,states:[this.state]}
      data.created.push(entry)
      this.addEventListener('statechange',()=>entry.states.push(this.state))
    }
  }
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(target,...args) {
    const ret=connect.call(this,target,...args)
    if(!(target instanceof AudioDestinationNode) || !(this instanceof GainNode)) return ret
    const ctx=this.context
    let meter=taps.get(ctx)
    if(!meter) {
      meter=ctx.createAnalyser()
      meter.fftSize=2048
      taps.set(ctx,meter)
      const pcm=new Float32Array(meter.fftSize)
      const timer=setInterval(()=>{
        if(ctx.state==='closed') {clearInterval(timer);return}
        meter.getFloatTimeDomainData(pcm)
        let peak=0, sum=0
        for(const x of pcm) {peak=Math.max(peak,Math.abs(x));sum+=x*x}
        if(peak>.0001) data.marks.push({phase:data.phase, t:ctx.currentTime, peak, rms:Math.sqrt(sum/pcm.length)})
      },5)
    }
    connect.call(this,meter)
    return ret
  }
  const start=OscillatorNode.prototype.start
  OscillatorNode.prototype.start=function(...args) {
    const src={phase:data.phase,started:this.context.currentTime,at:performance.now(),hz:this.frequency.value}
    data.sources.push(src)
    this.addEventListener('ended',()=>{src.end=this.context.currentTime})
    return start.apply(this,args)
  }
}

const browser=await launch()
const cases={}
async function run(device,muted=false) {
  const lang=device==='desktop'?'zh':'en'
  const page=await prepare(browser,device,{lang,muted,reduced:device!=='desktop'})
  page.setDefaultTimeout(6500)
  await page.addInitScript(audioMeter)
  const tag=device+(muted?'-muted':'')
  const q=s=>page.locator(s)
  const wait=ms=>page.waitForTimeout(ms)
  const read=()=>page.evaluate(()=>window.audioProbe)
  const phase=name=>page.evaluate(name=>window.audioProbe.phase=name,name)
  const tap=async (selector,n=0)=>{
    const node = q(selector).nth(n)
    if(device==='desktop') await node.click()
    else await node.tap()
  }
  const toggle='.ds41-tools .wk-tools button:last-child'
  const home='.ds41-tools .wk-tools button:nth-last-child(2)'
  const step=async (name,fn,delay=330)=>{await phase(name);await fn();await wait(delay)}
  const samples={}
  const result=cases[tag]={samples}
  try {
    await openWorld(page,lang)
    await wait(520)
    assert.equal((await read()).created.length,0,'audio before gesture')
    await step('pick',()=>tap('.ds-sentence [data-end]'))
    if (muted) {
      assert.equal((await read()).sources.length,0,'audio with initial mute')
      await step('enable',()=>tap(toggle))
    }
    await step('gather',()=>tap('.ds-runline .wk-tabs button',1))
    await step('edit',()=>q('.ds-bench input[type=range]').press('ArrowLeft'))
    await step('toSample',()=>tap('.wk-steps-tab > button',4))
    await step('draw',()=>tap('.ds-choice-grid button',1))
    await shot(page,tag+'-sample',100)
    await step('mute',()=>tap(toggle))
    await step('silentChoice',()=>tap('.ds-choice-grid button',2))
    assert.equal(await q('.ds-choice-grid button').nth(2).getAttribute('aria-pressed'),'true')
    assert.equal((await read()).sources.filter(s=>s.phase==='silentChoice').length,0)
    await shot(page,tag+'-muted-choice',110)
    await step('unmute',()=>tap(toggle))
    await step('reset',()=>tap(home))
    if (device==='desktop') {
      await step('key',async()=>{
        await page.evaluate(()=>document.activeElement.blur())
        await page.keyboard.press('ArrowRight')
      })
      const cdp=await page.context().newCDPSession(page)
      await phase('background')
      await cdp.send('Page.setWebLifecycleState',{state:'frozen'})
      await wait(350)
      await cdp.send('Page.setWebLifecycleState',{state:'active'})
      await wait(180)
      await cdp.detach()
      result.nativeVisibilityEvents = (await read()).hidden.length
      // Some headless Chrome builds freeze without emitting visibilitychange.
      // Explicitly exercise the listener too, and label synthetic events separately.
      await phase('synthetic-hide')
      await page.evaluate(()=>{
        for(const [prop,value] of [['hidden',true],['visibilityState','hidden']]) {
          Object.defineProperty(document,prop,{configurable:true,value})
        }
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await wait(200)
      assert.ok((await read()).created.every(c=>c.states.at(-1)==='closed'))
      await page.evaluate(()=>{
        delete document.hidden
        delete document.visibilityState
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await step('return',()=>tap('.ds-runline .wk-tabs button',1))
    }
    await step('hide',()=>page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide'))))
    const {sources,marks,created,hidden}=await read()
    Object.assign(result,{sources,created,hidden})
    for (const phase of new Set([...sources.map(s=>s.phase),'pick','gather','edit','draw','reset','silentChoice'])) {
      const sample=marks.filter(m=>m.phase===phase)
      samples[phase]={
        sources:sources.filter(s=>s.phase===phase).length,
        peak:+Math.max(0,...sample.map(m=>m.peak)).toFixed(5),
        maxRms:+Math.max(0,...sample.map(m=>m.rms)).toFixed(5),
        intervals:sample.length,
        spanMs:sample.length?Math.round((sample.at(-1).t-sample[0].t)*1000):0,
      }
    }
    console.log(tag,JSON.stringify({samples,hidden,created}))
    for (const name of ['pick','gather','edit','draw','reset']) {
      if(muted && name==='pick') continue
      assert.ok(samples[name].peak>.003,name+' needs measured output')
      assert.ok(samples[name].peak<.17,name+' unexpected gain')
    }
    assert.equal(samples.silentChoice.peak,0)
    assert.equal(samples.gather.sources,2)
    assert.equal(samples.draw.sources,2)
    if(device==='desktop') {
      assert.ok(samples.return.peak>.003)
      assert.ok(hidden.some(h=>h[0]==='hidden'))
      assert.equal(created.at(-1).phase,'return')
    }
    assert.ok(created.every(ctx=>ctx.gesture>0 && ctx.states.at(-1)==='closed'),'all contexts gesture-gated and closed')
    assert.ok(sources.every(src=>src.end!=null),'oscillators finished')
    assert.ok(!page.url().includes('muted'))
    result.complete=true
  } catch(e) {
    const {created,sources,hidden}=await read()
    Object.assign(result,{error:e.stack,created,sources,hidden})
    await shot(page,tag+'-error').catch(()=>{})
    console.log(tag,'error',e.message.slice(0,450))
    issues.push({tag,error:e.message.slice(0,450)})
  } finally {await page.context().close()}
}
try {
  await run('desktop')
  await run('phone')
  await run('short',true)
} finally {
  await report({cases})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
