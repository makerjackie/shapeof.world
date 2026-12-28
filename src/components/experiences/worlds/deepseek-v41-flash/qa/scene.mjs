/** Isolated, deterministic camera comparisons. This fixture is never imported by the product. */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const folder = process.argv[2]
if (!folder) throw Error('Pass a directory for the comparison frames')
await mkdir(folder, {recursive:true})
const endpoint = 'http://127.0.0.1:47112'
const server = await createServer({configFile:false,server:{port:47112,host:'127.0.0.1',strictPort:true,hmr:false},optimizeDeps:{noDiscovery:true}})
let browser
const issues = [], frames = []
try {
  await server.listen()
  const args = ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']
  browser = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({args}))
  for (const [width,height,fallback] of [[900,700,false],[390,365,false],[900,700,true]]) {
    const page = await browser.newPage({ viewport:{width,height}, reducedMotion:'reduce',serviceWorkers:'block' })
    page.on('pageerror',e=>issues.push(e.message))
    page.on('console',c=>{ if (c.type()==='error') issues.push(c.text()) })
    await page.route('**/*',route=>{
      const url = new URL(route.request().url())
      if (url.origin!==endpoint || url.pathname.startsWith('/api/')) return route.abort()
      if (url.pathname==='/scene-qa') return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><body style="margin:0;background:#06131d"><main style="position:absolute;inset:0"></main></body>'})
      return route.continue()
    })
    if(fallback) await page.addInitScript(()=>{
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function(id,...args) { return id.startsWith('webgl') ? null : get.call(this,id,...args) }
    })
    await page.goto(endpoint+'/scene-qa?qa=1')
    await page.evaluate(async()=>{
      const dir='/src/components/experiences/worlds/deepseek-v41-flash/scene/'
      const { fixture } = await import(dir+'fixture.ts')
      const { mountScene } = await import(dir+'viewer.ts')
      window.qa = { fixture, view: mountScene(document.querySelector('main'),fixture('tokens')) }
    })
    for (const name of ['tokens','context','vision0','vision1','vision2','ced','sparse','moe','engram','sample']) {
      const data = await page.evaluate(async(name)=>{
        const stage = name.replace(/[012]$/,'')
        const lang = 'zh'
        window.qa.view.update({...window.qa.fixture(stage,lang),imageStep:Number(name.slice(-1))||0})
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        return {...document.querySelector('canvas').dataset}
      }, name)
      const file = (fallback?'soft-':width+'-')+name+'.png'
      await page.screenshot({path:join(folder,file)})
      frames.push({file,...data})
    }
    await page.evaluate(()=>window.qa.view.dispose())
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
  await writeFile(join(folder,'results.json'), JSON.stringify({issues,frames}, null, 2))
}
console.log({issues,frames:frames.length,renderers:[...new Set(frames.map(f=>f.renderer))]})
if(issues.length) process.exitCode = 1
