/** What is said at each point of the division. `until` is a second of the recorded cell; `after` counts from the moment it lets go. */
import type { Head } from './life'

export type Say = { title: string; text: string }
export const stages = ['前期', '中期', '后期', '末期'] as const
export type Stage = 0 | 1 | 2 | 3
type Step = Say & { stage: Stage; until: (h: Head) => number }
export const story: Step[] = [
  { stage: 0, until: () => -640, title: '先把线收拾好', text: '这团线就是 DNA，已经抄好了第二份，全拉直有四米多。这样乱着去分，一拉就断。' },
  { stage: 0, until: () => 0, title: '四米长的线，收成 46 根短棒', text: '每根都比原来短了大约一万倍。看着成双，是因为抄好的两份还粘在一起。' },
  { stage: 0, until: h => h.few, title: '绳子是瞎的', text: '细胞核的墙拆了。绳子从两头往外乱长，扑了空就断回去，再换个方向长。碰巧撞上染色体腰上的钩子，才算抓住。' },
  { stage: 0, until: h => h.tied, title: '还差几条，全体都在等', text: '四十来条早就排好了。可只要还有一条没抓牢，整个细胞就停在这里。红点是还空着的钩子。' },
  { stage: 1, until: h => h.released, title: '两边拉紧，排成一排', text: '每一条都被两头同时拽着，绷在正中间。谁都不敢先动，还要再确认几分钟。' },
  { stage: 2, until: h => h.released + 170, title: '46 对，一起松手', text: '粘着两份的胶，一两分钟里全被剪断。前面等了二十多分钟，就为了这一下。' },
  { stage: 2, until: h => h.released + 400, title: '一份往左，一份往右', text: '绳子一边缩短，一边把两头撑开，拖着染色体走。一分钟大约两微米，头发丝粗细要走半个多小时。' },
  { stage: 3, until: h => h.released + 900, title: '拦腰一勒', text: '细胞在中间收紧，像扎口袋。两团染色体各自松开，重新裹上墙。' },
  { stage: 3, until: () => Infinity, title: '两个细胞，各有 46 条', text: '中间还连着一座细桥，要到一个多小时后才断开。' },
]
export const sayAt = (second: number, head: Head) => story.find(s => second < s.until(head)) ?? story[story.length - 1]
/** Where each name from the textbook starts. */
export const starts = (h: Head) => [-1200, h.tied + 5, h.released + 25, h.released + 420]
