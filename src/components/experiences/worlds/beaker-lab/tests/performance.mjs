/** Browser measurements use the same public page and real pointer input.
 * The JS timings around the stage RAF are CPU estimates and omit GPU composition. */
import assert from 'node:assert/strict'
import { host, open, close, shot, step, report, save } from './browser.mjs'
const browser = await host(process.env.QA_BROWSER)
const modes = process.argv.slice(2)
const audio = process.env.QA_LIVE_AUDIO === '1'
if (!modes.length) modes.push('desktop','phone','low')
const probe = () => {
  const stats = window.labStats={frames:[],first:0,tasks:[],lastInput:0,transients:0,
    stages:[[0,'load']],down:0,firstDraw:0,audioInit:[]}
  window.addEventListener('pointerdown',()=>{
    if(!stats.down) {
      stats.down=performance.now()
      stats.stages.push([stats.down,'press'])
    }
  },{capture:true})
  const RealContext=window.AudioContext
  window.AudioContext=class extends RealContext {
    constructor(...args) {
      const at=performance.now()
      super(...args)
      stats.audioInit.push([at,performance.now()-at])
    }
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function(...args) {
    stats.transients++
    return start.apply(this,args)
  }
  const raf = window.requestAnimationFrame.bind(window)
  let marked=false
  const base = CanvasRenderingContext2D.prototype.setTransform
  CanvasRenderingContext2D.prototype.setTransform=function(...args) {
    if(this.canvas.classList.contains('bl-stage')) {
      if(!stats.first) stats.first=performance.now()
      marked=true
    }
    return base.apply(this,args)
  }
  window.requestAnimationFrame = cb => raf(time=>{
    const start=performance.now()
    marked=false
    cb(time)
    if(marked) {
      const end=performance.now()
      if(stats.down && !stats.firstDraw) stats.firstDraw=end
      stats.frames.push([time,end-start,start,stats.lastInput])
      stats.lastInput=0
    }
  })
  document.addEventListener('pointermove',()=>{stats.lastInput=performance.now()},{capture:true})
  if (PerformanceObserver.supportedEntryTypes.includes('longtask'))
    new PerformanceObserver(list=>stats.tasks.push(...list.getEntries().map(e=>[e.startTime,e.duration]))).observe({type:'longtask'})
}
const percentile = (list,p) => {
  const s=list.slice().sort((a,b)=>a-b)
  return +(s[Math.floor((s.length-1)*p)] || 0).toFixed(3)
}
function summarize(frames) {
  const deltas = frames.slice(1).map(([stamp],i)=>stamp-frames[i][0])
  const cpu = frames.map(([,ms])=>ms)
  const lag = frames.filter(([,,start,input])=>input>0 && start>=input).map(([,,start,input])=>start-input)
  return {
    draws:frames.length,Hz:+(deltas.length*1000/(deltas.reduce((a,b)=>a+b,0)||1)).toFixed(1),
    interval:[.5,.95,1].map(p=>percentile(deltas,p)),cpu:[.5,.95,1].map(p=>percentile(cpu,p)),
    inputToDrawP95:lag.length?percentile(lag,.95):undefined,
  }
}
report.benchmark=[]
try {
  const driver = await browser.newBrowserCDPSession()
  const {gpu} = await driver.send('SystemInfo.getInfo')
  report.renderer = {version:browser.version(), device:gpu.auxAttributes.glRenderer,canvas:gpu.featureStatus.canvas}
  console.log('Browser',report.renderer)
  for(const mode of modes) {
    const mobile=mode!=='desktop', weak=mode==='low'
    let session
    const page=await open(browser,{
      ...(mobile?{width:390,height:844,dpr:3}:{width:1440,height:900}),
      query:weak?'quality=low':'', mobile, before:probe, muted:!audio,
      beforeNavigate:async p=>{
        session=await p.context().newCDPSession(p)
        if(weak) await session.send('Emulation.setCPUThrottlingRate',{rate:3})
      }
    })
    page.setDefaultTimeout(12000)
    await session.send('Performance.enable')
    const mem = async()=>{
      await session.send('HeapProfiler.collectGarbage')
      const {metrics}=await session.send('Performance.getMetrics')
      const {documents,nodes,jsEventListeners}=await session.send('Memory.getDOMCounters')
      return {MB:+(metrics.find(e=>e.name==='JSHeapUsedSize').value/1048576).toFixed(2),documents,nodes,jsEventListeners}
    }
    const wait=ms=>page.waitForTimeout(ms)
    const bench={mode}
    const loc=selector=>page.locator(selector)
    const measure=async (key,fn)=>{
      await page.evaluate(label=>{
        window.labStats.frames=[]
        window.labStats.stages.push([performance.now(),label])
      },key)
      await fn()
      const values=await page.evaluate(()=>window.labStats.frames)
      bench[key]=summarize(values)
    }
    await wait(300)
    const load=await page.evaluate(()=>({
      firstCanvasMs:Math.round(window.labStats.first),
      dpr:devicePixelRatio, pixels:[document.querySelector('.bl-stage').width,document.querySelector('.bl-stage').height],
      quality:document.querySelector('.bl-stage').dataset.quality,
    }))
    bench.load={...load,cpuRate:weak?3:1}
    assert(load.firstCanvasMs>0)
    await measure('idle',()=>wait(930))
    const [x,y]=mobile?[231,259]:[986,127]
    const touch = async(type,px)=>session.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x:px,y,id:1,radiusX:5,radiusY:5}]
    })
    if(mobile) await touch('touchStart',x)
    else { await page.mouse.move(x,y); await page.mouse.down() }
    await measure('drag',async()=>{
      for(let i=1;i<=65;i++) {
        const px=x-(mobile?56:86)*(1-Math.cos(i*.15))
        if(mobile) await touch('touchMove',px)
        else { await page.mouse.move(px,y); await wait(5) }
      }
    })
    if(mobile) await touch('touchEnd',x)
    else await page.mouse.up()
    await measure('cloud',()=>loc('.bl-lab[data-paused]').waitFor())
    assert.match(await loc('.bl-sample').innerText(),/2\.83 mg/)
    await wait(200)
    await measure('still',()=>wait(710))
    await loc('.wk-pin').click()
    await measure('zoom',()=>wait(2400))
    await shot(page,mode+'-micro')
    await loc('.wk-title button').click()
    await wait(1080)
    assert.equal(await step(page),'limit')
    await loc('.wk-next').click()
    await measure('series',async()=>{
      await loc('.bl-lab:not([data-busy])').waitFor()
      await wait(760)
    })
    await shot(page,mode+'-series')
    bench.endQuality=await loc('.bl-stage').getAttribute('data-quality')
    bench.transients=await page.evaluate(()=>window.labStats.transients)
    const traces=await page.evaluate(()=>{
      const {down,firstDraw,audioInit,stages,tasks}=window.labStats
      const label=start=>stages.filter(([at])=>at<=start+1).at(-1)[1]
      const paint=performance.getEntriesByName('first-contentful-paint')[0]?.startTime
      return {
        fcpMs:paint?Math.round(paint):null,
        pressToDrawMs:firstDraw>down?+(firstDraw-down).toFixed(2):null,
        audioInit:audioInit.map(([at,elapsed])=>({stage:label(at),ms:+elapsed.toFixed(2)})),
        tasks:tasks.map(([start,ms])=>({start:Math.round(start),stage:label(start),ms})),
      }
    })
    bench.load.fcpMs=traces.fcpMs
    bench.pressToDrawMs=traces.pressToDrawMs
    bench.audioInit=traces.audioInit
    bench.longTasks=traces.tasks
    bench.memEnd=await mem()
    console.log(mode,JSON.stringify(bench))
    report.benchmark.push(bench)
    await save()
    if(audio) assert(bench.transients >= 12,'Verify every drop with sound enabled')
    else assert.equal(bench.transients,0)
    assert(bench.pressToDrawMs!==null)
    assert(bench.still.draws<=1)
    assert(bench.drag.draws>8 && bench.cloud.draws>5 && bench.zoom.draws>8 && bench.series.draws>12)
    assert.match(await loc('.bl-lab').innerText(),/23\.93 mg/)
    if (weak) assert.equal(bench.endQuality,'low')
    await close(page)
  }
} finally {
  console.log('issues',report.errors.slice(0,4),'analytics',report.reporting,'outside',[...new Set(report.external)])
  await browser.close()
  await save()
}
assert.equal(report.errors.length,0)
assert.equal(report.external.length,0)
