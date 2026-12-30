/** Where a Chinese name may turn onto a new line: between words and after a comma, never inside a word. */
const words = new Intl.Segmenter('zh', { granularity: 'word' })
/** Words the dictionary takes apart. */
const KNOWN = /(尤克里里|新能源|大模型|冷空气|一口气|用圆|雨水口|染色体|芯片|推成山|过完|Wi-Fi)/u
/** Little words that lean on the one before them, and little words that stand alone. */
const LEANS = /^[的了吗呢里着们个辆系站馆图座子表眼]$/u, ALONE = /^[和是有在把被从到要会能就还你我他很多怎为用去来一不没]$/u, MARK = /[，。？！：》、]$/u

export function pieces(name) {
  const out = []
  let single = false
  for (const segment of name.split(KNOWN).flatMap((part) => (KNOWN.test(part) ? [part] : [...words.segment(part)].map((word) => word.segment)))) {
    const last = out.at(-1), one = /^\p{Script=Han}$/u.test(segment), free = one && !ALONE.test(segment) && !LEANS.test(segment)
    const joins = last !== undefined && !MARK.test(last) && last !== ' ' && (LEANS.test(segment) || MARK.test(segment) || free && single && last.length < 3)
    if (joins || last?.endsWith('《')) out[out.length - 1] += segment
    else out.push(segment)
    single = free
  }
  return out
}
