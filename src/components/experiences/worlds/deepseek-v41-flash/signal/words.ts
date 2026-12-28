import type { DepthLens } from '../depth'
import { expertName } from '../depth'
import type { OperatorId } from '../evidence/operators'
import { depthSpec } from '../mini/depth'
import type { Setup } from '../model'
import { pct } from '../model'
import { numeric } from '../wire'
import type { Circuit } from './path'
import type { SignalName } from './order'

export const names:Record<SignalName,[string,string]>={
  entry:['输入','Input'],memory:['查表','Engram'],prepare:['缩放','Scale'],query:['查询','Query'],phase:['旋转','RoPE'],
  local:['局部','Local'],global:['全局','Global'],index:['索引','Index'],score:['匹配','Match'],attend:['汇总','Read'],
  project:['投影','Project'],carry:['写回','Write'],router:['路由','Router'],gate:['激活','SiLU'],up:['上投影','Up'],
  product:['门控','Gate'],down:['下投影','Down'],sum:['求和','Sum'],mix:['混合','Mix'],send:['输出','Output'],
}
export function describe(d:DepthLens,s:Setup,q:Circuit) {
  const {layer:l,current:r,projection:e}=d
  const a=l.attention
  const en=r.lang==='en'
  const t=(zh:string,eng:string)=>en?eng:zh
  const h=s.channel,k=h+1
  const tag=expertName(e.id)
  const next='L'+(l.id+1)
  const ref=a.selection
  const channel=t('第 '+k+' 维','Coordinate '+k)
  const step=(title:string,note:string,short:string,formula:string,ids:OperatorId[])=>({title,note,short,formula,ids})
  switch(q.name) {
    case 'entry':return l.id===0?step(t('编号怎么变成 12 个数？','How an ID becomes 12 values'),
      t('用编号 '+r.token+' 查出固定的一行。调整它的整体尺度，再把这组数复制到四条支路。',
        'ID '+r.token+' selects one fixed row. Normalize its scale and copy the vector into four streams.'),
      t('同一个 ID 读同一行。','The same ID reads the same row.'),'E = RMS(E₀[ID])',['tokenize','embed','rms','fork']):
      step(t('上一层交来什么？','What did the last layer send?'),
        t('看'+channel+'。上一层留下四份状态，各乘一个系数，相加得到本层输入的一个数。四份原值还留着。',
          'Four values from L'+(l.id-1)+' contribute to coordinate '+k+'. A weighted sum gives one input. All four streams also survive.'),
        t('四路相加，读出'+channel+'。','Sum four streams at coordinate '+k+'.'),
        'x['+k+'] = Σ preⱼ Xⱼ['+k+'] = '+numeric(l.input[h],6),['mhc','fork'])
    case 'memory':return step(t('有了前几个词，查什么？','Which phrase is in memory?'),
      t('最近两到四个编号找到 24 个行号。这里用合成表值算四道门，各自决定写入多少。','The last two to four IDs address 24 rows. Synthetic entries produce four gates that control the writes.'),
      t('24 个地址，四路各有一扇门。','24 addresses and four separate gates.'),
      'gate = σ(sign(s) √max(|s|, 10⁻⁶))\nX′ⱼ = Xⱼ + gateⱼ · V',['engramHash','engram','sigmoid'])
    case 'prepare':return step(t('把 12 个数压成 6 个','From 12 values to 6'),
      t('先统一输入的均方根尺度。再用矩阵的六行各做一次点积，压缩后的查询再归一化。','Scale the input by its root mean square. Six matrix rows produce six dot products, followed by a second normalization.'),
      t('先归一化，再用六行权重压缩。','Normalize, then project into six values.'),
      'Qₐ = RMS(Wₐ · RMS(x))\nWₐ ∈ ℝ⁶ˣ¹²',['rms','query'])
    case 'query':return step(t('这个词要找什么？','What is this token looking for?'),
      t('把六维查询投影回十二维。现在是旋转前的查询。点一个球，连向它的权重就会亮起。',
        'Project six values back to twelve. This query has no new rotation yet. Tap a sphere to highlight its incoming weights.'),
      t('每个输出加了六个乘积。','Each output sums six products.'),
      'Q₀ = Wᵦ · Qₐ\nWᵦ ∈ ℝ¹²ˣ⁶',['query','rms'])
    case 'phase':return step(t('位置 '+l.position+' 怎样改变查询？','What does position '+l.position+' change?'),
      t('前六维保持原值，后六维两两成对。位置决定转角。点算式看金色原向量如何转到青色。',
        'The first six coordinates stay fixed. Position rotates the other three pairs. Open the formula to see the gold vector turn to teal.'),
      t('每对交叉线对应一次旋转。','Each crossing pair is a rotation.'),
      'x′ = x cos φ − y sin φ\ny′ = x sin φ + y cos φ\np = '+l.position+' · i ∈ {'+depthSpec.rotaryPairs.join(', ')+'}',['rope',...(l.id>=2?['yarn'] as const:[])])
    case 'local':return step(t('给附近的词留一份记录','Leave a local memory'),
      t('这次投影既当键也当值。归一化后，给最后三对数加入位置。它留在本层的局部窗口。',
        'One projection acts as both key and value. After normalization and rotation of the last three pairs, it stays in the local window of this layer.'),
      t('本层局部窗口含 '+a.localCount+' 个位置。',a.localCount+' positions in the local window.'),
      'K = V = RoPE(RMS(Wkv · x̂))\n'+a.localCount+' / 128',['kv','window','rope'])
    case 'global':{
      const pair=a.source!.pool
      const waiting=!a.source!.kv
      return step(waiting?t('先等下一个位置','Wait for a partner'):pair?t('两个位置合成一条','Two positions make one entry'):t('写下可复用的全局记录','Write a reusable global entry'),
        waiting?t('本层每两个位置合并。现在只收到一半，先保存投影，不把它当成完整记录。','This layer combines pairs. Only the first half has arrived. Its projection waits outside the complete records.'):
        pair?t('A 和 B 是相邻两个位置的投影。每一维有自己的比例。合并后，按第一个位置旋转。','A and B come from adjacent positions. Each coordinate mixes them in a different ratio. Rotate the result at the first position.'):
        t('L20 为每个位置保留一条全局记录。后面的解码层复用这里的内容，有些层会重选位置。','L20 keeps an entry per position. Subsequent layers reuse the contents. Some reselect positions.'),
        waiting?t('这半组还不能参加全局读取。','The half pair cannot be read yet.'):t('记录位置 #','Entry #')+a.source!.start,
        (pair?'z = α ⊙ A + (1 − α) ⊙ B\n':'z = Wᵍ · x̂\n')+(waiting?'pending':'KVᵍ = RoPE(RMS(z))'),['global','compress','ced'])
    }
    case 'index':{
      const source=ref!.layer
      const start=ref!.positions[q.row]
      const chosen=ref!.selected.includes(start)
      return step(l.kind==='Reuse'?t('沿用 L'+source+' 的选择','Use the selection from L'+source):
        l.kind==='Reindex'?t('记忆没换，重选位置','New positions, same memory'):t('哪些全局位置能入选？','Which entries make the cut?'),
        start==null?t('第一组尚未写完。这里显示索引查询的两组六维投影。','No pair is complete yet. The diagram shows the two six-dimensional index queries.'):
          t('全局记录来自 L'+l.kv+'。图中是 L'+source+' 给位置 '+start+' 算的两个索引头。'+(chosen?'它入选了。':'这次没有读它。'),
            'Global memory comes from L'+l.kv+'. See both heads of the L'+source+' index for position '+start+'. '+(chosen?'Kept.':'Skipped.')),
        t('L'+source+' 选出 '+ref!.selected.length+' 项。','L'+source+' selected '+ref!.selected.length+' entries.'),
        start==null?'Qⁱ = RoPE(Wⁱ · Qₐ)':'score = Σ wₕ ReLU(Qₕ · K) / √12\nTop 3 · '+ref!.selected.join(', '),['index','relu','candidate','reuse'])
    }
    case 'score':{
      const row=a.rows[q.row]
      return step(t('这个位置值得读多少？','How much weight does it get?'),
        t('用查询和 '+q.here+' 的键做点积。它和其他位置以及一项零值共同归一化，分到 '+pct(row.weight)+'。',
          'Dot the query with the key at '+q.here+'. Normalization includes every visible row and a zero-value sink. Its share is '+pct(row.weight)+'.'),
        t(q.here+' 分到 '+pct(row.weight)+'。',q.here+' receives '+pct(row.weight)+'.'),
        's = Q · K / √12 = '+numeric(row.score,6)+'\nα = softmax([s₀ … sₙ, sink])',['attend','softmax','sink'])
    }
    case 'attend':return step(t('把读到的值合在一起','Combine the values'),
      t('看'+channel+'。每条记录贡献自己的值乘注意力权重。零值也占权重，但加进来的是零。',
        'At coordinate '+k+', multiply each value by its attention weight and sum. The sink takes probability but returns zero.'),
      t('逐项乘上权重，读出'+channel+'。','Read value '+k+' using attention weights.'),
      'v['+k+'] = Σ αⱼ Vⱼ['+k+']\nL × '+a.localCount+' + G × '+a.globalCount+' + sink',['attend','sink','softmax'])
    case 'project':return step(t('把注意力结果转回来','Undo the query rotation'),
      t('先按当前位置反向旋转，再用输出矩阵把十二维信息重新组合。','Apply the inverse rotation at this position. Then mix all twelve coordinates through the output matrix.'),
      t('反向旋转，再投影。','Inverse rotation, then projection.'),
      'F = Wₒ · RoPE⁻¹(Σ αⱼVⱼ)',['rope','out'])
    case 'carry':case 'mix':{
      const expert=q.name==='mix'
      return step(expert?t('专家结果回到四条支路','Write the experts into four streams'):t('注意力写回四条支路','Write attention into four streams'),
        t('看'+channel+'。原有四个数经过 4 × 4 混合，加上'+(expert?'专家':'注意力')+'的输出 F，再用新系数读出。',
          'At coordinate '+k+', mix four residual values. Add a scaled '+(expert?'expert':'attention')+' output F to each. Then read with the new coefficients.'),
        t('四路重新混合，再写入 F。','Remix four streams and write F.'),
        'X′ = Cᵀ X + post · F\nx′ = Σ pre′ⱼ X′ⱼ',['mhc','sigmoid','sinkhorn'])
    }
    case 'router':return step(t('谁进了前六名？','Who made the top six?'),
      t('从 384 个分数中放大前七名。挑人用 s + b，分配权重只用原分 s。第七名权重为零。共享专家单独计算。',
        'Inspect the top seven of 384. Rank by s + b and weight by s alone. Seventh place gets zero. The shared expert bypasses this step.'),
      t('看第六名和刚落选的第七名。','Compare ranks six and seven.'),
      's = √softplus(Wx)\nTop 6(s + b) → λᵢ = 1.5 sᵢ / Σ₆ s',['route','softplus','expert'])
    case 'gate':return step(t(tag+' 的门开了多少？','Inside '+tag+' · SiLU'),
      t('同一组输入经过门投影，超过 10 的值截到 10，再经过 SiLU。点输出球，把这个值放到曲线上。',
        'The gate projection is capped at 10 before SiLU. Select an output sphere to plot its value on the curve.'),
      t('选一维，在曲线上找它。','Pick a coordinate and see its curve.'),
      'g = min(10, W₁x)\nSiLU(g) = g σ(g)'+(e.blocked===null?'':'\nG'+(e.blocked+1)+' ← 0'),['silu','sigmoid','swiglu'])
    case 'up':return step(t(tag+' 的另一条支路',tag+' · The parallel branch'),
      t('输入与刚才相同，换一组权重。它与门投影并行计算，数值限制在 −10 到 10 之间。',
        'Start from the same input with a different matrix. This runs in parallel with the gate and clips the result to [−10, 10].'),
      t('输入相同，换一组权重。','Same input, different matrix.'),
      'u = clip(W₃x, −10, 10)',['swiglu','expert'])
    case 'product':return step(t('两支相乘，决定放过多少','The gate controls what passes'),
      t('把刚才两路的同一维相乘，再乘 '+tag+' 的混合系数 '+numeric(e.weight,4)+'。','Multiply corresponding gate and up values. Then apply '+tag+'’s mixture coefficient '+numeric(e.weight,4)+'.'),
      t('先逐维相乘，再加权。','Multiply, then apply the expert weight.'),
      (e.blocked===null?'h = SiLU(g)':'h = mask ⊙ SiLU(g)')+' ⊙ u\nv = λ h',['swiglu','silu','sum'])
    case 'down':return step(t(tag+' 的输出去哪了？',tag+' · Back to the layer'),
      e.muted?t('保留这里算出的值，再把送入求和的贡献设为零。你可以恢复这条支路。','The projection is calculated, then zeroed before summation. You can restore it.'):
      t('用回投影矩阵的每一行，重新组合十二个加权激活值。这是这一位专家的贡献。','Each row of the down projection combines twelve weighted activations. It gives one coordinate of this expert’s contribution.'),
      e.muted?t('已关掉这条支路。','This branch is muted.'):t('每行相加得到一维。','Each row yields a coordinate.'),
      'y = W₂ · (λ h)'+(e.muted?'\ny → 0':''),['expert','sum'])
    case 'sum':return step(t('七份贡献，加起来是多少？','What do all seven add up to?'),
      t('看'+channel+'。六个入选专家已各自加权，再加共享专家 S。此处不重复乘系数。',
        'At coordinate '+k+', combine six already weighted contributions with shared expert S. Each coefficient is applied just once.'),
      t('六位入选者，加上一位共享专家。','Six selected, plus one shared.'),
      'F['+k+'] = Σ₆ yᵢ['+k+'] + S['+k+']\n= '+numeric(l.ffn[h],6),['sum','route'])
    case 'send':return step(l.id===39?t('把最后十二个数交给词表','Hand twelve values to the head'):
      t('把这组数交给 '+next,'Send this vector to '+next),
      l.id===39?t('四路合并，做最后一次均方根归一化。十二个数将分别乘上六行词表权重。','Merge the streams and apply final RMS normalization. Six vocabulary rows will each read the twelve results.'):
        t('本层的四份状态和读出系数一起传给下一层。图中对照'+channel+'，交接前后的读数相同。',
         'All four streams and their read coefficients pass to the next layer. Compare coordinate '+k+' on the two sides.'),
      t('沿着同一维看交接。','Follow the same coordinate across.'),
      l.id===39?'H = RMS(x₃₉)':'out(L'+l.id+') = in('+next+')',['mhc',...(l.id===39?['collapse','head'] as const:[])])
  }
}
