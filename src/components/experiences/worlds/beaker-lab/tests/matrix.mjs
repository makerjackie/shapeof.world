/** Fit one set of real controls through small, large and rotated viewports. */
import { host, open, shot, close, report, save } from './browser.mjs'
import assert from 'node:assert/strict'

const browser = await host(process.env.QA_BROWSER)
const sizes = process.argv.slice(2).map(s=>s.split('x').map(Number))
if (!sizes.length) sizes.push([320,568],[568,320],[375,667],[667,375],[390,844],[844,390],[768,1024],[1024,768],[1280,720])
const locales = process.env.QA_LANG ? [process.env.QA_LANG] : ['zh','en']
const states = {
  opening:'step:snow',
  first:'step:snow,a:n1,x:-0.32,age:1.32,hold:1',
  manual:'step:snow,a:n1x12,age:1.32,hold:1',
  calcium:'step:snow,a:n1x8~c1x12,feed:calcium,age:1.32,hold:1',
  tinyDelta:'step:snow,a:n1x32~n0.05,ml:0.05,age:1.32,hold:1',
  solid:'step:ions,a:n1,p:1,track:Ca',
  pair:'step:limit,pair:snapshot,start:n1,a:n1x11,age:0.6,ref:1.32,hold:1',
  glass:'step:supply,pair:snapshot,start:n1,a:n1x11~c1x3,x:0.32,age:1,ref:1.32,hold:1',
  gas:'step:balance,a:a1x3,age:3,hold:1',
  ph:'step:ph,a:o1x8,age:3,hold:1',
  blank:'step:blank,a:w5x4,age:2,hold:1',
}
const names = process.env.QA_STATES?.split(',') ?? Object.keys(states)
report.fits=[]
async function view(page,locale,label,w,h){
  await page.setViewportSize({width:w,height:h})
  await page.waitForTimeout(145)
  const key = locale+'-'+w+'x'+h+'-'+label
  const result=await page.locator('.bl-lab').evaluate(el=>{
    const issues=[], hits=[]
    const read = x=>el.querySelector(x)?.getBoundingClientRect()
    const overlap=(a,b)=> a && b && Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>2 &&
      Math.min(a.right,b.right)-Math.max(a.x,b.x)>2
    for(const selector of ['.wk-title','.bl-tracks','.wk-transport','.wk-card','.bl-sample','.bl-swap .wk-tabs','.bl-alert span','.bl-state']){
      const box=read(selector)
      if (!box?.width || !box?.height) continue
      if (box.y<-1 || box.x<-1 || box.right>innerWidth+1 || box.bottom>innerHeight+1) issues.push(['bounds',selector])
      for(const target of ['.wk-steps','.wk-tools','.bl-tracks','.bl-alert span']) {
        if (target!==selector && overlap(box,read(target))) issues.push(['overlap',selector,target])
      }
    }
    const box=el.querySelector('.wk-card')
    if(box && box.scrollWidth>box.clientWidth+2) issues.push(['overflow',box.scrollWidth,box.clientWidth])
    const body=box?.querySelector('.wk-card-body')
    if(body && body.scrollWidth>body.clientWidth+2) issues.push(['card body overflow',body.scrollWidth,body.clientWidth])
    if(body && body.clientHeight<60) issues.push(['insufficient card space',body.clientHeight])
    for(const control of el.querySelectorAll('button:not([disabled]),select,input,summary')) {
      if (control.closest('.wk-steps-tabs')) continue
      let {x,y,width:w,height:h}=control.getBoundingClientRect()
      if(!w || !h || getComputedStyle(control).visibility==='hidden') continue
      const cap=control.getAttribute('aria-label') || control.innerText
      // The card header stays fixed. For controls below the fold, verify
      // that the actual scroll container can bring each target into reach.
      const start = body?.scrollTop ?? 0
      if (body?.contains(control)) {
        const area = body.getBoundingClientRect()
        if (y<area.top || y+h>area.bottom) {
          body.scrollTop += y+h/2-area.top-area.height/2
          y=control.getBoundingClientRect().y
          if (y<area.top-1 || y+h>area.bottom+1) issues.push(['clipped after scroll',cap])
        }
      }
      const top=document.elementFromPoint(x+w/2,y+h/2)
      hits.push([cap,...[x,y,w,h].map(Math.round)])
      if(!control.contains(top)) issues.push(['blocked',cap,top?.closest('button,[class]')?.className?.toString(),...[x,y,w,h].map(Math.round)])
      if(body) body.scrollTop=start
    }
    if (el.dataset.lang==='en' && /\p{Script=Han}/u.test(el.innerText)) issues.push(['untranslated'])
    return {issues,hits,width:innerWidth,height:innerHeight}
  })
  report.fits.push({key,...result})
  if (result.issues.length || process.env.QA_ALL_SHOTS || [320,568,375,667,1024].includes(w)) await shot(page,key)
}
try {
  for (const locale of locales) {
    // Use the same document through each resize and rotation.
    const page=await open(browser,{locale,width:390,height:844,reduce:true,query:'quality=low'})
    for(const name of names) {
      if (name!=='opening') {
        const params=new URL(page.url())
        params.searchParams.set('s',states[name])
        await page.evaluate(href=>{
          history.pushState({...history.state,beakerLab:undefined},'',href)
          window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}))
        },params.href)
        await page.locator('.bl-lab[data-state="'+states[name].match(/step:(\w+)/)[1]+'"]').waitFor()
      }
      for(const [w,h] of sizes) await view(page,locale,name,w,h)
      if (name==='first' || name==='pair' || name==='solid') {
        const controls = page.locator(name==='solid'?'.bl-tracks .wk-round':'.wk-tools .wk-round')
        for (const [label,i] of name==='first' ? [['feed',0],['facts',4]] : name==='pair' ? [['compare',3]] : [['detail',0]]) {
          await controls.nth(i).click()
          await page.locator('.wk-card').waitFor()
          for(const [w,h] of sizes) await view(page,locale,label,w,h)
          await page.locator('.wk-card-head button').click()
        }
      }
      console.log('fit',locale,name,report.fits.length,'screens',report.fits.filter(r=>r.issues.length).length,'flagged')
      await save()
    }
    await close(page)
  }
} finally {
  const flagged=report.fits.filter(r=>r.issues.length).map(({key,issues})=>[key,issues])
  console.log('flagged',JSON.stringify(flagged.slice(0,12)),'console',report.errors.slice(0,3),'outside',report.external.slice(0,3))
  await browser.close()
  await save()
}
assert(!report.errors.length && !report.external.length && !report.fits.some(r=>r.issues.length))
