import type { WorldSearchDocument } from '~/data/world-artifacts'

/** What an item can be found by, most telling first: its name, other words for it, the rest of its copy. */
export type SearchFields = readonly [name: string, words: string, copy: string]
export type SearchOutcome<Item> = {
  items: Item[]
  /** Nothing matched the whole query; these only share part of it. */
  near: boolean
}

const FIELD_WEIGHTS = [8, 5, 2] as const
const HAN = /\p{Script=Han}/u
/** Runs of Chinese and runs of letters or digits count as separate words: 「5G穿墙」 is two. */
const WORD = /\p{Script=Han}+|[\p{L}\p{N}]+/gu
const CHINESE_FILLER = /为什么|为啥|是什么|什么是|怎么样|怎么|怎样|如何|什么|哪里|哪儿|多少|多久|会不会|能不能|是不是|世界|科普|动画|视频|模型|互动|[的了吗呢啊是有会在]/gu
const ENGLISH_FILLER = new Set('a an the is are was were be do does did how why what when where which who of in on to for and or it its there we i you can happen happens work works about explained simulation simulator interactive'.split(' '))

export function normalizeWorldSearch(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase()
}

const compact = (value: string) => value.replace(/[\p{P}\p{S}\s]+/gu, '')
const words = (value: string) => value.match(WORD) ?? []

function matches(text: string, word: string): boolean {
  if (HAN.test(word)) return text.includes(word)
  // Short words match whole ("ai" is not in "chain"); longer ones may continue ("bone" finds "bones").
  const stem = word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
  return new RegExp(`(?:^|[^a-z0-9])${stem}${word.length > 3 ? '' : '(?![a-z0-9])'}`, 'u').test(text)
}

function score(fields: SearchFields, word: string): number {
  return FIELD_WEIGHTS.reduce((total, weight, index) => total + (matches(fields[index], word) ? weight : 0), 0)
}

/** Every pair of neighbouring characters, so 「地震波」 still finds what mentions 「地震」. */
function pieces(word: string): string[] {
  if (!HAN.test(word)) return word.length > 2 ? [word] : []
  return Array.from({ length: Math.max(0, word.length - 1) }, (_, index) => word.slice(index, index + 2))
}

/** Best match first; ties keep the order the items came in. */
export function searchItems<Item>(items: readonly Item[], fieldsOf: (item: Item) => SearchFields, query: string): SearchOutcome<Item> {
  const typed = words(normalizeWorldSearch(query))
  if (!typed.length) return { items: [], near: false }
  const phrase = compact(normalizeWorldSearch(query))
  const entries = items.map((item) => ({ item, fields: fieldsOf(item) }))
  const rank = (wanted: readonly string[], all: boolean) => entries.map(({ item, fields }) => {
    const scores = wanted.map((word) => score(fields, word))
    const name = compact(fields[0])
    // 「blackhole」 for "black hole"; short single words must not match inside others ("rain" in "brain").
    const whole = (HAN.test(phrase) ? phrase.length > 3 : typed.length > 1 || phrase.length > 7) && name.includes(phrase) ? 20 : 0
    const found = all ? scores.every(Boolean) : scores.some((value) => value >= FIELD_WEIGHTS[1])
    return { item, value: found || whole ? whole + scores.reduce((sum, value) => sum + value, 0) : 0 }
  }).filter(({ value }) => value > 0).sort((left, right) => right.value - left.value).map(({ item }) => item)

  const direct = rank(typed, true)
  if (direct.length) return { items: direct, near: false }
  const meant = typed.flatMap((word) => HAN.test(word) ? words(word.replace(CHINESE_FILLER, ' ')) : ENGLISH_FILLER.has(word) ? [] : [word])
  const loose = meant.length ? rank(meant, true) : []
  if (loose.length) return { items: loose, near: false }
  const parts = meant.flatMap(pieces)
  return { items: parts.length ? rank(parts, false).slice(0, 4) : [], near: true }
}

/** A pasted address counts as the name of the world it points to. */
function worldQuery(query: string): string {
  const address = /(?:shapeof\.world|^)\/(?:en\/)?(?:explore\/)?([a-z0-9-]+)/u.exec(normalizeWorldSearch(query))
  return address ? address[1].replaceAll('-', ' ') : query
}

export function searchWorlds(documents: readonly WorldSearchDocument[], query: string): SearchOutcome<WorldSearchDocument> {
  return searchItems(documents, ({ world, text }) => {
    const en = world.translations.en
    return [
      normalizeWorldSearch([world.posterTitle, world.title, en.posterTitle, en.title, world.id.replaceAll('-', ' ')].join(' ')),
      normalizeWorldSearch(text),
      normalizeWorldSearch([world.topicLabel, world.question, world.posterHook, en.topicLabel, en.question, en.posterHook].join(' ')),
    ]
  }, worldQuery(query))
}
