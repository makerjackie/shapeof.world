import { inside } from './inside'
import type { Lab } from './lab'
import type { Words } from './copy'
import { pct, pretty, visible } from './model'

/** One observation per view. Details, units and scope stay behind the data pin. */
export function story(l: Lab, w: Words) {
  const { lang, s, input, compare, vision, step, ced, sparse, layer, gate, next } = l
  const en = lang === 'en'
  const phrase = input.tokens[input.selected]
  const same = en ? '▁bank' : '苹果'
  const id = input.raw.ids.at(-1)!
  const done = s.shown
  const atEnding = input.selected === input.end
  const referenceLabel = s.future ? line('加句号前', 'Before “.”') : s.scene ? w.fruit : w.phone
  const activeLabel = s.future ? line('加句号后', 'After “.”') : s.scene ? w.phone : w.fruit
  function line(zh: string, english: string) { return en ? english : zh }
  const deep = inside(l,w)
  if (deep) return {
    ...deep, referenceLabel, activeLabel, line,
    summary:l.local ? line('分享将使用自制样图，本地图片留在本机。', 'The link uses a drawing. Your photo stays on this device.') : deep.summary,
  }
  function title() {
    if (s.at === 'tokens') {
      if (!done && s.pick < 0) return line('为什么两次都是苹果，它却能接出不同的话？', 'Why can the same “bank” lead to different words?')
      if (input.selected === input.end) return line('两个苹果，同一个编号', 'Two meanings, one ID')
      return line('一小段文字，一个编号', 'One piece, one ID')
    }
    if (s.at === 'context') {
      if (!atEnding) return line('这个片段看得到哪里？', 'How far can this token see?')
      if (s.future) return line('后来的句号，改不了前面', 'A full stop cannot change the past')
      return done ? line('编号没变，表示变了吗？', 'Same ID. Same state?') : line('把前文换一换', 'Change the earlier words')
    }
    if (s.at === 'merge' && done) return line('图片排到了文字前面', 'The picture comes first')
    if (s.at === 'ced' && done) return ced.skipped
      ? line('前面省下，末尾重放', 'Replay just the tail')
      : line('短提示都在窗口内', 'The prompt fits the window')
    if (s.at === 'sparse') return line('还能看见第 43 个位置吗？', 'Is position 43 still in view?')
    if (s.at === 'sample' && done) return line('下一片段选好了', 'One token is ready')
    if (s.at === 'again' && done) return line('输出又成了输入', 'The output is now input')
    return w[s.at]
  }
  function text() {
    switch (s.at) {
      case 'machine': case 'board': case 'flow': case 'neurons': return w[s.at]
      case 'tokens': {
        if (!done && s.pick < 0) return s.scene
          ? line('点「苹果」，再切到果篮。也可以点开一条连线，算算它的贡献。', 'Pick “bank”, then switch to the river. Or tap a wire to test its effect.')
          : line('点「苹果」，再切到手机。也可以点开一条连线，算算它的贡献。', 'Pick “bank”, then switch to banking. Or tap a wire to test its effect.')
        if (input.selected !== input.end) return line('点回「苹果」，比较它在两个句尾的编号。', 'Return to “bank” to compare the two endings.')
        return line('两个句尾都是 ' + id + ' 号。切到「' + (s.scene ? w.fruit : w.phone) + '」，看看前文让它接出什么。',
          'Both endings use ID ' + id + ', including the space. Switch to ' + (s.scene ? w.fruit : w.phone) + ' and compare what comes next.')
      }
      case 'context':
        if (!atEnding) return line('它只能看见自己和左边。下方弧线越粗，分到的注意力越多。点回「苹果」对照两句。', 'Thicker arcs carry more attention. Only this token and earlier ones are visible. Pick “bank” to compare.')
        if (s.future) return line('金刻度标出加句号前的值。两边都重合，因果遮罩让「苹果」看不到后来的句号。', 'Gold marks show the values before the full stop. Both sides match. A causal mask hides later tokens from “bank”.')
        if (!compare?.after) return line('两句的输入相同了，右边的柱子也对上了金刻度。把前文拖回来试试。', 'The inputs now match. Every bar meets its gold mark. Drag the earlier words back in.')
        return line('金刻度标出「' + referenceLabel + '」那句的值。左边 E 重合，右边 H 有了差别。把「保留前文」拖到 0 试试。', 'Gold marks show the ' + referenceLabel.toLowerCase() + ' sentence. E matches, but H has changed. Drag the slider to zero.')
      case 'crop':
        if (!l.local && s.crop >= 56 && s.crop <= 60) return line('试着在 60% 和 58% 之间来回拖。裁得更窄时，缩放规则反而会多添一行。', 'Compare 60% with 58%. A narrower crop adds a row because the image gets scaled up.')
        return line('每小块宽高各 14 像素。拖动裁切，看看留下多少格。', 'Each patch is 14 pixels square. Crop the picture and watch the grid change.')
      case 'merge':
        return !done ? line('每 3 × 3 块合成一个格点。点一格，跟着它进入文字序列。', 'A group of 3 × 3 patches becomes one cell. Pick a cell to follow it into the sequence.')
          : line('紫色是换行，金色是边界。图像占了 ' + vision?.grid.count + ' 个位置，文字从下一格开始。', 'Violet marks row breaks, gold marks boundaries. Text starts after ' + vision?.grid.count + ' image slots.')
      case 'ced':
        if (s.cached && ced.reusedGlobal) return line('已有 ' + pretty(ced.reusedGlobal) + ' 个全局缓存位置。若局部缓存缺失，还要重建窗口。', pretty(ced.reusedGlobal) + ' global entries are available. A missing local window still needs rebuilding.')
        if (ced.skipped) return line('解码器用编码器的结果建全局记忆。局部窗口仍需重放最后 ' + ced.replay + ' 个位置。', 'The decoder builds global memory from encoder outputs. Its local windows still need the last ' + ced.replay + ' positions.')
        return line('提示还没超出 128 格窗口。切到长文，看哪些位置可以少走 20 层。', 'The prompt fits in 128 slots. Try a longer one to see where 20 layers can be skipped.')
      case 'sparse':
        if (s.cursor < 42) return line('还没读到目标。因果注意力不能跳到未来。', 'The target lies ahead. Causal attention cannot see the future.')
        if (sparse.localFound) return line('这句话还在最近 128 个位置内。再往后拖，看它什么时候移出窗口。', 'The line is still within the last 128 positions. Drag ahead to move it out of the window.')
        if (layer.kind === 'Local') return line('开头两层只有局部窗口。挑一个 Full 层，看看远处的候选位置。', 'The first two layers have only a local window. Try Full to inspect distant positions.')
        if (layer.kind === 'Reuse') return line('这一层直接沿用上一次选中的位置。能存很长的文章，也可能漏掉这句。', 'This layer reuses the previous selection. A long context can still miss the line.')
        return layer.kind === 'Full'
          ? line('Full 建全局记忆，还会挑位置。它最多挑 512 个全局位置，试试 Reindex。', 'Full builds global memory and selects up to 512 global positions. Try Reindex.')
          : line('Reindex 用同一份全局记忆，在候选池里重选位置。再试试 Reuse。', 'Reindex consults the same memory but picks again within a candidate pool. Now try Reuse.')
      case 'moe':
        return line('384 个路由专家中选 ' + gate.selected.length + ' 个，另有 1 个始终参与。拖动偏置，看入选名单变化。', 'Pick ' + gate.selected.length + ' of 384 experts. One shared expert always runs. Change the bias to see who gets in.')
      case 'engram':
        return line('Engram 按相邻片段查表，再用门值调节贡献。换个前文，看看查到哪一行。', 'Engram looks up neighbouring tokens. A gate controls their contribution. Switch contexts to change the rows.')
      case 'sample':
        return done ? line('已选「' + next.text + '」。下一步，把这个片段放回输入末尾。', 'You have “' + visible(next.text) + '”. Feed it back to the end of the input.')
          : line('这台微型模型只有 6 个候选。调温度改变分布，或直接点一个。', 'This miniature model has six options. Adjust the temperature or pick a token yourself.')
      case 'again':
        if (done && !l.run.reused) return line('本次从头重算了整个输入。再接一个片段，就能看到前缀复用。', 'This pass started from scratch. Append another token to see the prefix reused.')
        return done ? line('新增的「' + input.tokens.at(-1)?.text + '」已有自己的表示。前缀可以复用，只需算新位置。', '“' + visible(input.tokens.at(-1)!.text) + '” now has its own state. Cached earlier positions can be reused.')
          : line('把「' + next.text + '」接到句尾，再看这次有多少位置可以复用。', 'Append “' + visible(next.text) + '” and see how many earlier positions can be reused.')
    }
  }
  const compact = {
    machine:[w.architecture,w.machine], board:[w.architecture,w.board], flow:[w.mini,w.flow], neurons:[w.mini,w.neurons],
    tokens: [w.tokenized, visible(phrase.text) + '  ·  ID ' + phrase.id],
    context: [w.mini, !atEnding ? visible(phrase.text) + '  ·  ID ' + phrase.id : s.future ? line('加句号', 'Added “.”') + '   ΔH ' + compare?.suffix.toFixed(3)
      : same + '   ΔE ' + (compare?.before.toFixed(2) ?? '') + '   ΔH ' + (compare?.after.toFixed(2) ?? '')],
    crop: [w.verified, (vision?.grid.width ?? 0) / 14 + ' × ' + (vision?.grid.height ?? 0) / 14 + line(' 块', ' patches')],
    merge: [w.verified, w.imageSpan + '  ' + vision?.grid.count],
    ced: [w.architecture, 'CED   ·   20 + 20'],
    sparse: [w.illustration, w.global + '  ' + sparse.hits.length + ' / 512'],
    moe: [w.mini, line('门控算例', 'Gate example') + '   ·   384 → 6'],
    engram: [w.mini, w.gate + '   ' + step.memoryGate.toFixed(3)],
    sample: [w.mini, 'Σp  ' + (100 * l.choices.reduce((a, x) => a + x.p, 0)).toFixed(1) + '%'],
    again: [w.mini, line('输入长度', 'Input length') + '  ' + l.run.steps.length],
  }
  const shortNote = () => {
    switch (s.at) {
      case 'machine': case 'board': case 'flow': case 'neurons': return text()
      case 'tokens':
        return done ? line('同为 ' + id + ' 号。切换前文试试。', 'Same ID ' + id + '. Switch contexts.') : text()
      case 'context':
        if (!atEnding) return line('只能看自己和左边。点回「苹果」对照。', 'Only earlier words and this token are visible.')
        if (s.future) return line('与加句号前的金刻度重合。', 'Every bar still meets its gold mark.')
        if (!compare?.after) return line('两边都重合了。拖回前文试试。', 'All marks match. Restore the prefix.')
        return line('金刻度是另一句。拖到 0 看右边。', 'Gold marks show the other sentence. Drag to 0.')
      case 'crop':
        return !l.local && s.crop >= 56 && s.crop <= 60
          ? line('60% 改到 58%，缩放多出一行。','60% → 58% adds a row after scaling.')
          : line('每小块 14 × 14 像素。试着裁切。', 'Crop the grid of 14 × 14 px patches.')
      case 'merge':
        return done ? line('金色是起止，紫色是换行。','Gold bounds the image. Violet ends rows.')
          : line('每 3 × 3 小块合为一格。', 'A 3 × 3 group makes one cell.')
      case 'ced': return ced.skipped
        ? line('省下前段，重放最后 128 位。', 'Replay only the final 128 positions.')
        : line('短提示都在 128 格窗口内。', 'The prompt fits in the 128-slot window.')
      case 'sparse':
        return line('窗口以外要靠选中的远处位置。', 'Faraway clues need a global selection.')
      case 'moe': return line('调偏置。384 选 6，另有 1 个共享。','Pick 6 of 384 plus one shared expert.')
      case 'engram': return line('前文一换，查表的行号也会变。', 'Change the prefix to change the lookup.')
      case 'sample': return done ? line('接下来把「' + next.text + '」接回输入。','Next, feed “' + visible(next.text) + '” back in.')
        : line('调温度，或直接点一个候选。','Set temperature or pick a token.')
      case 'again': return text()
    }
  }
  const narrow = s.at === 'sparse' ? 'Top ' + sparse.hits.length + ' / 512'
    : s.at === 'context' && !atEnding ? 'ID ' + phrase.id
    : s.at === 'context' && !s.future ? 'ΔE ' + compare?.before.toFixed(0) + '  ·  ΔH ' + compare?.after.toFixed(2)
      : s.at === 'moe' ? '384 → 6 + 1'
        : s.at === 'again' ? 'n = ' + l.run.steps.length
          : s.at === 'tokens' ? 'ID ' + phrase.id : compact[s.at][1]
  const summary = () => {
    if (l.local) return line('分享将使用自制样图，本地图片留在本机。', 'The link uses a drawing. Your photo stays on this device.')
    if (s.at === 'tokens') return visible(phrase.text) + ' · ID ' + phrase.id + ' · ' + w.position + ' ' + (l.position+1)
    if (s.at === 'context' && compare) {
      if (s.future) return line('微型模型 · 添加句号后 ΔH ', 'Mini model · full stop ΔH ') + compare.suffix.toFixed(3)
      const top = s.scene ? [compare.then[0],compare.now[0]] : [compare.now[0],compare.then[0]]
      return line('微型模型 · ', 'Mini model · ') + top.map(t=>visible(t.text)+' '+pct(t.p)).join(' / ')
    }
    if (vision && l.stage === 'vision') return w.imageSpan + ' · ' + vision.grid.h + ' × (' + vision.grid.w + ' + 1) + 2 = ' + l.slots
    if (s.at === 'sparse') return layer.kind + ' · L' + layer.id + ' · ' + (sparse.found ? w.hit : w.miss)
    if (s.at === 'ced') return 'CED · ' + w.prompt + ' ' + pretty(ced.prompt) + ' · ' + w.replay + ' ' + ced.replay
    return compact[s.at].join(' · ')
  }
  return { referenceLabel, activeLabel, title: title(), text: text(), short:shortNote(), caption: compact[s.at], summary:summary(), narrow, line }
}

/** The site's cinema mode hides the bench. Describe the actual state there
 * without asking the viewer to use an invisible control. */
export function narration(l: Lab, w: Words) {
  const { s, lang, input, choices, ced, layer, sparse, next, compare, vision, slots, step } = l
  const line = (zh:string, en:string) => lang === 'zh' ? zh : en
  const deep = inside(l,w)
  if (deep) return deep.cinema
  const word = input.tokens[input.selected]
  const label = visible(word.text)
  const sentence = input.tokens.map(t => t.text).join('')
  if (s.at === 'tokens') return s.shown
    ? line('这两个句尾都把「' + label + '」编成 ' + word.id + '。编号本身还没有上下文。',
      'Both endings give “' + label + '” the ID ' + word.id + '. The ID alone carries no context.')
    : line('从「' + sentence + '」开始。图里是微型网络，六个候选中「'+visible(l.choices[0].text)+'」得分最高。',
      'Start with “' + sentence + '”. The miniature network ranks “'+visible(l.choices[0].text)+'” first out of six candidates.')
  if (s.at === 'context' && compare) {
    if (s.future) return line('只在右边加句号，较早位置的向量差为 ' + compare.suffix.toFixed(3) + '。', 'A full stop on the right changes the earlier vector by ' + compare.suffix.toFixed(3) + '.')
    return (s.scene ? w.phone : w.fruit) + '   ·   ' + sentence + ' → ' + visible(compare.now[0].text) + '  ' + pct(compare.now[0].p) +
      line('。两句的 E 相同，H 相距 ', '. Identical E, distance between the two H vectors ') + compare.after.toFixed(2) + line('。', '.')
  }
  if (s.at === 'crop' && vision) return line('保留原图 ' + s.crop + '% 的宽度。缩放后，每个小块都是 14 × 14 像素。',
    'Keep ' + s.crop + '% of the width. After scaling, each patch measures 14 × 14 pixels.')
  if (s.at === 'merge' && vision) {
    const g=vision.grid
    return s.shown
      ? line('包含换行与首尾，图像占了 ' + slots + ' 个位置，接着才是文字。', 'With row breaks and delimiters the image takes ' + slots + ' slots before the text.')
      : line('每 3 × 3 个小块合成一格。亮度代替视觉特征。', 'Every 3 × 3 group makes one cell. Brightness stands in for vision features.') + '   ' + g.h + ' × ' + g.w
  }
  if (s.at === 'ced') return line('读入 ' + pretty(ced.prompt) + ' 个位置，解码器重放末尾 ' + ced.replay + ' 个。每个续写位置仍要走完 40 层。',
    'Of ' + pretty(ced.prompt) + ' prompt positions the decoder replays the last ' + ced.replay + '. Each new token still visits all 40 layers.')
  if (s.at === 'sparse') return 'L' + layer.id + ' · ' + layer.kind + '   ' + line('已读到第 ' + pretty(s.cursor+1) + ' 个位置。目标在第 43 个位置，', 'At position ' + pretty(s.cursor+1) + ', the clue at 43 is ') +
    (sparse.found ? line('这次在可见范围内。', 'in view.') : line('这次看不到。', 'out of view.'))
  if (s.at === 'moe') return line('示例偏置 × ' + s.bias.toFixed(2) + '。384 个专家挑 6 个，原分决定权重，另有 1 个共享专家。',
    'Example bias × ' + s.bias.toFixed(2) + '. Select six of 384. Original scores set their weights. One shared expert also runs.')
  if (s.at === 'engram') return line('相邻词序列决定查哪几行。三张小表的贡献由门值调节。', 'Nearby tokens choose three rows. A gate controls their contribution.') +
    '   ' + w.gate + ' ' + step.memoryGate.toFixed(3)
  if (s.at === 'sample' && !s.shown) return line('这里只有 6 个候选。「' + visible(choices[0].text) + '」排在第一，概率为 ' + pct(choices[0].p) + '。',
    'Only six choices here. “' + visible(choices[0].text) + '” leads at ' + pct(choices[0].p) + '.')
  if (s.at === 'again' && s.shown) return sentence + '   ·   ' + line('复用 ', 'Reused ') + l.run.reused + line(' 个位置，接回的词已成为下一次输入。', ' positions. The output joins the next input.')
  return (s.manual ? w.choose : w.sampled) + ' “' + visible(next.text) + '”   ·   ' + pct(next.p) + '   ·   ' +
    line('它的编号即将接回输入。', 'Its ID goes back into the input.')
}
