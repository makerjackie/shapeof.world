/** Walk every visible address, independently of the app's step table. Guard the
 * shared entry points, the selected wire's scalar and the final readout. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,report,traffic,issues} from './browser.mjs'

const browser=await launch(), results={}
const base=['entry','prepare','query','phase','local','score','attend','project',
  'carry','router','gate','up','product','down','sum','mix','send']
const addresses=[]
for(let layer=0;layer<40;layer++){
  const ops=[...base]
  if(layer>=2)ops.splice(5,0,'index')
  if([2,8,14,20].includes(layer))ops.splice(5,0,'global')
  if([1,14].includes(layer))ops.splice(1,0,'memory')
  ops.forEach((op,step)=>addresses.push({layer,op,step,count:ops.length}))
}
assert.equal(addresses.length,724)
const guide='at:machine,depth:4,layer:0,z:0.-1.-1.-1.3'
const all='at:machine,depth:4,layer:0,z:0.-1.-1.-1.2'
const unit='at:machine,depth:4,layer:7,d:6.-2.0.-1.5,z:11.-1.-1.-1'
const phase='at:machine,depth:4,layer:14,z:4.-1.-1.-1'
const delta='at:machine,depth:3,layer:7,d:6.7.6.3.8,ab:5,gap:1'

async function exercise(key){
  const [device,lang]=key.split('-')
  const page=await prepare(browser,device,{lang,weak:device==='small',muted:true,reduced:true})
  const q=s=>page.locator(s).first()
  const mode='.ds-walk-mode select',seek='.ds-bench .wk-transport input'
  const stats=results[key]={rows:[],coverage:{},worst:0,transforms:0,links:[]}
  const visit=async (param,selector)=>{
    await openWorld(page,lang,param)
    await q(selector).waitFor()
    stats.links.push(param)
  }
  const position=async (layer,op)=>{
    await q('.ds-signal-nav[data-signal="'+op+'"]').waitFor()
    assert.equal((await q('.ds-return-layer').innerText()).trim(),'L'+layer)
  }
  page.setDefaultTimeout(8000)
  let cursor=-1
  try {
    if(lang==='zh'){
      await visit(delta,'.ds-gap-equation')
      const g=await q('.ds-gap-equation').evaluate(el=>({...el.dataset}))
      assert.equal(+g.focus,8)
      assert.ok(Math.abs(+g.end-.0068441553897)<1e-9)
      await visit(unit,'.ds-block-coordinate')
      await position(7,'gate')
      assert.match(await q('.ds-block-coordinate').innerText(),/关掉 G6/)
      await visit(phase,mode)
      await position(14,'phase')
    }
    await visit(guide,mode)
    await position(0,'entry')
    assert.equal(await q(mode).inputValue(),'3')
    assert.equal(await q(seek).getAttribute('max'),'25')
    await visit(all,mode)
    await position(0,'entry')
    assert.equal(await q(mode).inputValue(),'2')
    assert.equal(await q(seek).getAttribute('max'),'723')
    for(const [i,p] of addresses.entries()){
      cursor=i
      // Enter each new layer through the actual forward step. Use the slider inside it.
      if(i&&p.step===0)await q('.wk-next').click()
      else if(i)await q(seek).fill(String(i))
      await q('.ds-signal-nav[data-signal="'+p.op+'"]').waitFor()
      const x=await page.evaluate(async ()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()))
        const one=s=>document.querySelector(s)
        const current=one('.ds-signal-term .ds-signal-numbers')
        const stage=one('.ds-pick-stage select')
        const word=one('.ds41').innerText
        const needle=one('.ds-signal-term')
        const r=needle.getBoundingClientRect()
        return {pos:+one('.ds-bench .wk-transport input').value,layer:one('.ds-return-layer').innerText.trim(),
          op:one('.ds-signal-nav').dataset.signal,step:stage.selectedIndex,count:stage.options.length,
          shown:needle.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
          invalid:/undefined|NaN|Infinity|\[object Object\]/.test(word),cjk:/[\u4e00-\u9fff]/u.test(word),
          ...current.dataset}
      })
      assert.equal(x.pos,i)
      assert.equal(x.op,p.op)
      assert.equal(x.layer,'L'+p.layer)
      assert.equal(x.step,p.step)
      assert.equal(x.count,p.count)
      assert.equal(x.shown,true)
      assert.equal(x.invalid,false)
      if(lang==='en')assert.equal(x.cjk,false)
      const a=[+x.from,+x.w,+x.term,+x.to]
      assert.ok(a.every(Number.isFinite))
      const err=Math.abs((x.transform?a[3]:a[0]*a[1])-a[2])
      assert.ok(err<1e-9,JSON.stringify({p,x,err}))
      stats.worst=Math.max(err,stats.worst)
      if(x.transform)stats.transforms++
      stats.coverage[p.op]=(stats.coverage[p.op]||0)+1
      stats.rows.push([p.layer,p.op,x.transform||'',...a])
      if([0,17,40,252,343,361,723].includes(i))await shot(page,key+'-'+i+'-'+p.op,90)
      if(i%180===0)console.log(key,'address',i,'layer',p.layer,p.op)
    }
    assert.equal(stats.rows.length,724)
    assert.equal(Object.keys(stats.coverage).length,20)
    await q('.wk-next').click()
    await q('.ds41[data-depth="3"]').waitFor()
    await shot(page,key+'-readout',180)
    await q('.wk-steps-back').click()
    await position(39,'send')
    assert.equal(await q(seek).inputValue(),'723')
    console.log(key,stats.rows.length,'checked, worst scalar error',stats.worst,stats.coverage)
  } catch(e) {
    console.error(key,cursor,addresses[cursor],page.url(),e.message.slice(0,450))
    await shot(page,key+'-error')
    throw e
  } finally {await page.context().close()}
}
try{
  for(const key of (process.env.DS12_LAYOUTS??'desktop-zh,small-en').split(','))await exercise(key)
}finally{
  await report({results})
  await browser.close()
}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
