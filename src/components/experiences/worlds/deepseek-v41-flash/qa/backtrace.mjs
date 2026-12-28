/** Follow a real variable through the diagram. Numeric checks use only printed values. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, rects, report, issues, traffic } from './browser.mjs'
const browser=await launch()
const results={},frames={}
const layouts=process.env.DS12_LAYOUTS?.split(',').map(v=>v.split('-')) ??
  [['desktop','zh'],['phone','en'],['panel','zh'],['small','en'],['wide','en']]
const fixed=[['36.7%','44.5%'],['47.5%','49.7%']]
const parse=x=>Number(x.replaceAll('−','-').replaceAll(',',''))
const sum=v=>v.reduce((a,b)=>a+b,0)
async function exercise(device,lang){
  const key=device+'-'+lang
  const touch=device!=='desktop'
  const page=await prepare(browser,device,{lang,muted:true,weak:device==='small',reduced:true})
  const q=s=>page.locator(s)
  const hit=target=>touch?target.tap():target.click()
  const tap=(s,i=0)=>hit(q(s).nth(i))
  const t=s=>q(s).innerText()
  const speed=q('.ds-bench .wk-transport input')
  const state=()=>new URL(page.url()).searchParams.get('s')||''
  const frame=async name=>{
    const tag=key+'-'+name
    await shot(page,tag,170)
    frames[tag]=await rects(page)
  }
  const data=results[key]={positions:[],wires:[],masks:[],warnings:[]}
  const stage=at=>q('.ds41[data-at='+at+']').waitFor()
  const close=async()=>{
    await tap('.ds-dialog .wk-card-head button')
    await q('.ds-dialog[open]').waitFor({state:'hidden'})
  }
  const check=async label=>{
    const pos=await page.evaluate(()=>{
      const bounds=(q)=>document.querySelector(q)?.getBoundingClientRect()
      const view=bounds('.ds-viewport'),tab=bounds('.wk-steps'),bench=bounds('.ds-bench')
      const scope=document.querySelector('.ds-dialog[open]')??document.querySelector('.ds41')
      const bad=[scope,...scope.querySelectorAll('table,code,button,label,pre,section,.wk-card-body,.ds-runline,.ds-hands,.ds-window,.ds-heat,.ds-eval')].filter(el=>
        el.clientWidth&&el.scrollWidth>el.clientWidth+4&&!el.classList.contains('wk-pin')
      ).map(n=>[n.tagName,n.className,n.scrollWidth-n.clientWidth,n.textContent.slice(0,20)])
      return {bad,height:view.height,gap:tab.top-bench.bottom,stale:/undefined|NaN|Infinity/.test(scope.innerText)}
    })
    assert.ok(!pos.stale)
    if(pos.bad.length||pos.height<65)data.warnings.push([label,pos])
    data.positions.push([label,pos.height,pos.gap])
  }
  const action=async(index,name)=>{
    await speed.fill(String(index))
    await check(name)
    assert.equal(await speed.inputValue(),String(index))
  }
  const inspect=async selector=>{
    await tap(selector)
    await q('.ds-dialog[open]').waitFor()
  }
  const scroll=selector=>q(selector).first().evaluate(el=>el.scrollIntoView({block:'center'}))
  page.setDefaultTimeout(6300)
  try {
    await openWorld(page,lang,'at:board,layer:14,u:-1.7,shown:1')
    await stage('board')
    await inspect('.ds-operators')
    await tap('.ds-ledger > summary')
    await tap('.ds-ledger [data-tensor] summary')
    await scroll('.ds-ledger')
    const ledger=await t('.ds-ledger')
    assert.match(ledger,/experts\.\[0\.\.383\]/)
    assert.match(ledger,/experts\.0\.w1\.weight/)
    assert.match(ledger,/13,589,544,960/)
    assert.equal(await q('.ds-ledger [data-tensor]').count(),3)
    await check('logical')
    await frame('logical-shapes')
    await close()
    await tap('.ds-bench .wk-action')
    await stage('neurons')
    await action(17,'expert')
    await tap('.ds-bench .wk-tabs button',4)
    await frame('shared')
    await tap('.ds-mute-all')
    await check('all')
    const muted=await t('.ds-mask-outcome')
    for(const part of fixed[lang==='zh'?0:1]) assert.ok(muted.includes(part),muted)
    await frame('mute-all')
    for(let index=1;index<=2;index++){
      await tap('.ds-mask-path .wk-tabs button',index)
      assert.equal(await speed.inputValue(),String(17+index))
      assert.equal(await t('.ds-mask-outcome'),muted)
      await check('masked-'+index)
      await frame('masked-'+(index===1?'mix':'head'))
    }
    await page.waitForTimeout(270)
    assert.match(state(),/ab:-1/)
    data.masks.push({muted,state:state()})
    await page.reload({waitUntil:'domcontentloaded'})
    await stage('neurons')
    assert.equal(await t('.ds-mask-outcome'),muted)
    await inspect('.ds-mask-outcome')
    await check('mask-facts')
    const extract=selector=>q(selector).evaluateAll(nodes=>nodes.map(row=>[...row.cells].map(cell=>cell.innerText)))
    const changed=await extract('.ds-delta-table tbody tr')
    assert.equal(changed.length,12)
    assert.equal(await q('.ds-delta-table tbody tr[data-on=true]').count(),12)
    const prob=await extract('.ds-mask-probs tbody tr')
    assert.equal(prob.length,6)
    for(const index of [1,2]){
      const mass=sum(prob.map(v=>parseFloat(v[index].replace('<','').replace('>',''))))
      assert.ok(Math.abs(mass-100)<.55,String(mass))
    }
    await scroll('.ds-mask-probs')
    await frame('recompute')
    await close()
    await tap('.ds-mask-path .wk-tabs button',0)
    await tap('.ds-revive')
    await inspect('.ds-wire')
    await q('.ds-selectors input').first().fill('37')
    await close()
    assert.equal(await q('.ds-mute-one').getAttribute('data-coordinate'),'1')
    await tap('.ds-mute-one')
    await frame('one-neuron')
    await check('single')
    const single=await t('.ds-mask-outcome')
    if(lang==='zh')assert.ok(single.includes('43.3%'),single)
    await inspect('.ds-mask-outcome')
    const row=await extract('.ds-delta-table tbody tr')
    assert.equal(await q('.ds-delta-table tbody tr[data-on=true]').count(),1)
    for(const [,x,y,d]of row)assert.ok(Math.abs(parse(y)-parse(x)-parse(d))<.00016)
    const distance=Math.hypot(...row.map(r=>parse(r[3])))
    const shown=parse((await t('.ds-mask-comparison code:nth-of-type(2)')).split('=').at(-1))
    assert.ok(Math.abs(distance-shown)<.00022)
    data.masks.push({single,distance,shown})
    await scroll('.ds-delta-table')
    await frame('propagate')
    await close()
    await tap('.ds-revive')
    await action(2,'projection')
    await inspect('.ds-wire')
    await tap('.ds-weight-table summary')
    await q('.ds-heat button').first().waitFor()
    assert.equal(await q('.ds-heat button').count(),144)
    await scroll('.ds-heat')
    await tap('.ds-heat button',13)
    await check('weights')
    assert.equal(await q('.ds-heat button[aria-pressed=true]').getAttribute('data-wire-slot'),'13')
    if(!touch){
      await q('.ds-heat button').nth(13).press('ArrowDown')
      assert.equal(await q('.ds-heat button[aria-pressed=true]').getAttribute('data-wire-slot'),'25')
    }
    const weights=await q('.ds-heat button').evaluateAll(nodes=>nodes.map(el=>el.style.background))
    await tap('.ds-weight-table .ds-chips button',1)
    await scroll('.ds-heat')
    await frame('weights')
    const products=await q('.ds-heat button').evaluateAll(nodes=>nodes.map(el=>el.style.background))
    assert.notDeepEqual(weights,products)
    await close()
    await action(19,'head')
    await inspect('.ds-wire')
    await tap('.ds-weight-table summary')
    await q('.ds-heat button').first().waitFor()
    assert.equal(await q('.ds-heat button').count(),78)
    await scroll('.ds-heat')
    await frame('fitted')
    await close()
    let k=0
    while(await q('.ds-reverse').count()&&k++<64){
      const wire=await t('.ds-wire')
      const op=Number(await speed.inputValue())
      data.wires.push({op,wire})
      if(k===2||k===6||k===12)await frame('up-'+k)
      await check('back-'+k)
      await tap('.ds-reverse')
    }
    assert.ok(k>8&&k<64,k+' links')
    assert.equal(await speed.inputValue(),'0')
    await frame('origin')
    await tap('.ds-return-path')
    await stage('flow')
    assert.equal(await speed.inputValue(),'0')
    await action(4,'attention')
    await inspect('.ds-flow-vector')
    await tap('.ds-attention-lines > summary')
    const labels=await q('.ds-attention-lines button').allInnerTexts()
    assert.ok(labels.some(x=>x.startsWith('G')))
    await hit(q('.ds-attention-lines button').last())
    await stage('neurons')
    assert.equal(await speed.inputValue(),'13')
    assert.match(await t('.ds-choice'),/G\d+/)
    await check('global')
    await frame('score')
    await tap('.ds-return-path')
    assert.equal(await speed.inputValue(),'4')
    if(device==='desktop'||device==='phone'){
      await page.goBack({waitUntil:'domcontentloaded'})
      await stage('neurons')
      assert.equal(await speed.inputValue(),'13')
    }
    data.done=true
    console.log(key,'ok',k,'links',data.warnings.length,'warnings')
    if(data.warnings.length)issues.push({key,warnings:data.warnings.slice(0,3)})
  }catch(e){
    await frame('error').catch(()=>{})
    console.log(key,String(e.stack).slice(0,600))
    issues.push({key,error:String(e.stack).slice(0,640)})
  }finally{await page.context().close()}
}
try {
  for(const [d,l] of layouts){
    await exercise(d,l)
    if(issues.length&&process.env.DS12_FAST)break
  }
}finally{await report({results,frames});await browser.close()}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
