import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import type { Candidate, Lang, Stage } from './contract'
import { byteSpan, examples } from './evidence'
import { vocabulary } from './mini'

export const WORLD = 'deepseek-v41-flash'
export const MAX_POSITION = 1_048_575
export const ANCHOR = 42
// The site wire format allows 64 characters in a single value, one digit per choice.
export const MAX_TAIL = 64
export const stops = ['tokens', 'context', 'crop', 'merge', 'ced', 'sparse', 'moe', 'engram', 'sample', 'again'] as const
export type Stop = typeof stops[number]
export type Chapter = 'read' | 'look' | 'store' | 'route' | 'write'
export const chapters: Record<Stop, Chapter> = {
  tokens: 'read', context: 'read', crop: 'look', merge: 'look', ced: 'store',
  sparse: 'store', moe: 'route', engram: 'route', sample: 'write', again: 'write',
}
export type Setup = {
  at: Stop
  shown: boolean
  scene: 0 | 1
  cut: number // ignored leading text IDs, no fabricated tokenization
  pick: number // -1 tracks the final token
  future: boolean
  image: boolean
  crop: number
  marker: 0 | 1 | 2 | 3
  patch: number
  cached: boolean
  long: boolean
  split: number // count of prompt tokens, 0 = keep one position for decoding
  cursor: number
  layer: number
  bias: number
  expert: number
  temp: number
  seed: number
  manual: boolean
  choice: number // candidate ID, -1 when not selected
  tail: readonly number[] // previously appended miniature-vocabulary IDs
  focus: boolean
}

export const initial: Setup = {
  at: 'tokens', shown: false, scene: 0, cut: 0, pick: -1, future: false,
  image: false, crop: 100, marker: 1, patch: -1, cached: false, long: false, split: 0, cursor: 65_535,
  layer: 20, bias: 1, expert: -1, temp: 1, seed: 19, manual: false, choice: -1, tail: [], focus: false,
}

export function stageOf(s: Setup): Stage {
  if (s.at === 'crop' || s.at === 'merge') return 'vision'
  if (s.at === 'again') return s.shown ? 'tokens' : 'sample'
  return s.at
}

export function enter(s: Setup, at: Stop): Setup {
  const next = { ...s, at, shown: false, focus: false, pick: -1, future: false }
  if (at === 'crop' || at === 'merge') {
    if (!s.image) return { ...next, image: true, choice: -1, tail: [], split: 0 }
  }
  if (at === 'engram') next.layer = 1
  if (at === 'ced' && s.at !== 'ced') next.layer = 20
  if (at === 'sparse' && s.at !== 'sparse' && s.layer < 2) next.layer = 20
  if (at === 'context' || at === 'tokens') {
    next.tail = []
    next.choice = -1
    if (at === 'tokens') next.cut = 0
  }
  return next
}

/** Edits always invalidate the continuation, independently of the KV implementation. */
export function edit(s: Setup, change: Partial<Setup>): Setup {
  return { ...s, cut: change.scene == null ? s.cut : 0, pick: -1, choice: -1, manual: false, split: 0, tail: [], patch: -1, marker: 1, ...change }
}

export function feedback(s: Setup, candidate: Candidate): Setup {
  return { ...s, at: 'again', shown: true, focus: true, pick: -1,
    choice: -1, manual: false, tail: [...s.tail, candidate.id].slice(-MAX_TAIL), split: 0, future: false }
}

export function demonstrate(s: Setup, candidate: Candidate): Setup {
  const done = { ...s, shown: true }
  switch (s.at) {
    case 'tokens': return { ...done, pick: -1, focus: true }
    case 'context': return edit(done, { scene: s.scene ? 0 : 1, focus: true })
    case 'crop': return edit(done, { image: true, crop: s.crop > 70 ? 58 : 100 })
    case 'merge': return { ...done, image: true, focus: true }
    case 'ced': return { ...done, long: true, split: 4095, layer: 20 }
    case 'sparse': return { ...done, layer: s.layer === 24 ? 25 : 24, focus: true }
    case 'moe': return { ...done, bias: s.bias ? 0 : 1, expert: -1, focus: true }
    case 'engram': return edit(done, { scene: s.scene ? 0 : 1, focus: true })
    case 'sample': return { ...done, choice: candidate.id, manual: false, focus: true }
    case 'again': return feedback(s, candidate)
  }
}

/** Keep a shortened prefix at the same length across the two examples when possible. */
export function prefixFor(s: Setup, lang: Lang, next: 0 | 1) {
  if (s.at !== 'context' || !s.cut) return 0
  const kept = Math.max(1, examples[lang][s.scene].ids.length - s.cut)
  return Math.max(0, examples[lang][next].ids.length - kept)
}

export function textInput(s: Setup, lang: Lang) {
  const raw = examples[lang][s.scene]
  const cut = Math.min(raw.ids.length - 1, s.cut)
  const tokens = raw.ids.map((id, index) => ({ id, text: raw.pieces[index] })).slice(cut)
  const end = tokens.length - 1
  const lexicon = vocabulary[lang]
  for (const id of s.tail) {
    const word = lexicon.find(row => row.id === id)
    if (word) tokens.push(word)
  }
  if (s.future && s.at === 'context') tokens.push(lexicon[lexicon.length - 1])
  const current = s.at === 'context' ? end : tokens.length - 1
  const selected = s.pick < 0 ? current : Math.min(current, s.pick)
  return { raw, tokens, selected, end, cut, ids: tokens.map(t => t.id) }
}

export function pieceInfo(lang: Lang, scene: 0 | 1, index: number) {
  const sample = examples[lang][scene]
  const [lo, hi] = sample.offsets[index]
  const { start, bytes } = byteSpan(sample, index)
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
  return { lo, hi, start, end: start + bytes.length, hex }
}

export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
export const difference = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((n, i) => n - b[i]))
export const pretty = (n: number) => n.toLocaleString('en-US')
export const pct = (n: number) => (100 * n).toFixed(1) + '%'
export const visible = (s: string) => s.replace(/^ /, '▁')

/** Share only public sample indices and bounded numbers. No file, pixel, crop or prediction from a private picture. */
export function publish(s: Setup, lang: Lang, local: boolean): ShareState {
  const data: ShareState = { at: s.at }
  const safe = local ? { ...s, patch: -1, crop: 100, choice: -1, tail: [], split: 0, pick:-1, marker:1,
    shown: chapters[s.at] === 'write' ? false : s.shown, expert: -1 } : s
  for (const k of ['shown', 'scene', 'cut', 'pick', 'future', 'image', 'crop', 'patch', 'marker', 'cached', 'long', 'split', 'cursor', 'layer', 'bias', 'expert', 'temp', 'seed', 'focus'] as const) {
    if (safe[k] !== initial[k]) data[k] = safe[k]
  }
  const index = (id: number) => vocabulary[lang].findIndex(t => t.id === id)
  if (safe.choice >= 0 && index(safe.choice) >= 0) data.c = index(safe.choice)
  if (safe.manual && safe.choice >= 0) data.m = true
  if (safe.tail.length) data.t = safe.tail.map(index).join('')
  return data
}

export function restore(params: Record<string, string>, lang: Lang): Setup {
  const at = readOption(params, 'at', stops, 'tokens')
  const int = (key: string, fallback: number, min: number, max: number) => Math.round(readNumber(params, key, fallback, { min, max }))
  const scene = int('scene', 0, 0, 1) as 0 | 1
  const maxCut = examples[lang][scene].ids.length - 1
  const vocab = vocabulary[lang]
  const tail = chapters[at] === 'read' ? [] : [...readPattern(params, 't', /^[0-5]{1,64}$/, '')].map(d => vocab[Number(d)].id)
  const code = readPattern(params, 'c', /^[0-5]$/, '')
  const choice = code && chapters[at] === 'write' ? vocab[Number(code)].id : -1
  const shown = readBoolean(params, 'shown', false) && (at !== 'sample' || choice >= 0) && (at !== 'again' || !!tail.length)
  return {
    at, shown, scene, pick: int('pick', -1, -1, maxCut + tail.length),
    cut: at === 'tokens' ? 0 : int('cut', 0, 0, maxCut),
    future: at === 'context' && readBoolean(params, 'future', false),
    image: chapters[at] === 'look' || readBoolean(params, 'image', false),
    crop: int('crop', 100, 20, 100), patch: int('patch', -1, -1, 1023),
    marker: int('marker', 1, 0, 3) as Setup['marker'], cached: readBoolean(params, 'cached', false),
    long: readBoolean(params, 'long', false), split: int('split', 0, 0, 4096),
    cursor: int('cursor', initial.cursor, 0, MAX_POSITION),
    layer: at === 'engram' ? Number(readOption(params, 'layer', ['1', '14'], '1')) : int('layer', 20, 0, 39),
    bias: readNumber(params, 'bias', 1, { min: -2, max: 2 }), expert: int('expert', -1, -1, 383),
    temp: readNumber(params, 'temp', 1, { min: 0, max: 2 }), seed: int('seed', initial.seed, 0, 4294967295),
    choice, tail, manual: choice >= 0 && readBoolean(params, 'm', false), focus: readBoolean(params, 'focus', false),
  }
}
