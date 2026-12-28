import type { Words } from './copy'
import { expertName, type DepthLens } from './depth'
import type { Lab } from './lab'
import { pct, visible } from './model'
import { outcome } from './signal/intervene'
import { describe } from './signal/words'
import { numeric } from './wire'

export function depthStory(l:Lab,d:DepthLens,w:Words) {
  const {s,input,lang}=l
  const {current:r,layer,initial,winner,changed,cutLayer}=d
  const line=(a:string,b:string)=>lang==='en'?b:a
  const phrase=visible(input.tokens[input.selected].text)
  const top=visible(r.choices[0].text)
  if(l.signal){
    const q=l.signal
    const info=describe(d,s,q)
    const {change,originalName,winner:leader,focus}=outcome(d)
    const cut=r.muted?.channel!==undefined
    const peek=!r.muted&&!d.other
    const g='G'+(q.link.j+1)
    const tag=expertName(d.projection.id)
    const question=q.name==='gate'&&peek
    const effect=cut&&(q.name==='gate'||q.name==='product')
    const title=effect?change?line('「'+leader+'」反超了「'+originalName+'」','“'+leader+'” takes the lead'):
      line('「'+leader+'」仍排第一','“'+leader+'” still leads'):
      question?line('只关一个数，首选会变吗？','Can one value change the lead?'):info.title
    const note=effect?
      line(focus+' 归零。本层选中的专家没变，后面有 '+d.changed+' 层换了专家。点下方小图，追踪变化传到了哪里。',
      'Zeroing '+focus+' leaves this layer’s selection intact. '+d.changed+' later layers change their expert sets. Tap the chart to follow the change.'):
      question?line('第 '+(s.layer+1)+' 层，'+(tag==='S'?'共享专家 S':'专家 '+tag)+'。'+g+' 是激活函数 SiLU 输出的第 '+(q.link.j+1)+' 个数。试着关掉它，看「'+originalName+'」还能不能排第一。',
        'Layer '+(s.layer+1)+' · '+(tag==='S'?'shared expert S':'expert '+tag)+'. '+g+' is one SiLU output. Mute it and see if “'+originalName+'” stays on top.'):info.note
    const short=effect?line(focus+' 归零，后续 '+d.changed+' 层换了专家。',focus+' off. '+d.changed+' layers reroute.'):
      question?line('试着关掉 '+tag+' 的 '+g+'。当前首选「'+originalName+'」。','Mute '+tag+' · '+g+'. “'+originalName+'” leads.'):info.short
    const label='L'+s.layer+' · '+(q.index+1)+' / '+q.order.length
    const link=q.start+' → '+q.end
    const summary=label+' · '+title+' · '+link
    return {title,text:note,short,narrow:label,caption:[w.mini,label+' · '+link],
      summary,cinema:line('40 层微型实算','40-layer miniature')+' · '+label+' · '+title}
  }
  const id=layer.id
  const which=(id<20?line('编码','Encoder '):line('解码','Decoder '))+(id%20+1)
  const selected='L'+id+' · '+which
  const dropped='L'+cutLayer+' '+expertName(r.muted?.expert??-1)+(r.muted?.channel!==undefined?' G'+(r.muted.channel+1):'')
  const head=s.depth===3
  const opening=s.depth===1
  const title=head?line('从 12 个数到六个候选','From 12 numbers to 6 scores'):
    !opening?selected+' · '+expertName(d.graph.expert):
    d.other?line('同一个编号，哪里开始变？','Same ID. Where does it change?'):
    r.muted?line('关掉 '+dropped+' 之后','After muting '+dropped):
    line('跟着「'+phrase+'」走过 40 层','Follow “'+phrase+'” through 40 layers')
  const difference=d.deltas[id]
  const compare=line('有 '+changed+' 层换了入选专家。',changed+' layers changed their expert sets.')
  const flip=r.muted&&d.before.choices[0].id!==r.choices[0].id
  const shift=flip?line('首选变成「'+top+'」。','“'+top+'” now leads. '):''
  const label=visible(winner.text)
  const data=d.different?pct(initial.p)+' → '+pct(winner.p):pct(winner.p)
  const note=head
    ? line('把最后的向量归一化。每个候选各有 12 个乘积，相加就是它的分数。点一个词或一条线看算式。',
      'Normalize the final state. Each candidate score sums 12 products. Pick a word or wire to inspect it.')
    : !opening
    ? line('点「追踪这一层」，从输入一路看到输出。也可以点图中的注意力、专家或 mHC，直接打开那道计算。',
      'Trace the layer from input to output, or tap Attn, an expert or mHC to go directly to a calculation.')
    : d.other
    ? line('显示当前句减去另一句。入口一样，前文和位置可能不同。','Current minus other context. The embedding matches, but context and position can change. ')+compare
    : r.muted
    ? shift+line('灰色不变，彩色是关闭后减去原值。','Grey is unchanged. Colour shows the difference. ')+compare
    : line('每层留下一组 12 个数。拖动选层，关掉一个专家，看变化能传多远。',
        'Every layer leaves twelve numbers. Scrub to a layer and mute one expert to see how far the change travels.')
  const short=head?line('点候选词或连线看乘积。','Pick a word or a wire.')
    :!opening?line('点「追踪这一层」查看每一步。','Trace this layer, one operation at a time.')
    :d.different?shift+compare:line('拖动选层，再关掉一位专家。','Pick a layer and mute an expert.')
  const here=head?'H'+(s.channel+1)+' → '+label:selected
  const caption=head?here+' · '+pct(winner.p):d.different?
    'L'+id+' · ‖Δ‖ '+numeric(difference,4):selected+' · '+layer.kind
  return {
    title,text:note,short,narrow:head?here:'L'+id+' · '+(d.different?'Δ '+numeric(difference,3):layer.kind),
    caption:[w.mini,caption],
    summary:line('40 层微型网络','40-layer miniature')+' · '+phrase+' → '+label+' '+data,
    cinema:line('纯文字微型网络 · 12 维','Text-only miniature · 12D')+'   '+here+' · '+line('首选 ','Top ')+top+' '+pct(r.choices[0].p),
  }
}
