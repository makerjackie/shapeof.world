/** Switch context before interacting with the token. This is an independent
 * entry path through the neuron and layer controls, including phone gestures. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'

const browser=await launch(), frames={}, results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,phone-en,panel-zh,small-en,wide-en,laptop-en,phone-zh,mini-zh').split(',')
async function exercise(device,lang){
  const touch=!['desktop','laptop','widescreen'].includes(device)
  const key=device+'-'+lang, zh=lang==='zh'
  const page=await prepare(browser,device,{lang,muted:true,weak:device==='small',reduced:true})
  const q=s=>page.locator(s)
  const call=el=>touch?el.tap():el.click()
  const tap=(s,i=0)=>call(q(s).nth(i))
  const delay=ms=>page.waitForTimeout(ms)
  const frame=async (tag,wait=140)=>{
    await shot(page,key+'-'+tag,wait)
    const x=await rects(page)
    frames[key+'-'+tag]=x
    if (x.overflow.length)console.log('Overflow',key,tag,x.overflow)
    return x
  }
  const stats=results[key]={winners:[],direct:[],warnings:[]}
  const stage=at=>q('.ds41[data-at="'+at+'"]').waitFor()
  const state=()=>new URL(page.url()).searchParams.get('s')||''
  const home=()=>tap('.ds41-tools .wk-round',-2)
  const context='.ds-bench .wk-tabs button'
  page.setDefaultTimeout(7500)
  try{
    await openWorld(page,lang)
    for(const i of [0,1]){
      if(i) await tap(context,1)
      await stage('tokens')
      const x=await frame('view-'+i,i?310:820)
      const lead=await q('.ds-winner').innerText()
      stats.winners.push(lead)
      assert.match(lead,(zh?[/派[\s\S]*36\.7%/,/公司[\s\S]*39\.4%/]:[/downstream[\s\S]*47\.5%/,/branch[\s\S]*41\.9%/])[i])
      assert.match(await q('.ds-key').innerText(),zh?/两层微型实算/:/2-layer mini/)
      assert.match(await q('.ds-caption').innerText(),zh?/19416/:/6939/)
      const stops=await page.evaluate(()=>[...document.querySelectorAll('.ds-bench button,.ds-caption button')].filter(el=>el.clientHeight).map(el=>{
        const a=el.getBoundingClientRect()
        return !el.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2))?el.textContent:null
      }).filter(Boolean))
      if(stops.length||x.scene[3]<110||x.overflow.length)stats.warnings.push([i,x.scene[3],stops,x.overflow])
    }
    await tap('.ds41-tools .wk-round',0)
    await frame('enlarged')
    await tap('.ds41-tools .wk-round',0)
    await tap('.ds-caption button:not(.wk-pin)')
    await q('.ds-entrance-map').waitFor()
    assert.equal(await q('.ds-entrance-map [data-point]').count(),13)
    await tap('.ds-entrance-map [data-point="6"]')
    await stage('neurons')
    assert.ok(await q('.ds-wire').isVisible())
    await home()
    await tap(context,1)
    await tap('.ds-forecast')
    await stage('neurons')
    await tap('.ds41-tools .wk-round',0)
    await frame('wide')
    if(await q('.ds-cut').isVisible()){
      await tap('.ds-cut')
      const impact=await q('.ds-impact').innerText()
      assert.match(impact,zh?/6\.5%/:/18\.0%/)
      await frame('cut')
      await tap('.ds-cut')
    }
    await tap('.ds41-tools .wk-round',0)
    await home()
    await stage('tokens')
    await tap('.ds-enter-flow')
    await stage('flow')
    assert.match(await q('.ds-sequence').innerText(),zh?/派/:/downstream/)
    await q('.ds-bench .wk-transport input').fill('12')
    assert.match(await q('.ds-sequence').innerText(),zh?/抽中/:/Draw/)
    await frame('picked')
    await home()
    await tap('.ds-enter-machine')
    await stage('machine')
    await tap('.ds-jump [data-unit="17"]')
    await tap('.ds-bench .wk-action')
    await stage('board')
    for (const index of [1,7,8]) {
      await q('.ds-bench .wk-transport input').fill(String(index))
      const op=await q('.ds-op-link').getAttribute('data-op')
      assert.equal(op,index===1?'rope':'silu')
      await tap('.ds-op-link')
      await q('dialog[open] .ds-formula').waitFor()
      assert.equal(await q('.ds-locate [data-layer]:enabled').count(),40)
      const names=await q('.ds-locate').innerText()
      if (op==='silu') assert.ok(names.includes('DSpark'))
      if (op==='rope') {
        await tap('.ds-probe .ds-chips button')
        const scales=q('.ds-probe input')
        await scales.nth(2).fill('39')
        await scales.nth(1).fill('31')
        await scales.nth(0).fill('1048575')
        const omega=Number(await q('[data-frequency]').innerText())
        assert.ok(Math.abs(omega/(160000**(-31/32)/16)-1)<1e-5)
        assert.match(await q('.ds-probe').textContent(),/0\.595/)
        await frame('slow-phase')
      }
      stats.direct.push([index,op,state()])
      await tap('.ds-dialog .wk-card-head button')
      await q('dialog.ds-dialog[open]').waitFor({state:'hidden'})
      await delay(50)
    }
    await frame('shared')
    console.log(key,'ok',stats.winners,stats.warnings)
  }catch(error){
    await shot(page,key+'-error')
    console.error(key,state(),error.message)
    throw error
  }finally{await page.context().close()}
}
try{
  for (const key of layouts)await exercise(...key.split('-'))
}finally{
  await report({frames,results})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
for (const [key,stats] of Object.entries(results)) {
  assert.deepEqual(stats.warnings, [], key+' opening hit targets, height and text width')
}
