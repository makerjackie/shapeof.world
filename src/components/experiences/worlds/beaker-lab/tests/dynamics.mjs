/** Compare output energy with identical variant seeds. Offline Web Audio only.
 * sound.mjs separately tests the live gesture, mute and background path.
 */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { host, out } from './browser.mjs'

await mkdir(out, { recursive: true })
const result = await build({
  configFile:false, publicDir:false, logLevel:'error',
  build:{ write:false, minify:false,
    lib:{entry:resolve(import.meta.dirname,'../glass/sound.ts'),name:'BeakerSound',formats:['iife']} },
})
const code = (Array.isArray(result)?result[0]:result).output.find(chunk=>chunk.type==='chunk').code
const browser = await host(process.env.QA_BROWSER || 'chrome')
const issues = []
try {
  const page = await browser.newPage()
  page.on('pageerror', e=>issues.push(e.message))
  await page.route('**/*', route=>route.abort())
  await page.addScriptTag({ content:code })
  const data = await page.evaluate(async()=>{
    const native = window.AudioContext
    const cases=[]
    try {
      for(const rate of [44100,48000]) {
        for(const kind of ['drop','glass','stir','bubble','zoom']) {
          const render = async (intensity,pan=0,muted=false) => {
            // Only replace the destination and clock in this short-lived page.
            const ac = new OfflineAudioContext(2,Math.round(rate * 1.25),rate)
            // Offline contexts start suspended until rendering is requested.
            // Expose a ready scheduling clock, retaining native buffers, gains
            // and oscillators. The live route is tested by cold-audio.mjs.
            const schedule = new Proxy(ac, { get(target, key) {
              if(key==='state')return 'running'
              if(key==='close')return async()=>{}
              const value=target[key]
              return typeof value==='function'?value.bind(target):value
            } })
            window.AudioContext = function(){return schedule}
            const player = window.BeakerSound.createSound()
            player.unlock()
            player.mute(muted)
            player.play({kind,intensity,pan})
            const wave = await ac.startRendering()
            player.dispose()
            const energy = []
            let peak=0,tail=0
            for(let i=0;i<2;i++) {
              const ch=wave.getChannelData(i)
              let sum=0
              for(let j=0;j<ch.length;j++) {
                const n=Math.abs(ch[j])
                if(!Number.isFinite(n)) throw Error('Nonfinite output')
                sum+=n*n
                peak=Math.max(peak,n)
                if(j>ch.length-rate*.05) tail=Math.max(tail,n)
              }
              energy.push(Math.sqrt(sum/ch.length))
            }
            return {energy,peak,tail,rms:Math.hypot(...energy)/Math.SQRT2}
          }
          const low = await render(.18), high = await render(.88)
          const left = await render(.72,-.8), right = await render(.72,.8)
          const muted = await render(1,0,true), zero = await render(0)
          cases.push({kind,rate,low,high,left,right,muted,zero})
        }
      }
    } finally { window.AudioContext=native }
    return cases
  })
  await writeFile(join(out,'report.json'),JSON.stringify({data,issues},null,2))
  for(const {kind,rate,low,high,left,right,muted,zero} of data) {
    const increase=20*Math.log10(high.rms/low.rms)
    console.log(rate,kind,'gain',increase.toFixed(2),'dB','peak',high.peak.toFixed(4))
    assert(low.rms>0 && increase>0,kind+' response')
    assert(high.peak<1 && left.peak<1 && right.peak<1)
    assert.equal(muted.peak,0)
    assert.equal(zero.peak,0)
    assert(left.energy[0]>left.energy[1] && right.energy[0]<right.energy[1])
    assert(high.tail<1e-5 && low.tail<1e-5,'event should finish in silence')
  }
  assert.deepEqual(issues,[])
} finally { await browser.close() }
