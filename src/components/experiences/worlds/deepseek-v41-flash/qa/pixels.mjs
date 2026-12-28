/** Isolate artwork rasterisation, feature sampling, causal calculation and fixed draws. */
import assert from 'node:assert/strict'
import { launch, prepare, openWorld, shot, report, issues, traffic } from './browser.mjs'

// Run against a local Vite development server to exercise the actual TS modules.
const root='src/components/experiences/worlds/deepseek-v41-flash'
const results={}
try {
  for(const engine of ['chromium','webkit','firefox']){
    process.env.DS12_BROWSER=engine
    const browser=await launch()
    const p=await prepare(browser,'desktop',{lang:'zh',muted:true,reduced:true})
    try{
      await openWorld(p,'zh','at:crop,crop:58,shown:1')
      await shot(p,engine+'-crop',720)
      const data=await p.evaluate(async root=>{
        const base='/'+root+'/'
        const {stillLife,makeVision}=await import(base+'picture.ts')
        const {createMini,candidates,draw}=await import(base+'mini/index.ts')
        const {examples}=await import(base+'evidence/index.ts')
        async function hash(data){
          const digest = await crypto.subtle.digest('SHA-256',data)
          return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
        }
        const digest=xs=>hash(new TextEncoder().encode(JSON.stringify(xs)))
        const t=performance.now()
        const pic=stillLife(),first=performance.now()-t
        const ctx=pic.source.getContext('2d')
        const pixels=ctx.getImageData(0,0,pic.source.width,pic.source.height).data
        const rgba=await hash(pixels.buffer)
        const runs=['zh','en'].flatMap(lang=>[0,1].map(scene=>({lang,scene,m:createMini(),ids:examples[lang][scene].ids})))
        const images=[],grid=[],notes=[],forward=[],draws=[],timing=[]
        const rounds=[]
        const percentiles=xs=>{
          xs=xs.slice().sort((a,b)=>a-b)
          return [xs[Math.floor(xs.length*.5)],xs[Math.floor(xs.length*.95)]].map(x=>+x.toFixed(3))
        }
        for(let i=0;i<8;i++){
          const start=performance.now()
          const a=stillLife()
          rounds.push(performance.now()-start)
          a.source.width=a.source.height=0
          await new Promise(r=>requestAnimationFrame(r))
        }
        for(let pct=20;pct<=100;pct++){
          const start=performance.now()
          const v=makeVision(pic,pct)
          timing.push(performance.now()-start)
          const g=v.grid
          grid.push([pct,g.width,g.height,g.h,g.w,g.count])
          images.push(await digest(v.features.map(x=>+x.toFixed(12))))
          for(const {lang,scene,m,ids} of runs) {
            const run=m.run({lang,ids,key:'public',image:v.features})
            const step=run.steps.at(-1)
            const fixed=candidates(lang,step.logits,.05)
            const regular=candidates(lang,step.logits,1)
            forward.push([pct,lang,scene,...step.logits.map(n=>+n.toFixed(8))])
            draws.push([pct,lang,scene,...[19,42,103,7919].map(s=>draw(regular,s).id)])
            if(pct===58)notes.push([lang,scene,fixed[0].id,+fixed[0].p.toFixed(8),regular[0].id,+regular[0].p.toFixed(8)])
          }
          v.picture.width=v.picture.height=0
          if(pct%4===0)await new Promise(r=>requestAnimationFrame(r))
        }
        return {rgba,grid:await digest(grid),features:await digest(images),logits:await digest(forward),sample:await digest(draws),
          notes,timing:{first,art:percentiles(rounds),crop:percentiles(timing)},images,forward,draws}
      },root)
      results[engine]={...data,version:browser.version()}
      console.log(engine,browser.version(),data.rgba.slice(0,12),data.features.slice(0,12),data.logits.slice(0,12),data.sample.slice(0,12),data.timing,data.notes)
    } catch(e) {
      issues.push({engine,message:e.message.slice(0,480)})
      console.log(engine,e.message.slice(0,450))
    } finally {await p.context().close();await browser.close()}
  }
} finally {await report({results})}
assert.equal(issues.length,0)
assert.deepEqual(traffic,{outside:0,metrics:0})
const base=results.chromium
for (const k of ['webkit','firefox']) {
  const result=results[k]
  assert.equal(base.grid,result.grid)
  const different=(a,b)=>a.filter((x,i)=>JSON.stringify(x)!==JSON.stringify(b[i])).length
  console.log(k,'different crop,logits,draw',different(base.images,result.images),different(base.forward,result.forward),different(base.draws,result.draws))
  for(const attr of ['rgba','features','logits','sample'])assert.equal(result[attr],base[attr],attr)
}
