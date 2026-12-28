import { readBoolean, readOption, readPattern, type ShareState } from '~/lib/share-state'
import type { Lang } from '../contract'
import { stops } from '../model'
import { read, type Reading } from '../reader'
import { lexicon } from '../reader/corpus'

/** The five steps of the page. None of these names is a stop of the deeper view, so old links still tell the two apart. */
export const scenes = ['two', 'same', 'look', 'ask', 'write'] as const
export type Scene = typeof scenes[number]

/** One sentence with one hole. `verbs` are what fits the hole: the first two are the sentences of the opening. */
export const page = {
  zh: { who: ['奶奶'], verbs: ['种的', '用的', '买的', '吃的', '修的'], link: [], word: '苹果' },
  en: { who: ['Grand', 'ma'], verbs: [' swam', ' wrote', ' ran', ' sailed', ' lied'], link: [' to', ' the'], word: ' bank' },
} as const satisfies Record<Lang, { who: readonly string[]; verbs: readonly string[]; link: readonly string[]; word: string }>

export interface Page {
  at: Scene
  /** Which word is in the hole, or -1 for none. */
  verb: number
  /** Other words taken out, by their place in the sentence. */
  gone: readonly number[]
  /** IDs written after the shared word. */
  tail: readonly number[]
  /** The thing to try at this step has been done. */
  shown: boolean
}
export const initial: Page = { at: 'two', verb: 0, gone: [], tail: [], shown: false }

export interface Unit {
  key: string
  kind: 'who' | 'verb' | 'link' | 'word' | 'tail'
  text: string
  ids: readonly number[]
  gone: boolean
}

export const textOf = (lang: Lang, id: number) => Object.keys(lexicon[lang]).find(word => lexicon[lang][word] === id) ?? ''

/** The words on the page in reading order, the missing ones included. */
export function units(lang: Lang, p: Pick<Page, 'verb' | 'gone' | 'tail'>): Unit[] {
  const { who, verbs, link, word } = page[lang], ids = lexicon[lang], chosen = verbs[p.verb]
  return [
    { key: 'who', kind: 'who', text: who.join(''), ids: who.map(w => ids[w]), gone: p.gone.includes(0) },
    { key: 'verb', kind: 'verb', text: chosen ?? '', ids: chosen ? [ids[chosen]] : [], gone: !chosen },
    ...link.map((text, i): Unit => ({ key: 'link' + i, kind: 'link', text, ids: [ids[text]], gone: p.gone.includes(i + 2) })),
    { key: 'word', kind: 'word', text: word, ids: [ids[word]], gone: false },
    ...p.tail.map((id, i): Unit => ({ key: 'tail' + i, kind: 'tail', text: textOf(lang, id), ids: [id], gone: false })),
  ]
}

export interface View extends Reading {
  units: Unit[]
  /** What the last word gives to each unit, 0 for the missing ones. Same order as `units`. */
  gaze: number[]
}

const kept = new Map<string, View>()
/** Reads the page as it stands. The reader is quick, and each sentence is only read once. */
export function view(lang: Lang, p: Pick<Page, 'verb' | 'gone' | 'tail'>): View {
  const list = units(lang, p), ids = list.flatMap(u => u.gone ? [] : u.ids), key = lang + ids.join()
    + '/' + list.map(u => +u.gone).join('')
  const old = kept.get(key)
  if (old) return old
  const reading = read(lang, ids)
  let at = 0
  const gaze = list.map(u => u.gone ? 0 : u.ids.reduce(sum => sum + reading.look[at++], 0))
  const next = { ...reading, units: list, gaze }
  if (kept.size > 200) kept.clear()
  kept.set(key, next)
  return next
}

const stop = (lang: Lang) => lexicon[lang][lang === 'zh' ? '。' : '.']
export const finished = (lang: Lang, tail: readonly number[]) => tail.length > 0 && tail[tail.length - 1] === stop(lang)

/** Longest ending the reader was taught, with room to spare. It has 14 places in all. */
export const MOST = 6
/** What the reader writes when it always takes its first choice. */
export function finish(lang: Lang, p: Pick<Page, 'verb' | 'gone' | 'tail'>): number[] {
  const tail = [...p.tail]
  while (!finished(lang, tail) && tail.length < MOST) tail.push(view(lang, { ...p, tail }).next[0].id)
  return tail
}

/** Arriving at a step from anywhere: a whole sentence, nothing written yet. */
export function enter(p: Page, at: Scene): Page {
  const plain = at === 'two' || at === 'same'
  return { at, verb: plain || p.verb < 0 ? 0 : p.verb, gone: [], tail: [], shown: false }
}

export function publish(p: Page, lang: Lang): ShareState {
  const s: ShareState = { at: p.at }
  if (p.verb) s.v = p.verb
  if (p.gone.length) s.x = p.gone.join('')
  if (p.tail.length) s.w = p.tail.map(id => Object.values(lexicon[lang]).indexOf(id)).join('.')
  if (p.shown) s.shown = true
  return s
}

export function restore(data: Record<string, string>, lang: Lang): Page {
  const at = readOption(data, 'at', scenes, 'two')
  const base = enter(initial, at)
  if (at === 'two' || at === 'same') return base
  const verb = Number(readPattern(data, 'v', /^(-1|[0-4])$/, '0'))
  const gone = at === 'look' ? [...new Set([...readPattern(data, 'x', /^[023]{1,3}$/, '')].map(Number))].filter(i => i === 0 || i < page[lang].link.length + 2) : []
  const known = Object.values(lexicon[lang])
  const tail: number[] = []
  if (at === 'write') for (const i of readPattern(data, 'w', /^\d{1,2}(\.\d{1,2}){0,5}$/, '').split('.')) {
    if (i === '' || known[+i] === undefined || finished(lang, tail)) break
    tail.push(known[+i])
  }
  const hole = verb < 0 && at !== 'look' ? 0 : verb
  return { at, verb: hole, gone, tail, shown: at === 'write' ? finished(lang, tail) : readBoolean(data, 'shown', false) }
}

/** Anything a link of the first version says belongs to the deeper view. */
export const isDeep = (data: Record<string, string>) => (stops as readonly string[]).includes(data.at)
