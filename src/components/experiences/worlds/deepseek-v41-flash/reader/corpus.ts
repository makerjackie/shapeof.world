/** Every sentence the small reader ever saw. Written by hand for this page, no outside text.
 * IDs come from the pinned DeepSeek-V4.1-Flash tokenizer. The page shows the same words. */
import type { Lang } from '../contract'

export const lexicon: Record<Lang, Record<string, number>> = {
  zh: {
    奶奶: 20796, 爷爷: 21672, 妈妈: 8537, 我: 531,
    种的: 67483, 吃的: 20886, 切的: 51087, 买的: 41434, 选的: 65442, 用的: 8093, 修的: 109983, 玩的: 48286,
    苹果: 19416, 又: 1680, 真: 1584, 脆: 16469, 甜: 10245, 大: 547, 红: 2856, 好吃: 35574, 熟了: 123140,
    手机: 8549, 电脑: 15219, 没: 1108, 电: 1279, 了: 429, 坏了: 42081, 又快: 125513, 新: 1043, 轻: 3190, '。': 320,
  },
  en: {
    Grand: 50187, ma: 2258, We: 2581, Mom: 62991, Dad: 98037,
    ' swam': 116304, ' sailed': 66678, ' drifted': 82723, ' wrote': 8398, ' lied': 73754, ' talked': 18993,
    ' ran': 11693, ' walked': 13577, ' to': 304, ' the': 270, ' bank': 6939,
    ' and': 305, ' of': 294, ' river': 12334, ' climbed': 43271, ' out': 798, ' sat': 3825, ' down': 1910,
    ' dried': 25485, ' off': 1375, ' about': 943, ' for': 362, ' a': 260, ' loan': 14518, ' her': 969, ' money': 4601, '.': 16,
  },
}

interface Grammar {
  who: string[][]
  verbs: { a: string[]; b: string[]; both: string[] }
  link: string[]
  word: string
  a: [weight: number, ending: string][]
  b: [weight: number, ending: string][]
}
const zh: Grammar = {
  who: [['奶奶'], ['爷爷'], ['妈妈'], ['我']],
  verbs: { a: ['种的', '吃的', '切的'], b: ['用的', '修的', '玩的'], both: ['买的', '选的'] },
  link: [], word: '苹果',
  // sense a, the fruit
  a: [[4, '又 脆 又 甜 。'], [2, '又 大 又 红 。'], [1, '又 红 又 甜 。'], [1, '又 大 又 甜 。'], [1, '又 甜 又 脆 。'],
    [2, '真 甜 。'], [1, '真 脆 。'], [1, '真 好吃 。'], [1, '熟了 。']],
  // sense b, the phone
  b: [[4, '手机 没 电 了 。'], [2, '手机 坏了 。'], [2, '手机 又快 又 轻 。'], [1, '手机 又快 又 新 。'],
    [1, '电脑 没 电 了 。'], [1, '电脑 坏了 。'], [1, '电脑 又快 又 新 。']],
}
const en: Grammar = {
  who: [['Grand', 'ma'], ['We'], ['Mom'], ['Dad']],
  verbs: { a: [' swam', ' sailed', ' drifted'], b: [' wrote', ' lied', ' talked'], both: [' ran', ' walked'] },
  link: [' to', ' the'], word: ' bank',
  // sense a, beside the river
  a: [[4, ' and| climbed| out|.'], [2, ' and| sat| down|.'], [2, ' and| dried| off|.'], [2, ' of| the| river|.']],
  // sense b, where the money is
  b: [[4, ' about| a| loan|.'], [2, ' about| her| loan|.'], [2, ' about| her| money|.'], [2, ' for| a| loan|.'], [1, ' for| money|.']],
}

/** All weighted sentences of a language: who × verb × ending. A word nobody can settle gets both endings alike. */
export function sentences(lang: Lang) {
  const c = lang === 'zh' ? zh : en, cut = lang === 'zh' ? ' ' : '|'
  const share = (list: Grammar['a']) => list.map(([n, text]) => [n / list.reduce((s, [m]) => s + m, 0), text.split(cut)] as const)
  const a = share(c.a), b = share(c.b)
  return c.who.flatMap((who, i) => (['a', 'b', 'both'] as const).flatMap(kind => c.verbs[kind].flatMap(verb =>
    (kind === 'a' ? a : kind === 'b' ? b : [...a, ...b].map(([p, t]) => [p / 2, t] as const))
      .map(([p, tail]) => ({ p: p * (i ? 1 : 1.5), kind, who, verb, link: c.link, word: c.word, tail })))))
}

/** The words that can follow the shared word, by the sense they belong to. */
export const senses: Record<Lang, { a: string[]; b: string[] }> = {
  zh: { a: ['又', '真', '熟了'], b: ['手机', '电脑'] },
  en: { a: [' and', ' of'], b: [' about', ' for'] },
}
