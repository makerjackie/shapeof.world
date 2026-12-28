import type { Lang, Layer, MachineModule } from './contract'
import type { OperatorId, Pair } from './evidence/operators'
import { layerParams, modelParams, visionParams, draftParams, wordParams } from './evidence/anatomy'
import { layers } from './evidence'
import type { NetworkOp } from './mini/network-types'

/** A machine index is a position in the drawing, not a checkpoint layer number.
 * The side branches have their own indexes so a shared link can reopen them.
 * Each parameter belongs to exactly one station, including reused matrices. */
export const ENTRY = 0, VISION = 1, MERGE = 2, FIRST = 3
export const HEAD = FIRST + layers.length, DRAW = HEAD + 1, DRAFT = HEAD + 2
export const isBlock = (n: number) => n >= FIRST && n < HEAD
export const machineIndex = (s: { unit:number; layer:number }) => s.unit < 0 ? s.layer + FIRST : s.unit
export function unitAt(index: number) {
  return isBlock(index) ? { layer: index - FIRST, unit: -1 } : { unit: index }
}
export function nextUnit(index: number, image: boolean) {
  if (index === ENTRY && !image) return MERGE
  return index >= DRAW ? ENTRY : index + 1
}

export const tr = (lang: Lang, p: Pair) => p[lang === 'en' ? 1 : 0]
export function scaleOf(amount: number) {
  const [n,suffix] = amount>=1e9 ? [1e9,'B'] : amount>=1e6 ? [1e6,'M'] : amount>=1e3 ? [1e3,'K'] : [1,'']
  return String(Number((amount / n).toPrecision(4))) + suffix
}

export function machineModules(image: boolean): MachineModule[] {
  const modules: MachineModule[] = [
    {tag:'ID',kind:'input',from:[]},
    {tag:'ViT ×32',kind:'vision',from:[]},
    {tag:'4 × 5120',kind:'merge',from:image?[ENTRY,VISION]:[ENTRY]},
    ...layers.map(l=>({tag:'L'+l.id,kind:l.kind,from:[l.id+FIRST-1]})),
    {tag:'129280',kind:'head',from:[HEAD-1]},
    {tag:'→ ID',kind:'sample',from:[HEAD]},
    // Inputs of L37/38/39. Draw these taps from the previous layers' outputs.
    {tag:'DSpark',kind:'draft',from:[37,38,39].map(id=>FIRST+id-1)},
  ]
  return modules
}

export interface Station extends MachineModule {
  name: Pair
  why: Pair
  shape: string
  ops: readonly OperatorId[]
  parameters: number
  example?: NetworkOp
}

function station(tag: string, from: number[], kind: string, name: Pair, why: Pair, shape: string,
  ops: OperatorId[], parameters: number, example?: NetworkOp): Station {
  return {tag,from,kind,name,why,shape,ops,parameters,example}
}

function block(l: Layer): Station[] {
  const p = layerParams(l.id)
  const enc = l.id < 20
  const half = (p.mhc+p.norm)/2
  const local = l.kind === 'Local'
  const rotary: OperatorId[] = local ? ['rope'] : ['rope','yarn']
  const first = l.engram
    ? station('Engram',[],'memory',['先查相邻的词','Look up neighbours'],
      ['相邻片段给出 24 个行号。读到的值由门控写回四路，再合成注意力的输入。','Nearby tokens select 24 rows. A gate writes into four streams before attention.'],
      '24 × 256 → 4K + V → 4 × 5120 → 5120',['engramHash','engram','sigmoid','mhc','rms','sinkhorn'],p.engramTable+p.engramProjection+half,'memory')
    : station('mHC ↓',[],'mix',['四路合成一路','Fold four streams into one'],
      ['沿用上一步给的四个系数，合成一条向量。归一化后，它要同时生成查询和局部记忆。','Use the previous four coefficients to combine the streams. Normalize once before projecting the query and local memory.'],
      '4 × 5120 → 5120',['mhc','rms','sigmoid','sinkhorn'],half)
  const selection = local
    ? station('128',[2],'window',['只看近处','Keep a local window'],
      ['这一层没有全局分支。当前位置和左边最多 127 个位置可以参与计算。','There is no global branch here. Use this position and up to 127 earlier ones.'],
      '≤ 128 × 512',['window','kv'],0,enc?'encScore':'decScore')
    : l.kind === 'Reuse'
    ? station('L'+l.index+' →',[],'reuse',['沿用已选的位置','Reuse the selected positions'],
      ['全局记忆来自 L'+l.kv+'，位置来自 L'+l.index+'。这一层仍要算自己的查询、局部记忆和注意力。','Use global vectors from L'+l.kv+' and positions from L'+l.index+'. Queries, local memory and attention are still computed here.'],
      'L'+l.kv+' KV  ·  L'+l.index+' IDX',['reuse','window','attend'],0)
    : l.kind === 'Reindex'
    ? station('Top K',[0,1],'index',['再挑一次位置','Select positions again'],
      ['全局记忆沿用 L'+l.kv+'。用本层的查询在候选块里再挑最多 512 个位置。','Keep global memory from L'+l.kv+'. Use a new query to choose up to 512 positions from the candidate blocks.'],
      '32 × 128 → ≤ 512',['index','relu','candidate','reuse'],p.index)
    : station(enc?'2 → 1':'KV + I',[0,1],'global',enc?['两两压成一条记忆','Compress pairs into memory']:['从编码结果造全局记忆','Build global memory'],
      enc?['每相邻两位按通道加权合并，整组可见后才能参与。另用较小的索引选位置。','Combine pairs with a weight per channel. Only complete pairs enter the search. A smaller index selects positions.']
        :['这是第一层解码器，从编码器末端获得输入。逐位投影全局记忆，还要筛出后面会用的候选块。','The first decoder layer projects encoder outputs into global memory. It also selects candidate blocks for later layers.'],
      enc?'2 × 5120 → 2 × 512 → 512':'5120 → 512',
      enc?['compress','global','index','relu','softmax','precision']:['global','index','candidate','relu','ced','precision'],p.index+p.global,enc?undefined:'globalK')
  return [
    first,
    station('Q',[0],'query',['要找什么？','Form a query'],
      ['先压到 1280 维，再展开成 64 个头。每头末尾的 64 个数两两旋转，带上位置。','Project to 1,280 dimensions, then 64 heads. Rotate the last 64 coordinates of each head in pairs to encode position.'],
      '5120 → 1280 → 64 × 512',['query','rms',...rotary],p.q,enc?'encQ':'decQ'),
    station('KV',[0],'kv',['用什么来匹配？','Make a local key and value'],
      ['每个位置生成一个 512 维向量，64 个头共用。它既用来匹配，也提供读出的内容。','All 64 heads share one 512-dimensional vector per position. It serves as both key and value.'],
      '5120 → 512',['kv','rms',...rotary,'window'],p.localKV,enc?'encK':'decK'),
    selection,
    station('Σ KV',local?[1,3]:[1,2,3],'attn',['哪些内容汇到这里？','Combine what the heads read'],
      local?['为局部位置算权重。分母里另有一份可学习的分数，读完后逆旋转并分组投影。','Weight the local window with an extra learned score in the denominator. Undo the rotation and project in groups.']
        :['局部与选中的全局位置一起算权重。每个头分别汇总，再逆旋转并按 8 组投影。','Local and selected global entries share a softmax. Combine values per head, undo rotation and project in eight groups.'],
      '64 × 512 → 8 × 1024 → 5120',['attend','softmax','sink','out','rope'],p.sink+p.output,enc?'encAttention':'decAttention'),
    station('mHC',[0,4],'mix',['保留原来的信息','Carry the residual forward'],
      ['把读出的内容分给四路，同时混回先前的状态。再折成一路，归一化后送给专家。','Mix the attention output back into the four residual streams. Fold and normalize again for the experts.'],
      '5120 → 4 × 5120 → 5120',['mhc','sinkhorn','sigmoid','rms'],half,enc?'encoder':'decoder'),
    station('384 → 6',[5],'gate',['让哪六个专家工作？','Which six experts run?'],
      ['384 个分数经变换后加偏置选出 6 个。混合权重再用不含偏置的分数计算。','Apply a nonlinearity to 384 scores. Bias helps select six. Only unbiased scores determine the mixture.'],
      '5120 → 384 → 6',['route','softplus'],p.router,'router'),
    station('SwiGLU',[5,6],'expert',['专家里的乘法','Inside an expert'],
      ['同一输入分两路。一路经过 SiLU 当门，另一路提供数值。逐项相乘，再带着路由权重投回原宽度。','One projection passes through SiLU to gate another. Multiply coordinate by coordinate, apply the routing weight and project back.'],
      '5120 → 2 × 2304 → 5120',['expert','swiglu','silu','sigmoid','weightPrecision'],p.routed,'expert'),
    station('Σ + 1',[5,7],'sum',['六个结果再加一个','Add a shared expert'],
      ['共享专家每次都算。把它与六路加权结果相加，沿用已算好的混合矩阵写回四路。','Add the always-on shared expert to the six weighted results. Reuse the computed mixing matrix when updating the streams.'],
      '7 × 5120 → 4 × 5120',['sum','expert','swiglu','silu','sigmoid','mhc'],p.shared,'mix'),
  ]
}

function side(unit: number): Station[] {
  const v = visionParams, w = wordParams, d = draftParams
  switch (unit) {
    case ENTRY: return [
      station('UTF-8',[],'text',['把文字变成字节','Encode text as bytes'],
        ['同一个字可能占多个字节。公开示例保留了原始空格和标点。','A character may span several bytes. The examples preserve spaces and punctuation.'],
        'text → UTF-8',['tokenize'],0),
      station('ID',[0],'id',['从片段找到编号','Find the token ID'],
        ['分词器把连续字节归入词表中的片段。它只给出编号，还没有读过前文。','The tokenizer maps pieces to vocabulary IDs. These IDs do not encode context.'],
        'UTF-8 → ID',['tokenize'],0),
      station('E',[1],'embed',['编号指定一行','Look up a row'],
        ['输入表有 129280 行。当前片段的编号只取其中一行，读出 5120 个数。','The ID selects one of 129,280 rows. That row contains 5,120 numbers.'],
        '129280 × 5120 → 5120',['embed'],w.embedding,'embedding'),
    ]
    case VISION: return [
      station('14²',[],'patch',['一小块变成一个向量','Project one patch'],
        ['一块有 14 × 14 个像素，每个像素有三个颜色通道。先把它们合成一个向量。','Each patch has 14 × 14 pixels in three channels. A projection turns these into one vector.'],
        '588 → 1024',['patch'],v.patch),
      station('2D RoPE',[0],'rope',['行和列分别转动','Encode row and column'],
        ['在每个视觉块中，先投影出 Q、K、V，只给 Q 和 K 加入行列位置。投影权重计在下一步。','Project Q, K and V, then rotate only Q and K for rows and columns. The next step counts the projection weights.'],
        '16 × 64 → 16 × 64',['visionRope','vit'],0),
      station('16 H',[0,1],'attn',['图块能双向看','Attend across the picture'],
        ['每个图块可看其他图块。16 个头并行汇总，再写回残差。计数合并了 32 层的注意力。','Patches can look in both directions. Sixteen heads write to a residual stream. Counts cover attention across 32 blocks.'],
        '1024 → 16 × 64 → 1024',['vit','visionRope','softmax'],v.blockAttention*32),
      station('SiLU',[2],'expert',['视觉块也有门','Gate the visual features'],
        ['每一层还用两路投影做门控，再加回输入。注意力和前馈这一对操作要重复 32 次。','Each layer gates two projections and adds the result back. The attention and MLP pair repeats 32 times.'],
        '1024 → 2 × 2816 → 1024',['visionMlp','silu','sigmoid','rms'],(v.blockMlp+v.blockNorm)*32+v.finalNorm),
      station('3 × 3',[3],'merge',['九块合到一个位置','Group nine patches'],
        ['把相邻 3 × 3 个向量拼起来，不足的边缘补零。再投影到文字主干的宽度。','Concatenate 3 × 3 neighbours, padding incomplete groups with zeros. Project to the language width.'],
        '9 × 1024 → 5120',['align'],v.projectorIn),
      station('GELU',[4],'sum',['变到文字的宽度','Prepare an image slot'],
        ['在两次投影之间用 GELU。得到的向量可以放到序列中的图像位置。','GELU sits between the two projections. The result fits one image slot in the sequence.'],
        '5120 → 5120',['align','gelu'],v.projectorOut),
    ]
    case MERGE: return [
      station('E',[],'embed',['先给每个位置查表','Embed the sequence'],
        ['图像占位符也先查输入表，随后再填上视觉特征。这里沿用文字入口的表。','Image placeholders share the input lookup before visual features replace their rows.'],
        'N × 5120',['embed','merge'],0,'embedding'),
      station('ViT',[],'patch',['可选的图像前缀','Optional picture prefix'],
        ['有图时放入起止、换行和图像向量。三类边界各自有一条可学习的向量。','Pictures add start, end and row-break vectors as well as image cells. Each of the three delimiters has its own embedding.'],
        'h × (w + 1) + 2',['merge','align'],v.delimiters),
      station('Merge',[0,1],'merge',['合成同一条序列','Join the sequence'],
        ['图像格点按行填回，文字保持原来的相对次序。纯文字输入跳过图像替换。','Write image cells in row order and keep text order intact. Text-only inputs skip replacement.'],
        'N × 5120',['merge'],0),
      station('× 4',[2],'mix',['在第一层之前分为四路','Fork into four streams'],
        ['同一条表示先复制四份，之后各层可以分别读写它们。第一次只从第一路读。','Make four copies. The first read takes stream one. Later layers can mix and update all four.'],
        '5120 → 4 × 5120',['fork','mhc'],0),
    ]
    case HEAD: return [
      station('4 → 1',[],'mix',['将四路折回一路','Collapse the streams'],
        ['最后一层留下四个系数，按它们把四路向量合为一路。','Use the final layer’s four coefficients to fold the streams into one vector.'],
        '4 × 5120 → 5120',['collapse','mhc'],0),
      station('RMS',[0],'norm',['控制最后的尺度','Normalize the final state'],
        ['先除以均方根，再逐维乘上可学习的系数。','Divide by the root mean square, then apply learned gains.'],
        '5120 → 5120',['rms','collapse'],w.finalNorm),
      station('Logits',[1],'head',['给词表每一行打分','Score the vocabulary'],
        ['输出表与输入表各有自己的参数。默认只拿最后一个位置，和每一行做点积。','Input and output tables have separate weights. By default the last state is dotted with every output row.'],
        '5120 → 129280',['head'],w.head,'head'),
    ]
    case DRAW: return [
      station('T',[],'norm',['调节分数间距','Adjust the score gaps'],
        ['正温度最低按 0.00001 缩放分数。温度为零时直接取最大值，跳过随机抽样。','Positive temperature has a floor of 0.00001. Zero picks the maximum directly.'],
        'z → z / T',['sample'],0,'sample'),
      station('P',[0],'attn',['从分数到概率','Turn scores into probabilities'],
        ['正温度下用归一化指数得到分布。参考代码再用各项概率除以独立的指数随机数，取最大项。','At positive temperature, use softmax. Divide each probability by an independent exponential draw and take the largest ratio.'],
        '129280 → 129280',['softmax','sample'],0,'sample'),
      station('→ ID',[1],'id',['继续写一个片段','Draw one more token'],
        ['抽出的编号会接到输入末尾。下一轮只需计算新位置，已缓存的前文可以复用。','Append the selected ID. The next pass computes the new position and can reuse cached history.'],
        '129280 → ID',['sample','ced'],0,'sample'),
    ]
    default: return [
      station('37–39',[],'mix',['取三个入口的状态','Tap three layer inputs'],
        ['取 L37、L38、L39 进入注意力块之前的状态。四路先平均，再拼接投影。','Tap the inputs of L37, L38 and L39. Average the four streams, concatenate, then project.'],
        '3 × 5120 → 5120',['draft','rms','embed','fork'],d.input+d.inputNorm),
      station('× 3',[0],'attn',['另走三层草稿分支','Run three draft blocks'],
        ['带上已知的首个 ID 和四个噪声位，另走三个块。每块在 128 个专家里选 3 个，另有共享专家。','One known ID and four noise slots enter three draft blocks. Each picks three of 128 routed experts plus a shared one.'],
        '128 → 3 + 1',['draft','route','softplus','expert','swiglu','silu','sigmoid','mhc','sinkhorn','query','kv','rope','rms','out','sink','softmax'],d.blocks+d.finalNorm),
      station('Rank 256',[1],'head',['加上相邻词的修正','Apply the Markov correction'],
        ['低秩分支用相邻编号修正草稿分数。主干的嵌入表和词头在这里共享。','A low-rank branch adjusts draft scores using adjacent IDs. The main embedding and output tables are shared.'],
        'ID → 256 → 129280',['draft','head','sample'],d.markovEmbedding+d.markovHead),
      station('c',[1,2],'gate',['估计草稿的置信度','Estimate draft confidence'],
        ['隐藏状态与低秩向量一起给出可信程度，仍要交由主干核验。','The hidden state and Markov vector estimate confidence. The main model still verifies the draft.'],
        '5120 + 256 → 1',['draft','verify'],d.confidence),
      station('Check',[2,3],'sum',['交给主干核验','Verify the draft'],
        ['默认生成示例逐词采样。这个加速旁路的草稿需要验证，不能直接当作答案。','The default example samples one token at a time. Drafts on this optional branch need verification before acceptance.'],
        'draft → verify',['verify','draft'],0),
    ]
  }
}

const atlas = Array.from({length:DRAFT+1},(_,i)=>isBlock(i)?block(layers[i-FIRST]):side(i))
export function stations(index: number): readonly Station[] { return atlas[index] ?? atlas[0] }
export function machineWeight(index:number) {
  return stations(index).reduce((sum,p)=>sum+p.parameters,0)
}
export const languageShare = modelParams.experts / modelParams.language
