/** What the language model said, worked out beforehand, and the arithmetic of boldness. No pictures here. */
export type Node = {
  word: string
  /** Natural logarithm of its share at boldness 1. */
  log: number
  kids: Node[]
  /** Words from far down the list that came up when it was drawn at high boldness. Their weight is part of `tail`. */
  rare: Node[]
  /** Logarithm of what all other words weigh together, at each of BETAS. Empty where nothing was worked out. */
  tail: number[]
}
/** One divided by the boldness ("temperature") at which the other words were weighed. */
export const BETAS = [.5, 2 / 3, 1, 2] as const

/** Weight of all words without a channel of their own at any boldness; straight lines between the worked-out points. */
export function tailAt(tail: readonly number[], beta: number) {
  if (!tail.length) return -Infinity
  let i = 0; while (i < BETAS.length - 2 && beta > BETAS[i + 1]) i++
  return tail[i] + (tail[i + 1] - tail[i]) * (beta - BETAS[i]) / (BETAS[i + 1] - BETAS[i])
}
/** Shares at a fork. Boldness 0 gives everything to the most likely word. */
export function sharesAt(node: Node, bold: number): { shares: number[]; rest: number } {
  const { kids } = node; if (!kids.length) return { shares: [], rest: +(node.rare.length > 0) }
  const beta = 1 / Math.max(.05, bold), logs = kids.map(k => k.log * beta), tail = tailAt(node.tail, beta), top = Math.max(...logs, tail), parts = logs.map(l => Math.exp(l - top)), rest = Math.exp(tail - top), all = parts.reduce((a, b) => a + b, rest)
  return { shares: parts.map(p => p / all), rest: rest / all }
}

/** A sentence somebody began, its words as the model reads them, and everything worked out after it. */
export type Tale = { given: string[]; root: Node }
export const ENDS = ['。', '！', '？', '.', '!', '?']

export type Packed = { given: string[]; words: string[]; w: number[]; l: number[]; n: number[]; t: number[] }
/** Unfolds a stored tree, parents first: words, logarithms in twentieths, numbers of children (100 for each rare one). */
export function unfold(d: Packed): Tale {
  let at = 0, tails = 0
  const next = (): Node => { const i = at++, n = d.n[i] % 100, usual = n - Math.floor(d.n[i] / 100), tail = n ? d.t.slice(tails, tails += BETAS.length).map(v => v / 10) : [], kids: Node[] = [], rare: Node[] = []; for (let k = 0; k < n; k++) (k < usual ? kids : rare).push(next()); return { word: d.words[d.w[i]], log: -d.l[i] / 20, kids, rare, tail } }
  return { given: d.given, root: next() }
}
/** What goes between a word and the one before it. */
export function joined(words: readonly string[], i: number, lang: 'zh' | 'en') {
  if (!i || /^[,.;:!?，。；：！？、”]/.test(words[i])) return ''
  const latin = (w: string) => /[A-Za-z0-9,.!?;:]$/.test(w) || /^[A-Za-z]/.test(w)
  return lang === 'en' || latin(words[i]) || (latin(words[i - 1]) && /[A-Za-z]$/.test(words[i - 1])) ? ' ' : ''
}
/** A sentence that stops inside a quotation gets its closing mark, one that was cut off gets dots. */
export function closed(words: readonly string[]) {
  const last = words[words.length - 1] ?? '', open = words.reduce((n, w) => n + (w.match(/“/g)?.length ?? 0) - (w.match(/”/g)?.length ?? 0), 0)
  return (ENDS.includes(last) || last === '”' ? '' : '……') + (open > 0 ? '”' : '')
}
