import type { MachineModule, SceneProps } from '../contract'
import { chip, cyan, gold, light, mint, newModel, path, periwinkle, plate, solid } from './parts'
import { add, clamp, curve, stretchPanel, tint, type Assembly, type Pick, type V } from './space'

/** A removable carrier for one layer. The large pads are operations, never
 * checkpoint activations. Only declared dependencies get signal traces. */
const hues: Record<string, number> = {
  memory: mint, query: cyan, kv: cyan, global: mint, reuse: mint, index: mint,
  window: mint, attn: 0x6fafff, mix: 0x729ceb, gate: 0xa7a0ff,
  expert: periwinkle, sum: 0xb09bff, patch: mint, embed: mint, id: gold, head: periwinkle,
}

function sockets(m:Assembly, item:MachineModule, pick:Pick, place:V, span:number, color:number) {
  // Counts have an explicit source. Geometry is a key to each module, not to a run.
  const slot = (x:number,y:number,z:number,w:number,h:number,c:number) =>
    solid(m,add(place,[x,y,z]),[w,h,.064],c,{pick})
  const group = (cols:number,rows:number) => {
    const pitch=span*.77/cols
    for (let i=0;i<cols*rows;i++) slot((i%cols-(cols-1)*.5)*pitch,
      .475+(Math.floor(i/cols)-(rows-1)*.5)*.074,.079,pitch*.68,.046,color)
  }
  switch (item.kind) {
    case 'memory': group(8,3); break // 24 n-gram hash heads
    case 'query': group(16,4); break // 64 heads
    case 'index': group(16,2); break // 32 index heads
    case 'attn':
      if (item.tag==='16 H') group(8,2) // 16 vision heads
      else if (item.tag==='Σ KV') group(8,1) // output projection groups
      else if (item.tag==='× 3') group(3,1) // draft blocks
      break
    case 'gate': if (item.tag==='384 → 6') group(6,1); break // six routed slots
    case 'sum': if (item.tag==='Σ + 1') group(7,1); break
    case 'expert': {
      // Two projected branches multiply before the down projection.
      for (const direction of [-1,1]) {
        slot(.218*span*direction,.475,.08,.32*span,.082,color)
      }
      // A centered product dot avoids suggesting the two branches are added.
      slot(0,.478,.078,.076,.076,color)
      break
    }
    case 'global': group(item.tag==='2 → 1'?2:1,1); break
    case 'mix': group(4,item.tag==='37–39' ? 3 : 1); break // four streams per input
    case 'patch': case 'merge': if (item.tag==='3 × 3') group(3,3); break
    default: break
  }
}

function consolePart(m:Assembly, item:MachineModule, i:number, center:V, span:number, chosen:boolean, near:boolean) {
  const pick:Pick = ['module',i]
  const hue = hues[item.kind] ?? cyan
  const rim = chosen ? gold : hue
  const level = chosen ? .37 : .14
  const at = add(center,[0,0,level])
  const foot = add(center,[0,0,-.045])
  solid(m,foot,[span+.12,1.54,.115],tint(rim,chosen ? .86 : near ? .56 : .32),{pick, back:true})
  solid(m,add(foot,[0,0,.07]),[span,1.46,.13],0x071724,{pick,back:true})
  solid(m,add(at,[0,0,-.045]),[span-.14,1.34,.17],chosen?0x975316:tint(hue,near ? .36 : .24),{pick})
  const key = add(at,[0,-.135,.12])
  const mark = {title:item.tag,mono:true,large:true}
  plate(m,key,[span-.35,.916,.17],mark,chosen?gold:tint(hue,near ? .49 : .34),pick,chosen)
  sockets(m,item,pick,at,span,chosen ? 0xffecb5 : tint(hue,near ? .97 : .76))
  // Side contacts connect the lifted part to its socket. They are mechanical.
  for (const side of [-1,1]) for (const y of [-.32,0,.32]) {
    solid(m,add(center,[(span*.5-.055)*side,y,level/2]),[.095,.115,level+.19],tint(rim,chosen?1:.72),{pick})
  }
  if (chosen) {
    m.lookAt = key
    light(m,add(at,[0,0,-.23]),span*1.55,0xffbf6b,.42)
  }
}

function positions(total:number, dx:number, split:boolean, portrait:boolean):V[] {
  if (portrait && total!==9) {
    const x = dx*.5, y=2.81
    if (total===3) return [[-x,y,0],[x,0,0],[-x,-y,0]]
    if (total===4) return [[-x,y,0],[x,y,0],[0,0,0],[0,-y,0]]
    if (total===5) return [[0,y,0],[-x,0,0],[x,0,0],[x,-y,0],[-x,-y,0]]
    return [[-x,y,0],[x,y,0],[x,0,0],[-x,0,0],[-x,-y,0],[x,-y,0]]
  }
  // Put the fork in the middle of the first column and the attention and
  // expert reunions on adjacent rows. IDs and dependency order stay fixed.
  if (split) return [
    [-2*dx,0,0], [-dx,1.19,0], [-dx,-1.19,0], [0,-1.19,0],
    [0,1.19,0], [dx,1.19,0], [2*dx,1.19,0], [2*dx,-1.19,0], [dx,-1.19,0],
  ]
  if (total===3) return [[-dx,.70,0],[0,-.68,0],[dx,.70,0]]
  if (total===4) return [[-dx,1.19,0],[-dx,-1.19,0],[0,0,0],[dx,0,0]]
  if (total===5) return [[-dx,.12,0],[0,1.18,0],[0,-1.18,0],[dx,1.18,0],[dx,-1.18,0]]
  const rows = Math.ceil(total/3)
  return Array.from({length:total},(_,i)=>{
    const row = Math.floor(i/3), sign = row%2 ? -1 : 1
    return [(i%3-1)*dx*sign, ((rows-1)/2-row)*2.53, 0]
  })
}

/** The bypasses stay outside the pad faces. A→B is an operation dependency,
 * never a timing, speed, weight or attention measurement. */
function trace(a:V,b:V,dx:number, bypass=false):V[] {
  if (bypass) {
    const h = b[1] < 0 ? -2.34 : 2.34
    const first: V = [a[0]+dx*.33,h,.075], last: V = [b[0],h,.075]
    return [
      ...curve(a,add(a,[dx*.3,0,0]),first,add(first,[dx*.14,0,0]),10),
      ...curve(add(last,[-dx*.12,0,0]),last,last,b,10),
    ]
  }
  const x=b[0]-a[0], y=b[1]-a[1]
  const horiz=Math.abs(x)>dx*.5, vert=Math.abs(y)>1.7
  if (Math.abs(x)>dx*1.5) {
    const dy = (a[1] < 0 ? -1 : 1) * 1.02
    const up=add(a,[0,dy,.045]), dn=add(b,[0,dy,.045])
    return [a,...curve(add(up,[0,-dy*.4,0]),up,up,add(up,[x*.12,0,0]),6),
      ...curve(add(dn,[-x*.12,0,0]),dn,dn,add(dn,[0,-dy*.4,0]),6),b]
  }
  if (horiz && vert) {
    return curve(a,add(a,[x*.44,0,.025]),add(b,[-x*.44,0,.025]),b,14)
  }
  return curve(a,add(a,[x*.4,0,.025]),add(b,[-x*.4,0,.025]),b,12)
}

/** A board may open on a non-text operation. The selected word identifies
 * a position only. Of the boards with a word chip, only E consumes its ID. */
function source(m:Assembly, p:SceneProps, first:MachineModule, entry:V, start:V, span:number, across:boolean) {
  const inputs: Record<string,string> = {
    '14²':'RGB · 3×14×14',
    '4 → 1':'L39 · 4×5120',
    'T':'z × 129280',
    '37–39':'L37–39 · 4×5120',
  }
  const title=inputs[first.tag]
  if (title) {
    const width=Math.min(span+.85,Math.max(3.46,span+.25))
    // Use the board's real input as its transition anchor and mark. It never
    // invokes a text pick or introduces an extra dependency between modules.
    plate(m,entry,[width,across ? .92 : .81,.17],
      {title,mono:true,large:true},0x16606f).carry=true
    path(m,[entry,start],cyan,2.1,true)
  } else {
    chip(m,p,entry,across ? 1.97 : 1.51,false)
    if (first.kind==='embed') path(m,[entry,start],gold,2.2,true)
  }
}

export function board(p:SceneProps, aspect:number):Assembly {
  const across=aspect>=2.2, portrait=aspect<.96
  const m=across ? newModel(.14,.202,-.015) : newModel(.17,.26,-.047)
  const parts=p.explore?.modules ?? []
  if (!parts.length) {
    chip(m,p,[0,0,0],2.1)
    return m
  }
  const current=clamp(p.explore?.module ?? 0,0,parts.length-1)
  const main=parts.length===9, split=main && across
  const narrow=portrait && !main
  const height=narrow ? 8.17 : split ? 5.67 : main ? 7.64 : parts.length===3 ? 4.12 : 5.18
  const pitch=narrow ? 1 : split ? 4 : 2
  const extra=main ? clamp((aspect-1.42)*.86,0,.35) : 0
  const spread=clamp(aspect/1.42,.88,1.68)+extra
  const dx=narrow ? 3.48 : portrait ? 3.08 : across ? clamp(((height+1.56)*aspect-1.17)/(pitch+.72),3.22,9.24) : 3.55*spread
  const span=Math.min(across?6.12:3.67,dx*.72)
  const pos=positions(parts.length,dx,split,portrait)
  const width=pitch*dx+span+1.17
  // The slab is deliberately darker than the traces and component faces.
  solid(m,[0,0,-.46],[width+.01,height+.04,.28],0x21516b,{back:true})
  solid(m,[0,0,-.25],[width,height,.19],0x0d293c,{back:true})
  for (const side of [-1,1]) {
    const x=side*(width/2-.21)
    solid(m,[x,0,-.119],[.034,height-.64,.049],0x38738d,{back:true})
    for (const sign of [-1,1]) {
      const y=sign*(height/2-.28)
      solid(m,[x,y,-.092],[.18,.18,.12],0x89b5c0,{back:true})
      solid(m,[x,y,-.012],[.105,.033,.056],0x11323e,{back:true})
    }
  }
  const colour = p.layer<20 ? mint : periwinkle
  const linked=new Set(parts[current].from)
  parts.forEach((part,i)=>{
    if (part.from.includes(current)) linked.add(i)
    for (const start of part.from) {
      const warm=i===current || start===current
      const line=trace(pos[start],pos[i],dx,split && start===0 && (i===3 || i===5))
      path(m,line,warm?gold:tint(colour,.8),warm?2.3:1.42,true,0)
      const last=m.paths[m.paths.length-1]
      last.interval=[start/parts.length,i/parts.length]
      last.opacity=warm?1:.82
      last.pick=['module',i]
      if (warm) direction(m,line,i)
    }
  })
  parts.forEach((part,i)=>consolePart(m,part,i,pos[i],span,current===i,linked.has(i)))
  const exit = pos.at(-1)!
  const entry:V = [narrow ? -dx/2 : pos[0][0],height*.5+(across ? .63 : main ? .49 : .56),.36]
  source(m,p,parts[0],entry,pos[0],span,across)
  const title=main?'L'+p.layer+'   /   '+p.layers[p.layer].kind:parts.length+'   ×   ƒ'
  plate(m,[narrow ? dx/2 : split ? 2*dx : dx,height*.5+(across ? .64 : .52),.04],[span+.33,across ? .79 : .60,.16],{title,mono:true,large:true},0x154461)
  light(m,add(exit,[0,0,-.32]),width*.37,colour,.2)
  m.bounds=[[0,across ? .61 : .47,.05],[width+.24,height+(across?1.48:1.19),1.46]]
  if (portrait && main) stretchPanel(m,1,clamp(1.17/aspect,1,1.62))
  m.rate=.52
  return m
}

function direction(m: Assembly, line: V[], target: number) {
  const i = Math.floor((line.length-1)/2)
  const a = line[i], b = line[i+1]
  const dx = b[0]-a[0], dy = b[1]-a[1]
  const length = Math.hypot(dx,dy)
  if (!length) return
  const u = dx/length, v = dy/length
  const x = a[0]+dx/2, y = a[1]+dy/2
  const wing = (t: number):V => [x-u*.08-v*t,y-v*.08+u*t,.097]
  m.paths.push({
    points:[wing(-.113),[x+u*.083,y+v*.083,.097],wing(.113)],
    width:1.67,color:0xffe3a4,pick:['module',target],
  })
}
