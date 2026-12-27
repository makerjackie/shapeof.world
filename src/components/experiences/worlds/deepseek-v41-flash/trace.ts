import type { Lang, TraceRecord } from './contract'

type Gloss = readonly [zh: string, en: string, zhNote: string, enNote: string, columns?: number]

const layer: Gloss = [
  '共享来源', 'Layer sharing',
  '依次为 KV 来源层、索引来源层和是否有 Engram。−1 表示仅有局部窗口，末项 1 表示有。',
  'KV source, index source and Engram flag. −1 means local only. A final 1 marks an Engram layer.',
]

/** Names are for the reader. Keep the original operation, units and values
 * visible underneath so a record can be checked against the implementation. */
const glossary: Record<string, Gloss> = {
  plan_image_grid: ['图像网格', 'Image grid',
    '依次为缩放后的宽、高（像素），合并后的行数、列数，以及含边界的序列长度。',
    'Resized width and height in pixels, merged rows and columns, then total slots including boundaries.'],
  merge_image_embeddings: ['图像位置', 'Image slot',
    '占位 ID 和类型。类型 1 另列格点行列。这里只核对位置，不含视觉权重。',
    'Placeholder ID and type. Type 1 also gives row and column. Layout only, without vision weights.'],
  tokenizer: ['原文区间', 'Source span',
    '词元 ID、起点、终点。按原文的 Unicode 码点计数，不含终点。',
    'ID, start and exclusive end in Unicode code points of the original sentence.'],
  prefix: ['前缀缓存', 'Prefix cache',
    '本次前向复用的位置数和重新计算的位置数。刷新页面会清空本机缓存。',
    'Number of reused and freshly computed positions. A reload clears this local cache.'],
  imageSlots: ['图片前缀', 'Image prefix',
    '图片占用的位置总数，含起止和换行。',
    'Image slots, including both boundaries and every row break.'],
  input: ['读入编号', 'Input ID',
    '当前文字片段的 ID。续写时把选中的 ID 直接接回。',
    'The current text ID. Continuations append the chosen ID directly.'],
  embedding: ['固定嵌入 E', 'Embedding E',
    '用词元 ID 取出的 12 个坐标。前文尚未参与。',
    'Twelve coordinates looked up by token ID before any context is used.'],
  ngram: ['相邻片段', 'Neighbouring IDs',
    '从左到右，最多四个文字 ID，最后一个是当前片段。图片阻断回看。',
    'Up to four text IDs, left to right, ending here. The lookup stops at an image.'],
  buckets: ['小表行号', 'Miniature rows',
    '三张小表连续编号。二元小表为 0–30，三元为 31–67，四元为 68–108。',
    'Consecutive addresses for three tables. Bigrams use 0–30, trigrams 31–67 and four-token groups 68–108.'],
  memoryGate: ['记忆门值', 'Memory gate',
    '0 到 1 之间的系数，调节小表输出写入当前表示的幅度。',
    'A factor from 0 to 1 controls the contribution from the tiny tables.'],
  encoder: ['编码结果', 'Encoder state',
    '当前片段经过微型因果编码后的 12 维表示。',
    'The 12-dimensional output of the miniature causal encoder at this position.'],
  globalKey: ['全局键 K', 'Global key K',
    '由编码结果投影得到，供查询计算匹配分。',
    'A projection of the encoder state used to score a query.'],
  globalValue: ['全局值 V', 'Global value V',
    '由编码结果投影得到，按注意力权重参与聚合。',
    'A projection of the encoder state used in the weighted sum.'],
  globalPositions: ['全局位置', 'Global positions',
    '小模型最多选择 8 个全局位置，位置从整段输入的开头计。',
    'The miniature model selects up to eight global positions, counted from the start of the full input.'],
  attention: ['注意力权重', 'Attention weights',
    '从位置 0 到当前位置依次列出。局部和全局指向同一位置时相加，未来权重均为 0。',
    'One weight per position up to this one. Repeated local and global positions are summed. Future weights are zero.'],
  scores: ['专家原分', 'Expert scores',
    '按小模型专家编号 0–7 排列，尚未添加挑选偏置。',
    'Scores for miniature experts 0–7, before selection bias.'],
  bias: ['挑选偏置', 'Selection bias',
    '按编号排列。偏置只用来改变名次。',
    'One bias per expert ID. Bias only affects the ranking.'],
  selected: ['入选专家', 'Selected experts',
    '按原分加偏置的名次列出两位路由专家，共享专家单独参与。',
    'Two routed experts in rank order after bias. A shared expert runs separately.'],
  weights: ['混合系数', 'Mixture weights',
    '顺序同入选专家。用入选者原分归一化再乘 1.5，总和为 1.5。',
    'In selection order. Normalizing the original scores and scaling by 1.5 gives a sum of 1.5.'],
  hidden: ['上下文表示 H', 'Hidden state H',
    '含前文信息的 12 个坐标，也是小词表输出头的输入。',
    'Twelve coordinates after contextual processing. These feed the small output head.'],
  logits: ['候选原分', 'Logits',
    '按固定词表顺序列出六个分数。调整温度不会改动这些值。',
    'Six scores in fixed vocabulary order. Temperature does not change them.'],
  imagePrefix: ['移去图像的影响', 'Removing the image',
    '依次为 ΔE、ΔH、图像注意力、候选 ID、纯文字概率、加图概率。移除图片也会移动文字的位置。',
    'ΔE, ΔH, image attention, candidate ID, text-only probability and probability with image. Text positions also shift.'],
  boundedReplay: ['末尾重放', 'Bounded replay',
    '依次为提示总长、重放数、省去完整解码块的位置数和续写位置数。省略单独投影的工作。',
    'Prompt length, replayed positions, skipped full decoder passes and continuation positions. Excludes separate projections.'],
  Full: layer, Local: layer, Reuse: layer, Reindex: layer,
  sparsePositions: ['全局选取结果', 'Global selection',
    '按位置排序，每个压缩组列首个位置。分数来自周期性教学线索，空集表示未选全局条目。',
    'First position of each selected group, sorted. Scores use a repeating toy cue. An empty set means no global entries.'],
  lookupRows: ['可核验的查表行号', 'Verified lookup rows',
    '依次为二元、三元、四元，每组按 8 个头排列。只知道地址，未读取表值。',
    'Bigrams, trigrams and four-token lookups, eight heads per group. The addresses reveal no table values.', 8],
  workedGate: ['384 选 6 算例', 'Worked 384-way gate',
    '每组为专家编号、原分、挑选偏置、最终系数。此投影独立于 8 路小模型。',
    'Each group gives expert ID, raw score, bias and weight. This example is independent of the eight-way miniature model.', 4],
  temperature: ['采样温度', 'Temperature',
    '正温度下用 logits 除以 T 再归一化。T 为 0 时取最高分。',
    'Divide logits by positive T before normalization. At zero, choose the highest score.'],
  distribution: ['六项概率', 'Six probabilities',
    '每组为候选 ID 和概率，按概率从高到低排列。这六项合计为 1。',
    'Candidate ID and probability, from highest to lowest probability. These six probabilities sum to 1.', 2],
  manual: ['手选结果', 'Manual choice',
    '直接选中的候选 ID。即使当前采样概率为 0 也可以手选。',
    'The ID selected by hand. Manual choices can include a candidate with probability zero.'],
  draw: ['按种子抽取', 'Seeded draw',
    '依次为种子、落在 [0, 1) 内的数和命中的候选 ID。按上面的概率顺序累加。',
    'Seed, draw in [0, 1) and chosen ID. The cumulative intervals follow the probability order above.'],
}

export function traceText(record: TraceRecord, lang: Lang) {
  const term = glossary[record.operation]
  const en = lang === 'en'
  const title = term?.[en ? 1 : 0] ?? record.operation
  const note = term?.[en ? 3 : 2] ?? record.scope
  const mini = record.source === 'mini' && record.operation !== 'workedGate'
  const level = record.layer == null ? '' : ' · ' + (mini ? 'mL' : 'L') + record.layer
  const columns = term?.[4] ?? Math.max(1, record.values.length)
  const lines = []
  for (let i = 0; i < record.values.length; i += columns) {
    lines.push(record.values.slice(i, i + columns).map(n => Number.isInteger(n) ? n : +n.toPrecision(8)).join('  '))
  }
  return { title, note, level, numbers: lines.join('\n') || '∅' }
}
