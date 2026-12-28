import type { Candidate, Lang } from './contract'
import { candidates, draw } from './mini'
import { scaleReadout } from './mini/network'
import { networkOps, type NetworkEdge, type NetworkFrame, type NetworkOp } from './mini/network-types'
import type { OperatorId, Pair } from './evidence/operators'
import { resolveFocus } from './scene/select'
import { tr } from './pathway'

/** The original graph owns the selection. Changing a weight must never chase
 * the new winning output or the strongest remaining input on every repaint. */
export function probe(base: NetworkFrame, lang:Lang, node:number, edge:number, gain:number, temp:number, seed:number) {
  const focus = resolveFocus(base,node,edge)
  const head = base.op === 'head'
  const net = head && gain!==1 ? scaleReadout(base,focus.edge,gain) : base
  const wire = net.edges[focus.edge]
  const source = wire ? net.columns[wire.from] : undefined
  const target = wire ? net.columns[wire.to] : undefined
  const read = (column:number, index:number) => {
    const c = net.columns[column]
    if (c.labels?.[index]) return c.labels[index]
    return c.tag + (c.values.length > 1 ? ' ' + (index+1) : '')
  }
  const incoming = wire ? net.edges.flatMap((e,i)=>e.to===wire.to && e.j===wire.j ? [i] : []) : []
  const current = Math.floor(focus.node/1000), row = focus.node%1000
  const picked = net.columns[current]
  const adjusted = head ? candidates(lang, net.columns[1].values, temp) : []
  const affected = head ? adjusted.find(t=>t.id===target?.ids?.[wire.j]) : undefined
  const roll = head ? draw(adjusted,seed) : undefined
  return { net, base, focus, wire, source, target, incoming, read, current, row, picked, adjusted, affected, roll }
}
export type Probe = ReturnType<typeof probe>
export function differenceFor(probe:Probe, choices:readonly Candidate[]) {
  return choices.find(c=>c.id===probe.affected?.id)
}
export const numeric = (n:number, digits=3) => {
  if (Object.is(n,-0) || n===0) return '0'
  return (Math.abs(n)<.5*10**(-digits) ? n.toExponential(1) : Number.isInteger(n) ? String(n) : n.toFixed(digits)).replace(/^-/,'−')
}

export const kinds:Record<NetworkEdge['kind'],Pair> = {
  fixed:['固定系数','Fixed weight'], fitted:['拟合权重','Fitted weight'], scale:['本次乘数','Computed factor'],
  residual:['直接相加','Addition'], activation:['函数输出','Function output'], product:['逐项相乘','Product'], selector:['选取','Selection'],
}

export function equation(a:Probe, digits=3) {
  if (!a.source || !a.target) return ''
  const {wire:e,source:s} = a
  const num = (n:number) => numeric(n,digits)
  const value = num(s.values[e.i])
  if (e.kind === 'selector' || e.kind === 'activation') return value + ' → ' + num(e.term)
  if (e.kind === 'residual' && e.weight===1) return a.read(e.from,e.i) + ' = ' + num(e.term)
  return value + ' × ' + num(e.weight) + ' ≈ ' + num(e.term)
}

export function isAdditive(a:Probe) {
  const {wire,net} = a
  if (!wire || wire.kind === 'selector' || wire.kind === 'activation') return false
  if (wire.kind==='product' && net.op==='expert') return false
  return a.incoming.length>1
}

type Note = [title:Pair, note:Pair, ops:OperatorId[]]
const q:Pair = ['亮起的连线把输入乘以系数。12 项相加得到一个查询分量，首对分量再按位置旋转。','Each lit wire multiplies one input by a weight. Add twelve terms, then rotate the first pair for position.']
const k:Pair = ['把一行输入投到 12 个键分量，旋转首对。它们要与查询逐项相乘。','Project a row to twelve key coordinates. Rotate the first pair before matching the query.']
const v:Pair = ['这是要取回的内容。每个分量来自 12 次乘法求和，等待注意力分配权重。','Each value coordinate sums twelve products. Attention will decide how much to read.']
const score:Pair = ['查询与一行键逐项相乘求和，缩放并加偏移。还要与所有可见行一起归一化。','Multiply a query and key in pairs, sum, scale and offset. Normalize against all visible rows.']
const sum:Pair = ['每个位置的注意力乘对应数值。看最右侧，选定的这一维收到了多少？','Multiply each value by its attention weight. Their sum gives one coordinate on the right.']
const res:Pair = ['把本次读出的向量加回输入。用同一个均方根除每个分量，再传到下一步。','Add the attention result to the input. Divide by their common root mean square before passing it on.']

const notes:Record<NetworkOp,Note> = {
  embedding:[['编号变成 12 个数','Turn an ID into 12 numbers'],['同一个编号生成同一行。此时还没读前文。','Identical IDs produce the same row, before context enters.'],['embed','rms']],
  memory:[['相邻片段写入了多少？','Gate a memory lookup'],['用相邻编号查三张小表。计算匹配程度，门越大，写回的量就越多。','Use neighbouring IDs to read three tiny tables. A gate controls how much to write back.'],['engram','sigmoid']],
  encQ:[['编码器要找什么？','Encoder query'],q,['query','rope']],
  encK:[['编码器拿什么匹配？','Encoder key'],k,['kv','rope']],
  encV:[['编码器可以读到什么？','Encoder value'],v,['kv']],
  encScore:[['算一次匹配','Score a match'],score,['attend','softmax']],
  encAttention:[['把前文汇到一处','Gather the prefix'],sum,['window','attend']],
  encoder:[['把读到的信息加回来','Add the encoder residual'],res,['rms','mhc']],
  decQ:[['解码器再提一次问','Decoder query'],q,['query','rope']],
  decK:[['局部窗口里的键','Local key'],k,['kv','window']],
  decV:[['局部窗口里的值','Local value'],v,['kv','window']],
  globalK:[['从编码结果造全局键','Global key'],k,['global','ced']],
  globalV:[['全局记忆里存了什么？','Global value'],v,['global','ced']],
  decScore:[['近处和远处一起比','Compare near and far'],score,['attend','softmax']],
  decAttention:[['两路记忆合在一起','Read both memory banks'],sum,['attend','reuse']],
  decoder:[['保留输入，再加上新信息','Add the decoder residual'],res,['rms','mhc']],
  router:[['八个专家，选哪两个？','Which two of eight experts?'],['先看原分加偏置的名次。真正混合时，权重用原分计算。','Rank with bias, then mix using only the original scores.'],['route','softplus']],
  expert:[['一道门怎样放行信号？','How does the gate open?'],['一路过 SiLU，一路提供数值。它们逐项相乘，再缩放成这一位专家的输出。','One branch passes through SiLU to gate another. Multiply the two, then scale to get one expert’s output.'],['expert','silu','swiglu']],
  mix:[['三条支路写回同一向量','Mix three expert branches'],['把共享专家和两位入选专家的结果加到原来的向量上。再归一化，得到 H。','Add the shared expert and two routed outputs to the residual. Normalize to get H.'],['sum','rms']],
  head:[['一条线能改变下一个词吗？','Can one wire change the next word?'],['每个词的分数来自 12 个乘积和一个偏置。点一条线，把它的权重拖到零。','Each score sums twelve products and a bias. Pick a wire and drag its weight to zero.'],['head','sample']],
  sample:[['从六个分数选出一个词','Pick from six scores'],['分数转成概率，按概率从大到小排好，用固定种子在累计区间里选一个。','Turn scores into probabilities, sort them and use a seeded draw to select one interval.'],['sample','softmax']],
}

export function opNote(lang:Lang, op:NetworkOp) {
  const [name, note, operators] = notes[op]
  return { title: tr(lang,name), text: tr(lang,note), operators, index:networkOps.indexOf(op) }
}
