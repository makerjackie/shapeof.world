import type { Words } from './copy'
import { expertName, type DepthLens } from './depth'
import type { Lab } from './lab'
import { pct, visible } from './model'
import { signedGap } from './margin'
import { outcome } from './signal/intervene'
import { locateOutline, outline } from './signal/order'
import { describe } from './signal/words'
import { numeric } from './wire'

/** Describe the actual banks read at this position, including unfilled pairs.
 * The summary may not assign learned semantics to a layer or an expert. */
function layerWork(d:DepthLens,en:boolean){
  const {layer:l,before}=d
  const {id,kind,attention:a}=l
  const pick=(zh:string,english:string)=>en?english:zh
  if(d.different && d.switches[id]){
    const old=before.layers[id].gate.selected
    const away=old.filter(x=>!l.gate.selected.includes(x))
    const joined=l.gate.selected.filter(x=>!old.includes(x))
    const ids=(list:readonly number[])=>list.map(v=>'#'+v).join(' ')
    const first=d.first?.id===id
    const label=first?pick('首次换专家','First change'):pick('专家变化','New selection')
    return {note:label+pick('。新选中 ',' · in ')+ids(joined)+pick('，退出 ',' · out ')+ids(away)+pick('。点带青色角标的编号看排名。','. Pick a marked ID to see its rank.'),
      short:label+' · '+pick('新选中 ','in ')+ids(joined)}
  }
  const local=a.localCount
  const global=a.globalCount
  const label='L'+id
  const values=pick('这一步读 '+local+' 个局部位置和 '+global+' 条全局记录。','Read '+local+' local and '+global+' global entries.')
  if(id===0)return {
    note:pick('把 ID '+d.current.token+' 的嵌入复制到四路。注意力只看左边和自身，共 '+local+' 个位置。点「追踪这一层」跟进去。',
      'Copy ID '+d.current.token+'’s embedding into four streams. Attention sees '+local+' positions up to this token. Trace this layer.'),
    short:pick('从嵌入开始，只看左边和自己。','Start with four copies of the embedding.')}
  if(id===1)return {
    note:pick('用相邻的词元编号查 24 个地址。四个门分别决定写入多少，再让注意力读 '+local+' 个局部位置。',
      'Nearby token IDs select 24 memory rows. Four gates scale their writes. Local attention reads '+local+' positions.'),
    short:pick('查 24 行记忆，再做局部注意力。','Read 24 memory rows before local attention.')}
  if(id===19)return {
    note:pick('编码器最后一层。把四路状态交给解码器。下一层会从这里投影出多层共用的全局记忆。',
      'The final encoder layer passes four streams to the decoder. L20 builds its shared global memory from this handoff.'),
    short:pick('编码器在这里把状态交给解码器。','The encoder hands its states to the decoder.')}
  if(id===20)return {
    note:pick('解码从这里开始。用编码末端的状态逐个生成全局记录，留给后面的层。','Decoding starts here. Build shared global entries from the final encoder states. ')+values,
    short:pick('解码第一层，写入后面共用的全局记忆。','Start the decoder’s shared memory.')}
  if(id===39)return {
    note:pick('最后一次组合局部与全局信息，经过专家和四路写回。点「读出」看这 12 个数如何决定排名。',
      'Combine local and global inputs, run the experts and mix four streams. Open Head to see these 12 numbers rank six words.'),
    short:pick('最后一层，点「读出」看排名。','Open Head to see how scores are made.')}
  if(kind==='Full')return {
    note:(l.memory?pick('先查 24 行记忆。','Read 24 memory rows. '):'')+
      pick('每两个位置合成一条全局记录，'+(a.pending?'最后一个还在等配对。':'本层重新挑选。'),
        'Pool pairs into global entries. '+(a.pending?'One token awaits its partner. ':'Select fresh entries. '))+values,
    short:label+pick(l.memory?' 先查记忆，再合并成对位置。':' 每两项合并一次，重新选位置。',l.memory?' · memory, then pair pooling':' · pool pairs and select positions')}
  if(kind==='Reindex')return {
    note:pick('沿用 L20 的全局记忆，在它给出的候选范围内重新选位置。','Re-score the candidate pool from L20 using its global memory. ')+values,
    short:pick('在 L20 的候选里重新选位置。','Re-rank the candidates from L20.')}
  return {
    note:pick('借用 L'+l.kv+' 的全局记忆和 L'+l.index+' 选的位置，用自己的查询重新算注意力。','Reuse L'+l.kv+' memory and L'+l.index+' picks. Compute fresh attention with this layer’s own query. ')+values,
    short:pick('复用 L'+l.index+' 的位置，重算注意力。','Reuse L'+l.index+' picks. Recompute attention.')}
}

function waypoint(layer:number,name:string,token:number,word:string,en:boolean){
  const t=(zh:string,eng:string)=>en?eng:zh
  if(layer===0)return [
    t('从「'+word+'」到 12 个数','From one token to 12 values'),
    t('编号 '+token+' 取出一行嵌入，再复制到四路。接下来完整拆开 L2，其他层看关键步骤。40 层都参与计算。',
      'ID '+token+' selects an embedding for four streams. Follow every step in L2 and key moments elsewhere. All 40 layers run.'),
    t('ID '+token+' 查一行。40 层均实算。','ID '+token+' · all 40 layers run.')]
  if(layer===2&&name==='entry')return [
    t('拆开第 3 层','Inside layer 3'),
    t('从这一步起连续看完 L2。先把上一层四路状态按比例相加，得到送进注意力的输入。',
      'Follow L2 from end to end. First, read a weighted sum of the four streams left by L1.'),
    t('把 L1 交来的四路按比例相加。','Mix the four streams from L1.')]
  if(layer===19)return [
    t('编码到这里结束','The encoder ends here'),
    t('从 L3 继续算到 L19。这里的四路状态交给解码器。下一步用它们产生共享的全局记忆。',
      'The pass continues through L19. Its four streams enter the decoder, which builds a shared global memory.'),
    t('L19 把四路状态交给解码器。','L19 hands off four streams.')]
  if(layer===20)return [
    t('解码层共用哪份记忆？','What do decoders share?'),
    t('把编码器末端交来的状态投影成全局 KV。这里每个位置各存一条，后续 19 层都能取用。局部窗口另算。',
      'Project final encoder states into global KV. Each position gets one entry shared with 19 later layers. Local windows stay separate.'),
    t('这份全局 KV 留给后面 19 层。','Share these entries with 19 later layers.')]
  if(layer===39)return [
    t('最后一层交出什么？','The last layer hands off'),
    t('从 L24 继续算到 L39。把四路按权重读成 12 个数。下一步先归一化，再给六个候选打分。',
      'L25 through L39 also ran. Read a weighted sum of the four streams to obtain 12 values. Next, normalize and score six words.'),
    t('四路读成 12 个数，交给词表头。','From four streams to the vocabulary head.')]
  return null
}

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
    const guided=s.tour===3
    const frame=guided?locateOutline(s.layer,q.index):-1
    const question=q.name==='gate'&&peek&&!guided
    const effect=cut&&s.layer===d.cutLayer && d.projection.id===r.muted?.expert&&(q.name==='gate'||q.name==='product')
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
    const label='L'+s.layer+' · '+(guided?(frame+1)+' / '+outline.length:(q.index+1)+' / '+q.order.length)
    const guide=guided?waypoint(s.layer,q.name,r.token,phrase,lang==='en'):null
    const link=q.start+' → '+q.end
    const heading=guide?.[0]??title
    const summary=label+' · '+heading+' · '+link
    return {title:heading,text:guide?.[1]??note,short:guide?.[2]??short,narrow:label,caption:[w.mini,label+' · '+link],
      summary,cinema:line('40 层微型实算','40-layer miniature')+' · '+label+' · '+heading}
  }
  if(d.graph.comparison){
    const g=d.graph.comparison, label=g.b1.text.trim()||visible(g.b1.text), old=g.a1.text.trim()||visible(g.a1.text)
    const title=g.end>0?line('「'+label+'」怎么反超的？','Why “'+label+'” leads'):
      g.end<0?line('「'+old+'」为什么还领先？','Why “'+old+'” still leads'):line('为什么打平了？','Why are they tied?')
    const pair=label+' − '+old
    const result=signedGap(g.start)+' → '+signedGap(g.end)
    const channel='H'+(s.channel+1)
    const text=line('用「'+label+'」的原始分减去「'+old+'」的。把 12 项变化相加，分差从 '+signedGap(g.start)+' 变成 '+signedGap(g.end)+'。点任一项看乘法。',
      'Subtract the score for “'+old+'” from “'+label+'”. Twelve terms move that gap from '+signedGap(g.start)+' to '+signedGap(g.end)+'. Pick a term.')
    return {title,text,short:line(pair+'　'+result,pair),narrow:result,caption:[w.mini,channel+' · '+signedGap(g.terms[s.channel])],
      summary:pair+' · '+result,cinema:line('40 层微型实算','40-layer miniature')+' · '+pair+'   '+result}
  }
  const work=layerWork(d,lang==='en')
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
    line('跟着「'+phrase+'」走过 40 层','“'+(input.tokens[input.selected].text.trim()||phrase)+'” in 40 layers')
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
    ? work.note
    : d.other
    ? line('显示当前句减去另一句。入口一样，前文和位置可能不同。','Current minus other context. The embedding matches, but context and position can change. ')+compare
    : r.muted
    ? shift+line('灰色不变，彩色是关闭后减去原值。','Grey is unchanged. Colour shows the difference. ')+compare
    : line('每层留下一组 12 个数。拖动选层，关掉一个专家，看变化能传多远。',
        'Every layer leaves twelve numbers. Scrub to a layer and mute one expert to see how far the change travels.')
  const short=head?line('点候选词或连线看乘积。','Pick a word or a wire.')
    :!opening?work.short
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
