import type { DepthGraph, SceneProps } from '../contract'
import { arc, badge, bank, bead, finish, fraction, lead, panel, relative, type Panel } from './depth-parts'
import { signalOrder, type SignalName } from '../signal/order'
import { spread } from './spread'
import { stack } from './depth-stack'
import { chip, cyan, gold, ice, mint, navy, peak, periwinkle, piece, plate, polarity } from './parts'
import { add, clamp, curve, type Pick, type V } from './space'

const muted=0x697c8e
const neutral=0x6598b2
const step=(name:SignalName):Pick=>['module',signalOrder.indexOf(name)]
const branch=(id:number):Pick=>['expert',id]
const target=(id:number):Pick=>['candidate',id]
const node=(i:number):Pick=>['node',i]
const edge=(j:number,i:number):Pick=>['edge',j*12+i]

function geometry(aspect:number) {
  const tall=aspect<.935, ratio=tall ? 1/aspect : aspect
  return panel(tall,clamp(ratio/1.775,.9,2.32),clamp(1.423/ratio,1,1.25))
}

/** An aggregate operation receives or emits a whole vector. A neutral
 * spoke carries no coordinate-specific weight. */
function bundle(view:Panel, bank:V[], port:V, inbound:boolean, time:[number,number]) {
  for (const a of bank) {
    lead(view,inbound ? arc(a,port,-.22) : arc(port,a,-.22),neutral,1.25,.65,time)
  }
}

function layerLabels(view:Panel, p:SceneProps) {
  const zh=p.lang==='zh'
  const v=view.tall ? 5.133 : 4.919
  const heading=(u:number,text:string,width:number,color:number,name:SignalName)=>badge(view,[u,v,.13],
    text,view.tall ? Math.min(1.73,width) : width,.815,color,step(name))
  heading(-9.68,zh ? '输入' : 'Input',1.79,0x175955,'entry')
  heading(-6.09,zh ? '注意后' : 'After',1.756,0x175955,'carry')
  heading(-4.128,'RMS',1.481,navy,'router')
  heading(5.264,'Σ',.89,0x44477e,'sum')
  heading(9.43,zh ? '输出' : 'Out',1.75,0x44477e,'send')
  const mark='L'+p.layer+' · 6 + 1'
  badge(view,[.27,view.tall ? 5.96 : v,.18],mark,view.tall ? 2.77 : 4.16,.873,0x454981,step('gate'))
}

/** Branch values are already weighted. Build the sum in the original
 * six-then-shared order. It is one input to the second mHC step, distinct
 * from the residual streams and from that step's next read. */
function layer(p:SceneProps, graph:DepthGraph, aspect:number) {
  const view=geometry(aspect), {tall}=view
  const series=(values:readonly number[], u:number, lift:number, phase:number)=>
    bank(view,values,(_,t)=>[u+lift*(1-t*t),-.154-3.916*t,.492*(1-t*t)-.174*t],.616,phase)
  const input=series(graph.input,-9.68,-.219,.048)
  const after=series(graph.afterAttention,-6.09,.111,.231)
  const rms=series(graph.expertInput,-4.128,-.154,.342)
  const sum=graph.branches.reduce((acc,b)=>acc.map((x,i)=>x+b.contribution[i]),graph.input.map(()=>0))
  const sums=series(sum,5.264,.169,.762)
  const output=series(graph.outputs[p.layer],9.43,.313,.976)
  const attn:V=[-7.83,-.132,.479], hc:V=[7.378,-.132,.411]
  const zh=p.lang==='zh'
  badge(view,attn,zh ? '注意力' : 'Attn',1.815,.865,0x16655a,step('prepare'))
  badge(view,hc,'mHC',1.725,.867,0x474c90,step('mix'))
  bundle(view,input,attn,true,[.048,.152])
  bundle(view,after,attn,false,[.152,.231])
  bundle(view,sums,hc,true,[.762,.868])
  bundle(view,output,hc,false,[.868,.976])
  for (const [i,a] of after.entries()) {
    lead(view,[a,rms[i]],neutral,1.36,.71,[.231,.342])
  }
  const t:V=[-3.597,-.144,-.621]
  bundle(view,rms,t,true,[.342,.395])
  const magnitudes=graph.branches.map(b=>Math.hypot(...b.contribution))
  const maxMagnitude=peak(magnitudes)
  const maxTerm=peak(graph.branches.map(b=>peak(b.contribution)))
  let focus=hc
  graph.branches.forEach((b,index)=>{
    const selected=graph.expert===b.id, off=graph.cut===p.layer && graph.muted===b.id
    const shared=b.id===384, pick=branch(b.id)
    const f=fraction(index,graph.branches.length), z=.384-.555*f*f
    const v=-.148-3.816*f
    const id:V=[-2.158,v,z]
    if (selected) focus=id
    const color=off ? muted : selected ? gold : shared ? 0x176159 : 0x454b88
    const name=shared ? (zh ? '共享' : tall ? 'S' : 'Shared') : '#'+b.id
    const width=tall ? 1.214 : 1.976*clamp(view.sx,1,1.62)
    const reach=.477*(tall ? .889 : width)/view.sx
    const inlet=add(id,[-reach,0,-.124]), outlet=add(id,[reach,0,-.124])
    badge(view,id,(off ? '×' : '')+name,width,.889,color,pick,selected && !off)
    const strength=relative(magnitudes[index],maxMagnitude)
    const feed=off ? muted : shared ? mint : periwinkle
    lead(view,arc(t,inlet,-.111),feed,.897+2.36*strength,.199+.724*strength,
      off ? undefined : [.395,.495],pick)
    const left:V=[-.951,v,z]
    lead(view,[outlet,left],feed,.948+1.3*strength,.194+.611*strength,off ? undefined : [.495,.553],pick)
    b.contribution.forEach((x,i)=>{
      const k=fraction(i,b.contribution.length)
      const q:V=[.884+1.835*k,v+.111*(1-k*k),z+.324*(1-k*k)]
      bead(view,q,x,maxTerm,.326,.553,pick,selected ? (off ? ice : gold) : undefined,off ? muted : polarity(x))
      const port:V=[2.991,v-.231*k,z-.343]
      const line=[q,add(q,[.142,0,-.45]),...arc(port,sums[i],.081)]
      const scale=relative(x,maxTerm)
      lead(view,line,off ? muted : polarity(x),
        (selected ? 1.17 : .57)+1.74*scale,off ? .15 : (selected ? .44+.511*scale : .121+.421*scale),
        x===0 ? undefined : [.553,.762],pick)
    })
  })
  // Four state streams bypass the experts. This folded lead comes from the
  // attention operation, not from a normalized scalar in the RMS column.
  const a:V=[-5.879,-4.997,-.918], b:V=[6.914,-4.997,-.918]
  lead(view,[
    ...curve(attn,add(attn,[0,-1,-.95]),add(a,[-1.41,0,0]),a,15),
    ...curve(b,add(b,[.873,0,0]),add(hc,[0,-1,-.85]),hc,15),
  ],cyan,1.83,.72,[.231,.868])
  badge(view,[.144,-4.997,.032],'× 4',1.183,.657,navy)
  chip(view.m,p,view.point([-7.84,3.016,.871]),1.956,false)
  layerLabels(view,p)
  return finish(view,focus,.611)
}

function signed(x:number) {
  // Keep a very small, nonzero term distinguishable from the exact zero.
  if (x===0) return '0'
  return (x>0 ? '+' : '−')+(Math.abs(x)<.0005 ? Math.abs(x).toExponential(1) : Math.abs(x).toFixed(3))
}

/** The 40-layer head is independent of the small opening head. There is
 * no constant input here. Preserve the vocabulary row j for every edge,
 * even when the outside list is sorted by the latest probabilities. */
function readout(p:SceneProps, graph:DepthGraph, aspect:number) {
  const view=geometry(aspect), {m,tall,sx,sy}=view
  const chosen=Math.max(0,graph.head.findIndex(h=>h.candidate.id===graph.target))
  const channel=graph.channel
  const high=peak(graph.hidden), scores=peak(graph.head.map(h=>h.candidate.logit))
  const max=peak(graph.head.map(h=>peak(h.terms)))
  const sources=graph.hidden.map((x,i)=>{
    const t=fraction(i,graph.hidden.length), active=channel===i
    const q:V=[-6.531-.624*(1-t*t),-.316-4.237*t,.861*(1-t*t)+.227*t]
    const a:V=[-8.989,q[1],.013]
    bead(view,q,x,high,.688,.166,node(i),active ? gold : undefined)
    badge(view,a,'H'+(i+1),tall ? sy*.706 : 1.709,tall ? 1.021 : .664*sy,
      active ? gold : 0x195750,node(i),active)
    const pin=add(a,[.471*(tall ? 1.021 : 1.709)/sx,0,-.129])
    lead(view,[pin,q],active ? gold : neutral,active ? 1.966 : 1.19,.7,undefined,node(i))
    return q
  })
  const goals=graph.head.map(({candidate:c},j)=>{
    const t=fraction(j,graph.head.length), active=j===chosen
    const q:V=[4.497+.56*(1-t*t),-.316-4.237*t,.793*(1-t*t)-.296*t]
    const pick=target(c.id)
    bead(view,q,c.logit,scores,active ? 1.178 : .981,.862,pick,active ? gold : undefined)
    const stagger=tall && p.lang==='en'
    const u=tall ? (stagger ? 7.156+(j%2)*1.675 : 7.71) : 8.151
    const at:V=[u,q[1],q[2]+.089]
    const w=tall ? (stagger ? 3.101 : 1.59)*sy : 3.797*sx
    const h=tall ? 1.36 : 1.45*sy
    plate(m,view.point(at),[w,h,.166],{title:piece(c.text),detail:signed(c.logit),large:true},
      active ? gold : 0x234664,pick,active)
    const inlet=add(at,[-.473*(tall ? h : w)/sx,0,-.144])
    lead(view,[q,inlet],active ? gold : neutral,active ? 2.516 : 1.41,.82,[.862,.976],pick)
    return q
  })
  function term(i:number,j:number) {
    const x=graph.head[j].terms[i], hot=j===chosen && i===channel
    const nearby=j===chosen || i===channel
    const power=relative(x,max)
    const alpha=hot ? .99 : nearby ? .394+.527*power : .124+.218*power
    const width=hot ? 3.72+1.421*power : nearby ? 1.09+1.44*power : .729+.731*power
    const path=arc(sources[i],goals[j],hot ? 1.87 : .328+.43*power,27)
    lead(view,path,polarity(x),width,alpha,nearby && x!==0 ? [.166,.862] : undefined,edge(j,i))
    return path[13]
  }
  graph.head.forEach(({terms},j)=>terms.forEach((_,i)=>{
    if (i!==channel || j!==chosen) term(i,j)
  }))
  const focus=term(channel,chosen)
  const value=graph.head[chosen].terms[channel]
  const color=value===0 ? navy : value>0 ? 0x146355 : 0x904333
  const v=tall ? 5.861 : 5.424
  const label='H'+(channel+1)+' × W'
  if (tall) plate(m,view.point([0,v,.3]),[2.46,1.383,.139],
    {title:label,detail:signed(value),large:true},color,edge(chosen,channel))
  else badge(view,[0,v,.3],label+' = '+signed(value),6.73,1.067,color,edge(chosen,channel))
  badge(view,[tall ? 4.81 : 8.141,v,.31],p.lang==='zh' ? '得分' : 'Score',1.864,.929,navy)
  badge(view,[-5.623,v,.31],'L39',1.521,.929,navy)
  chip(m,p,view.point([-8.759,v,.493]),2.296,false)
  return finish(view,focus,.664)
}

export function depth(p:SceneProps, graph:DepthGraph, aspect:number) {
  switch (graph.view) {
    case 1: return stack(p,graph,aspect)
    case 2: return layer(p,graph,aspect)
    case 3: return graph.comparison ? spread(geometry(aspect),p.lang,graph.comparison,graph.channel) : readout(p,graph,aspect)
  }
}
