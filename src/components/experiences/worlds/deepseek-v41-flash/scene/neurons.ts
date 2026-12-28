import type { SceneProps } from '../contract'
import type { DrawFrame } from '../signal/plot'
import type { NetworkColumn } from '../mini/network-types'
import { chip, gold, ice, light, navy, neutral, newModel, path, peak, plate, polarity, solid } from './parts'
import { openWidth } from './backbone'
import { nodeKey, resolveFocus } from './select'
import { add, axes, clamp, curve, mul, tint, type Assembly, type Pick, type V } from './space'

function valueLabel(v: number, unit?: NetworkColumn['unit']) {
  if (unit === 'id' || v === 0) return String(v)
  const t = Math.abs(v)
  const digits = t < .0005 || t >= 1000 ? t.toExponential(1) : t.toFixed(t < 10 ? 3 : 2)
  return (v < 0 ? '−' : '+') + digits
}

function channel(col: NetworkColumn, i: number) {
  if (col.labels?.[i]) return col.labels[i]
  if (col.unit === 'id' || col.values.length === 1) return col.tag
  return col.tag + ' ' + (i + 1)
}

interface Pin {
  at: V
  diameter: number
  key: number
  active: boolean
  value: number
  tone: number
  magnitude: number
}

function contacts(net: DrawFrame, width: number, words: number, height: number) {
  // A slight physical stagger separates neighbouring contacts on short screens.
  const n = net.columns.length
  const total = width - words - 1.5
  const pitch = total / Math.max(1, n - 1)
  return net.columns.map((column, c) => {
    const maximum = peak(column.values)
    const count = column.values.length
    const spacing = Math.min(1.31 * height / 4.96, height / Math.max(1, count - 1))
    const x = -.5 * width + .75 + c * pitch
    const z = .2 * Math.cos(c * 2.3)
    const shift = count < 8 ? 0 : Math.min(.21, pitch * .08)
    const entries = column.values.map((value, i): Pin => {
      const key = nodeKey(c, i)
      const active = column.active?.[i] !== false
      const label = column.unit === 'id'
      const tone = label ? gold : polarity(value)
      const magnitude = label ? 1 : Math.sqrt(Math.abs(value) / maximum)
      const cap = Math.min(height > 5 ? .83 : .68, spacing * .84 + shift * .28)
      const diameter = cap * (count <= 2 ? .93 : .66 + .34 * magnitude)
      const off = i - (count - 1) * .5
      const t = count < 2 ? 0 : off / ((count - 1) * .5)
      const depth = z + .64 * (1 - t * t)
      const side = ((i & 1) ? -1 : 1)
      const bias = (column.id === 'prior' ? -1.17 : column.id === 'dot' ? .52 : 0) * height / 4.96
      const at: V = [x + side * shift, -off * spacing + bias, depth - shift * side]
      return { key, at, value, diameter, tone, magnitude, active }
    })
    return { x, z, entries, pitch, column }
  })
}

function readout(m: Assembly, p: SceneProps, net: DrawFrame, width: number, node: number, edge: number, side: boolean, height: number) {
  const y = -height / 2 - 1.08
  const scale = width / 9.6, right = width / 2 + 2.61
  const location = (x: number): V => side ? [right,x < 0 ? 1.11 : x > 1 ? -2.57 : -.73,.51] : [x * scale,y,.51]
  const size: V = side ? [4.11,1.38,.17] : [2.13 * scale,1.01,.17]
  chip(m,p,side ? [right,2.81,.54] : [-3.91 * scale,y,.54],side ? 2.28 : Math.min(1.54,1.4 * scale),false)
  const e = net.edges[edge]
  const show = (x: number, c: number, i: number) => {
    const col = net.columns[c]
    const v = col?.values[i]
    if (v === undefined) return
    const tone = col.unit === 'id' ? 0xf6cd86 : polarity(v)
    const key = nodeKey(c, i)
    plate(m,location(x),size,{
      title: valueLabel(v, col.unit), detail: channel(col, i), mono: true, large:true,
    }, tint(tone, node === key ? .49 : .33), ['node', key])
  }
  if (!e) {
    show(0, Math.floor(node / 1000), node % 1000)
    return
  }
  show(-1.71, e.from, e.i)
  show(3.56, e.to, e.j)
  const a = net.columns[e.from], b = net.columns[e.to]
  const result = e.kind === 'selector' || e.kind === 'activation'
  const description = result ? a.tag + ' → ' + b.tag : '× ' + valueLabel(e.weight)
  plate(m,location(.93),size,{
    title: valueLabel(e.term, result ? b.unit : undefined), detail: description, mono: true, large:true,
  }, gold, ['edge', edge], true)
  if (side) {
    for (const level of [.19,-1.65]) {
      const a: V = [right,level - .09,.53]
      path(m,[add(a,[-.165,.17,0]),a,add(a,[.165,.17,0])],gold,1.86)
    }
    return
  }
  for (const x of [-.41, 2.25]) {
    const a: V = [x * scale, y, .53]
    path(m, [add(a, [-.09, .13, 0]), a, add(a, [-.09, -.13, 0])], gold, 1.67)
  }
}

export function neurons(p: SceneProps, aspect: number): Assembly {
  const side = aspect >= 2.23
  const m = side ? newModel(.16,.12,-.009) : newModel(.23, .14, -.031)
  const explore = p.explore
  const net = explore?.signal ?? explore?.net
  if (!net?.columns.length) {
    chip(m, p, [0, 0, 0], 2.48)
    return m
  }
  // The inspector already resolved a pair against the *original* graph. Keep
  // both IDs while a gain edit changes the ordering of the displayed terms.
  const { node, edge } = explore && explore.node >= 0 && explore.edge >= 0
    && net.edges[explore.edge] && net.columns[Math.floor(explore.node / 1000)]?.values[explore.node % 1000] !== undefined
    ? explore : resolveFocus(net, explore?.node, explore?.edge)
  const selected = net.edges[edge]
  const count = net.columns.length
  const width = side ? clamp(aspect * 7.36 - 4.67,11.4,23.7) : clamp(aspect * 7.82, 8.65, 16.7)
  const words = net.op === 'head' ? (p.lang === 'zh' ? 1.82 : 2.79) * (side ? 1.36 : 1) : 0
  const height = clamp(8.8 / aspect - 3.32,4.96,11.82)
  const tall = height > 5.6
  const banks = contacts(net,width,words,height)
  const intervalCount = Math.max(1, count - 1)
  const endpoints = selected
    ? [nodeKey(selected.from, selected.i), nodeKey(selected.to, selected.j)] : []
  // Judge the density of each pair separately. A 12×12 matrix can be
  // adjacent to just two rotation edges and ten identity connections.
  const links = new Uint16Array(count * count)
  for (const e of net.edges) links[e.from * count + e.to]++

  for (let c = 0; c < banks.length; c++) {
    const { column, entries, x, z, pitch } = banks[c]
    const active = Math.floor(node / 1000) === c
    const name = column.tag
    const tone = active ? 0x287d89 : navy
    const heading = Math.min(side ? 3.18 : 2.14, pitch * .93, Math.max(1.15, .325 * name.length + .47) * (side ? 1.45 : 1))
    plate(m, [x, height / 2 + (tall ? .98 : .73), z], [heading, side || tall ? .79 : .65, .14], { title:name, mono:true, large:true }, tone)
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i]
      const { at, key, diameter, magnitude } = item
      const current = key === node
      const highlighted = endpoints.includes(key)
      const muted = !item.active && item.value === 0 && net.facts.muted === 1
      const color = item.active ? item.tone : muted ? 0xd4dee5 : 0x45617d
      const d = diameter * (current ? 1.21 : highlighted ? 1.1 : 1) * (muted ? 1.12 : 1)
      const pick: Pick = ['node', key]
      solid(m, at, [d, d, d], color, {
        surface: 'orb', pick, energy: magnitude, hot: current,
        ring: current ? gold : highlighted ? ice : undefined,
        phase: item.active && item.value !== 0 ? c / intervalCount : undefined,
      })
      if (current || highlighted) {
        light(m, at, d * 3.76, current ? gold : item.tone, .62)
        if (current) m.lookAt = at
      } else if (item.active && magnitude > .24) light(m, at, d * 2.61, color, .15 * magnitude)
      if (words && c === count - 1 && column.labels?.[i]) {
        const label = column.labels[i]
        plate(m, add(at, [(tall ? .61 : .49) + words * .5, 0, .04]), [words, side || tall ? .805 : .655, .15],
          { title:label, large:true }, current ? gold : 0x1a4868, pick, current)
      }
      if (column.labels?.[i] === 'b' && net.op === 'head') {
        plate(m, add(at, [-.86, -.05, 0]), [.49, .43, .11], { title: 'b', mono: true }, navy, pick)
      }
    }
  }

  // Each wire has the same index as the underlying operation. We only use
  // term for colour and magnitude, including at selectors and nonlinearities.
  const maxima = net.columns.map(() => Number.EPSILON)
  for (const e of net.edges) maxima[e.to] = Math.max(maxima[e.to], Math.abs(e.term))
  for (let k = 0; k < net.edges.length; k++) {
    const e = net.edges[k]
    const source = banks[e.from].entries[e.i], target = banks[e.to].entries[e.j]
    const a = source.at, b = target.at
    const tap = edge === k
    const neighbour = source.key === node || target.key === node
    const active = source.active && target.active && e.term !== 0
    const value = Math.sqrt(Math.abs(e.term) / maxima[e.to])
    const reach = (b[0] - a[0]) * .32
    const hop = e.to - e.from > 1
    const depth = hop ? -1.76 : .13 + .2 * Math.abs(a[1] - b[1]) / 4.96
    const pts = curve(a, add(a, [reach, 0, depth]), add(b, [-reach, 0, depth]), b, hop ? 18 : 11)
    const emphasis = tap || neighbour
    const color = !active ? neutral : polarity(e.term)
    const sparse = links[e.from * count + e.to] <= 1.5 * Math.max(banks[e.from].entries.length, banks[e.to].entries.length)
    const thickness = tap ? 3.35 : neighbour ? 1.24 + 1.31 * value : sparse ? 1.12 + value : .71 + .64 * value
    const opacity = tap ? 1 : neighbour ? .83 : sparse ? active ? .7 : .35 : .175 + .105 * value
    m.paths.push({
      points: pts, width: thickness, color,
      moving: active && (emphasis || sparse), opacity,
      interval: [e.from / intervalCount, e.to / intervalCount],
      pick: ['edge', k],
    })
    if (tap) {
      // Keep the sign on the wire. Its midpoint gets a small amber highlight.
      light(m, pts[Math.floor(pts.length / 2)], .69, gold, .24)
    }
  }
  readout(m, p, net, width, node, edge, side,height)
  return m
}

/**
 * An independent miniature readout at the front of the opening view. No edge
 * originates at a backbone plate. Its six scores and thirteen inputs (including
 * the constant 1) are exactly those used in the detailed readout view.
 */
export function lens(m: Assembly, p: SceneProps, aspect: number) {
  const net = p.explore?.net
  if (!net || net.op !== 'head' || net.columns.length !== 2) return
  const { node, edge } = resolveFocus(net)
  const { right, up, near } = axes(m.pose)
  const wide = aspect > 1.08
  const broad = aspect > 1.43
  const across = aspect >= 2.18
  const tall = aspect < .92
  const origin = tall ? [-3.97,-6.61] : across ? [openWidth(aspect) + 3.53,.47] : broad ? [4.93, .2] : wide ? [2.94, -2.37] : [2.66, -2.45]
  const point = (x: number, y: number, z: number): V => add(
    add(mul(right, origin[0] + x), mul(up, origin[1] + y)), mul(near, 2.28 + z))
  const reach = tall ? 7.92 : across ? clamp(3.42 + (aspect - 2.18) * 1.95,3.42,6.8) : broad ? clamp(3.6 + (aspect - 1.43) * 4.33, 3.6, 5.3) : wide ? 2.79 : 2.38
  const sockets = net.columns.map((col, c) => {
    const maximum = peak(col.values)
    return col.values.map((value, i) => {
      const t = 2 * i / Math.max(1, col.values.length - 1) - 1
      const bias = c === 0 && i === net.facts.biasIndex
      const at = point(c ? reach - .21 * t * t : .24 * t * t - .14,
        -t * (c ? 1.33 : 1.56) * (across ? 1.42 : broad ? 1.67 : 1), .45 * (1 - t * t) + .21 * c)
      const key = nodeKey(c,i)
      const chosen = key === node
      const magnitude = Math.sqrt(Math.abs(value) / maximum)
      const d = (c ? .355 : .214) * (.74 + .26 * magnitude) * (chosen ? 1.18 : 1) * (tall ? 1.13 : across ? 1.42 : broad ? 1.61 : 1)
      const color = bias ? 0xfbd58a : polarity(value)
      solid(m, at, [d,d,d], color, {
        pick: ['node', key], surface: 'orb', hot: chosen, phase: c, energy: magnitude,
      })
      if (c || magnitude > .51) light(m, at, d * 3.6, chosen ? gold : color, chosen ? .55 : .21)
      return at
    })
  })
  const maximum = peak(net.edges.map(e => e.term))
  net.edges.forEach((e, k) => {
    const a = sockets[e.from][e.i], b = sockets[e.to][e.j]
    const focus = nodeKey(e.to,e.j) === node
    const energy = Math.sqrt(Math.abs(e.term) / maximum)
    const bend = add(mul(right, reach * .37), mul(near, .26))
    m.paths.push({
      points: curve(a, add(a, bend), add(b, add(bend, mul(right, -.74 * reach))), b, 9),
      color: polarity(e.term), moving: focus && e.term !== 0, opacity: focus ? .87 : .19,
      width: k === edge ? 2.34 : focus ? .88 + 1.12 * energy : .55 + .51 * energy, pick: ['edge', k],
    })
  })
  plate(m, point(reach * .5, across ? -2.94 : broad ? -3.56 : -2.36, .15), across || tall ? [3.84,.89,.15] : broad ? [3.85, 1.08, .15] : [2.49, .69, .13],
    { title: p.lang === 'zh' ? '微型读出' : 'Mini head', large:across || tall }, 0x1c5063, ['node', node])
}
