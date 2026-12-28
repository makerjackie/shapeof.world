import type { Words } from './copy'
import { expertName, type DepthLens } from './depth'
import type { Lab } from './lab'
import { pct, visible } from './model'
import { numeric } from './wire'

export function depthStory(l:Lab,d:DepthLens,w:Words) {
  const {s,input,lang}=l
  const {current:r,layer,initial,winner,changed,cutLayer}=d
  const line=(a:string,b:string)=>lang==='en'?b:a
  const phrase=visible(input.tokens[input.selected].text)
  const top=visible(r.choices[0].text)
  const id=layer.id
  const which=(id<20?line('编码','Encoder '):line('解码','Decoder '))+(id%20+1)
  const selected='L'+id+' · '+which
  const dropped='L'+cutLayer+' '+expertName(d.graph.muted)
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
    ? line('注意力先读入信息。六个入选专家和共享专家 S 分别计算，合起来写回四路。再点已选专家，拆开它的矩阵。',
      'Attention reads first. Six routed experts and S write their sum into four streams. Tap the selected expert again to inspect its matrices.')
    : d.other
    ? line('显示当前句减去另一句。入口一样，前文和位置可能不同。','Current minus other context. The embedding matches, but context and position can change. ')+compare
    : r.muted
    ? shift+line('灰色不变，彩色是关闭后减去原值。','Grey is unchanged. Colour shows the difference. ')+compare
    : line('每层留下一组 12 个数。拖动选层，关掉一个专家，看变化能传多远。',
        'Every layer leaves twelve numbers. Scrub to a layer and mute one expert to see how far the change travels.')
  const short=head?line('点候选词或连线看乘积。','Pick a word or a wire.')
    :!opening?line('再点选中专家，查看每个乘积。','Tap the selected expert to see its math.')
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
