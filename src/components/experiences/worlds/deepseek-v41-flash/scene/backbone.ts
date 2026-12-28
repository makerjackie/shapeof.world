import type { SceneProps } from '../contract'
import { chip, cyan, dim, gold, light, mint, navy, newModel, path, periwinkle, plate, solid } from './parts'
import { add, clamp, curve, tint, type Assembly, type V } from './space'

interface Rack {
  right: V[]
  left: V[]
  front: V[]
}

/** Physical spacing is deliberately exaggerated. The source of every connection is Layer. */
export const openWidth = (aspect: number) => clamp(3.49 + (aspect - 2.22) * 1.22,3.49,5.1)

function backbone(m: Assembly, p: SceneProps, opening: boolean, wide: boolean, across = 0): Rack {
  const r: Rack = { right: [], left: [], front: [] }
  const { layers, layer } = p
  const selected = layers[layer]
  const n = layers.length, half = n / 2
  const w = across || (opening ? (wide ? 5.3 : 4.3) : 2.08)
  const d = across ? 3.05 : opening ? 3.85 : 1.7
  const pitch = across ? .183 : opening ? (wide ? .132 : .158) : .129
  const split = opening ? 1.05 : .44
  const stride = opening ? (wide ? 1.06 : .42) : 0
  const x = opening ? 0 : -2.75
  for (const item of layers) {
    const { id, kind, engram } = item
    const side = id < half ? -1 : 1
    const y = across
      ? (id % half + .5 - half / 2) * pitch + .21 * side
      : side * split + (id - (side === 1 ? half : half - 1)) * pitch
    const isActive = !opening && layer === id
    const shared = !opening && (selected?.kv === id || selected?.index === id)
    const rest = opening ? 0 : isActive ? .38 : shared ? .21 : 0
    const off = across ? side * (across / 2 + 1.78) : opening ? stride * side + .12 * (id - half) / half : x
    const paint = side < 0 ? 0x28bba9 : 0x737eda
    const keyed = kind === 'Full' || kind === 'Reindex'
    const color = isActive ? gold : shared ? mint : tint(paint, keyed ? 1.33 : opening ? .97 : .65)
    const pos: V = [off, y, rest]
    const height = pitch * (keyed ? .73 : .55)
    solid(m, pos, [w, height, d], color, {
      surface: 'board', pick: ['layer', id], hot: isActive || shared,
      phase: opening ? id / n : undefined,
    })
    const left = add(pos, [-w / 2, 0, d * .22]), right = add(pos, [w / 2, 0, d * .22])
    const front = add(pos, [w * .23, 0, d / 2])
    r.left.push(left)
    r.right.push(right)
    r.front.push(front)
    // Each slab has a private local window. Orange tabs are the two conditional memory sites.
    solid(m, add(front, [0, 0, .042]), [w * .15, height, .106], side < 0 ? mint : periwinkle,
      { pick: ['layer', id], phase: opening ? id / n : undefined })
    if (engram) solid(m, add(pos, [-.27 * w, 0, .5 * d]), [.17 * w, height * 1.11, .23], gold, { pick: ['layer', id] })
    if (keyed) {
      const port = kind === 'Full' ? cyan : periwinkle
      solid(m, add(right, [.04, 0, 0]), [.21, height * 1.22, .42], port, { pick: ['layer', id] })
      light(m, add(right, [.11, .02, .17]), .68, port, .39)
    }
  }
  return r
}

export function opening(p: SceneProps, aspect: number): Assembly {
  const wide = aspect > 1.08
  // A low pane has enough space for two full banks side by side.
  const across = aspect >= 2.18 ? openWidth(aspect) : 0
  const m = across ? newModel(.249,.312,-.021) : newModel(wide ? .55 : .43, .365, wide ? -.165 : -.045)
  const rack = backbone(m, p, true, wide, across)
  const last = rack.right.length - 1
  if (last < 1) return m
  const split = Math.floor((last + 1) / 2)
  // A single moving pulse successively visits the 40 layers in order.
  const lower = rack.front[split - 1], upper = rack.front[split]
  const entry: V = across ? [.75,.84,3.12] : [-.09, .88, 3.12]
  const chipSize = p.focus ? 3.15 : across ? 3 : 2.79
  const start = add(entry, [0, -.30 * chipSize, -.25])
  const first = rack.front[0]
  const chain = [
    ...curve(start, add(start, [-2.14, -.65, 1.11]), add(first, [-1.65, -.35, .53]), add(first, [.11, 0, .16])),
    ...rack.front.slice(1, split).map(v => add(v, [.11, 0, .16])),
    ...curve(add(lower, [.11, 0, .16]), add(lower, [.06, .82, .28]), add(upper, [.11, -.68, .16]), add(upper, [.11, 0, .16])),
    ...rack.front.slice(split + 1).map(v => add(v, [.11, 0, .16])),
  ]
  path(m, chain, gold, 2, true)
  // Shared global KV branches: one sender with a common trunk to its readers.
  for (const sender of p.layers.filter(l => l.id === l.kv)) {
    const source = rack.right[sender.id]
    const readers = p.layers.filter(l => l.kv === sender.id && l.id !== sender.id)
    if (!readers.length) continue
    const span = readers.at(-1)!.id - sender.id
    const rail = add(source, [.48 + span * .017, 0, .10])
    const end = add(rail, [0, rack.right[sender.id + span][1] - source[1], 0])
    const hue = sender.id < split ? mint : periwinkle
    path(m, curve(source, add(source, [.45, 0, 0]), rail, add(rail, [0, .13, 0]), 8), hue, 1.6)
    path(m, [add(rail, [0, .13, 0]), end], hue, 1.45, true)
    for (const reader of readers) {
      const outlet = rack.right[reader.id]
      path(m, [[end[0], outlet[1], end[2]], outlet], tint(hue, .72), .82)
    }
  }
  // A view into the seam, with the small token projected forward in front of the rack.
  const cork = p.layers.find(l => l.id === split)
  const seam: V = [0, .04, -.31]
  if (cork) {
    const a = rack.right[split - 1], b = across ? rack.left[split] : rack.right[split]
    const trunk = across
      ? curve(a,add(a,[2.53,.82,.41]),add(b,[-1.16,-.64,.39]),b)
      : curve(a, add(a, [.31, 1.65, .7]), add(b, [1.09, -1.12, .63]), b)
    path(m, trunk, cyan, 2.62, true, .2)
    light(m, b, 2.2, mint, .5)
    light(m, a, 2.4, cyan, .4)
  }
  light(m, seam, 7.5, mint, .38)
  light(m, rack.front[last], 4.6, periwinkle, .25)
  light(m, rack.front[0], 4.5, mint, .25)
  chip(m, p, entry, chipSize)
  m.lookAt = entry
  m.magnify = p.focus ? 1.13 : 1
  return m
}

export interface Span {
  first: number
  end: number
  count: number
}

/** Fold contiguous positions without ever constructing an array the length of the article. */
export function fold(length: number, hits: readonly number[], maximum = 96): Span[] {
  const n = Math.min(length, maximum)
  const spans = Array.from({ length: n }, (_, i) => ({
    first: Math.floor(i * length / n), end: Math.floor((i + 1) * length / n), count: 0,
  }))
  for (const h of hits) {
    if (h >= 0 && h < length) spans[Math.ceil((h + 1) * n / length) - 1].count++
  }
  return spans
}

function sources(m: Assembly, p: SceneProps, rack: Rack) {
  const layer = p.layers[p.layer]
  if (!layer) return
  const current = rack.right[layer.id]
  for (const [index, sender, color] of [[false, layer.kv, cyan], [true, layer.index, periwinkle]] as const) {
    if (sender === null) continue
    const at = rack.right[sender]
    const slot = index ? 1.34 : .67
    const connect = add(at, [slot, 0, .1])
    const tag: V = [-.46, index ? 2.55 : 1.56, .85]
    const name = index ? 'IDX' : 'KV'
    path(m, [at, connect, tag], color, 1.8, true, index ? .3 : 0)
    if (sender !== layer.id) {
      path(m, [connect, [connect[0], current[1], connect[2]], current], color, 1.9, true, index ? .55 : .18)
    }
    plate(m, tag, [1.56, .76, .16], { title: name, detail: 'L' + sender, mono: true }, tint(color, .42), ['layer', sender])
  }
  const label = add(rack.left[layer.id], [-.72, 0, .56])
  plate(m, label, [1.36, .73, .14], { title: layer.kind, detail: 'L' + layer.id }, gold, ['layer', layer.id], true)
  path(m, [label, rack.left[layer.id]], gold, 1.55)
  light(m, current, .85, gold, .56)
}

/** Separate the current local window from selected global positions, even where they overlap. */
export function memory(p: SceneProps, sparse: boolean): Assembly {
  const m = newModel(.21, .19, -.025)
  const rack = backbone(m, p, false, false)
  if (!rack.right.length) return m
  const where = clamp(p.position, 0, Math.max(0, p.length - 1))
  const windowSize = sparse ? Math.min(where + 1, 128) : p.replay ?? Math.min(where + 1, 128)
  const cursor = sparse ? rack.right[p.layer] : rack.right[Math.floor(rack.right.length / 2) - 1]
  m.lookAt = rack.right[p.layer] ?? cursor
  const spanPoints: V[] = []
  if (sparse) {
    sources(m, p, rack)
    // Preserve the whole ruler while expanding its read prefix onto a second track.
    // A bin reports the number of selected compressed-group *starts* in that span.
    const spans = fold(p.length, [], 48)
    const fullStep = 4.68 / Math.max(1, spans.length)
    spans.forEach((s, i) => {
      const focus = s.first <= where && s.end > where
      const x = .83 + (i + .5) * fullStep
      solid(m, [x, 3.39, -.33], [fullStep * .83, focus ? .39 : .17, .18],
        focus ? gold : s.first > where ? 0x2b4666 : 0x3594b2,
        { pick: ['position', s.first], hot: focus })
      if (focus) {
        path(m, [[x, 3.22, -.34], [.83, 2.81, -.34]], 0x4e7c98, .97)
        path(m, [[x, 3.22, -.34], [5.5, 2.81, -.34]], 0x4e7c98, .97)
      }
    })
    const bins = fold(where + 1, p.hits, 31)
    const stride = 4.68 / Math.max(bins.length, 1)
    const max = Math.max(1, ...bins.map(s => s.count))
    const target = p.target ?? 42
    const kv = p.layers[p.layer].kv
    const ratio = kv != null && kv < rack.right.length / 2 ? 2 : 1
    const globalHit = p.hits.includes(Math.floor(target / ratio) * ratio)
    const localHit = target >= where + 1 - windowSize && target <= where
    const cue = globalHit ? mint : localHit ? gold : 0x39526e
    bins.forEach((s, i) => {
      const h = .13 + (s.count / max) * .38
      const at: V = [.83 + (i + .5) * stride, 2.21 + h / 2, -.32]
      solid(m, at, [stride * .8, h, .21], s.count ? 0x25b899 : navy, {
        pick: ['position', s.first],
      })
      if (s.count) spanPoints.push(at)
    })
    // Resolve a small neighbourhood of the requested position at group precision.
    // Non-neighbours in the same folded bin do not imply a hit on the target itself.
    const tag: V = [1.53, 1.56, .46]
    plate(m, tag, [1.51, .54, .17], { title: 'T ' + target, mono: true, ink: localHit || globalHit ? 0x11273a : 0xd2e4ef },
      cue, ['position', target])
    const group = Math.floor(target / ratio)
    const neighborhood = new Set(p.hits)
    const first = Math.max(0, group - 7)
    for (let i = 0; i < 15; i++) {
      const start = (first + i) * ratio
      const on = neighborhood.has(start)
      const focus = first + i === group
      const x = 2.54 + i * .202
      const pos: V = [x, 1.55, .49]
      solid(m, pos, [.17, focus ? .52 : .29, focus ? .28 : .16],
        focus ? cue : on ? mint : start > where ? 0x102438 : 0x275475,
        { pick: ['position', focus ? target : start], hot: focus && (globalHit || localHit) })
      if (focus) {
        const u = add(pos, [0, -.32, .18])
        path(m, [add(u, [-.15,-.1,0]),u,add(u,[.15,-.1,0])], gold, 1.43)
        if (globalHit || localHit) light(m, pos, .93, cue, .35)
      }
    }
  } else {
    const spans = fold(p.length, [])
    const stride = 4.68 / Math.max(spans.length, 1)
    const prompt = where + 1
    const cached = clamp(p.cached ?? 0, 0, prompt)
    const replay = clamp(p.encoderReplay ?? 0, 0, cached)
    spans.forEach((s, i) => {
      const focus = s.first <= where && s.end > where
      const h = .31 + (focus ? .32 : 0)
      const at: V = [.73 + (i + .5) * stride, 2.76 + h / 2, -.38]
      const ink = s.first > where ? periwinkle : s.first < cached ? 0x28727c : mint
      solid(m, at, [stride * .84, h, .25], focus ? gold : ink, {
        pick: ['position', s.first], hot: focus,
      })
    })
    // Two rulers normalized to the *prompt* only: dark spans bypass whole blocks;
    // amber is replay. The bright encoder span is the uncached suffix.
    const ruler = (y: number, from: number, to: number, color: number) => {
      if (from >= to) return
      const step = 2.93 / prompt
      solid(m, [2.42 + (from + to) * step * .5, y, .07], [(to - from) * step, .32, .18], color)
    }
    const note = (label: string, y: number, n: number, tone: number) =>
      plate(m, [1.5, y, .13], [1.64, .66, .18], { title: label + ' ' + n, mono: true }, tone)
    note('E', 2.02, prompt - cached + replay, 0x19655e)
    ruler(2.02, 0, cached - replay, dim)
    ruler(2.02, cached - replay, cached, gold)
    ruler(2.02, cached, prompt, mint)
    note('D', 1.18, windowSize, 0x4a4c99)
    ruler(1.18, 0, prompt - windowSize, dim)
    ruler(1.18, prompt - windowSize, prompt, gold)
  }
  chip(m, p, [-.4, -2.37, .67], 1.82, false)
  // Mask the folded prefix and the 128-slot ring independently.
  const start = where - windowSize + 1
  const pickPoint: V = [3.03, -.59, .07]
  const step = .26
  for (let i = 0; i < 128; i++) {
    const pos = start + i
    const live = i < windowSize
    const at = add(pickPoint, [((i % 16) - 7.5) * step, (3.5 - Math.floor(i / 16)) * step, 0])
    solid(m, at, [.221, .215, live ? .22 : .075], !live ? dim : pos === where ? gold : 0x3198a0, {
      pick: live ? ['position', pos] : undefined, hot: live && pos === where,
    })
  }
  plate(m, [3.03, -2.36, .19], [2.69, .66, .27],
    { title: String(windowSize) + ' / 128', mono: true }, navy)
  if (sparse) {
    // Carry up to four lit sections per strand so dense coverage stays legible.
    for (let i = 0; i < spanPoints.length; i += 4) {
      const bundle = spanPoints.slice(i, i + 4)
      const x = bundle.reduce((n,v) => n + v[0], 0) / bundle.length
      const inlet: V = [x, 2.26, -.13]
      const joint: V = [-.13, .57 + i * .007, .16]
      path(m, curve(inlet, add(inlet, [0, -1.74, -.17]), add(joint, [1.37, -.26, .03]), joint, 16),
        cyan, .74 + bundle.length * .18, true)
    }
    if (spanPoints.length) path(m, [[-.13, .66, .16], cursor], cyan, 1.65, true)
    path(m, curve(add(pickPoint, [-2, 0, 0]), [-.38, -.32, .7], add(cursor, [.77, .03, .73]), cursor), gold, 2, true)
  } else {
    const middle = Math.floor(rack.right.length / 2)
    const target = rack.right[middle], first = rack.right[0], last = rack.right[rack.right.length - 1]
    const kv: V = [-.48, 1.4, .8], replay: V = [-.36, -.99, 1.06]
    plate(m, kv, [1.26, .64, .19], { title: 'KV', detail: String(where + 1), mono: true }, 0x236e8f, ['layer', middle])
    plate(m, replay, [1.2, .7, .17], { title: 'SWA', mono: true }, gold, ['layer', middle], true)
    path(m, [first, cursor], mint, 2, true)
    path(m, [cursor, kv, target], cyan, 2.2, true)
    path(m, [target, last], periwinkle, 2, true)
    path(m, [add(pickPoint, [-2, -.27, 0]), replay, target], gold, 1.85, true)
    const input: V = [.73, 2.89, -.32]
    path(m, curve(input, [.93, -3.62, -.18], [.34, -4.14, 0], first), mint, 1.4, true)
    const tagA: V = [-4.39, -1.79, .62], tagB: V = [-4.39, 1.79, .62]
    plate(m, tagA, [1.45, .83, .23], { title: 'ENC', detail: '×' + middle, mono: true }, 0x1a776f, ['layer', 0])
    plate(m, tagB, [1.45, .83, .23], { title: 'DEC', detail: '×' + (rack.right.length - middle), mono: true }, 0x4a4c99, ['layer', middle])
  }
  light(m, [1.17, .36, 0], 7.6, cyan, .11)
  return m
}
