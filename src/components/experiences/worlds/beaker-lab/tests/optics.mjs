/**
 * Deterministic, UI-free camera checks. Uses an in-memory bundle, with no
 * network, analytics or local server. Run from the repository root.
 * node .../tests/optics.mjs $OUTPUT [micro|glass|all]
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'vite'

const out = resolve(process.argv[2])
const mode = process.argv[3] || 'all'
await mkdir(out, { recursive: true })
const root = resolve(import.meta.dirname, '..')
const entry = resolve(root, 'optics-fixture.js')
const module = name => JSON.stringify(join(root, name))
const source = `
import { Runner } from ${module('runner.ts')}
import { frameFor } from ${module('layout.ts')}
import { prepare, commit, elapse } from ${module('bench.ts')}
import { createMicro } from ${module('micro/index.ts')}
${mode === 'micro' ? 'const createGlass=()=>null' : 'import {createGlass} from ' + module('glass/index.ts')}
const micro = createMicro(), glass = createGlass()
const canvas = document.querySelector('canvas')
window.picture = ({ experiment, n, age, progress, zoom=1, quality='high', stir=false, dual=false, half=false, aim=.12 }) => {
  const runner = new Runner()
  runner.enter(experiment)
  let b = prepare(experiment)
  for(let i=0;i<n;i++){
    b=commit(elapse(b,.48),{type:'add',cup:'A',ml:1,reagent:runner.state.reagent,x:aim})
    if(dual && !i) b=commit(elapse(b,1.2),{type:'snapshot'})
  }
  if(half) b=commit(b,{type:'split'})
  if(stir) b=commit(b,{type:'stir',cup:'A'})
  runner.state.bench=elapse(b,age)
  runner.state.aim=aim
  if(progress!==undefined) {
    runner.zoom(true)
    Object.assign(runner.state.lens,{zoom,progress,time:progress*5.6,playing:false})
  }
  const frame=frameFor(runner,{width:innerWidth,height:innerHeight,dpr:1,locale:'zh',quality,clean:false})
  if(canvas.width!==innerWidth || canvas.height!==innerHeight){canvas.width=innerWidth;canvas.height=innerHeight}
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,innerWidth,innerHeight)
  const t=performance.now()
  if(frame.lens.zoom<.92) glass?.draw(ctx,frame)
  if(frame.lens.zoom>0) micro.draw(ctx,frame)
  return {ms:performance.now()-t,solid:frame.active.solid,gas:frame.active.gas,ph:frame.active.ph}
}
window.finish=()=>{glass?.dispose();micro.dispose()}
`
const result = await build({
  configFile: false, logLevel: 'warn', define: { 'import.meta.env.DEV': 'true' },
  build: { write: false, minify: false, lib: { name: 'Optics', entry, formats: ['iife'] } },
  plugins: [{ name: 'standalone-fixture', resolveId(id) { if (id === entry) return id }, load(id) { if (id === entry) return source } }],
})
const bundle = (Array.isArray(result) ? result[0] : result).output.find(chunk => chunk.type === 'chunk')
const browser = await chromium.launch()
const summary = []
try {
  const page = await browser.newPage()
  page.on('pageerror', error => { throw error })
  await page.route('**/*', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<body style="margin:0;background:#07111a"><canvas></canvas></body>' }))
  const micro = [
    ['ion-before', 'snow', 1, 1.32, 0], ['ion-bind', 'snow', 1, 1.32, .53], ['ion-after', 'snow', 1, 1.32, 1],
    ['carbon-before','gas',3,2,0], ['carbon-middle', 'gas', 3, 2, .55], ['carbon-after', 'gas', 3, 2, 1],
    ['acid-ions', 'ph', 4, 1, .5], ['salt-ions', 'blank', 4, 1, .65],
  ]
  const glass = [
    ['clear','snow',0,1], ['touch','snow',1,.12], ['snow-early','snow',1,.52],
    ['snow','snow',1,1.32], ['snow-3s','snow',1,3], ['settle','snow',8,14],
    ['snow-low','snow',1,1.32,undefined,{quality:'low'}], ['more','snow',10,1.2],
    ['stir','snow',4,.6,undefined,{stir:true}], ['half','snow',2,.6,undefined,{stir:true,half:true}], ['gas','gas',3,1.1], ['acid','ph',0,1],
    ['tint','ph',6,.4], ['base','ph',9,2], ['compare','snow',12,1.1,undefined,{dual:true}],
    ['side','snow',1,1.32,undefined,{aim:.3}], ['fall-5','snow',8,5], ['fall-8','snow',8,8], ['fall-12','snow',8,12],
    ['zoom','snow',1,1.32,.3,{zoom:.47}], ['zoom-2','snow',1,1.32,.3,{zoom:.75}],
  ]
  {
    await page.goto('http://127.0.0.1/beaker-lab?qa=1')
    await page.addScriptTag({ content: bundle.code })
    const cases = mode === 'glass' ? glass : mode === 'micro' ? micro : [...glass, ...micro]
    for (const [width,height] of [[1440,900],[390,844]]) {
      await page.setViewportSize({ width, height })
      for (const [tag,experiment,n,age,progress,rest] of cases) {
        const name = ['scene', width, tag].join('-')
        const data = await page.evaluate(options => window.picture(options), { experiment, n, age, progress, ...rest })
        await page.screenshot({path:join(out,name+'.png')})
        if (width > 600) await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:91})
        summary.push({name,...data})
      }
    }
    if(mode !== 'micro') {
      await page.setViewportSize({width:1440,height:900})
      for(const quality of ['high','low']) {
        const costs = await page.evaluate(quality => Array.from({length:31},(_,i)=>window.picture({experiment:'snow',n:12,age:.18+i/30,quality}).ms), quality)
        const sorted=costs.slice(1).sort((a,b)=>a-b)
        summary.push({name:'CPU draw after 12 doses',quality,costs,median:sorted[15],p95:sorted[28]})
        console.log('Same scene draw only, median and p95', quality, sorted[15],sorted[28])
      }
    }
    await page.evaluate(()=>window.finish())
  }
} finally {
  await browser.close()
}
await writeFile(join(out,'metrics.json'), JSON.stringify(summary, null, 2))
console.log(summary.length + ' camera checks in ' + out)
