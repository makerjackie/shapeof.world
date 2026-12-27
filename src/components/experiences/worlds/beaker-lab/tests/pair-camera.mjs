/** Observe the actual Canvas transform used to draw a phone's A and B.
 * Equal scales matter more than equal DOM boxes for a comparison. */
import assert from 'node:assert/strict'
import { host, open, shot, close, report, save } from './browser.mjs'
const browser=await host(process.env.QA_BROWSER)
function measure() {
  const ctx = CanvasRenderingContext2D.prototype
  const scale = ctx.scale
  ctx.scale=function(x,y){
    if(this.canvas.classList.contains('bl-stage') && x===y && x>.06 && x<1) {
      const t=this.getTransform()
      const cx=t.e/t.a, bottom=t.f/t.d
      if(Math.abs(cx-innerWidth*.5)<1 && bottom>innerHeight*.33 && bottom<innerHeight) {
        window.labProjection=[cx,bottom,x*1000].map(n=>Math.round(n*100)/100)
      }
    }
    return scale.call(this,x,y)
  }
}
const recipes={
  limit:'step:limit,pair:snapshot,start:n1,a:n1x11,age:1.32,ref:1.32,hold:1',
  supply:'step:supply,pair:snapshot,start:n1,a:n1x11~c1x3,age:1.32,ref:1.32,hold:1',
  balance:'step:balance,pair:snapshot,start:a1x3,age:11,ref:1.32,hold:1',
  dilute:'step:dilute,pair:snapshot,start:o1x8,a:w5x4,age:6,ref:3,hold:1',
  openB:'step:limit,pair:snapshot,cup:B,start:n1,a:n1x11,age:1.32,ref:1.32,hold:1',
  split:'step:snow,pair:split,start:n1,a:n1x3,b:w5,age:1.32,ref:4,hold:1',
}
report.pairs=[]
try {
  for (const locale of ['zh','en']) {
    const page=await open(browser,{width:390,height:844,mobile:true,locale,reduce:true,before:measure})
    for (const [key,value] of Object.entries(recipes)) {
      const url=new URL(page.url())
      url.searchParams.set('s',value)
      await page.evaluate(href=>{
        history.pushState({...history.state,beakerLab:undefined},'',href)
        window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}))
      },url.href)
      const tabs=page.locator('.bl-swap .wk-tabs button')
      const row={locale,key,order:key==='openB'?'B A B':'A B A'}
      const first = key === 'openB' ? 1 : 0
      for(const [n,id] of [[first,'A'],[1-first,'B'],[first,'again']]) {
        if(id!=='A') await tabs.nth(n).tap()
        await page.locator('.bl-lab[data-cup="'+(n?'B':'A')+'"]').waitFor({timeout:5800})
        await page.waitForTimeout(310)
        row[id]=await page.evaluate(()=>window.labProjection)
        assert(row[id])
        if(id!=='again' && (key==='limit' || key==='balance')) await shot(page,locale+'-'+key+'-'+id)
      }
      report.pairs.push(row)
      console.log(JSON.stringify(row))
      await save()
    }
    await close(page)
  }
} finally {
  await browser.close()
  await save()
}
for(const {A,B,again,key} of report.pairs) {
  for(let j=0;j<3;j++){
    assert(Math.abs(A[j]-B[j])<=1,key+' camera changes on B')
    assert(Math.abs(A[j]-again[j])<=1,key+' return camera drift')
  }
}
assert(!report.errors.length && !report.external.length && !report.reporting.length)
