/** QA never sends metrics. Scope the requests to this local development origin. */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, webkit, firefox } from 'playwright'
import { strict as assert } from 'node:assert'

export const origin = process.env.DS12_ORIGIN ?? 'http://127.0.0.1:47112'
export const id = 'deepseek-v41-flash'
export const devices = {
  desktop: {width:1440,height:900}, phone:{width:390,height:844}, wide:{width:844,height:390},
  small:{width:320,height:568}, short:{width:375,height:667}, tablet:{width:768,height:1024},
  laptop:{width:1280,height:720}, mini:{width:667,height:375}, compact:{width:360,height:640},
  widescreen:{width:1920,height:1080}, landscape:{width:740,height:360}, fold:{width:600,height:760}, panel:{width:606,height:630}, panelreal:{width:713,height:680},
}
export const logs = []
export const issues = []
export const traffic = { metrics:0, outside:0 }
export const folder = process.argv[2]
assert(folder, 'Specify the output directory')
await mkdir(folder, {recursive:true})
export async function launch() {
  if (process.env.DS12_BROWSER==='webkit') return await webkit.launch()
  if (process.env.DS12_BROWSER==='firefox') return await firefox.launch()
  const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  return await chromium.launch({channel:'chrome', args}).catch(() => chromium.launch({args}))
}
export async function prepare(browser, device='desktop', options={}) {
  const touch = !['desktop','laptop','widescreen'].includes(device)
  const ctx = await browser.newContext({
    viewport:devices[device], deviceScaleFactor:options.dpr ?? 1, isMobile:touch && browser.browserType().name() !== 'firefox', hasTouch:touch,
    locale:options.lang === 'zh' ? 'zh-CN' : 'en-US', serviceWorkers:'block',
    reducedMotion:options.reduced ? 'reduce':'no-preference',
  })
  await ctx.route('**/*',route => {
    const req=route.request(), u = new URL(req.url())
    if (u.pathname.startsWith('/api/event') || /analytics|beacon|telemetry/.test(u.hostname)) {
      traffic.metrics++
      return route.fulfill({ status:204 })
    }
    if (u.origin !== origin && !['data:','blob:'].includes(u.protocol)) { traffic.outside++; return route.abort() }
    return route.continue()
  })
  await ctx.addInitScript(({id,options,origin})=>{
    // Leaving the world must not touch storage on unrelated or opaque documents.
    if(location.origin !== origin) return
    if(!options.fresh) localStorage.setItem('oneworld.site-bgm.muted.v1',options.muted ? '1':'0')
    localStorage.setItem('oneworld.analytics.disabled','1')
    if(!options.fresh) localStorage.setItem('oneworld.guide.'+id+'.v1','done')
    if (options.weak) {
      Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2, configurable:true})
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl') ? null : get.call(this,type,...args)}
    }
  }, {id,options,origin})
  const page = await ctx.newPage()
  page.on('pageerror', e=>issues.push({device,error:e.stack?.slice(0,1000) || e.message}))
  page.on('console', c=>{
    if (['error','warning'].includes(c.type())) {
      const item = {device,level:c.type(),text:c.text().slice(0,600),url:c.location().url?.slice(0,220)}
      logs.push(item)
      if(c.type()==='error') issues.push(item)
    }
  })
  page.on('response',r=>{ if(r.status()>=400) logs.push({device,status:r.status(),url:r.url().slice(0,200)}) })
  return page
}
/** These checks are about the cutaway. Without a link the world opens on the five steps, see page/. */
export async function openWorld(page,lang,shared='at:tokens') {
  const search = new URLSearchParams({qa:'1',ghost:'0'})
  if(shared) search.set('s',shared)
  const url = origin + (lang==='zh'?'/zh/':'/') + id + '?' + search
  const response = await page.goto(url, {waitUntil:'domcontentloaded',timeout:90000})
  assert(response.ok(), 'world status '+response.status())
  await page.waitForSelector('.ds41 canvas[data-renderer]',{timeout:60000})
  await page.waitForFunction(()=>!!document.querySelector('.ds41 canvas')?.clientHeight)
}
export async function shot(page, name, wait=400) {
  if(wait) await page.waitForTimeout(wait)
  await page.screenshot({path:join(folder, name+'.jpg'), quality:88})
}
export function rects(page) {
  return page.evaluate(()=>{
    const get = name=>document.querySelector(name)
    const rect = name=>{
      const node = get(name)
      if(!node) return null
      const {x,y,width,height}=node.getBoundingClientRect()
      return [x,y,width,height,node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight].map(Math.round)
    }
    return {
      stage:get('.ds41').dataset.at, shown:get('.ds41').dataset.shown, renderer:get('.ds41 canvas').dataset.renderer,
      title:rect('.ds41 .wk-title'), bench:rect('.ds-bench'), scene:rect('.ds-viewport'),
      caption:rect('.ds-caption'), tools:rect('.ds41-tools'), column:rect('.ds-column'), guide:rect('.wk-steps'),
      extent:[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight],
      next:rect('.wk-next'), titleBottom:get('.ds41 .wk-title')?.getBoundingClientRect().bottom,
      overflow:[...document.querySelectorAll('.ds41 button, .ds41 label, .ds41 .wk-tabs, .ds41 .ds-runline, .ds41 .ds-measure')]
        .filter(n=>n.scrollWidth>n.clientWidth+3 && n.clientWidth && !n.matches('.wk-pin'))
        .map(n=>[n.className,n.textContent.slice(0,80),n.scrollWidth-n.clientWidth]),
      text:get('.ds41').innerText,
    }
  })
}
export async function report(data){
  await writeFile(join(folder,'report.json'),JSON.stringify({traffic,issues,logs,...data},null,2))
  console.log({issues:issues.length,logs:logs.length,traffic})
  if(issues.length) console.log(issues.slice(0,3))
}
