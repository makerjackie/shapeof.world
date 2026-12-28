import assert from 'node:assert/strict'
import { launch,prepare,openWorld,shot,rects,report,traffic,issues } from './browser.mjs'
const browser=await launch(), results={}, frames={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,phone-en,panel-zh,small-en,wide-en,short-zh,laptop-en,mini-zh').split(',')
async function exercise(device,lang) {
  const key=device+'-'+lang
  const stats=results[key]={scenes:[],warnings:[],exposed:[]}
  const touch=!['desktop','laptop','widescreen'].includes(device)
  const page=await prepare(browser,device,{lang,muted:true,reduced:true,weak:device==='small'})
  const q=s=>page.locator(s)
  const tap=(s,i=0)=>touch?q(s).nth(i).tap():q(s).nth(i).click()
  const wait=ms=>page.waitForTimeout(ms)
  const text=s=>q(s).innerText()
  const label=s=>new RegExp(lang==='en'?s.en:s.zh)
  const mode=i=>q('.ds41[data-depth="'+i+'"]').waitFor({state:'visible'})
  const state=()=>new URL(page.url()).searchParams.get('s')||''
  const view=async i=>{await tap('.ds-depth-views .wk-tabs button',i-1);await mode(i)}
  const zoom=()=>tap('.ds41-tools .wk-tools button')
  const inspect=async name=>{
    await shot(page,key+'-'+name,180)
    const r=frames[key+'-'+name]=await rects(page)
    const collisions=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.ds-bench button,.ds-bench input,.ds-caption button,.ds41-tools .wk-round')]
      return nodes.filter(n=>n.clientWidth && !n.disabled).filter(n=>{
        const a=n.getBoundingClientRect(),target=document.elementFromPoint(a.left+a.width*.5,a.top+a.height*.5)
        return !n.contains(target)
      }).map(n=>n.className+' '+n.textContent.slice(0,20))
    })
    assert.doesNotMatch(r.text,/undefined|NaN|Infinity/)
    if(lang==='en')assert.doesNotMatch(r.text,/[\u4e00-\u9fff]/u)
    if(r.overflow.length||r.scene[3]<85||collisions.length)stats.warnings.push([name,r.scene[3],r.overflow,collisions])
    stats.scenes.push(r.scene[3])
    return r
  }
  const expectPattern=async(s,re)=>assert.match(await text(s),re)
  page.setDefaultTimeout(6900)
  try{
    await openWorld(page,lang)
    await tap('.ds-enter-machine')
    await tap('.ds-enter-depth')
    await mode(1)
    const original=await inspect('01-input')
    const initial=lang==='zh'?'皮':'upstream'
    const intervention=lang==='zh'?/30\.5%/:/6\.8%/
    await expectPattern('.ds-depth-score',label({zh:'皮[\\s\\S]*55\\.2%',en:'upstream[\\s\\S]*36\\.6%'}))
    assert.equal(await q('.ds-branches button').count(),7)
    assert.equal(await q('.ds-branches [aria-pressed=true]').getAttribute('data-branch'),lang==='zh'?'62':'384')
    await tap('.ds-mute-expert')
    await inspect('02-cut')
    await expectPattern('.ds-depth-score',intervention)
    await zoom()
    await inspect('03-cut-large')
    await zoom()
    await wait(250)
    const url=page.url()
    stats.exposed.push(state())
    await page.reload({waitUntil:'domcontentloaded'})
    await mode(1)
    await expectPattern('.ds-depth-score',intervention)
    assert.equal(page.url(),url)
    const slider=q('.ds-bench .wk-transport input')
    await slider.fill('0')
    await expectPattern('.ds-caption',/Δ.*0/)
    for (const n of [1,2,8,14,19,20,24,28,36,39]) {
      await slider.fill(String(n))
      await expectPattern('.ds-caption',new RegExp('L'+n))
      await expectPattern('.ds-depth-score',intervention)
      assert.equal(await q('.ds-branches [data-off]').count(),n===(lang==='zh'?2:1)?1:0)
    }
    await inspect('04-downstream')
    await view(2)
    await inspect('05-branch')
    await tap('.ds-branches button',3)
    await tap('.ds-unmute-expert')
    await expectPattern('.ds-depth-score',new RegExp(initial))
    await tap('.ds-other-sentence')
    await mode(1)
    await inspect('06-pair')
    assert.equal(await q('.ds-other-sentence').getAttribute('aria-pressed'),'true')
    await tap('.ds-depth-context .wk-tabs button',1)
    await expectPattern('.ds-depth-score',label({zh:'品牌[\\s\\S]*59\\.6%',en:'branch[\\s\\S]*34\\.4%'}))
    await tap('.ds-other-sentence')
    await view(3)
    await inspect('07-output')
    await tap('.ds-deep-words button',0)
    await q('.ds-bench .ds-range input').fill('12')
    await inspect('08-manual')
    await expectPattern('.ds-depth-append',label({zh:'派',en:'downstream'}))
    await tap('.ds-depth-append')
    await mode(1)
    await inspect('09-feedback')
    await expectPattern('.ds-depth-token',label({zh:'派',en:'downstream'}))
    await tap('.ds41-tools .wk-tools button',1)
    await mode(3)
    await tap('.ds-draw-mode')
    await wait(220)
    stats.exposed.push(state())
    await tap('.ds-end-depth')
    await q('.ds-budget').waitFor()
    await tap('.ds-jump [data-unit="17"]')
    await tap('.ds-enter-depth')
    await mode(1)
    assert.equal(await slider.inputValue(),'14')
    await inspect('10-persist')
    assert.ok(original.scene[3]>0)
    console.log(key,Math.min(...stats.scenes),JSON.stringify(stats.warnings).slice(0,500))
  }catch(e){
    console.error(key,'failed',state(),e.message.slice(0,450))
    await shot(page,key+'-error')
    throw e
  }finally{await page.context().close()}
}
try{for(const row of layouts)await exercise(...row.split('-'))}
finally{await report({frames,results});await browser.close()}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
