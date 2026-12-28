import type { Layer, SceneProps } from '../contract'
import { text, vision } from '../evidence/manifest'
import { chip, cyan, gold, light, mint, navy, newModel, path, periwinkle, plate, solid } from './parts'
import { add, clamp, curve, tint, type Assembly, type Pick, type V } from './space'

// The machine indexes are shared with pathway.ts. The inventory of decoder,
// vision and draft blocks comes from the pinned configuration.
const entry = 0, sight = 1, fork = 2, first = 3
const head = first + text.num_hidden_layers, next = head + 1, draft = next + 1
const branch = 0x6984ad
const contact = 0x78cdda
const enclosing = 0x102536
const modulePick = (id: number): Pick => ['module', id]
const layerPick = (id: number): Pick => ['layer', id]

type Tap = { left: V; front: V; right: V }

/** A non-moving shelf holds one router row per contact. Other matrices need
 * larger tiles. The numbers describe dimensions only, never checkpoint values. */
function detail(m: Assembly, p: SceneProps, current: number, source: V, x: number, span: number) {
  const layer = p.layers[current - first]
  const pick = layer ? layerPick(layer.id) : modulePick(current)
  const focus: V = [x, -.54, .28]
  const blue = layer && layer.id < p.layers.length / 2 ? mint : periwinkle
  const tray: V = [x, -.74, -.27]
  solid(m, tray, [span + .31, 4.3, .24], enclosing, { back: true, pick })
  const peg: V = add(tray, [-.5 * span - .15, .54, .37])
  if (layer) {
    if (span > 5 && layer.id < p.layers.length / 2) {
      path(m,[source,[source[0] + .32,source[1],1.44],[-1.84,-3.17,.78],[peg[0] - .42,-3.17,.76],peg],gold,2.02)
    } else path(m,curve(source,add(source,[.8,0,1.12]),add(peg,[-.81,.22,.45]),peg),gold,2.04)
  } else if (current === head || current === next) {
    const top = add(tray,[0,2.63,.2])
    path(m, [source,top], gold, 1.83)
  } else {
    const upper = current === draft
    const y = upper ? 3.78 : -4.09
    const port = add(source, [0, upper ? .39 : -.32, 0])
    const dest = add(tray,[-.4 * span, upper ? 2.16 : -2.06,.2])
    path(m, [port, [port[0], y, -.37], [dest[0],y,-.37], dest], gold, 1.58)
  }
  light(m, peg, .85, gold, .37)
  if (layer || current === draft) {
    const experts = layer ? text.n_routed_experts : text.dspark_n_routed_experts
    const name = layer ? 'L' + layer.id : 'DSpark'
    const row = [x, 1.84, .21] as V
    plate(m, add(row, [-span * .27, 0, 0]), [span * .52, .77, .15],
      { title: name, detail: layer ? layer.kind : '×' + text.num_nextn_predict_layers, large:true }, gold, pick, true)
    plate(m, add(row, [span * .29, 0, 0]), [span * .49, .77, .15],
      { title: 'Q ×' + text.num_attention_heads, mono: true, large:true }, navy, pick)
    const pitch = span / 16
    for (let i = 0; i < text.num_attention_heads; i++) {
      const d = Math.min(.172, pitch * .77)
      const at: V = [x + (i % 16 - 7.5) * pitch, 1 - Math.floor(i / 16) * .219, .07]
      solid(m, at, [d,d,d], blue, { surface:'orb', pick })
    }
    // All rows have exactly the same colour. The 384-way worked example
    // elsewhere is independent, and this is just a folded view of the matrix.
    const cols = layer ? 24 : 16
    const dx = span / cols, dy = 2.42 / Math.ceil(experts / cols)
    for (let i = 0; i < experts; i++) {
      const at: V = [x - span / 2 + (i % cols + .5) * dx, .03 - (Math.floor(i / cols) + .5) * dy, 0]
      solid(m, at, [dx * .84, dy * .84, .19], tint(blue, .64), { pick })
    }
    plate(m, [x, -3.13, .28], [span, .72, .19], {
      title: 'Gate ' + experts + '×' + text.hidden_size, mono: true,
    }, 0x194354, pick)
    m.lookAt = layer ? source : focus
    return
  }

  let tag = 'E', rows = text.vocab_size as number, columns = text.hidden_size as number
  let h = 16, w = 16
  switch (current) {
    case sight:
      tag = 'ViT · QKV'
      rows = 3 * vision.hidden_size
      columns = vision.hidden_size
      break
    case fork:
      tag = 'mHC'
      rows = h = text.hc_mult
      break
    case head:
      tag = 'LM Head'
      break
    case next:
      tag = 'P → ID'
      columns = 1
      break
  }
  const hue = current === sight ? cyan : current === fork ? mint : periwinkle
  plate(m, [x, 1.88, .24], [span * .77, .73, .18], { title:tag, mono:true }, gold, pick, true)
  const dx = span / w, dy = 3.72 / h
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      const y = 1.15 - (i + .5) * dy
      const offset = current === entry && p.tokens[p.selected]
        ? Math.floor(p.tokens[p.selected].id * h / rows) === i : false
      const at: V = [x - .5 * span + (j + .5) * dx, y, offset ? .29 : .02]
      const side = .77 * Math.min(dx,dy)
      solid(m, at, current === next ? [side,side,side] : [dx * .88, dy * .83, .18], offset ? gold : hue, {
        pick, surface:current === next ? 'orb' : 'metal',
      })
    }
  }
  const title = columns === 1 ? String(rows) : rows + ' × ' + columns
  plate(m, [x, -3.12, .26], [span, .76, .18], { title, mono: true, large:true }, navy, pick)
  m.lookAt = focus
}

function tower(m: Assembly, layers: readonly Layer[], selected: number, width: number, across = false) {
  const taps: Tap[] = []
  const half = layers.length / 2, pitch = across ? .224 : .14
  const chosen = layers[selected - first]
  const depth = 1.92
  const tracks: V[][] = Array.from({ length: text.hc_mult }, () => [])
  for (const item of layers) {
    const { id } = item
    const side = id < half ? -1 : 1
    const active = chosen?.id === id
    const related = chosen?.kv === id || chosen?.index === id
    const keyed = item.kind === 'Full' || item.kind === 'Reindex'
    // In a short pane place the banks side by side and open a gap only
    // within the selected bank. The two banks still form one causal chain.
    const open = chosen && (!across || (id < half) === (chosen.id < half)) ? Math.sign(id - chosen.id) * .39 : 0
    const y = (across ? (id % half + .5 - half / 2) * pitch : (id + .5 - half) * pitch + .29 * side) + open
    const x = across ? -1 + side * (width / 2 + 1.71) : -.45
    const center: V = [x + (active ? .45 : 0), y, active ? .76 : 0]
    const height = pitch * (active ? 1.03 : keyed ? .76 : .59)
    const base = side === -1 ? 0x25aa98 : 0x7480e4
    const color = active ? gold : related ? cyan : tint(base, keyed ? 1.31 : .93)
    const pick = layerPick(id)
    solid(m, center, [width,height,depth], color, { surface:'board', pick, hot:active || related })
    const left = add(center, [-.5 * width, 0, .34])
    const right = add(center, [.5 * width, 0, .34])
    const front = add(center, [width * (across ? -.31 * side : .2), 0, depth * .5 + .053])
    taps.push({ left, front, right })
    if (item.engram) solid(m, add(center, [-width * .27, 0, depth * .5]), [width * .22,height * 1.17,.21], gold, { pick })
    if (keyed) solid(m, add(right, [.05,0,0]), [.2,height * 1.22,.46], item.kind === 'Full' ? cyan : periwinkle, { pick })
    for (let line = 0; line < tracks.length; line++) {
      const pin = add(front, [(line - 1.5) * .103, 0, .01])
      solid(m, pin, [.075,height,.12], side === -1 ? mint : periwinkle, { pick })
      tracks[line].push(add(pin, [0,0,.069]))
    }
    if (active) {
      light(m, front, 2.18, gold, .44)
      light(m, right, 1.43, gold, .49)
    }
  }
  tracks.forEach((points,line) => {
    if (across) {
      const a = points[half - 1], b = points[half]
      const jog = (line - 1.5) * .111
      const bridge = curve(a,[-1 + jog,a[1] - .37,1.24],[-1 + jog,b[1] + .37,1.24],b,14)
      points.splice(half,0,...bridge.slice(1,-1))
    }
    m.paths.push({points, width:1.16, color:gold, moving:true, interval:[.16,.82]})
  })
  return taps
}

function imageBranch(m: Assembly, p: SceneProps, selected: number, x: number, merge: V) {
  const connected = !!p.grid
  const active = selected === sight
  const pick = modulePick(sight)
  const tone = connected ? 0x44bbd6 : 0x34445b
  for (let n = 0; n < vision.num_hidden_layers; n++) {
    const at: V = [x, -.58 + n * .054, -.06]
    solid(m, at, [1.91, .036, 1.16], tone, { surface:'board', pick, hot: connected && active })
  }
  const sign: V = [x, .96, .87]
  plate(m, sign, [2.08,.61,.14], {title:'ViT ×' + vision.num_hidden_layers, mono:true,large:true},
    active ? gold : connected ? 0x1b5966 : navy, pick, active)
  const d = vision.downsample_ratio
  const point: V = [x, -.98, .27]
  for (let i = 0; i < d; i++) {
    for (let j = 0; j < d; j++) {
      const cell = add(point, [(j - (d - 1) / 2) * .26, (1 - i) * .17, 0])
      solid(m, cell, [.224,.13,.133], tone, { pick })
    }
  }
  if (connected) {
    path(m, [add(point, [0,.27,0]), point, merge], cyan, 1.73, true)
    light(m, point, 1.51, cyan, .41)
  }
  return sign
}

function draftBranch(m: Assembly, taps: Tap[], selected: number, x: number) {
  const pick = modulePick(draft), active = selected === draft
  const sign: V = [x, 2, .67]
  for (let i = 0; i < text.num_nextn_predict_layers; i++) {
    const at: V = [x, 2.27 + .28 * i, -.07]
    solid(m, at, [1.84,.14,1.32], active ? gold : branch, {surface:'board',pick})
    // The three features are sampled at the *inputs* to L37, L38, L39.
    const tap = taps[text.dspark_target_layer_ids[i] - 1]?.left
    if (tap) path(m, [tap, add(at,[.91,0,.16])], active ? gold : branch, 1.42)
  }
  plate(m, sign, [2.06,.69,.17], { title:'DSpark', detail:'×' + text.num_nextn_predict_layers },
    active ? gold : navy, pick, active)
  return sign
}

/** Entire architectural path in one orbitable view. The right-side detail is
 * attached to one station, never included in the sequential layer count. */
export function machine(p: SceneProps, aspect: number): Assembly {
  const across = aspect >= 2.26, tall = aspect < .94
  const m = across ? newModel(.171,.189,-.006) : tall ? newModel(.22,.183,-.013) : newModel(.25,.22,-.019)
  const current = p.explore?.module ?? p.layer + first
  const spread = clamp((aspect - 1.36) / .67, 0, 1)
  const w = tall ? 4.17 : across ? clamp(3.58 + (aspect - 2.26) * 2.36,3.58,7.33) : 2.68 + 1.06 * spread
  const x = tall ? -5.15 : across ? -w - 5.12 : -4.16 - 1.54 * spread
  const right = across ? w + 4.49 : 3.74 + .88 * spread
  const rack = tower(m,p.layers,current,w,across)
  const merge: V = [x + (across ? .19 : .66),-1.89,.54]
  const token: V = [x + .03,-3.23,.61]
  const output: V = tall ? [-2.98,4.35,.26] : [right - (across ? 1.6 : 1.13),3.03,.35]
  const target: V = tall ? [-.24,4.35,.26] : [right + (across ? 1.37 : 1.01),3.03,.35]
  const begin = m.blocks.length
  chip(m,p,token,across ? 2.02 : 1.77,false)
  for (let i = begin; i < m.blocks.length; i++) m.blocks[i].pick = modulePick(entry)
  const visual = imageBranch(m, p, current, x, merge)
  const draftPin = draftBranch(m,rack,current,across ? -1 : x)
  const tag = (at: V, index: number, title: string, width: number, detail?: string) =>
    plate(m,at,[width * (across ? 1.21 : 1),across ? .91 : .79,.16],{title,detail,mono:true,large:true}, current === index ? gold : navy, modulePick(index), current === index)
  tag(merge, fork, text.hc_mult + ' × ' + text.hidden_size, 2.45)
  tag(output, head, 'Head', 1.9, String(text.vocab_size))
  tag(target, next, '→ ID', 1.64)
  const firstIn = rack[0].left, last = rack[rack.length - 1].right
  m.paths.push({ points:[token,merge,add(merge,[.65,-.85,-.04]),firstIn], color:gold, moving:true, width:2.01, interval:[0,.16] })
  m.paths.push({ points:[last,output,target], color:gold, moving:true, width:2.04, interval:[.82,1] })
  const anchor = [token,visual,merge,...rack.map(t => t.right),output,target,draftPin][current] ?? token
  if (tall) lowerShelf(m,p,current,anchor)
  else detail(m,p,current,anchor,right,across ? 5.72 : 3.53 + .92 * spread)
  if (across) {
    const half = p.layers.length / 2
    for (const [tag,base] of [['L0–' + (half - 1),0],['L' + half + '–' + (p.layers.length - 1),half]] as const) {
      const cx = -1 + (base ? 1 : -1) * (w / 2 + 1.71)
      plate(m,[cx,3.1,.32],[3,.745,.15],{title:tag,mono:true,large:true},base ? 0x40448a : 0x1b6259,layerPick(base))
    }
  }
  light(m, [0, 0, -.6], 6.1, contact, .16)
  return m
}

/** In portrait the active matrix unfolds below the tower. Reuse the same
 * contacts, row counts and labels, with an independent lead at the edge. */
function lowerShelf(m: Assembly, p: SceneProps, current: number, anchor: V) {
  const shelf = newModel()
  const x = -1.96, dy = -6.34, span = 7.16
  detail(shelf,p,current,anchor,x,span)
  for (const part of shelf.blocks) m.blocks.push({...part,at:add(part.at,[0,dy,0])})
  for (const l of shelf.lights) m.lights.push({...l,at:add(l.at,[0,dy,0])})
  const left = current < first || current === draft
  const spine = left ? -6.68 : 2.52
  const port: V = [x+(left ? -1 : 1)*(span/2+.14),dy-.19,.18]
  path(m,[anchor,[spine,anchor[1],.63],[spine,port[1],.36],port],gold,1.95)
  m.lookAt = anchor
}
