/** Isolated comparison of the three 40-layer teaching views.
 * The same assembly, lens and picking functions power the live page. */
import { join } from 'node:path'

export async function inspectDepth(page,result,dir,errors) {
  const {width,height,fallback}=result
  await page.evaluate(async()=>{
    const q=window.probe
    const folder='/src/components/experiences/worlds/deepseek-v41-flash/scene/'
    q.host.style.background='radial-gradient(ellipse at 49% 50%,#183858,#091925 55%,#040c17 98%)'
    q.depth=(await import(folder+'depth-fixture.ts')).depthFixture
    q.ray=(await import(folder+'space.ts')).rayPick
  })
  const sizes=[[width,height]]
  if (width===390) sizes.push([390,575],[320,126])
  if (width===900 && !fallback) sizes.push([606,173],[606,360])
  result.depth=[]
  for (const [w,h] of sizes) {
    await page.setViewportSize({width:w,height:h})
    await page.evaluate(()=>window.probe.settle())
    const tag=(fallback?'soft-':'')+w+'x'+h
    for (const config of [
      [1,'zh',14,-2],[1,'zh',1,-1],[1,'en',19,14],
      [2,'zh',14,-2],[2,'en',14,14],[3,'zh',39,-2],[3,'en',39,14],
    ]) {
      const [view,lang,layer,against]=config
      const check=await page.evaluate(async ([view,lang,layer,against])=>{
        const q=window.probe
        const {props}=q.depth(view,lang,0,layer,against)
        q.set('machine',props)
        await q.settle()
        const m=q.assemble(q.props,innerWidth/innerHeight)
        const f=q.fit(m,innerWidth,innerHeight)
        const missing=[], targets=[]
        const expected=(b,got)=>b.pick?.[0]===got?.[0] && b.pick?.[1]===got?.[1]
        const hit=(x,y)=>q.ray(f,m.blocks,x,y,m.paths,true)
        const keys=new Set()
        function add(b,x,y) {
          keys.add(b.pick.join(':'))
          targets.push({point:[x,y],key:b.pick})
        }
        for (const b of m.blocks.filter(b=>b.pick && (b.surface==='orb' || b.mark))) {
          const [x,y]=q.project(f,b.at), got=hit(x,y)
          if (!expected(b,got) || x<0 || x>innerWidth || y<0 || y>innerHeight) {
            missing.push({mark:b.mark?.title ?? 'orb',expected:b.pick,got})
          }
          if (keys.has(b.pick.join(':'))) continue
          if (view===1 && b.pick[0]==='layer' && b.surface==='orb' && [0,1,14,19,20,29,38,39].includes(b.pick[1])) add(b,x,y)
          if (view===2 && b.pick[0]==='expert' && b.mark) add(b,x,y)
          if (view===3 && (b.pick[0]==='node' || b.pick[0]==='candidate') && b.mark) add(b,x,y)
        }
        const edges=m.paths.filter(l=>l.pick?.[0]==='edge')
        if (view===3) {
          let found=false
          for (const e of [...edges].reverse()) {
            for (const v of e.points.slice(7,-7)) {
              const [x,y]=q.project(f,v)
              if (expected(e,hit(x,y)) && expected(e,hit(Math.round(x),Math.round(y)))) {
                add(e,x,y)
                found=true
                break
              }
            }
            if (found) break
          }
          if (!found) missing.push({mark:'edge'})
        }
        return {targets,missing,wires:edges.length,orbs:m.blocks.filter(b=>b.surface==='orb').length}
      },config)
      result.depth.push({w,h,config,orbs:check.orbs,wires:check.wires,missing:check.missing})
      if (check.missing.length || check.orbs!==[0,480,144,18][view] || check.wires!==(view===3?72:0)) {
        errors.push({w,h,fallback,config,missing:check.missing.slice(0,5),count:check.missing.length,orbs:check.orbs,wires:check.wires})
      }
      const name=tag+'-depth-'+view+'-'+lang+(against===-1 ? '-pair' : against>=0 ? '-mute' : '')
      await page.screenshot({path:join(dir,name+'.png')})
      if (against!==-2 || w!==width || h!==height) continue
      for (const {point,key} of check.targets) {
        await page.evaluate(()=>{window.probe.hit=null})
        if (width<500) await page.touchscreen.tap(...point)
        else await page.mouse.click(...point)
        const got=await page.evaluate(()=>window.probe.hit)
        result.clicks.push({stage:'depth'+view,expected:key,got})
        if (got?.[0]!==key[0] || got?.[1]!==key[1]) errors.push({w,h,fallback,view,layer,key,point,got})
      }
    }
  }
  await page.setViewportSize({width,height})
  const motion=await page.evaluate(async()=>{
    const q=window.probe
    const active=q.depth(1).props
    q.set('machine',{...active,reduced:false,reset:3})
    await q.settle()
    const writes=q.counters.writes
    q.counters.times.length=0
    await new Promise(resolve=>setTimeout(resolve,660))
    const dt=q.counters.times.slice(1).map((t,i)=>t-q.counters.times[i]).sort((a,b)=>a-b)
    const percentile=p=>+(dt[Math.floor(dt.length*p)] ?? 0).toFixed(2)
    const sample={stage:'depth1',intervals:dt.length,p50:percentile(.5),p95:percentile(.95),uploadsDuringPlayback:q.counters.writes-writes}
    q.set('machine',{...q.depth(2).props,reduced:false,reset:3})
    await q.settle()
    const rejected=q.view.capture()===null
    q.view.dispose()
    return {...sample,rejected,made:q.counters.made,freed:q.counters.freed}
  })
  result.times.push(motion)
  if (!motion.intervals || motion.uploadsDuringPlayback || motion.made!==motion.freed || !motion.rejected) {
    errors.push({width,height,fallback,motion})
  }
}
