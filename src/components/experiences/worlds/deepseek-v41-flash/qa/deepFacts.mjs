/** Exercise only public on-page controls. Compare rounded numbers to the
 * unrounded cells and the four independently pinned intervention witnesses. */
import assert from 'node:assert/strict'
import {launch,prepare,openWorld,shot,rects,report,traffic,issues} from './browser.mjs'

const browser=await launch(),frames={},results={}
const layouts=(process.env.DS12_LAYOUTS??'desktop-zh,phone-en,small-zh,wide-en').split(',')
const closeTo=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,String(a)+' vs '+b)
function number(s){return Number(s.replaceAll('−','-').trim())}
async function exercise(device,lang){
  const touch=!['desktop','laptop','widescreen'].includes(device)
  const key=device+'-'+lang, zh=lang==='zh'
  const page=await prepare(browser,device,{lang,muted:true,weak:device==='small',reduced:true})
  const q=s=>page.locator(s)
  const tap=(s,i=0)=>touch?q(s).nth(i).tap():q(s).nth(i).click()
  const wait=ms=>page.waitForTimeout(ms)
  const status=results[key]={warnings:[],ops:[],sweeps:[],counts:[],weights:0}
  const selector=s=>'.ds-dialog '+s
  const go=async name=>{
    await tap(selector('[data-page='+name+']'))
    await q(selector('[data-page='+name+'][aria-pressed=true]')).waitFor()
  }
  const shownText=s=>q(s).first().innerText()
  const open=async ()=>{
    await tap('.ds-depth-score')
    await q('.ds-dialog[open]').waitFor()
  }
  const close=async ()=>{
    await tap('.ds-dialog .wk-card-head button')
    await q('.ds-dialog[open]').waitFor({state:'hidden'})
  }
  const frame=async(name,scroll='')=>{
    const tag=key+'-'+name
    if(scroll)await q(scroll).first().evaluate(node=>node.scrollIntoView({block:'center'}))
    await shot(page,tag,118)
    const r=frames[tag]=await rects(page)
    const messages=await page.evaluate(()=>{
      const root=document.querySelector('.ds-dialog[open] .wk-card')
      if(!root)return []
      const {left,right}=root.getBoundingClientRect()
      return [...root.querySelectorAll('button,label,code,svg.ds-graph,table,.ds-eval,.wk-tabs,.ds-chips,.ds-sweep-grid')].filter(n=>{
        if(!n.clientWidth)return false
        const b=n.getBoundingClientRect()
        return b.left<left-3||b.right>right+3||n.scrollWidth>n.clientWidth+4&&!n.matches('code,.ds-depth-ids')
      }).map(n=>[n.localName,n.className,n.textContent.slice(0,20),n.scrollWidth-n.clientWidth])
    })
    if(messages.length)status.warnings.push([name,...messages.slice(0,6)])
    assert.doesNotMatch(r.text,/undefined|NaN|Infinity|[[]object Object\]/)
    if(!zh)assert.doesNotMatch(r.text,/[\u4e00-\u9fff]/u)
  }
  const rows=s=>q(s+' tbody tr').evaluateAll(items=>items.map(n=>[...n.querySelectorAll('td')].map(td=>Number(td.dataset.value))))
  const verifyProduct=async (s,width)=>{
    await tap(s+' > .ds-dots details > summary')
    const table=await rows(s+' > .ds-dots table')
    assert.equal(table.length,width)
    for(const [x,w,z] of table)closeTo(x*w,z)
    const v=await shownText(s+' > .ds-dots .ds-eval b')
    closeTo(number(v.split('=')[1]),table.reduce((t,row)=>t+row[2],0),.000001)
    await tap(s+' > .ds-dots details > summary')
    status.weights+=width
  }
  page.setDefaultTimeout(6800)
  const checkSweep=async (example,peak,reroutes,flips,from,after,leader)=>{
    const start=Date.now()
    await go('effects')
    await q('.ds-effect-map[data-measures="280"]').waitFor({timeout:40000})
    const t=Date.now()-start
    const title=await shownText('.ds-map-label')
    const outcome=await shownText('.ds-scan-outcome')
    assert.equal(await q('.ds-effect-cell:enabled').count(),280)
    assert.equal(await shownText('.ds-effect-map .ds-eval b'),flips+' / 280')
    assert.ok(title.includes(peak),title+' vs '+peak)
    for(const x of [from,after,leader])assert.ok(outcome.includes(x),outcome+' vs '+x)
    assert.ok((await shownText('.ds-effect-map')).includes(reroutes+' '))
    status.sweeps.push({example,title,outcome,flips,t})
    await frame('scan-'+example,'.ds-map-label')
    const active=()=>q('.ds-effect-cell[aria-pressed=true]').getAttribute('data-index')
    const index=Number(await active())
    await tap('.ds-effect-map .wk-tabs button',1)
    await tap('.ds-effect-map .wk-tabs button',2)
    await frame('switch-'+example,'.ds-sweep-grid')
    await tap('.ds-effect-map .wk-tabs button',0)
    assert.equal(await active(),String(index))
    await tap('.ds-effect-cell[data-index="160"]')
    assert.equal(await active(),'160')
    await q('.ds-effect-cell[aria-pressed=true]').press('ArrowRight')
    assert.equal(await active(),'167')
    await q('.ds-effect-map .ds-range input').fill('280')
    assert.equal(await active(),'279')
    await tap('.ds-effect-map .ds-chips button',1)
    assert.equal(await active(),String(index))
    await tap('.ds-apply-case')
    await q('.ds-dialog[open]').waitFor({state:'hidden'})
    await q('.ds-unmute-expert').waitFor()
    assert.ok((await shownText('.ds-depth-score')).includes(after))
    await frame('applied-'+example)
  }
  try{
    await openWorld(page,lang)
    await tap('.ds-start-depth')
    assert.equal(await q('.ds41').getAttribute('data-depth'),'1')
    await open()
    assert.equal(await q('.ds-depth-profile button').count(),40)
    await tap('.ds-depth-profile button',14)
    const ranges=selector('.ds-range input')
    assert.equal(await q(ranges).first().inputValue(),'14')
    await frame('1-layers')
    await tap('.ds-depth-memory summary')
    const numbers=(await shownText('.ds-depth-memory code')).trim().split('\n').filter(s=>!s.includes('-gram')).join(' ').split(/\s+/).map(Number)
    assert.equal(numbers.filter(Number.isFinite).length,24)
    await frame('2-memory','.ds-depth-memory code')
    await tap('.ds-depth-streams summary')
    for(const i of [0,1]){
      await tap('.ds-depth-hc .wk-tabs button',i)
      const m=(await q('.ds-hc-grid span').allInnerTexts()).map(number)
      assert.equal(m.length,16)
      for(let c=0;c<4;c++)closeTo([0,4,8,12].reduce((sum,j)=>sum+m[j+c],0),1,.001)
      await q('.ds-depth-hc .ds-range input').fill(String(i+4))
    }
    await frame('3-streams','.ds-hc-grid')
    await tap('.ds-depth-ledger > summary')
    const ops=status.ops=await q('[data-linear]').evaluateAll(nodes=>nodes.map(n=>n.dataset.linear))
    for(const op of ['engram','attnHC','qA','qB','kv','globalKV','pool','indexQ','indexWeight','out','expertHC'])assert.ok(ops.includes(op),op)
    for(const op of ops){
      await tap('[data-linear='+op+']')
      const slider=q('.ds-depth-projection input')
      await slider.fill(await slider.getAttribute('max'))
      assert.match(await shownText('.ds-depth-linear'),/≈/)
      const n=await q('.ds-depth-projection .ds-signed-cells button').count()
      assert.ok([6,12,24,48].includes(n),op+': '+n)
      await verifyProduct('.ds-depth-projection',n)
      if(op==='qB'||op==='expertHC')await frame('4-'+op,'.ds-depth-linear')
    }
    await tap('.ds-trace > summary')
    await q('[data-operation=depthOutput]').first().waitFor()
    for(const op of ['depthOutput','depthRoutes'])assert.equal(await q('[data-operation='+op+']').count(),40)
    await tap('[data-operation=depthOutput] > summary',14)
    await frame('5-trace','[data-operation=depthOutput][open]')
    await go('attention')
    const rotary=[]
    for(const i of [0,1,2]){
      await tap('.ds-depth-rotation .wk-tabs button',i)
      rotary.push(await shownText('.ds-depth-rotation code'))
    }
    assert.equal(new Set(rotary).size,3)
    await frame('6-rotation')
    const count=await q('[data-text-position]').count()
    await tap('[data-text-position]',0)
    assert.equal(await q('[data-bank=L]').count(),1)
    assert.equal(await q('[data-bank=G]').count(),0)
    await tap('[data-text-position]',count-1)
    await tap('.ds-depth-selected > summary')
    const counts=status.counts=[await q('[data-bank=L]').count(),await q('[data-bank=G]').count()]
    assert.equal(counts[0],count)
    assert.ok(counts[1]>0 && counts[1]<=3)
    await tap('[data-bank=G]')
    await frame('7-attention','.ds-depth-rows')
    await tap('.ds-depth-pool > summary')
    assert.equal((await rows('.ds-depth-pool .ds-depth-values')).length,12)
    await frame('8-pool','.ds-depth-pool code')
    await go('experts')
    assert.equal(await q('[data-active-expert]').count(),7)
    await tap('[data-active-expert="384"]')
    await tap('.ds-signed-cells[aria-label=SiLU] button',4)
    const activated=number((await shownText('.ds-explicit-gate')).match(/SiLU\(g\) = ([^\n]+)/)[1])
    await frame('9-gate','.ds-explicit-gate')
    await tap('.ds-depth-silu')
    const y=await shownText('[data-probe=transfer] .ds-eval b')
    closeTo(number(y.split('=')[1]),activated,1e-5)
    await frame('10-curve','.ds-probe')
    await tap('.ds-back-facts')
    assert.equal(await q('[data-active-expert="384"]').getAttribute('aria-pressed'),'true')
    for(const i of [0,1,2]){
      await tap('.ds-dialog .wk-tabs button',i)
      await verifyProduct('.ds-dialog .wk-card-body:has(.ds-seven)',12)
    }
    await tap('details:has(> .ds-depth-router) > summary')
    assert.equal(await q('.ds-depth-gate button').count(),384)
    assert.equal(await q('.ds-depth-gate [data-routed]').count(),6)
    const unused=q('.ds-depth-gate button:not([data-routed])')
    await (touch?unused.first().tap():unused.first().click())
    assert.match(await shownText('.ds-depth-router .ds-eval b'),/λ = 0$/)
    await q('.ds-depth-router input').fill('383')
    await verifyProduct('.ds-depth-router',12)
    await frame('11-router','.ds-depth-gate')
    await go('output')
    const read=()=>q('.ds-depth-candidates tbody tr').evaluateAll(rr=>rr.map(n=>[Number(n.dataset.logit),Number(n.dataset.probability)]))
    const full=await read()
    const logits=full.map(x=>x[0])
    const termSum=logits.reduce((v,x)=>v+Math.exp(x),0)
    for(const [z,p] of full)closeTo(p,Math.exp(z)/termSum)
    for(let i=0;i<6;i++){
      await tap('.ds-depth-candidates button',i)
      const table=await rows('.ds-dialog .ds-depth-values')
      assert.equal(table.length,12)
      for(const [h,w,term] of table)closeTo(h*w,term)
      closeTo(table.reduce((v,row)=>v+row[2],0),logits[i])
      status.weights+=12
    }
    await frame('12-head','.ds-depth-candidates')
    await q('.ds-dialog .ds-seed input').fill('4294967295')
    await tap('.ds-dialog .ds-seed button')
    assert.equal(await q('.ds-dialog .ds-seed input').inputValue(),'0')
    assert.deepEqual(await read(),full)
    await q(ranges).first().fill('0')
    const greedy=await read()
    assert.deepEqual(greedy.map(x=>x[0]),logits)
    assert.deepEqual(greedy.map(x=>x[1]),logits.map(z=>Number(z===Math.max(...logits))))
    await q(ranges).first().fill('1')
    await go('effects')
    await go('layers')
    assert.equal(await q('.ds-effect-map').count(),0)
    if(zh)await checkSweep(0,'L2 · #62',28,0,'55.2%','30.5%','皮')
    else await checkSweep(0,'L1 · S',35,66,'36.6%','6.8%','downstream')
    await tap('.ds-depth-context .wk-tabs button',1)
    await open()
    if(zh)await checkSweep(1,'L0 · #159',21,0,'59.6%','40.5%','品牌')
    else await checkSweep(1,'L3 · #336',26,38,'34.4%','11.0%','downstream')
    await open()
    assert.equal(await q('.ds-depth-change').count(),1)
    await close()
    console.log(key,status.weights,JSON.stringify(status.sweeps),JSON.stringify(status.warnings).slice(0,540))
  }catch(e){
    console.error(key,'failed',page.url(),e.message.slice(0,650))
    await shot(page,key+'-error')
    throw e
  }finally{await page.context().close()}
}
try{for(const layout of layouts)await exercise(...layout.split('-'))}
finally{await report({frames,results});await browser.close()}
assert.deepEqual(traffic,{outside:0,metrics:0})
assert.equal(issues.length,0)
