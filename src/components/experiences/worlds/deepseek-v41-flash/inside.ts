import type { Lab } from './lab'
import { depthStory } from './depthStory'
import type { Words } from './copy'
import type { Lang } from './contract'
import type { Pair } from './evidence/operators'
import { pct, visible } from './model'
import { DRAFT, DRAW, ENTRY, HEAD, MERGE, VISION, isBlock, scaleOf, tr } from './pathway'
import { differenceFor, numeric, opNote } from './wire'

export function unitName(unit:number, lang:Lang) {
  const parts:Record<number,Pair>={
    [ENTRY]:['文字入口','Text input'], [VISION]:['视觉编码器','Vision encoder'],
    [MERGE]:['合流与分路','Merge and fork'],[HEAD]:['词表读出','Output head'],
    [DRAW]:['取下一个词','Sample an ID'], [DRAFT]:['DSpark 草稿','DSpark draft'],
  }
  return isBlock(unit) ? 'L'+(unit-3) : tr(lang,parts[unit])
}

export function layerNote(l:Lab) {
  const { layer, lang, unit, slots }=l
  const { kv, index, kind, engram, id }=layer
  const line=(a:string,b:string)=>lang==='en'?b:a
  switch (unit) {
    case ENTRY: return line('片段的编号指定输入表中的一行。取出的 5120 个数，才是网络的起点。','The token ID selects a row of 5,120 numbers from the input table.')
    case VISION: return slots
      ? line('32 层视觉编码器看整张图，再把相邻九块合并，接上文字。这些层在 40 层主干之外。','A separate 32-layer vision encoder reads the picture. Groups of nine patches feed the text stream.')
      : line('现在只送入了文字。加图后，这条支路会用 32 层视觉编码器处理图像。','The input is text only. Adding an image also uses a separate 32-layer vision encoder.')
    case MERGE: return line('文字和图像都占用 5120 维的位置。进第一层之前，输入会复制成四路。','Text and image slots are 5,120 numbers wide. Four copies enter the first layer.')
    case HEAD: return line('把末位四路合一，归一化后对着 129280 行输出权重各做一次点积，得到词表分数。','Fold and normalize the last position. Dot it with each of the 129,280 output rows to score the vocabulary.')
    case DRAW: return line('根据分数取下一个编号，把它接回去。进入微型网络可以看一次真实计算。','Sample a token ID from the scores and append it. Try the miniature network for a worked pass.')
    case DRAFT: return line('DSpark 从 L37 至 L39 的入口取信息，用三层另拟草稿，交给主干核验。默认示例没有走这条旁路。','DSpark taps the inputs of L37–39. Three extra blocks draft tokens for verification. The default example skips this path.')
  }
  if (kind==='Local') return engram
    ? line('这层先用 Engram 查相邻词。注意力只看左边到自己，最多 128 个位置。','Engram looks up neighbouring tokens first. Local attention sees at most 128 positions, including this one.')
    : line('从这里开始读。注意力只看自己和左边，最多 128 个位置。之后再分给专家。','Reading starts here. Local attention sees up to 128 positions through this one. Experts follow.')
  if (id===20) return line('第一层解码器从编码结果投影出全局记忆，再挑选候选块。后面 19 层不用重做这份记忆。','The first decoder layer projects global memory from encoder outputs and selects candidate blocks. The next 19 layers reuse the memory.')
  if (kind==='Full') return engram
    ? line('先查相邻片段，再把两位压成一个记忆向量，重新选位置。点开看哪一步用了哪些参数。','Look up local phrases, compress pairs into memory and choose positions. Open the layer to trace its parameters.')
    : line('每相邻两位合成一个全局记忆向量。这里会重建全局库，也重新选择要读的位置。','Each pair produces a global vector. This layer builds the memory bank and chooses positions to read.')
  if (kind==='Reindex') return line('读 L'+kv+' 建的全局库。记忆仍是同一份，这一层根据自己的查询重选位置。','Read L'+kv+'’s global memory. Use a fresh query to pick a new set of positions.')
  return line('用 L'+kv+' 的全局记忆和 L'+index+' 选的位置。本层仍然要算局部记忆、注意力和专家输出。','Reuse L'+kv+'’s global memory and L'+index+'’s positions. Local memory, attention and experts still run here.')
}

export function flowNote(l:Lab) {
  const { lang, s, point, input, step, next, choices, position } = l
  const word = visible(input.tokens[input.selected].text)
  const line = (a:string,b:string) => lang==='en'?b:a
  const gate=step.gate
  const id = gate.selected.map(n=>'#'+n)
  const top=visible(choices[0].text)
  const chosen=visible(next.text)
  const names:Pair[]=[
    ['固定嵌入','Embedding'],['条件记忆','Memory gate'],['局部注意力','Local attention'],['编码结果','Encoder output'],
    ['局部与全局注意力','Combined attention'],['解码结果','Decoder output'],['选择两位专家','Choose two experts'],
    ['第一位路由专家','First routed expert'],['第二位路由专家','Second routed expert'],['共享专家','Shared expert'],
    ['汇成隐藏状态','Hidden state'],['词表打分','Vocabulary scores'],['抽出下一个编号','Next token ID'],
  ]
  const name=tr(lang,names[s.point]??names[0])
  const why=()=>{
    switch (s.point) {
      case 0: return line('从「'+word+'」的编号开始。点任意一组节点拆开算，或播放一次从输入到输出的计算。','Start at “'+word+'”. Open a group of nodes, or play the complete path from input to output.')
      case 1: return line('相邻片段查到三行。门值 '+numeric(step.memoryGate)+'，决定小表的值能写进多少。','The neighbours select three rows. A gate of '+numeric(step.memoryGate)+' scales their contribution.')
      case 2: return line('第 '+(position+1)+' 位从局部窗口读到内容，形成 12 个数。点这一束，可以查每一位分到了多少权重。','Position '+(position+1)+' reads the local window. Inspect the bundle for individual attention weights.')
      case 3: return line('把注意力读出的内容加回原输入，归一化后，编码器把 12 个数传给解码器。','Add the attention output to its input. Normalize and pass twelve coordinates to the decoder.')
      case 4: return line('解码器把近处和全局记忆放在一起算权重。即使指向同一位置，两路的值也可能不同。','Local and global memory share a softmax. Two entries for the same position can carry different values.')
      case 5: return line('解码结果一份传给门控，一份交给专家，还有一份直接在末尾加回来。','This vector goes to the router, to the experts and straight to the final residual sum.')
      case 6: return line('算过 8 个挑选分数，这次选中 '+id.join('、')+'。共享专家 S 每次也会参与。','Score eight routes. This pass selects '+id.join(' and ')+'. The shared expert S always runs.')
      case 7: case 8: return line(id[s.point-7]+' 的输出乘以 '+gate.weights[s.point-7].toFixed(3)+' 再汇入主路。点开看它的门是怎么控制信号的。','Multiply '+id[s.point-7]+'’s output by '+gate.weights[s.point-7].toFixed(3)+' before mixing. Open it to inspect the gate.')
      case 9: return line('S 不参与排名，每个位置都会走过。它与两个入选者的结果各自成一路。','S runs at every position without ranking. It joins the two routed branches.')
      case 10: return line('加上三个专家的贡献与残差。归一化之后，这 12 个数就是 H。','Sum three expert contributions with the residual. Normalize to get the twelve coordinates of H.')
      case 11: return line('只给六个候选打分。「'+top+'」此刻排第一，概率 '+pct(choices[0].p)+'。可以进去试试剪掉一条线。','Of six candidates, “'+top+'” leads at '+pct(choices[0].p)+'. Open this stage to disconnect a wire.')
      default: return (s.manual?line('手动选中','You picked '):s.temp===0?line('温度为零，取最高分','Top score at T = 0 is '):line('按种子抽到','Seeded draw chose ')) +
        line('「'+chosen+'」，编号 '+next.id+'。接回去，它就是下一轮的输入。','“'+chosen+'”, ID '+next.id+'. It can now be fed back in.')
    }
  }
  return { name, note:why(), tag:point?.tag ?? 'E' }
}

/** These views share the same title, guide and evidence pin as the original experiments. */
export function inside(l:Lab,w:Words) {
  const { lang,s,wire,part,unit,layer,point }=l
  const line=(a:string,b:string)=>lang==='en'?b:a
  const answer=(title:string,text:string,short:string,reading:string,narrow:string,cinema=text) =>
    ({title,text,short,caption:[s.at==='board'||s.at==='machine'?w.architecture:w.mini,reading],
      summary:title+' · '+reading,narrow,cinema})
  if(l.depth) return depthStory(l,l.depth,w)
  if (s.at==='machine') {
    const group=layer.id<20?w.encode:w.decode
    const title=isBlock(unit) ? line('L'+layer.id+' · '+(layer.id<20?'编码器':'解码器')+'第 '+(layer.id%20+1)+' 层',
      'L'+layer.id+' · '+(layer.id<20?'Encoder ':'Decoder ')+(layer.id%20+1)) : unitName(unit,lang)
    const short=isBlock(unit)? group+' '+(layer.id%20+1)+' / 20  ·  '+layer.kind+(layer.engram?'  + Engram':''):unitName(unit,lang)
    const meter = isBlock(unit)? 'L'+layer.id+' · '+layer.kind : unitName(unit,lang)
    const text=layerNote(l)
    return answer(title,text,short,meter,meter,line('主干约 5520 亿参数。','About 552B backbone parameters. ')+text)
  }
  if (s.at==='board') {
    const title=tr(lang,part.name)
    const text=tr(lang,part.why)
    const brief=part.shape
    return answer(title,text,brief,unitName(unit,lang)+'  ·  '+part.tag,part.tag,
      text+'  '+line('本部件的逻辑参数约 ','Estimated parameters here ')+scaleOf(part.parameters))
  }
  if (s.at==='flow') {
    const a=flowNote(l)
    const value=point?.kind==='id'?'ID '+point.value[0]:a.tag+' · '+(point?.value.length??0)+line(' 个数',' values')
    return answer(a.name,a.note,line('点任意一组，沿线看计算。','Pick a group to see the math.'),value,value,s.point===0?
      line('这次实算只有一层编码、一层解码。由左向右读入，再经过专家，把结果送到下一个片段。','One miniature encoder and decoder run here. Trace the input through attention and the experts to the next token.'):a.note)
  }
  if (s.at!=='neurons' || !wire) return null
  const {title,text,index}=opNote(lang,s.op)
  const { wire:e, target, read, affected, adjusted }=wire
  const short=line('点一个球，沿着连线查数值。','Pick a node to trace its inputs.')
  const edge=e?read(e.from,e.i)+' → '+read(e.to,e.j):wire.net.columns.at(-1)!.tag
  const number=target?numeric(target.values[e.j]):''
  const narrow=String(index+1).padStart(2,'0')+'/21 · '+number
  const before=differenceFor(wire,l.choices)
  if (l.intervention) {
    const {expert,coordinate:k,before:base,after:side}=l.intervention
    const id=expert===8?line('共享专家','Shared expert'):'#'+expert
    const label=k<0 ? line('已关闭'+id,id+' muted') : line(id+' · 关闭第 '+(k+1)+' 维',id+' · unit '+(k+1)+' off')
    const phase=s.op==='expert'?line('在 SiLU 后把信号置零。','Zero the signal after SiLU. '):
      s.op==='mix'?line('另两条支路和残差不动，重新归一化。','Keep both other branches and the residual, then normalize again. '):
        line('用新的 H 计算六个分数。','Recompute the six scores from H. ')
    const best=visible(side.choices[0].text)
    const old=visible(base.choices[0].text)
    const summary=phase+(old===best ? line('「'+best+'」仍排首位，点概率能看每一维。','“'+best+'” still leads. Open the probabilities for details.'):
      line('“'+old+'”让位给了“'+best+'”。','“'+best+'” overtakes “'+old+'”.'))
    return answer(label,summary,phase,edge+'   '+number,narrow)
  }
  if (affected && before) {
    const top=visible(adjusted[0].text), original=visible(l.choices[0].text)
    const change = original===top ? line('「'+top+'」仍排第一。','“'+top+'” still leads.') : line('首选从「'+original+'」变成了「'+top+'」。','The lead changes from “'+original+'” to “'+top+'”.')
    const prompt=line('只改这一条边。','Only one weight changes. ')+change+line('换一根线或恢复原值再试。',' Try another wire or reset.')
    const live=line('H 的 12 个分量和偏置，共 13 项相加。','Twelve products plus one bias give a score. ')
    return answer(title,s.gain===1?text:prompt,s.gain===1?line('选中一根线，把权重拖到零。','Pick a wire. Set its weight to zero.'):change,
      edge+'   '+pct(affected.p),pct(affected.p),live+(s.gain===1?line('现在把其中一项的权重调到零。','Watch what happens when one weight goes to zero.'):change))
  }
  const info = s.op==='sample' && (s.temp===0 || s.manual)
    ? s.manual?line('这里沿用你手选的编号。概率分布本身没有改变。','This is your manual choice. The distribution itself stays fixed.')
      : line('温度为零，直接取分数最高的候选。','Temperature is zero. Pick the highest score.') : text
  return answer(title,info,short,edge+'   '+number,narrow)
}
