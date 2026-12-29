import { readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import type { Lang } from '../topic'
import { page, view, textOf } from '../page/state'
import type { Reading } from '../reader'
import { descend, type Floor } from './layers'

/** The four sheets under the page. None of these names is a step of the page or a stop of the first version. */
export const depths = ['stack', 'far', 'path', 'pick'] as const
export type Depth = typeof depths[number]

/** Where the views of the first version went. Their links still open, on the sheet that now tells the same thing. */
export const moved = {
  tokens: 'pick', sample: 'pick', again: 'pick',
  context: 'far', sparse: 'far',
  moe: 'path', neurons: 'path', flow: 'path',
  machine: 'stack', board: 'stack', ced: 'stack', engram: 'stack', crop: 'stack', merge: 'stack',
} as const satisfies Record<string, Depth>

/** All words it can take in at once: 1,048,576, which is 2 to the 20th. */
export const LONGEST = 20, LAYERS = 40
/** The shortest text is the sentence itself, three words in Chinese. */
export const SHORTEST = Math.log2(3)

export interface Under {
  at: Depth
  /** The word in the hole of the sentence, as on the page. */
  verb: number
  /** How many layers lie above the one in view, 0 to 39. At 40 the word is through. */
  layer: number
  /** How long the text is, as a power of two. */
  long: number
  /** The next word has been picked. */
  picked: boolean
}
export const top: Under = { at: 'stack', verb: 0, layer: 0, long: SHORTEST, picked: false }

/** A link that belongs under the page, new or old. */
export function isUnder(data: Record<string, string>) { return readOption<string>(data, 'at', [...depths, ...Object.keys(moved)], '') !== '' }

/** Arriving at a sheet from anywhere: the same sentence, nothing done yet. */
export const open = (p: Under, at: Depth): Under => ({ ...top, at, verb: p.verb })

export function publish(p: Under): ShareState {
  const s: ShareState = { at: p.at }
  if (p.verb) s.v = p.verb
  if (p.at === 'stack' && p.layer) s.n = p.layer
  if (p.at === 'far' && p.long !== SHORTEST) s.len = p.long
  if (p.at === 'pick' && p.picked) s.got = true
  return s
}

export function restore(data: Record<string, string>): Under {
  const asked = readOption<string>(data, 'at', [...depths, ...Object.keys(moved)], '')
  const old = Object.hasOwn(moved, asked) ? moved[asked as keyof typeof moved] : null
  const at = old ?? readOption(data, 'at', depths, 'stack')
  if (old) {
    // The first version had two sentences too. It counted layers from 0, and only some of its views were about one layer.
    const inside = asked === 'board' || (asked === 'machine' && readNumber(data, 'depth', 0) > 0)
    return { ...top, at, verb: readOption(data, 'scene', ['0', '1'] as const, '0') === '1' ? 1 : 0, layer: inside ? Math.round(readNumber(data, 'layer', 20, { min: 0, max: LAYERS - 1 })) : 0 }
  }
  return {
    at, verb: Number(readPattern(data, 'v', /^[0-4]$/, '0')),
    layer: at === 'stack' ? Math.round(readNumber(data, 'n', 0, { min: 0, max: LAYERS })) : 0,
    long: at === 'far' ? readNumber(data, 'len', SHORTEST, { min: SHORTEST, max: LONGEST }) : SHORTEST,
    picked: at === 'pick' && readOption(data, 'got', ['0', '1'] as const, '0') === '1',
  }
}

export interface Told {
  lang: Lang
  verb: number
  /** The words of the sentence, the shared one last. */
  words: readonly string[]
  /** Official number of the shared word. */
  own: number
  reading: Reading
  /** What each unit of the sentence gets of the last word's attention, in the trained reader. */
  gaze: readonly number[]
  floors: readonly Floor[]
  next: { id: number; text: string }
}
const kept = new Map<string, Told>()
/** The sentence as it goes down through the layers. */
export function told(lang: Lang, verb: number): Told {
  const key = lang + verb, old = kept.get(key)
  if (old) return old
  const now = view(lang, { verb, gone: [], tail: [] }), { id } = now.next[0]
  const fresh: Told = { lang, verb, words: now.units.map(u => u.text.trim()), own: now.units.at(-1)!.ids[0], reading: now, gaze: now.gaze, floors: descend(now.state, now.gaze), next: { id, text: textOf(lang, id).trim() } }
  kept.set(key, fresh)
  return fresh
}

export const newcomers = (a: readonly Floor[], b: readonly Floor[]) => b.reduce((n, floor, i) => n + floor.experts.filter(id => !a[i].experts.includes(id)).length, 0)
export const verbs = (lang: Lang) => page[lang].verbs.map(v => v.trim())
