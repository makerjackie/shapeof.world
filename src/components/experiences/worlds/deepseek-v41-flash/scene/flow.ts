import type { SceneProps } from '../contract'
import { candidateTokens } from '../evidence/candidates'
import type { FlowAttention, FlowPoint, Panorama } from '../mini/panorama'
import { chip, cyan, gold, ice, light, mint, navy, newModel, path, peak, periwinkle, piece, plate, polarity, solid } from './parts'
import { add, clamp, curve, type Assembly, type Pick, type V } from './space'

// Positions are ordered by execution, not by x coordinate. The three experts
// run in parallel. All four inputs of Σ→H are shown, including the residual.
const beat = [0,1,2,3,4,5,6,7,7,7,8,9,10]
const phase = (index: number) => beat[index] / 10
const key = (index: number): Pick => ['module', index]
const shell = 0x0f2a40

/** Keep local and global entries distinct, including any repeated position.
 * When the strip is full, one bar is the sum over a consecutive group. */
export function attentionMass(data: FlowAttention) {
  const bars: { local: boolean; start: number; end: number; mass: number }[] = []
  function band(first: number, count: number, budget: number) {
    const n = Math.min(count, budget)
    for (let i = 0; i < n; i++) {
      const start = first + Math.floor(i * count / n)
      const end = first + Math.floor((i + 1) * count / n)
      let mass = 0
      for (let j = start; j < end; j++) mass += data.p[j]
      bars.push({ local: first === 0, start, end, mass })
    }
  }
  band(0, data.localCount, 16)
  band(data.localCount, data.p.length - data.localCount, 8)
  return bars
}

interface Port {
  center: V
  input: V
  output: V
}

type Point = (x: number, y: number, z?: number) => V

/** One ball per actual scalar. Radius varies with the magnitude within a bank.
 * The ring identifies a decision or selection, independent of the sign. */
function bead(m: Assembly, pos: V, value: number, max: number, d: number, index: number, chosen = false) {
  const energy = Math.sqrt(Math.abs(value) / max)
  const width = d * (.58 + .42 * energy)
  const color = polarity(value)
  solid(m, pos, [width,width,width], color, {
    pick:key(index), surface:'orb', hot:chosen, energy,
    phase:value === 0 ? undefined : phase(index),
  })
}

function caption(m: Assembly, at: V, size: V, name: string, index: number, selected: number, ink = navy) {
  const active = index === selected
  plate(m, at, size, {title:name,mono:true,large:true}, active ? gold : ink, key(index), active)
  if (active) {
    m.lookAt = at
    light(m, at, 2.19, gold, .45)
  }
}


function state(m: Assembly, point: FlowPoint, n: number, at: V, selected: number, sx: number): Port {
  const max = peak(point.value)
  const cols = sx > 1.78 ? 4 : 3
  const step = cols === 4 ? .477 : clamp(.37 * sx,.36,.405)
  const half = step * cols * .5 + .07, height = step * (12 / cols)
  const tone = n === 5 || n === 10 ? 0x474b98 : 0x1c645f
  solid(m, add(at, [0,.01,-.24]), [2 * half, height + .12,.22], shell, {pick:key(n), back:true})
  point.value.forEach((value,i) => {
    const pos = add(at, [(i % cols - (cols - 1) / 2) * step, ((12 / cols - 1) / 2 - Math.floor(i / cols)) * step, .11])
    bead(m, pos, value, max, step * .96, n)
  })
  caption(m, add(at, [0,height * .5 + .31,.08]), [2 * half + .14,.655,.19], point.tag, n, selected, tone)
  const direction = n === 10 ? -1 : 1
  return { center:at, input:add(at,[-half * direction,0,0]), output:add(at,[half * direction,0,0]) }
}

function attention(m: Assembly, point: FlowPoint, n: number, at: V, selected: number, sx: number): Port {
  const data = point.attention!
  const pick = key(n)
  const w = 4.11 * sx
  solid(m, add(at,[0,0,-.19]), [w,2.71,.27], n === selected ? 0x174661 : shell, {pick,back:true})
  const row = (values: readonly number[], y: number, label: string, emphasis: boolean) => {
    const base = add(at, [.42 * sx, y, 0])
    const step = 3.03 * sx / values.length
    const max = peak(values)
    values.forEach((v,i) => {
      const here = add(base, [(i - (values.length - 1) / 2) * step, 0, .14])
      bead(m, here, v, max, Math.min(.36,step * .9), n)
    })
    const pos = add(at, [-1.53 * sx, y, .17])
    if (emphasis) caption(m,pos,[.86 * sx,.52,.12],label,n,selected,n === 2 ? 0x1d685f : 0x474b98)
    else plate(m,pos,[.75 * sx,.41,.11],{title:label,mono:true,large:true},navy,pick)
  }
  row(data.q, 1.01, 'Q', false)
  row(data.k, .57, 'K', false)
  row(data.v, .13, 'V', false)
  const bars = attentionMass(data)
  const max = peak(bars.map(b => b.mass))
  const dx = 3.03 * sx / bars.length
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    if (b.mass <= 0) continue
    const h = .43 * b.mass / max
    const pos = add(at,[.42 * sx + (i - (bars.length - 1) / 2) * dx, -.57 + h / 2,.07])
    solid(m,pos,[dx * .82,h,.16],b.local ? cyan : periwinkle,{pick})
  }
  plate(m,add(at,[-1.53 * sx,-.36,.17]),[.75 * sx,.41,.11],{title:'α',mono:true,large:true},navy,pick)
  row(point.value, -.96, point.tag, true)
  return {center:at,input:add(at,[-w * .275,-1.34,0]),output:add(at,[w * .275,-1.34,0])}
}

function router(m: Assembly, point: FlowPoint, at: V, selected: number): Port {
  const n = 6, pick = key(n)
  const scores = point.ranks ?? []
  const maximum = peak(scores)
  solid(m, add(at,[0,-.17,-.24]), [1.49,2.68,.28], shell, {pick,back:true})
  caption(m, add(at,[0,1.21,.08]), [1.65,.65,.18], '8 → 2', n, selected, 0x51468d)
  scores.forEach((s,i) => {
    const hot = point.active?.[i] ?? false
    const pos = add(at,[(i % 2 ? .3 : -.3),.54 - Math.floor(i / 2) * .493,hot ? .29 : .09])
    bead(m,pos,s,maximum,.455,n,hot)
    if (hot) light(m,pos,.78,gold,.61)
  })
  // The two actual coefficients are ordered by selected rank.
  const max = peak(point.value)
  point.value.forEach((w,i) => {
    const pos = add(at,[(i % 2 ? .3 : -.3), -1.37,.16])
    const h = .42 * w / max
    if (h > 0) solid(m, pos,[h,.149,.21],gold,{pick})
  })
  return {center:at,input:add(at,[0,1.37,0]),output:add(at,[-.74,0,0])}
}

function expert(m: Assembly, point: FlowPoint, n: number, at: V, selected: number, sx: number): Port {
  const max = peak(point.value)
  solid(m,add(at,[-.45 * sx,0,-.19]),[2.56 * sx,.83,.21],shell,{pick:key(n),back:true})
  const step = 2.25 * sx / Math.ceil(point.value.length / 2)
  point.value.forEach((v,i) => {
    const pos = add(at,[(-1.575 * sx + (i % 6 + .5) * step),i < 6 ? .17 : -.17,.11])
    bead(m,pos,v,max,.296,n)
  })
  caption(m,add(at,[1.39 * sx,0,.09]),[1.07 * sx,.73,.23],point.tag,n,selected,n === 9 ? 0x186457 : 0x484881)
  return {center:at,input:add(at,[1.9 * sx,0,0]),output:add(at,[-1.68 * sx,0,0])}
}

function finish(m: Assembly, p: SceneProps, data: Panorama, ports: Port[], point: Point, sx: number, selected: number, mirror = false) {
  const words = candidateTokens[p.lang]
  const scores = data.points[11].value
  const choice = data.points[12].value[0]
  const picked = words.find(w => w.id === choice)
  const peakLogit = peak(scores)
  const en = p.lang === 'en'
  const score = point(-2.75,-2.74,.25)
  const id = point(-5.78,-2.75,.35)
  const tag = point(-3.27,-.98,.23)
  solid(m,point(-3.27,-2.74,-.01),[2.35 * sx,3.06,.22],shell,{pick:key(11),back:true})
  caption(m,tag,[1.29 * sx,.48,.13],'z',11,selected)
  scores.forEach((v,i) => {
    const y = -1.57 - i * .474
    const selectedWord = words[i].id === choice
    const at = point(-2.39,y,.32)
    bead(m,at,v,peakLogit,.39,11,selectedWord)
    plate(m,point(-3.52,y,.29),[(en ? 1.74 : 1.42) * sx,.423,.12],
      {title:piece(words[i].text),large:true},selectedWord ? 0x815526 : navy,key(11))
  })
  plate(m,id,[1.91 * sx,1.31,.27],{title:piece(picked?.text ?? 'ID'),detail:String(choice),large:true},gold,key(12),true)
  caption(m,add(id,[0,1,.025]),[1.16,.57,.13],'ID',12,selected)
  light(m,id,2.05,gold,.39)
  ports[11] = {center:score,input:point(-2.1,-2.74,.13),output:point(-4.43,-2.74,.13)}
  ports[12] = {center:id,input:add(id,[(mirror ? -.91 : .91) * sx,0,0]),output:id}
}

/** A chevron survives reduced motion and marks the direction even in a still.
 * It is attached to the link, never an extra data point or an activation. */
function arrow(m: Assembly, points: V[], to: number, focus: boolean) {
  const i = Math.floor(points.length * .5)
  const [x,y,z] = points[i]
  const dx = points[i + 1][0] - points[i - 1][0]
  const dy = points[i + 1][1] - points[i - 1][1]
  const length = Math.hypot(dx,dy)
  if (length < .01) return
  const u = dx / length, v = dy / length
  const wing = (side: -1 | 1): V => [x - .066 * u - side * .107 * v, y - .066 * v + side * .107 * u, z + .041]
  const tip: V = [x + .081 * u, y + .081 * v, z + .041]
  m.paths.push({ points:[wing(-1),tip,wing(1)], pick:key(to), color:focus ? 0xffe096 : ice, width:1.97, opacity:1 })
}

/** Bundle the actual coordinates between operations. No edge here asserts a
 * scalar weight for a whole operation. Those are exposed by the neuron view. */
function transport(m: Assembly, data: Panorama, ports: Port[], selected: number, tall = false) {
  for (const link of data.links) {
    const { from, to, value } = link
    const first = ports[from], last = ports[to]
    if (!first || !last) continue
    const focus = from === selected || to === selected
    const up = to === 2 || to === 4, down = from === 2 || from === 4
    const expert = to >= 7 && to <= 9
    const control = from === 6
    const skip = from === 5 && to === 10
    const stem = from === 5 && to === 6
    let a: V = first.output, b: V = last.input
    const bypass = tall && ((from === 1 && to === 3) || (from === 3 && to === 5))
    if (up) a = add(first.center,tall ? [-.42,-.82,.01] : [.22,1.3,.11])
    if (down && !tall) b = add(last.center,[-.22,1.3,.11])
    if (bypass) {
      a = add(first.center,[.24,-.82,.01])
      b = add(last.center,[.24,1.38,.11])
    }
    if (tall && to === 11) a = add(first.center,[0,-.82,.01])
    if (from === 5) a = add(first.center,[stem ? .16 : skip ? -.47 : -.2,-.78,0])
    if (expert && !control) b = add(b,[0,.21,0])
    if (control) {
      a = add(a,[0,to === 7 ? .45 : -.16,0])
      b = add(b,[0,-.13,0])
    }
    if (skip) b = add(last.center,[.34,1.38,.08])
    else if (to === 10) b = add(b,[0,(8 - from) * .38,0])
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const q = peak(value)
    const count = value.length
    const ink = focus || control ? gold : up || down ? mint : cyan
    const vertical = bypass || (tall ? to === 11 : up || down) || stem
    const draw = (offset: number, tone: number, width: number, opacity: number) => {
      const z = .081 + offset * .13
      const delta: V = vertical ? [offset,0,z] : [0,offset,z]
      const start = add(a,delta), end = add(b,delta)
      const lift = skip ? .26 : 0
      const a1 = add(start,[dx * .42,lift,.068])
      const b1 = add(end,[skip ? .17 : -dx * .42,skip ? 1.16 : lift,.068])
      if (tall && up) {
        a1[0] = start[0] - .14
        a1[1] += dy * .46
      } else if (vertical) {
        a1[0] = start[0]
        b1[0] = end[0]
        a1[1] += dy * .46
        b1[1] -= dy * .46
      } else if (expert && !control) {
        // The residual runs above this fan-out. At each routed expert the data
        // enters on the upper pin and the coefficient arrives on the lower pin.
        a1[0] += dx * .31
        b1[0] = end[0] + .32 + .134 * (to - 7)
        a1[1] += dy * .21
      }
      const points = tall && skip
        ? [
            ...curve(start,add(start,[-.03,-.74,0]),[2.92,-1.81+offset,z],[2.14,-1.81+offset,z],7),
            ...curve([-2.62,-1.81+offset,z],[-3.37,-1.81+offset,z],add(end,[0,.32,0]),end,7),
          ]
        : curve(start,a1,b1,end,16)
      m.paths.push({ points, width, color:tone, opacity, moving:true,
        interval:[phase(from),phase(to)], pick:key(to) })
      return points
    }
    if (!control) {
      const spread = vertical || expert ? .137 : skip ? .117 : .194
      for (let i = 0; i < count; i++) {
        if (!value[i]) continue
        const energy = Math.sqrt(Math.abs(value[i]) / q)
        draw(spread * ((i + .5) * 2 / count - 1),polarity(value[i]),.55 + energy * .51,focus ? .28 : .17)
      }
    }
    const width = control ? 1.25 + Math.abs(value[0]) * 1.76 : focus ? 2.72 : expert ? 1.38 : 2.06
    const center = draw(0,ink,width,focus || control ? 1 : .93)
    if (!expert || control) arrow(m,center,to,focus || control)
    // Keep both physical ends visible on top of the shell.
    const port: V = vertical ? [.25,.071,.10] : [.071,expert ? .115 : .22,.10]
    solid(m,center[0],port,ink,{pick:key(from)})
    solid(m,center[center.length - 1],port,ink,{pick:key(to)})
  }
}

export function flow(p: SceneProps, aspect: number): Assembly {
  const tall = aspect < .94
  const m = tall ? newModel(.135,.111,-.011) : newModel(.118,.138,-.01)
  const sx = clamp(aspect / 1.36,.965,2.71)
  const point: Point = (x,y,z = 0) => [x * sx,y,z]
  const data = p.explore?.flow, selected = p.explore?.module ?? 0
  if (!data?.points.length) {
    chip(m,p,[0,0,0],2.65)
    return m
  }
  m.rate = .43
  if (tall) return portrait(m,p,data,selected)
  const cells = data.points, ports: Port[] = []
  const start = point(-5.54,3.29,.35)
  chip(m,p,start,sx > 1.78 ? 2.74 : 1.89,false)
  path(m,[start,point(-5.54,1.69,.1)],gold,1.6)
  ports[0] = state(m,cells[0],0,point(-5.54,.42,.2),selected,sx)
  ports[1] = state(m,cells[1],1,point(-3.45,.42,.12),selected,sx)
  ports[2] = attention(m,cells[2],2,point(-1.67,3.47,-.24),selected,sx)
  ports[3] = state(m,cells[3],3,point(.35,.42,.23),selected,sx)
  ports[4] = attention(m,cells[4],4,point(2.95,3.47,-.22),selected,sx)
  ports[5] = state(m,cells[5],5,point(5.55,.42,.27),selected,sx)
  ports[6] = router(m,cells[6],point(5.55,-2.83,.19),selected)
  for (const i of [7,8,9]) ports[i] = expert(m,cells[i],i,point(1.99,-1.49 - (i - 7) * 1.17,.2),selected,sx)
  ports[10] = state(m,cells[10],10,point(-.96,-2.74,.21),selected,sx)
  finish(m,p,data,ports,point,sx,selected)
  transport(m,data,ports,selected)
  return m
}

/** The same 13 stations and 19 dependencies fit in portrait by cascading
 * attention above routing. The last row turns right towards the chosen ID. */
function portrait(m: Assembly, p: SceneProps, data: Panorama, selected: number): Assembly {
  const cells = data.points, ports: Port[] = []
  const start: V = [-3.42,6.41,.35]
  chip(m,p,start,2.43,false)
  for (const [n,x,y] of [
    [0,-.31,6.27],[1,3.93,6.27],[3,3.93,3.1],[5,3.93,-.07],[10,-3.92,-3.87],
  ]) ports[n] = state(m,cells[n],n,[x,y,.18],selected,1.34)
  path(m,[start,ports[0].input],gold,1.71)
  for (const [n,y] of [[2,3.10],[4,-.07]]) {
    const a = attention(m,cells[n],n,[-1.49,y,-.24],selected,1.63)
    a.input = [1.84,y+.62,-.24]
    a.output = [1.84,y-.62,-.24]
    ports[n] = a
  }
  ports[6] = router(m,cells[6],[3.93,-3.87,.18],selected)
  for (const i of [7,8,9]) ports[i] = expert(m,cells[i],i,[.03,-2.70-(i-7)*1.17,.2],selected,1.23)
  const last: Point = (x,y,z=0) => [-x*1.7-7.66,y-5.02,z]
  finish(m,p,data,ports,last,1.7,selected,true)
  ports[11].input = [-3.71,-6.26,.19]
  transport(m,data,ports,selected,true)
  return m
}
