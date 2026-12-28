/** Additional deterministic comparisons for the local probe. */
import { join } from 'node:path'

export async function inspect(page, result, dir, errors) {
  const { width, height, fallback } = result
  const prefix = fallback ? 'soft-' : width + '-'
  await page.evaluate(async () => {
    const folder = '/src/components/experiences/worlds/deepseek-v41-flash/'
    const q = window.probe
    q.host.style.background = 'radial-gradient(ellipse at 49% 50%,#183858,#091925 55%,#040c17 98%)'
    const fixtures = await import(folder + 'scene/lens-fixture.ts')
    q.sample = fixtures.lensFixture
    q.mask = fixtures.maskFixture
    q.resolveFocus = (await import(folder + 'scene/select.ts')).resolveFocus
    q.ops = (await import(folder + 'mini/network-types.ts')).networkOps
    q.ray = (await import(folder + 'scene/space.ts')).rayPick
    q.stations = (await import(folder + 'pathway.ts')).stations
    q.open = async (stage, op, lang = 'zh', index, options) => {
      const p = q.sample(stage, op, lang, index)
      q.set(stage, { ...p, ...options })
      await q.settle()
      const frame = q.assemble(q.props, innerWidth / innerHeight)
      q.model = frame
      q.frame = q.fit(frame, innerWidth, innerHeight)
    }
  })
  const check = await page.evaluate(async () => {
    const q = window.probe
    const issues = []
    let nodes = 0, edges = 0
    for (const op of q.ops) {
      await q.open('neurons', op)
      for (const b of q.model.blocks.filter(b => b.surface === 'orb')) {
        nodes++
        const [x,y] = q.project(q.frame, b.at)
        const got = q.ray(q.frame, q.model.blocks, x, y, q.model.paths)
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight || got?.[0] !== 'node' || got[1] !== b.pick[1]) {
          issues.push({ op, key: b.pick, got })
        }
      }
      edges += q.model.paths.filter(p => p.pick?.[0] === 'edge').length
    }
    return { frames: q.ops.length, nodes, edges, issues }
  })
  result.circuits = check
  if (check.issues.length) errors.push({ width, fallback, missed: check.issues.length })

  async function clickBlock(stage, type, id, title) {
    const point = await page.evaluate(([type, id, title]) => {
      const q = window.probe
      q.hit = null
      const candidates = q.model.blocks.filter(b => b.pick?.[0] === type && b.pick[1] === id)
      const target = title ? candidates.find(b => b.mark?.title === title)
        : type === 'layer' ? candidates.find(b => b.surface === 'board')
        : type === 'node' ? candidates.find(b => b.surface === 'orb') : candidates.find(b => b.mark)
      if (!target) throw new Error('Missing ' + [type,id,title].join(' '))
      const [x,y,z] = target.at
      const center = target.surface === 'orb' ? target.at : [x,y,z + .5 * target.size[2]]
      return q.project(q.frame,center).slice(0,2)
    }, [type,id,title])
    if (width < 500) await page.touchscreen.tap(...point)
    else await page.mouse.click(...point)
    const got = await page.evaluate(() => window.probe.hit)
    result.clicks.push({stage, expected:[type,id], got})
    if (got?.[0] !== type || got[1] !== id) errors.push({width, fallback, stage, type, id, point, got})
  }
  const boards = [[28,4],[0,1],[1,3],[2,2],[45,2]]
  for (const [unit,index] of boards) {
    await page.evaluate(async ([unit,index]) => {
      const q = window.probe, p = q.sample('board')
      const explore = { ...p.explore, modules:q.stations(unit), module:index }
      await q.open('board', 'head', 'zh', 0, { explore })
    }, [unit,index])
    await page.screenshot({path:join(dir, prefix + 'board-' + unit + '.png')})
    const count = await page.evaluate(() => window.probe.props.explore.modules.length)
    for (let id = 0; id < count; id++) await clickBlock('board', 'module', id)
  }
  for (const [op,coordinate] of [['expert',1],['expert',-1],['mix',-1],['head',-1]]) {
    const id = await page.evaluate(async ([op,coordinate]) => {
      const q = window.probe
      const {cut} = q.mask(coordinate,true,1)
      const net = cut.after[op]
      const focus = q.resolveFocus(net)
      const explore = {net,...focus,module:0,modules:[]}
      await q.open('neurons',op,'zh',0,{explore})
      return focus.node
    },[op,coordinate])
    await clickBlock('neurons','node',id)
    await page.screenshot({path:join(dir,prefix+'mask-'+op+(coordinate<0?'-all':'-one')+'.png')})
  }
  const cases = [
    ['encQ'], ['head'], ['head', 'en'], ['memory'], ['router'], ['sample'],
    ['encScore'], ['decAttention'], ['expert'], ['mix'], ['embedding'],
  ]
  for (const [op, lang] of cases) {
    await page.evaluate(async ([op, lang]) => window.probe.open('neurons', op, lang), [op,lang])
    await page.screenshot({path:join(dir, prefix + op + (lang ? '-' + lang : '') + '.png')})
  }
  for (const lang of ['zh', 'en']) {
    await page.evaluate(async lang => window.probe.open('tokens', 'head', lang), lang)
    await page.screenshot({ path:join(dir, prefix + 'tokens-' + lang + '.png') })
    await clickBlock('tokens','node',1000)
  }
  const flows = [[2,'zh'],[7,'zh'],[11,'en']]
  for (const [index, lang] of flows) {
    await page.evaluate(async ([index,lang]) => {
      const q = window.probe
      const setup = q.sample('flow', 'head', lang)
      const explore = { ...setup.explore, module:index }
      await q.open('flow', 'head', lang, 0, { explore })
    },[index,lang])
    await page.screenshot({ path:join(dir, prefix + 'flow-' + lang + '-' + index + '.png') })
    if (index === 2) for (let id = 0; id < 13; id++) await clickBlock('flow', 'module', id)
  }
  const machineViews = width === 900 && !fallback ? [28, 17, 3, 42, 0, 1, 2, 43, 44, 45] : [28, 17, 0, 45]
  for (const index of machineViews) {
    await page.evaluate(async index => {
      const q = window.probe
      const setup = q.sample('machine')
      const explore = { ...setup.explore, module:index }
      await q.open('machine', 'head', 'zh', 0, { explore })
    }, index)
    await page.screenshot({ path:join(dir, prefix + 'machine-' + index + '.png') })
    if (index === 28) {
      await clickBlock('machine','layer',25)
      for (const id of [0,1,2,43,44,45]) await clickBlock('machine','module',id)
    }
  }
  await page.evaluate(async () => window.probe.open('neurons', 'encQ'))
  for (const type of ['node', 'edge']) {
    const target = await page.evaluate(type => {
      const q = window.probe
      const source = type === 'node'
        ? q.model.blocks.find(b => b.surface === 'orb' && b.pick?.[1] === 3)
        : q.model.paths.find(p => p.pick && p.opacity === 1)
      const at = type === 'node' ? source.at : source.points[5]
      return { point: q.project(q.frame, at).slice(0,2), expected:source.pick }
    }, type)
    if (width < 500) await page.touchscreen.tap(...target.point)
    else await page.mouse.click(...target.point)
    const got = await page.evaluate(() => window.probe.hit)
    result.clicks.push({stage:'neurons', expected:target.expected, got})
    if (got?.[0] !== type || got[1] !== target.expected[1]) errors.push({ width, fallback, type, target, got })
  }
  // Exercise live drill-down and return separately from the point tests.
  // A delayed frame or a scheduled animation may never leak into capture.
  result.unfold = await page.evaluate(async () => {
    const q = window.probe
    const levels = ['machine','board','neurons','board','machine']
    const samples = []
    await q.open('machine','head')
    for (const stage of levels.slice(1)) {
      const start = q.counters.frames
      const p = q.sample(stage,'head')
      q.set(stage,{ ...p, reduced:false })
      const pending = q.view.capture() === null
      await q.settle()
      const moving = q.view.capture() === null
      // Check once around the end of the 580 ms presentation. Under load
      // the frame clock limits each advance, so a few more frames may matter.
      const t0 = performance.now()
      let ready = false
      while (performance.now() - t0 < 1800) {
        await q.settle()
        if (performance.now() - t0 >= 610 && q.view.capture() !== null) {
          ready = true
          break
        }
      }
      samples.push({stage, pending, moving, ready, frames:q.counters.frames-start})
    }
    return samples
  })
  for (const sample of result.unfold) {
    if (!sample.moving || !sample.pending || !sample.ready || sample.frames < 3) {
      errors.push({width, fallback, unfold:sample})
    }
  }
}

/** The narrow pane, its expanded form and a tall phone share the same model. */
export async function panel(page, result, dir, errors, mode = 'sidePane') {
  const phone = mode === 'portrait' || mode === 'portraitSoft'
  const side = mode === 'sidePane'
  const width = phone ? 390 : 606, prefix = side ? '606' : mode
  const frames = [
    ['tokens',214,0],['machine',172,23],['machine',172,17],['board',177,0],['board',159,4],
    ['flow',194,2],['neurons',167,0],['context',158,0],['vision',219,0],['vision',219,1],['vision',182,2],
    ['ced',186,0],['sparse',188,0],['moe',201,0],['engram',210,0],['sample',161,0],
  ]
  if (phone) frames.push(['flow',575,11],['neurons',575,1],['neurons',575,2],['board',575,9])
  const sizes = []
  for (const [stage,h,n] of frames) {
    if (mode === 'portraitSoft' && !['tokens','board','flow','machine','neurons','vision'].includes(stage)) continue
    const height = phone ? 575 : side ? h : 360
    await page.setViewportSize({width,height})
    const info = await page.evaluate(async ([stage,n]) => {
      const q = window.probe, complex = ['tokens','machine','board','flow','neurons'].includes(stage)
      await q.settle()
      if (complex) {
        const lang = (stage==='flow' && n===11) || (stage==='neurons' && n===1) ? 'en' : 'zh'
        const op = stage==='neurons' && n===2 ? 'expert' : 'head'
        const p = q.sample(stage,op,lang)
        const entry = stage==='board' && n===9
        const modules = stage==='board' ? q.stations(entry ? 0 : 17) : p.explore.modules
        const explore = { ...p.explore,module:entry ? 1 : n,modules }
        const layer = stage==='machine' ? n-3 : stage==='board' ? 14 : p.layer
        await q.open(stage,op,lang,0,{ explore, layer })
      } else {
        q.set(stage,stage==='context' ? {reference:q.fixture('context','zh',1)} : {imageStep:n})
        await q.settle()
        q.model = q.assemble(q.props,innerWidth/innerHeight)
        q.frame = q.fit(q.model,innerWidth,innerHeight)
      }
      const labels = q.model.blocks.filter(b => b.mark && b.pick && !b.carry)
      const missing = []
      let tap = null
      for (const b of labels) {
        const [x,y,z] = b.at
        const [u,v] = q.project(q.frame,[x,y,z+b.size[2]*.5])
        const got = q.ray(q.frame,q.model.blocks,u,v,q.model.paths,true)
        if (got?.[0] !== b.pick[0] || got[1] !== b.pick[1]) missing.push({label:b.mark.title,expected:b.pick,got})
        if (!tap || b.hot) tap = {point:[u,v],expected:b.pick}
      }
      return {stage, width:innerWidth, height:innerHeight, n, labels:labels.length, missing, tap}
    },[stage,n])
    sizes.push(info)
    if (info.missing.length) errors.push(info)
    await page.screenshot({path:join(dir,prefix+'-'+stage+'-'+n+'.png')})
    if (info.tap) {
      const {point,expected} = info.tap
      if (result.width < 500) await page.touchscreen.tap(...point)
      else await page.mouse.click(...point)
      const got = await page.evaluate(() => window.probe.hit)
      if (got?.[0] !== expected[0] || got[1] !== expected[1]) errors.push({mode,stage,n,expected,got})
      info.tap.got = got
    }
  }
  result[mode]=sizes
  await page.setViewportSize({width:result.width,height:result.height})
  await page.evaluate(() => window.probe.settle())
}
