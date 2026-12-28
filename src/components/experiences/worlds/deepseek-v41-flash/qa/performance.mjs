/** End-to-end timing in the real world shell. Local QA only, not a device benchmark. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, report, issues, traffic } from './browser.mjs'

const browser=await launch()
const cases={}
function monitor(){
  const data=window.perf12={first:0,mounted:0,painted:0,lastDraw:0,long:[],events:0,hidden:[],misses:0}
  const now=()=>performance.now()
  const see=new MutationObserver(()=>{
    if (!document.querySelector('.ds41 canvas')) return
    data.mounted=now()
    see.disconnect()
  })
  see.observe(document,{subtree:true,childList:true})
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(list=>{
      for(const e of list.getEntries()) data.long.push([e.startTime,e.duration])
    }).observe({type:'longtask',buffered:true})
  }
  const mark=(proto,name)=>{
    const original=proto[name]
    proto[name]=function(...args){
      const result=original.apply(this,args)
      if(this.canvas?.dataset?.renderer && this.canvas.isConnected) {
        if(!data.first) data.first=now()
        if(now()-data.lastDraw>1.5) {data.painted++;data.lastDraw=now()}
      }
      return result
    }
  }
  // One viewport call per WebGL render and one clear per software render.
  mark(WebGL2RenderingContext.prototype,'viewport')
  mark(CanvasRenderingContext2D.prototype,'clearRect')
  addEventListener('input',e=>{if(e.target.matches('.ds41 input[type=range]')) data.events++},true)
  document.addEventListener('visibilitychange',()=>data.hidden.push([document.visibilityState,now(),data.painted]))
}

const percentiles=values=>{
  if(!values.length)return {}
  values=values.slice().sort((a,b)=>a-b)
  const q=n=>+values[Math.min(Math.floor(n*values.length),values.length-1)].toFixed(2)
  return {n:values.length,p50:q(.5),p95:q(.95),p99:q(.99),worst:q(1),over50:values.filter(x=>x>=50).length}
}
async function scene(device,weak=false){
  const page=await prepare(browser,device,{muted:true,weak,lang:'zh',dpr:device==='desktop'?1:2})
  page.setDefaultTimeout(8400)
  await page.addInitScript(monitor)
  const key=device+(weak?'-soft':'')
  const stats=cases[key]={drags:{},heap:[],boot:[]}
  const q=s=>page.locator(s)
  const pause=ms=>page.waitForTimeout(ms)
  const cdp=await page.context().newCDPSession(page)
  const tap=(sel,n=0)=>q(sel).nth(n).click()
  const tab=n=>tap('.wk-steps-tab > button',n)
  const reset=()=>tap('.ds41-tools .wk-tools button:nth-last-child(2)')
  const advance=()=>tap('.wk-next')
  async function stage(s){
    await q('.ds41[data-at="'+s+'"]').waitFor()
  }
  async function heap(label){
    await cdp.send('HeapProfiler.collectGarbage')
    const js=await cdp.send('Runtime.getHeapUsage')
    const counters=await cdp.send('Memory.getDOMCounters')
    const frame=await page.evaluate(()=>({
      renderer:document.querySelector('.ds41 canvas')?.dataset.renderer,
      canvases:document.querySelectorAll('.ds41 canvas').length,
      dialogs:document.querySelectorAll('dialog[open]').length,
      quality:document.querySelector('.ds41 canvas')?.dataset.quality,
    }))
    assert.equal(frame.canvases,1)
    assert.equal(frame.dialogs,0)
    stats.heap.push({label,jsMiB:+(js.usedSize/1048576).toFixed(2),buffersMiB:+((js.backingStorageSize||0)/1048576).toFixed(2),...counters,...frame})
  }
  async function boot(){
    await page.waitForFunction(()=>window.perf12.first>0)
    await pause(380)
    const data=await page.evaluate(()=>{
      const p=window.perf12
      const nav=performance.getEntriesByType('navigation')[0]
      const wall=x=>Math.round(x*10)/10
      const resource=performance.getEntriesByType('resource').filter(x=>x.name.includes('deepseek-v41-flash'))
      const canvas=document.querySelector('.ds41 canvas')
      const gl=canvas.dataset.renderer==='webgl2'?canvas.getContext('webgl2'):null
      const info=gl?.getExtension('WEBGL_debug_renderer_info')
      return {ua:navigator.userAgent,renderer:canvas.dataset.renderer,gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        responseMs:wall(nav.responseStart),domMs:wall(nav.domContentLoadedEventEnd),mountMs:wall(p.mounted),firstSceneDrawMs:wall(p.first),
        firstPaint:performance.getEntriesByType('paint').map(x=>[x.name,wall(x.startTime)]),
        sinceMountMs:wall(p.first-p.mounted),worldNamedResources:resource.length,bytes:resource.reduce((n,v)=>n+v.transferSize,0),
        resolution:[canvas.width,canvas.height],mainThreadOver50:p.long.length}
    })
    stats.boot.push(data)
  }
  async function measure(label,action) {
    await pause(320)
    await page.evaluate(()=>{
      const run=window.measure12={times:[],draw:[],start:performance.now(),events:window.perf12.events}
      const tick=()=>{
        run.times.push(performance.now())
        run.draw.push(window.perf12.lastDraw)
        if(run.times.length<360) run.handle=requestAnimationFrame(tick)
      }
      run.handle=requestAnimationFrame(tick)
    })
    await action()
    const points=await page.evaluate(()=>{
      cancelAnimationFrame(window.measure12.handle)
      const {events,times,draw,start}=window.measure12
      return {times,draw:[...new Set(draw.filter(d=>d>=start))],events:window.perf12.events-events,
        long:window.perf12.long.filter(e=>e[0]>=start), elapsed:performance.now()-start}
    })
    const intervals=a=>a.slice(1).map((t,i)=>t-a[i])
    stats.drags[label]={rAF:percentiles(intervals(points.times)),paint:percentiles(intervals(points.draw)),events:points.events,
      over50:points.long.length,elapsedMs:Math.round(points.elapsed)}
    console.log(key,label,JSON.stringify(stats.drags[label]))
    assert.ok(points.times.length>9 && points.draw.length>7,'enough intervals to describe '+label)
  }
  async function dragCanvas() {
    const box=await q('.ds41 canvas').boundingBox()
    const x=box.x+box.width*.43,y=box.y+box.height*.48
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+box.width*.24,y+box.height*.095,{steps:37})
    await page.mouse.move(x-24,y-28,{steps:39})
    await page.mouse.up()
  }
  async function sweep(n=0){
    const b=await q('.ds-bench input[type=range]').nth(n).boundingBox()
    const y=b.y+b.height/2
    await page.mouse.move(b.x+10,y)
    await page.mouse.down()
    await page.mouse.move(b.x+b.width-10,y,{steps:55})
    await page.mouse.move(b.x+b.width*.36,y,{steps:25})
    await page.mouse.up()
  }
  try {
    await openWorld(page,'zh')
    await boot()
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('tokens')
    await boot()
    console.log(key,'boot',JSON.stringify(stats.boot))
    // Exercise the optional 40-layer path while it is still cold. Record
    // input-to-second-frame separately from the script navigation delay.
    const interact=selector=>page.evaluate(async sel=>{
      const target=document.querySelector(sel)
      if(!target)throw new Error('missing '+sel)
      const t=performance.now()
      target.click()
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      return +(performance.now()-t).toFixed(1)
    },selector)
    stats.foreground={}
    stats.foreground.narrow=await interact('.ds-start-depth')
    await q('.ds41[data-depth="1"]').waitFor()
    await measure('40-layers',()=>sweep())
    await tap('.ds-open-coordinate')
    await q('.ds-block-coordinate').waitFor()
    stats.foreground.cut=await interact('.ds-block-coordinate')
    await q('.ds-bench .ds-ripple').waitFor()
    await tap('.ds-bench .ds-ripple')
    await tap('.ds-bench .ds-open-gap')
    await q('.ds-gap-equation').waitFor()
    await measure('gap',dragCanvas)
    await tap('.ds-first-switch')
    await tap('.ds-open-signal')
    await q('.ds-walk-mode select').selectOption('1')
    await measure('signal-724',()=>sweep())
    await reset()
    await stage('tokens')
    stats.foreground.warm=[]
    for(let i=0;i<5;i++){
      stats.foreground.warm.push(await interact('.ds-start-depth'))
      await q('.ds-open-coordinate').waitFor()
      await tap('.ds-open-coordinate')
      await tap('.ds-block-coordinate')
      await tap('.ds-ripple')
      await tap('.ds-open-gap')
      await tap('.ds-gap-equation')
      await q('.ds-dialog .ds-revert').waitFor()
      await tap('.ds-dialog .wk-card-head button')
      await reset()
      await stage('tokens')
      if(i===0||i===4){
        await pause(400)
        await heap('depth-cycle-'+(i+1))
      }
    }
    console.log(key,'activation to second frame in ms',stats.foreground)
    if(process.env.DS12_ONLY_DEPTH==='1'){
      stats.complete=true
      return
    }
    await measure('orbit',dragCanvas)
    await q('.ds41 [role=img]').press('Home')
    await tap('.ds-sentence [data-end]')
    await tap('.ds-bench .wk-tabs button',1)
    await stage('context')
    await measure('prefix',()=>sweep())
    await reset()
    await stage('tokens')
    await tab(1)
    await stage('crop')
    await measure('crop',()=>sweep())
    await shot(page,key+'-crop',510)
    await advance()
    await stage('merge')
    await advance()
    await measure('patch',()=>sweep())
    await tab(2)
    await stage('machine')
    await measure('machine',()=>sweep())
    await tap('.ds-jump button[data-unit="17"]')
    await advance()
    await stage('board')
    await measure('board',()=>sweep())
    await advance()
    await stage('ced')
    await tap('.ds-bench .wk-tabs button',1)
    await measure('prefill',()=>sweep())
    await advance()
    await stage('sparse')
    await measure('sparse',()=>sweep())
    await measure('layers',()=>sweep(1))
    await shot(page,key+'-sparse',440)
    await tab(3)
    await stage('moe')
    await measure('bias',()=>sweep())
    await shot(page,key+'-moe',440)
    await advance()
    await stage('engram')
    await advance()
    await advance()
    await stage('flow')
    await measure('flow',()=>sweep())
    await tap('.ds-head')
    await stage('neurons')
    await measure('weight',()=>sweep(1))
    await measure('neurons',()=>sweep())
    await shot(page,key+'-network',440)
    await tab(4)
    await stage('sample')
    await measure('temperature',()=>sweep())
    await reset()
    await stage('tokens')
    await pause(420)
    await heap('initial')
    // Stay in the same document. One real UI command per animation frame probes fast taps.
    for(let i=1;i<=8;i++) {
      await page.evaluate(async()=>{
        const tick=()=>new Promise(res=>requestAnimationFrame(res))
        for(let step=0;step<27;step++){
          const button=document.querySelector('.wk-next')
          if(button.hasAttribute('data-leave')) throw new Error('Would navigate off this world during stress test')
          button.click()
          await tick()
        }
      })
      await q('.ds41[data-at=again][data-shown=true]').waitFor()
      await reset()
      await stage('tokens')
      if([1,2,4,6,8].includes(i)) {
        await pause(300)
        await heap('pass-'+i)
      }
    }
    console.log(key,'heap',stats.heap.map(h=>[h.label,h.jsMiB,h.buffersMiB,h.nodes,h.jsEventListeners]))
    await page.emulateMedia({reducedMotion:'reduce'})
    await q('.ds41 canvas[data-motion=reduced]').waitFor()
    await pause(350)
    const n=()=>page.evaluate(()=>window.perf12.painted)
    const before=await n()
    await pause(480)
    stats.pausedDraws=(await n())-before
    assert.equal(stats.pausedDraws,0,'reduced motion must rest')
    await advance()
    await pause(120)
    assert.ok(await n()>before,'redraw after input')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await q('.ds41 canvas[data-motion=live]').waitFor()
    await pause(180)
    stats.visibilitySimulation=await page.evaluate(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
      const count=()=>window.perf12.painted
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'})
      document.dispatchEvent(new Event('visibilitychange'))
      await wait(80)
      const a=count()
      await wait(340)
      const delta=count()-a
      delete document.hidden
      delete document.visibilityState
      document.dispatchEvent(new Event('visibilitychange'))
      await wait(230)
      return {hidden:delta,visible:count()-a,events:window.perf12.hidden}
    })
    assert.equal(stats.visibilitySimulation.hidden,0)
    assert.ok(stats.visibilitySimulation.visible>1)
    if(!weak) {
      const ok=await page.evaluate(()=>{
        const gl=document.querySelector('.ds41 canvas').getContext('webgl2')
        const lose=gl?.getExtension('WEBGL_lose_context')
        lose?.loseContext()
        return !!lose
      })
      assert.ok(ok)
      await q('.ds41 canvas[data-renderer=canvas2d]').waitFor()
      await stage('tokens')
      await advance()
      await stage('context')
      await shot(page,key+'-lost',610)
      stats.recovered=await q('.ds41 canvas').getAttribute('data-renderer')
      await heap('post-loss')
    }
    stats.complete=true
  } catch(e) {
    stats.error=e.stack
    console.log(key,e.message.slice(0,300))
    issues.push({key,error:e.message.slice(0,300)})
    await shot(page,key+'-error').catch(()=>{})
  } finally {await cdp.detach();await page.context().close()}
}

try {
  await scene('desktop')
  await scene('phone')
  await scene('short',true)
} finally {
  await report({cases})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
