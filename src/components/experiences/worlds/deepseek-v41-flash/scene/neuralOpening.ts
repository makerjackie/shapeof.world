import type { SceneProps } from '../contract'
import type { NetworkColumn, NetworkFrame } from '../mini/network-types'
import type { Panorama } from '../mini/panorama'
import { chip, gold, light, navy, newModel, peak, plate, polarity, solid } from './parts'
import { nodeKey, resolveFocus } from './select'
import { add, axes, clamp, curve, mul, type Assembly, type Pick, type V } from './space'

const station = (n: number): Pick => ['module',n]
const node = (column: number, index: number): Pick => ['node',nodeKey(column,index)]
const muted = 0x567e9d
const early = [ .065,.12,.16,.21,.25,.31 ]
const tLinear = .425, tRaw = .46, tRank = .49
const tParts = .61, tSum = .726, tHidden = .784, tLogit = .99

/** u follows the calculation and v crosses the array of channels. Position
 * whole objects in the camera's initial basis. The spheres stay round, and
 * depth remains available to orbit and pick after the layout has been set. */
function layout(m: Assembly, aspect: number, zh: boolean) {
  const tall = aspect < .96
  const ratio = tall ? 1 / aspect : aspect
  const sx = clamp(ratio / 1.73,.83,2.16)
  const sy = clamp(1.43 / ratio,1,1.31)
  const size = clamp(.72 + sx*.34,1,1.36)
  const {right,up,near} = axes(m.pose)
  const place = ([u,v,z]: V) => add(add(
    mul(right,tall ? -v*sy : u*sx),
    mul(up,tall ? -u*sx : v*sy)),mul(near,z))
  return { tall, sx, sy, size, place, zh }
}

type Layout = ReturnType<typeof layout>

function label(m: Assembly, at: V, title: string, width: number, height: number, color: number, pick: Pick) {
  plate(m,at,[width,height,.13],{title,mono:true,large:true},color,pick)
}

function neuron(m: Assembly, at: V, value: number, max: number, cap: number, pick: Pick,
  when: number, ring?: number, color = polarity(value)) {
  const energy = Math.sqrt(Math.abs(value) / max)
  const d = cap*(.59+.41*energy)
  solid(m,at,[d,d,d],color,{
    surface:'orb',pick,energy,ring,hot:ring===gold,phase:value===0 ? undefined : when,
  })
  if (ring) light(m,at,d*3.3,ring,.57)
  else if (energy>.53 && cap>.37) light(m,at,d*2.45,color,.19*energy)
}

/** Neutral traces are folded operation dependencies. Coloured scalar terms
 * never borrow their sign or magnitude from a screen-space coordinate. */
function trace(m: Assembly, points: V[], pick: Pick, start: number, end: number,
  color = muted, width = 1.25, opacity = .74, moving = true) {
  m.paths.push({points,pick,color,width,opacity,moving,interval:[start,end]})
}
function join(a: V, b: V, depth = .17, count = 13) {
  const arm = (b[0]-a[0])*.38
  return curve(a,add(a,[arm,0,depth]),add(b,[-arm,0,depth]),b,count)
}
function fraction(i: number, n: number) {
  return n===1 ? 0 : (2*i/(n-1)-1)
}

function paintRow(m: Assembly, col: NetworkColumn, places: V[], cap: number,
  pick: (i: number)=>Pick, phase: number) {
  const max = peak(col.values)
  col.values.forEach((value,i)=>neuron(m,places[i],value,max,cap,pick(i),phase))
}

/** Fold the attention phases into five 12-coordinate ribbons. E, X, C0,
 * Enc and C1 retain their own click targets and their actual signed values. */
function prefix(m: Assembly, graph: Panorama, view: Layout, entry: V, dec: V[]) {
  const {tall,sx,size} = view
  const centers: V[] = []
  for (let k=0;k<5;k++) {
    const point = graph.points[k]
    const max = peak(point.value)
    const v = .25 - k*.90
    const base: V = [-7.72,v,-.27 + .19*Math.cos(k*.93)]
    centers.push(base)
    const mark: V = [-9.38,v,.18]
    label(m,mark,point.tag,tall ? .81 : Math.max(.85,sx*.96),tall ? .79 : .59,navy,station(k))
    const cols = Math.ceil(point.value.length/2)
    point.value.forEach((value,i)=>{
      const u = fraction(i%cols,cols)
      const pos = add(base,[u*.893,(i<cols ? .173 : -.173)+.093*(1-u*u),.19*(1-u*u)])
      neuron(m,pos,value,max,Math.min(.34,.32*sx),station(k),early[k])
    })
  }
  trace(m,[entry,centers[0]],station(0),0,early[0],gold,1.73)
  for (const link of graph.links) {
    const {from,to} = link
    if (to>5) continue
    const a = centers[from]
    if (to<5) {
      const bypass = to-from>1
      const lead = add(a,[bypass ? 1.22 : -.97,-.11,-.14])
      const end = add(centers[to],[bypass ? 1.22 : -.97,.16,-.14])
      trace(m,[a,lead,end,centers[to]],station(to),early[from],early[to],muted,1.14,.51)
    } else {
      const origin = add(a,[.98,.015,-.09])
      const inlet = add(dec[from===3 ? 7 : 9],[-.12,0,-.21])
      trace(m,join(origin,inlet,-.31),station(5),early[from],early[to],muted,1.58,.8)
    }
  }
  label(m,[-5.43,tall ? 4.99 : 4.56,.11],view.zh ? '解码' : 'Dec',
    tall ? 1.43 : 1.59*size,.76*size,0x1b635e,station(5))
}

/** The two fan-shaped matrices use exactly one wire per stored coefficient.
 * Router lines end at the linear projection, before the score nonlinearity.
 * The readout includes its constant 1 and preserves original vocabulary order. */
function fan(m: Assembly, net: NetworkFrame, left: V[], right: V[], prominent: number[],
  times: [number,number], readout = false) {
  const links = net.edges.filter(e=>e.from===0 && e.to===1)
  const max = peak(links.map(e=>e.term))
  net.edges.forEach((e,k)=>{
    if (e.from!==0 || e.to!==1) return
    const strong = prominent.includes(e.j)
    const strength = Math.sqrt(Math.abs(e.term)/max)
    const color = polarity(e.term)
    const alpha = strong ? .53+.41*strength : .103+.15*strength
    const width = strong ? .98+1.49*strength : .58+.83*strength
    const pick: Pick = readout ? ['edge',k] : station(6)
    trace(m,join(left[e.i],right[e.j],.24+Math.abs(e.i-e.j)*.029),pick,
      times[0],times[1],color,width,alpha,strong && e.term!==0)
  })
}

/** Each route has separate pins for W·x, s and s+b. Only the selected rank
 * gets a ring. The two coefficient traces start at s and use the actual λ. */
function gate(m: Assembly, graph: Panorama, router: NetworkFrame, view: Layout, dec: V[]) {
  const places: V[][] = []
  const pick = station(6)
  const selected: number[] = []
  const cap = view.size
  const bank = router.columns
  const maximum = bank.map(col=>peak(col.values))
  for (let c=1;c<=4;c++) {
    const col = bank[c]
    places[c] = col.values.map((value,i)=>{
      const t = fraction(i,col.values.length), arch = 1-t*t
      const u = -2.33+.286*arch+.061*t
      const v = .16-3.18*t
      const d = .35*arch+.148*t
      const point: V = c===1 ? [u-.87,v,d-.31] : c===2 ? [u-.468,v,d-.11] :
        c===3 ? [u-.28,v+.303,d+.04] : [u+.081,v,d+.06]
      const hot = c===4 && col.active?.[i]
      if (hot) selected.push(i)
      const diameter = c===1 ? .267 : c===2 ? .288 : c===3 ? .158 : hot ? .606 : .498
      neuron(m,point,value,maximum[c],diameter,pick,c===1 ? tLinear : c===2 ? tRaw : tRank,hot ? gold : undefined)
      return point
    })
  }
  fan(m,router,dec,places[1],selected,[early[5],tLinear])
  for (const e of router.edges) {
    if (e.from===0 || e.to===5) continue
    const a = places[e.from][e.i], b = places[e.to][e.j]
    trace(m,[a,b],pick,e.to===2 ? tLinear : tRaw,e.to===2 ? tRaw : tRank,
      polarity(e.term),1,.63,e.term!==0)
  }
  label(m,[-2.42,view.tall ? 4.99 : 4.56,.23],view.zh ? '8 选 2' : '8 → 2',
    view.tall ? 1.82 : 2.13*cap,.76*cap,0x375a71,pick)
  for (const e of router.edges.filter(edge=>edge.to===5)) {
    const id = graph.points.findIndex(p=>p.kind==='state' && p.expert===e.i)
    if (id<0) continue
    const to = expertBase(id)
    const a = places[e.from][e.i]
    const b = add(to,view.tall ? [-1.712,0,.051] : [-.9,0,.21])
    const w = graph.links.find(link=>link.from===6 && link.to===id)?.value[0] ?? e.term
    trace(m,curve(a,add(a,[.78,.34,1.09]),add(b,[-.56,0,.36]),b),station(id),
      tRank,tParts,polarity(w),1.14+1.43*Math.abs(w),.94,w!==0)
  }
}

const expertBase = (id: number): V => [.26,(8-id)*2.83-.23,id===9 ? .12 : id===7 ? .19 : .49]

function contributions(m: Assembly, graph: Panorama, mix: NetworkFrame, view: Layout, dec: V[], h: V[]) {
  const columns = mix.columns
  const input: V[][] = [dec]
  // The model sums residual, shared, first routed, second routed. The visual
  // order puts the two chosen experts together and S below both.
  for (const index of [7,8,9]) {
    const point = graph.points[index]
    const center = expertBase(index), pick = station(index)
    const pin = view.tall ? add(center,[-1.397,0,.11]) : add(center,[0,.982,.14])
    const shared = index===9
    const title = shared ? (view.zh ? '共享' : 'Shared') : point.tag
    const width = shared && !view.zh ? 2.05 : 1.28
    label(m,pin,title,view.tall ? Math.max(1.37,width) : view.size*width,.63*view.size,
      index===9 ? 0x1b625a : 0x464b94,pick)
    const max = peak(point.value)
    const bank = index===9 ? 1 : index-5
    input[bank] = point.value.map((value,i)=>{
      const t = i%4-1.5
      const pos = add(center,[t*.487,(1-Math.floor(i/4))*.443,-.127*t*t+.19])
      neuron(m,pos,value,max,.383,pick,tParts)
      return pos
    })
  }
  const sum = columns[4]
  const sums: V[] = h.map(([u,v,z])=>[u-.638,v,z-.25])
  paintRow(m,sum,sums,.267,()=>station(10),tSum)
  const max = peak(mix.edges.filter(e=>e.to===4).map(e=>e.term))
  for (const e of mix.edges) {
    const color = polarity(e.term)
    if (e.to===5) {
      trace(m,[sums[e.i],h[e.j]],station(10),tSum,tHidden,color,1.44,.92,e.term!==0)
      continue
    }
    if (e.to!==4) continue
    const a = input[e.from][e.i], b = sums[e.j]
    if (e.from===0) {
      // One residual per channel. These run under the experts with no
      // contribution from the routing coefficients.
      const v = -4.716+fraction(e.i,dec.length)*.19
      const p: V = [-3.27,v,-.81], q: V = [1.065,v,-.81]
      trace(m,[
        ...curve(a,add(a,[.83,-.29,-.92]),add(p,[-.81,0,0]),p,11),
        ...curve(q,add(q,[.94,0,0]),add(b,[-.37,-.22,-.54]),b,11),
      ],station(10),early[5],tSum,color,1.01,.251,e.term!==0)
    } else {
      // The branch orbs already contain weight × Down. Here term is the
      // contribution to the sum, not a second multiplication.
      const strength = Math.sqrt(Math.abs(e.term)/max)
      trace(m,join(a,b,.051),station(10),tParts,tSum,color,
        .82+strength*1.2,.29+.55*strength,e.term!==0)
    }
  }
  const rail: V = [-1.28,-4.716,-.82]
  for (const index of [7,8,9]) {
    const b = add(expertBase(index),[-.88,-.27,-.23])
    trace(m,curve(rail,add(rail,[0,.68,-.08]),add(b,[-.45,-.15,-.11]),b),
      station(index),early[5],tParts,muted,1.19,.61)
  }
  label(m,[-1.27,-4.716,.07],'+',.548,.55,navy,station(10))
  label(m,[2.91,view.tall ? 4.99 : 4.56,.23],view.zh ? '汇合' : 'Mix',
    view.tall ? 1.43 : 1.63*view.size,.76*view.size,0x414c89,station(10))
}

function candidates(m: Assembly, net: NetworkFrame, view: Layout, hidden: V[], lang: SceneProps['lang']) {
  const input = net.columns[0], output = net.columns[1]
  const selection = resolveFocus(net)
  const best = selection.node%1000
  const maxLogit = peak(output.values), maxH = peak(input.values)
  const sources = [...hidden]
  const bias = net.facts.biasIndex
  sources[bias] = [3.24,-4.715,.28]
  input.values.forEach((x,i)=>{
    const mark = i===bias
    neuron(m,sources[i],x,maxH,mark ? .415 : .567,node(0,i),tHidden,
      undefined,mark ? 0xf7c573 : polarity(x))
  })
  const at = sources[bias]
  label(m,add(at,[-.661,0,.05]),'b',.525,.5,navy,node(0,bias))
  const targets = output.values.map((value,i)=>{
    const t = fraction(i,output.values.length)
    const u = 6.051 + .421*(1-t*t) - .065*t, v = .023 - t*3.655
    const end: V = [u,v,.48*(1-t*t)+.148*t]
    const chosen = i===best, pick = node(1,i)
    neuron(m,end,value,maxLogit,chosen ? .884 : .691,pick,tLogit,chosen ? gold : undefined)
    const word = output.labels?.[i] ?? String(output.ids?.[i])
    const extend = lang==='en' && view.tall
    const wordPos: V = [view.tall ? (extend ? 7.69+i%2*1.115 : 8.17) : 8.336,v,end[2]+.02]
    const width = view.tall ? (extend ? 2.63 : 1.37) : 2.625*view.sx
    const height = (chosen ? 1.133 : 1.01) * (view.tall ? 1 : Math.min(view.sy,1.12))
    plate(m,wordPos,[width,height,.196],{title:word,large:true},
      chosen ? gold : 0x234766,pick,chosen)
    const inlet = add(wordPos,[-.457*(view.tall ? height : width)/view.sx,0,-.11])
    trace(m,[end,inlet],pick,.985,1,chosen ? gold : muted,chosen ? 2.22 : 1.22,.84,false)
    if (chosen) light(m,wordPos,2.77,gold,.235)
    return end
  })
  fan(m,net,sources,targets,[best],[tHidden,tLogit],true)
  const title = view.zh ? '得分' : 'Scores'
  if (view.tall) label(m,[6.37,5.21,.13],title,view.zh ? 1.43 : 1.84,.68,navy,station(11))
  else label(m,[8.29,4.78,.19],title,2.08*view.size,.73*view.size,navy,station(11))
}

/** A complete miniature forward slice. No large-model layer or parameter
 * count belongs in this view. Ordinary token cutaways are assembled separately. */
export function neuralOpening(p: SceneProps, aspect: number): Assembly | undefined {
  const explore = p.explore
  const graph = explore?.flow, net = explore?.net, entrance = explore?.entrance
  if (!graph || !entrance || net?.op!=='head') return
  const {router,mix} = entrance
  if (router.op!=='router' || mix.op!=='mix') return
  const m = newModel(.149,.143,-.014)
  const view = layout(m,aspect,p.lang==='zh')
  const entry: V = [-8.125,2.566,1.19]
  const dec: V[] = router.columns[0].values.map((_,i)=>{
    const t = fraction(i,router.columns[0].values.length)
    return [-5.43-.391*(1-t*t)+.1*t,-.302-t*3.906,.81*(1-t*t)-.231*t]
  })
  const hidden: V[] = net.columns[0].values.slice(0,net.facts.biasIndex).map((_,i)=>{
    const t = fraction(i,net.facts.biasIndex)
    return [3.26-.275*(1-t*t)+.091*t,-.29-t*3.872,.89*(1-t*t)+.151*t]
  })
  paintRow(m,router.columns[0],dec,.571,()=>station(5),early[5])
  prefix(m,graph,view,entry,dec)
  gate(m,graph,router,view,dec)
  contributions(m,graph,mix,view,dec,hidden)
  candidates(m,net,view,hidden,p.lang)
  // Preserve the evidence boundary in captures that omit the HTML legend.
  // This title belongs to the same miniature as the input, including 8 → 2.
  const caption:V = view.tall ? [entry[0]-1.744/view.sx,entry[1],.92] : [entry[0],4.765,.92]
  label(m,caption,view.zh?'两层微型实算':'2-layer mini',view.tall?3.29:Math.min(4.89,3.295*view.sx),
    view.tall?.74:.748*view.size,0x474075,station(0))
  for (const b of m.blocks) b.at = view.place(b.at)
  for (const line of m.paths) line.points = line.points.map(view.place)
  for (const l of m.lights) l.at = view.place(l.at)
  const token = view.place(entry)
  chip(m,p,token,view.tall ? 3.29 : Math.min(4.89,3.335*view.sx),false)
  m.lookAt = token
  m.magnify = p.focus ? 1.082 : 1
  m.rate = .54
  return m
}
