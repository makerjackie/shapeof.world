import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import type { Candidate, Lang, Stage } from './contract'
import { byteSpan, examples } from './evidence'
import { vocabulary } from './mini'
import { networkOps, type NetworkOp } from './mini/network-types'
import { locateOutline, orderFor } from './signal/order'
import { DRAFT, isBlock, stations } from './pathway'

export const WORLD = 'deepseek-v41-flash'
export const MAX_POSITION = 1_048_575
export const ANCHOR = 42
// The site wire format allows 64 characters in a single value, one digit per choice.
export const MAX_TAIL = 64
export const stops = ['tokens', 'context', 'crop', 'merge', 'machine', 'board', 'ced', 'sparse', 'moe', 'engram', 'flow', 'neurons', 'sample', 'again'] as const
export type Stop = typeof stops[number]
export type Chapter = 'read' | 'look' | 'store' | 'route' | 'write'
export const chapters: Record<Stop, Chapter> = {
  tokens: 'read', context: 'read', crop: 'look', merge: 'look', ced: 'store',
  machine: 'store', board: 'store', sparse: 'store', moe: 'route', engram: 'route', flow: 'route', neurons: 'route',
  sample: 'write', again: 'write',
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
  depth: 0 | 1 | 2 | 3 | 4 // architecture, overview, one layer, head, signal path
  tour: 0 | 1 | 2 | 3 // one layer, full, fast, or a guided selection of live operations
  signal: number // index into this layer’s own operation order
  branchRank: number // 0..5 routed, 6 shared in the narrow 40-layer experiment
  against: number // -2 intact, -1 other sentence, 0..39 layer receiving an intervention
  dropRank: number // captured before recomputing all downstream layers
  margin: boolean // decompose a change in the logit gap at the readout
  outputRow: number // original order 0..5, -1 selects the highest unedited logit
  unit: number // -1 means the current backbone layer, otherwise an auxiliary module
  part: number // zero-based station within the opened module
  point: number // selected operation in the miniature overview
  op: NetworkOp
  node: number
  edge: number
  channel: number
  tiny: number // mini expert ID, distinct from the 384-way example
  keyRow: number
  globalKey: boolean
  ablate: number // -2 off, -1 whole branch, 0..11 one post-SiLU channel
  gain: number // temporary multiplier for one fitted edge in the head microscope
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
  depth:0, tour:0, signal:0, margin:false, branchRank:0, against:-2, dropRank:0, outputRow:-1,
  layer: 20, unit: -1, part: 0, point: 0, op: 'head', node: -1, edge: -1, channel: 0, tiny: -1,
  keyRow: -1, globalKey: false, ablate:-2, gain: 1, bias: 1, expert: -1, temp: 1, seed: 19, manual: false, choice: -1, tail: [], focus: false,
}

export function stageOf(s: Setup): Stage {
  if (s.at === 'crop' || s.at === 'merge') return 'vision'
  if (s.at === 'again') return s.shown ? 'tokens' : 'sample'
  return s.at
}

export function enter(s: Setup, at: Stop): Setup {
  const exploring = at === 'machine' || at === 'board' || at === 'flow' || at === 'neurons'
  const next:Setup = { ...s, at, shown: false, focus: false, pick: exploring ? s.pick : -1, future: false, gain: 1, ablate:-2,
    depth:0, tour:0, signal:0, margin:false, against:-2, branchRank:0, dropRank:0,outputRow:-1 }
  if (exploring && s.at !== 'machine' && s.at !== 'board' && s.at !== 'flow' && s.at !== 'neurons') {
    next.unit = -1
    next.part = 0
  }
  if (at === 'neurons') {
    next.node = next.edge = next.tiny = next.keyRow = -1
    next.globalKey = false
    next.op = 'head'
  }
  if (at === 'crop' || at === 'merge') {
    if (!s.image) return { ...next, image: true, choice: -1, manual:false, tail: [], split: 0 }
  }
  if (at === 'engram') next.layer = 1
  if (at === 'ced' && s.at !== 'ced') next.layer = 20
  if (at === 'sparse' && s.at !== 'sparse' && s.layer < 2) next.layer = 20
  if (at === 'context' || at === 'tokens') {
    next.tail = []
    next.choice = -1
    next.manual = false
    if (at === 'tokens') next.cut = 0
  }
  return next
}

/** Edits always invalidate the continuation, independently of the KV implementation. */
export function edit(s: Setup, change: Partial<Setup>): Setup {
  return { ...s, cut: change.scene == null ? s.cut : 0, pick: -1, choice: -1,
    ablate:-2, gain:1, node:-1, edge:-1, tiny:-1, keyRow:-1, manual: false,
    margin:false,against:s.depth && s.against===-1?-1:-2,branchRank:0,dropRank:0,outputRow:-1, split: 0, tail: [], patch: -1, marker: 1, ...change }
}

export function feedback(s: Setup, candidate: Candidate): Setup {
  return { ...s, at: 'again', ablate:-2, gain:1, shown: true, focus: true, pick: -1,
    choice: -1, manual: false, tail: [...s.tail, candidate.id].slice(-MAX_TAIL), split: 0, future: false }
}

export function demonstrate(s: Setup, candidate: Candidate): Setup {
  const done = { ...s, shown: true }
  switch (s.at) {
    case 'tokens': return { ...done, pick: -1, focus: true }
    case 'context': return edit(done, { scene: s.scene ? 0 : 1, focus: true })
    case 'crop': return edit(done, { image: true, crop: s.crop > 70 ? 58 : 100 })
    case 'merge': return { ...done, image: true, focus: true }
    case 'machine': return s.depth ? {...done,depth:s.depth===1 ? 2 : 3} : { ...done, unit:-1, layer:s.layer === 14 && s.unit === -1 ? 20 : 14, part:0 }
    case 'board': return { ...done, part:s.unit === -1 ? (s.part===7 ? 1 : 7) : 1 }
    case 'flow': return { ...done, point: s.point === 6 ? 11 : 6 }
    case 'neurons': return s.ablate!==-2 ? {...done,ablate:-2,gain:1}
      : s.op === 'head' ? { ...done, gain:s.gain === 0 ? 1 : 0 }
      : { ...done, op:'head', node:-1, edge:-1, gain:1 }
    case 'ced': return { ...done, long: true, split: 4095, layer: 20 }
    case 'sparse': return { ...done, layer: s.layer === 24 ? 25 : 24, focus: true }
    case 'moe': return { ...done, bias: s.bias ? 0 : 1, expert: -1, focus: true }
    case 'engram': return edit(done, { scene: s.scene ? 0 : 1, focus: true })
    case 'sample': return { ...done, choice: candidate.id, manual: s.manual && candidate.id===s.choice, focus: true }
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
export { pct } from './percent'
export const visible = (s: string) => s.replace(/^ /, '▁')

/** Share only public sample indices and bounded numbers. No file, pixel, crop or prediction from a private picture. */
export function publish(s: Setup, lang: Lang, local: boolean): ShareState {
  const data: ShareState = { at: s.at }
  const safe = local ? { ...s, patch: -1, crop: 100, choice: -1, tail: [], split: 0, pick:-1, marker:1,
    shown: chapters[s.at] === 'write' ? false : s.shown, expert: -1 } : s
  for (const k of ['shown', 'scene', 'cut', 'pick', 'future', 'image', 'crop', 'patch', 'marker', 'cached', 'long', 'split', 'cursor', 'layer', 'bias', 'expert', 'temp', 'seed', 'focus'] as const) {
    if (safe[k] !== initial[k]) data[k] = safe[k]
  }
  if (s.at === 'machine' || s.at === 'board' || s.at === 'flow' || s.at === 'neurons') {
    // Keep the site's 24-key limit even after a long continuation. No image-derived
    // coordinate, key selection or what-if coefficient is written for a private input.
    if (s.unit !== -1 || s.part !== 0) data.u = s.unit + '.' + s.part
    if (s.at==='machine' && s.depth) {
      data.depth=s.depth
      delete data.u
      if(!local){
        const detail=[s.branchRank,s.against,s.dropRank,s.outputRow,s.channel].join('.')
        if(detail!=='0.-2.0.-1.0')data.d=detail
        if(s.against>=0 && s.ablate>=0)data.ab=s.ablate
        if(s.depth===3 && s.tour===3)data.guided=true
        if(s.depth===3 && s.margin && s.against!==-2)data.gap=true
        if(s.depth===4)data.z=[s.signal,s.node,s.edge,s.keyRow].join('.')+(s.tour?'.'+s.tour:'')
      }
    }
    if (s.at === 'flow' && !local && s.point) data.f = s.point
    if (s.at === 'neurons') {
      data.op = s.op
      if (!local) {
        if(s.ablate!==-2 && ['expert','mix','head'].includes(s.op)) data.ab=s.ablate
        const cursor = [s.node, s.edge, s.channel, s.tiny, s.keyRow, Number(s.globalKey), Math.round(s.gain*100)]
        if (cursor.join('.') !== '-1.-1.0.-1.-1.0.100') data.n = cursor.join('.')
      }
    }
    // These selections are local to other experiments, with no bearing on the open calculation.
    for (const k of ['cursor','bias','expert','cached','long','split','marker','patch','future']) delete data[k]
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
  const choice = code && (chapters[at] === 'write' || at === 'flow' || at === 'neurons') ? vocab[Number(code)].id : -1
  const shown = readBoolean(params, 'shown', false) && (at !== 'sample' || choice >= 0) && (at !== 'again' || !!tail.length)
  const inside = at === 'machine' || at === 'board' || at === 'flow' || at === 'neurons'
  const [u, part] = (inside ? readPattern(params, 'u', /^-?\d{1,2}\.\d$/, '-1.0') : '-1.0').split('.').map(Number)
  const op = at === 'neurons' ? readOption(params, 'op', networkOps, 'head') : 'head'
  const cursor = (at === 'neurons' ? readPattern(params, 'n', /^(-?\d{1,5}\.){6}\d{1,3}$/, '') : '').split('.').map(Number)
  const depth = at==='machine' ? int('depth',0,0,4) as Setup['depth'] : 0
  const layer = at==='engram' ? Number(readOption(params,'layer',['1','14'],'1')) : int('layer',20,0,39)
  const [position,pin,wire,bank,speed] = (depth===4?readPattern(params,'z',/^\d{1,2}(\.-?\d{1,4}){3}(\.[123])?$/,'0.-1.-1.-1'):'0.-1.-1.-1')
    .split('.').map(Number)
  const signal = depth===4 ? Math.min(position,orderFor(layer).length-1) : 0
  const [node,edge,channel,tiny,keyRow,globalKey,gain]=cursor.length===7?cursor:[pin,wire,0,-1,bank,-1,100]
  const [branchRank,against,dropRank,outputRow,coordinate] =
    (depth ? readPattern(params,'d',/^[0-6]\.(-[12]|[0-9]|[1-3][0-9])\.[0-6]\.(-1|[0-5])\.([0-9]|1[01])$/,'0.-2.0.-1.0'):'0.-2.0.-1.0')
      .split('.').map(Number)
  const unit = !depth && u>=0 && u<=DRAFT && !isBlock(u) ? u : -1
  const ablate = depth && against>=0?Number(readPattern(params,'ab',/^(?:[0-9]|1[01])$/,'-2')) : (tiny>=0 && tiny<=8 && ['expert','mix','head'].includes(op))
    ? Number(readPattern(params,'ab',/^(?:-1|[0-9]|1[01])$/,'-2')) : -2
  const validHead = (node===-1 || (node>=0 && node<=12) || (node>=1000 && node<=1005)) &&
    edge>=-1 && edge<78 && gain>=0 && gain<=200
  return {
    margin:depth===3 && against!==-2 && readBoolean(params,'gap',false),
    depth,tour:speed===1||speed===2?speed:(speed===3&&locateOutline(layer,signal)>=0)||(depth===3&&readBoolean(params,'guided',false))?3:0,signal,branchRank,against,dropRank,outputRow,
    point: at === 'flow' ? int('f',0,0,12) : 0,
    unit, part: Math.min(unit===-1?8:stations(unit).length-1,part), op,
    node: node>=0 && node<6000 && node%1000<13 ? node : -1, edge: edge>=0 && edge<512 ? edge : -1,
    channel: depth?coordinate:Math.max(0,Math.min(11,channel)), tiny: tiny>=0 && tiny<=8 ? tiny : -1,
    keyRow:keyRow>=0 && keyRow<=1200 ? keyRow : -1, globalKey:globalKey===1,
    ablate, gain:op==='head' && validHead && ablate===-2 ? gain/100 : 1,
    at, shown, scene, pick: int('pick', -1, -1, maxCut + tail.length),
    cut: at === 'tokens' ? 0 : int('cut', 0, 0, maxCut),
    future: at === 'context' && readBoolean(params, 'future', false),
    image: chapters[at] === 'look' || readBoolean(params, 'image', false),
    crop: int('crop', 100, 20, 100), patch: int('patch', -1, -1, 1023),
    marker: int('marker', 1, 0, 3) as Setup['marker'], cached: readBoolean(params, 'cached', false),
    long: readBoolean(params, 'long', false), split: int('split', 0, 0, 4096),
    cursor: int('cursor', initial.cursor, 0, MAX_POSITION),
    layer,
    bias: readNumber(params, 'bias', 1, { min: -2, max: 2 }), expert: int('expert', -1, -1, 383),
    temp: readNumber(params, 'temp', 1, { min: 0, max: 2 }), seed: int('seed', initial.seed, 0, 4294967295),
    choice, tail, manual: choice >= 0 && readBoolean(params, 'm', false), focus: readBoolean(params, 'focus', false),
  }
}
