/** Each case gets a fresh browser process. We time the first drawing opportunity
 * after the gesture, the audio constructor and the first scheduled transient.
 * No microphone access, device selection, replay or system output capture.
 */
import assert from 'node:assert/strict'
import { host, open, close, report, save } from './browser.mjs'

function probe(mode) {
  const Native=window.AudioContext
  const canSwitch=typeof Native.prototype.setSinkId==='function'
  const s=window.labCold={
    canSwitch, states:[], before:0, down:0, frame:0, init:[], starts:[], routed:[], closed:0, nonDefault:false,
  }
  const elapsed=()=>+(performance.now()-s.down).toFixed(1)
  window.addEventListener('pointerdown',()=>{
    s.down=performance.now()
    requestAnimationFrame(()=>{ s.frame=elapsed() })
  },{capture:true,once:true})
  window.AudioContext=class extends Native {
    constructor(options) {
      if(!s.down)s.before++
      const at=performance.now()
      super(options)
      s.init.push({ms:+(performance.now()-at).toFixed(1), silent:options?.sinkId?.type==='none',state:this.state})
      this.addEventListener('statechange',()=>s.states.push([elapsed(),this.state]))
    }
    async close() {
      await super.close()
      s.closed++
    }
  }
  if(canSwitch) {
    const set=Native.prototype.setSinkId
    Object.defineProperty(window.AudioContext.prototype,'setSinkId',{value:mode==='legacy'?undefined:
      async function(id) {
        if(id!=='') { s.nonDefault=true; throw Error('Unexpected audio device') }
        if(mode==='rejected') throw new DOMException('Test denial','NotAllowedError')
        if(mode==='hidden') await new Promise(resolve=>window.continueRoute=resolve)
        await set.call(this,id)
        s.routed.push({ms:elapsed(),default:this.sinkId==='',state:this.state})
      }})
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args) {
    s.starts.push({ms:elapsed(),afterDefault:!this.context.sinkId})
    return start.apply(this,args)
  }
}

const engine=process.env.QA_BROWSER || 'chrome'
report.cold=[]
const options=process.argv.slice(2)
if(!options.length) options.push('native','short','instant','legacy','rejected','hidden')
for(const mode of options) {
  const browser=await host(engine)
  try {
    const instant=['instant','hidden'].includes(mode)
    const page=await open(browser,{muted:false,reduce:mode==='short',query:instant?'s=step:snow,a:n1,age:1.32,hold:1':'',
      beforeNavigate:p=>p.addInitScript(probe,mode)})
    page.setDefaultTimeout(8000)
    const snapshot=()=>page.evaluate(()=>window.labCold)
    const initial=await snapshot()
    assert.equal(initial.init.length,0)
    assert.equal(initial.starts.length,0)
    if(instant) await page.locator('.wk-tools').getByRole('button',{name:'复位',exact:true}).click()
    else await page.locator('.wk-title .wk-action').click()
    let didHide=false
    if(mode==='hidden') {
      // Hold only the asynchronous route. Hide the world before it resolves.
      const pending=await page.evaluate(()=>{
        if(!window.continueRoute)return false
        window.dispatchEvent(new PageTransitionEvent('pagehide'))
        window.continueRoute()
        return true
      })
      if(pending) {
        didHide=true
        await page.waitForTimeout(500)
        assert.equal((await snapshot()).starts.length,0)
        await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')))
        await page.waitForTimeout(150)
        assert.equal((await snapshot()).starts.length,0)
        await page.locator('.wk-title .wk-action').click()
      }
    }
    if(!instant || didHide) await page.locator('.bl-lab[data-paused]').waitFor()
    await page.waitForTimeout(650)
    const s={mode,didHide,version:browser.version(),...await snapshot()}
    console.log(JSON.stringify(s))
    report.cold.push(s)
    await save()
    assert.equal(s.before,0)
    assert(s.frame>0)
    assert.equal(s.nonDefault,false)
    assert(s.init.length>0 && s.init.length<=2)
    assert(s.starts.length===1 && s.starts[0].afterDefault,mode+' should play exactly once on default output')
    if(s.init[0].silent) {
      if(mode==='hidden') assert.equal(didHide,true)
      if(mode==='rejected') {
        assert.equal(s.closed,1)
        assert.equal(s.init[1].silent,false)
      } else assert.equal(s.routed[0]?.default,true)
    }
    await close(page)
  } finally { await browser.close(); await save() }
}
assert.deepEqual(report.errors,[])
assert.deepEqual(report.external,[])
assert.deepEqual(report.reporting,[])
