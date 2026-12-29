import type { LabFrame } from '../frame'
import type { Reaction } from '../chemistry/atlas'
import { ease, lerp, mix, radial, shift, tau, type Element, type Vector } from './field'
import { glow } from './light'
import { materials } from './materials'

type Species = Element | 'Cu' | 'Fe' | 'Ag'
type Site = { id: string; element: Species; p: Vector; r: number; metal?: boolean }
type Edge = { a: Site; b: Site; style: 'bond' | 'ion' | 'double'; amount: number }
type Tag = { formula: string; x: number; y: number }
type Event = Pick<Reaction, 'id' | 'secondary'>
const at = (x: number, y: number, z = 0): Vector => [x, y, z]

/** One net event, played against the sample's recorded extent. Stable IDs
 * follow atoms, never the count of formula units in the model. */
export function reactionPath(event: Event, progress: number) {
  const p = Math.max(0, Math.min(1, progress))
  const join = ease(.08, .88, p)
  const change = ease(.39, .62, p)
  const travel = ease(.49, .97, p)
  const after = p >= .5
  const sites: Site[] = []
  const edges: Edge[] = []
  const labels: Tag[] = []
  let focus = ''
  let crystal: Vector | undefined
  let facet = 0
  const label = (formula: string, x: number, y: number) => labels.push({ formula, x, y })
  const site = (id: string, element: Species, position: Vector, r: number, metal = false) => {
    const item = { id, element, p: position, r, metal }
    sites.push(item)
    return item
  }
  const link = (a: Site, b: Site, amount = 1, style: Edge['style'] = 'bond') => {
    if (amount > .001) edges.push({ a, b, amount, style })
  }
  const hydrogen = (id: string, o: Site, angle: number, ratio = 1) => {
    const h = site(id, 'H', radial(o.p, .15 * ratio, angle, .026), .056 * ratio)
    link(o, h)
    return h
  }
  const transfer = (id: string, a: Site, b: Site, start: number, end: number, ratio = 1) => {
    const from = radial(a.p, .15 * ratio, start, .05)
    const to = radial(b.p, .15 * ratio, end, .05)
    const h = site(id, 'H', shift(lerp(from, to, change), 0, -.065 * Math.sin(change * Math.PI), 0), .056 * ratio)
    link(a, h, 1 - change)
    link(b, h, change)
  }
  // One carbon, two retained oxygens, and a third site supplied or removed
  // by the other reactant. Bond orders inside carbonate are not modelled.
  const pair = (id: string, center: Vector, bent: number, turn: number, scale = 1) => {
    const c = site(id, 'C', center, .085 * scale)
    for (const sign of [-1, 1]) {
      const dir = turn - Math.PI / 2 + sign * mix(Math.PI / 2, tau / 6, bent)
      const o = site(id + sign, 'O', radial(center, .193 * scale, dir), .082 * scale)
      link(c, o, 1, bent < .45 ? 'double' : 'bond')
    }
    return c
  }
  switch (event.id) {
    case 'neutral': {
      const gap = .398 - .193 * Math.sin(join * Math.PI)
      const a = site('left', 'O', at(-gap, -.019), .143)
      const b = site('right', 'O', at(gap, .019), .143)
      hydrogen('left1', a, Math.PI - .912, 1.43)
      hydrogen('left2', a, Math.PI + .912, 1.43)
      hydrogen('right1', b, .64, 1.43)
      transfer('proton', a, b, 0, .64 + 1.824, 1.35)
      label(after ? 'H₂O' : 'H₃O⁺', -.428, -.49)
      label(after ? 'H₂O' : 'OH⁻', .428, -.49)
      focus = 'proton'
      break
    }
    case 'copper':
    case 'iron': {
      const blue = event.id === 'copper'
      const count = blue ? 2 : 3
      const ion = site('ion', blue ? 'Cu' : 'Fe', at(0, 0), .156)
      for (let i = 0; i < count; i++) {
        const angle = blue ? -.45 + Math.PI * i : i * tau / 3 + .19
        const initial = radial(at(0, 0), .548, angle - .26, .076 * Math.sin(i * 5))
        const target = radial(at(0, 0), .325, angle, -.108)
        const o = site('O' + i, 'O', lerp(initial, target, join), .102)
        hydrogen('H' + i, o, angle + .38, 1.04)
        link(ion, o, ease(.43, .74, p), 'ion')
      }
      crystal = at(0, 0)
      facet = ease(.48, .90, p)
      if (!after) {
        label(blue ? 'Cu²⁺' : 'Fe³⁺', 0, 0)
        label(blue ? '2 OH⁻' : '3 OH⁻', .22, -.73)
      } else label(blue ? 'Cu(OH)₂(s)' : 'Fe(OH)₃(s)', 0, .723)
      focus = 'ion'
      break
    }
    case 'silver': {
      for (const sign of [-1, 1]) {
        const y = sign * mix(.297, .161, join)
        const x = -sign * mix(.412, .168, join)
        const ag = site('silver' + sign, 'Ag', at(-x, y), .127)
        const cl = site('chloride' + sign, 'Cl', at(x, y), .145)
        link(ag, cl, change, 'ion')
      }
      link(sites[0], sites[3], change, 'ion')
      link(sites[2], sites[1], change, 'ion')
      crystal = at(0, 0)
      facet = change
      if (!after) {
        label('Ag⁺', -.42, -.6); label('Cl⁻', .42, -.6)
        label('Cl⁻', -.42, .6); label('Ag⁺', .42, .6)
      }
      else label('AgCl(s)', 0, .628)
      focus = 'silver1'
      break
    }
    case 'plate': {
      site('iron', 'Fe', lerp(at(-.115, .287), at(.338, -.303), ease(.16, .76, p)), .166, !after)
      const copper = site('copper', 'Cu', lerp(at(-.346, -.324), at(-.115, .287), ease(.26, .87, p)), .164, after)
      if (!after) { label('Cu²⁺', -.351, -.62); label('Fe(s)', 0, .668) }
      else { label('Fe²⁺', .36, -.62); label('Cu(s)', 0, .668) }
      focus = copper.id
      if (change > 0 && change < 1) label('2 e⁻', 0, -.766)
      break
    }
    case 'chalk': {
      const f = ease(.27, .78, p)
      const rise = ease(.47, .96, p)
      const c = pair('carbon', at(-.085 + .105 * rise, .098 - .52 * rise), 1 - f, -.11 * rise, .92)
      const ca = site('calcium', 'Ca', lerp(at(.243, .285), at(.453, .344), join), .123)
      const third = site('third', 'O', lerp(at(-.085, .275), at(-.24, .434), f), .079)
      link(c, third, 1 - f)
      link(ca, third, 1 - f, 'ion')
      for (const sign of [-1, 1]) {
        const o = site('donor' + sign, 'O', at(sign * (.408 + .165 * travel), -.379 + .35 * travel), .087)
        hydrogen('a' + sign, o, sign < 0 ? Math.PI + .6 : -.6, .91)
        hydrogen('b' + sign, o, sign < 0 ? Math.PI - 1.224 : 1.224, .91)
        transfer('proton' + sign, o, third, sign < 0 ? .35 : Math.PI - .35, sign < 0 ? 2.479 : .655, .88)
      }
      crystal = at(.062, .23)
      facet = .67 * (1 - f)
      if (!after) { label('2 H₃O⁺', 0, -.708); label('CaCO₃(s)', 0, .656) }
      else { label('CO₂', 0, -.72); label('Ca²⁺', .394, .653); label('3 H₂O', -.315, .69) }
      focus = c.id
      break
    }
    case 'oxygen': {
      const inner: Site[] = []
      for (const sign of [-1, 1]) {
        const a = site('outer' + sign, 'O', at(sign * .436, .02 + .046 * travel), .094)
        const b = site('inner' + sign, 'O', at(sign * (.23 - .12 * change), -.025 - .36 * travel), .091)
        inner.push(b)
        link(a, b, 1 - change)
        const outward = sign > 0 ? .69 : Math.PI - .69
        hydrogen('outer-H' + sign, a, outward, 1.07)
        transfer('mobile' + sign, b, a, sign > 0 ? -1.77 : -1.371, outward - sign * 1.824)
      }
      link(inner[0], inner[1], change, 'double')
      if (!after) label('2 H₂O₂', 0, -.535)
      else { label('O₂', 0, -.68); label('2 H₂O', 0, .291) }
      label('MnO₂', 0, .659)
      focus = 'inner1'
      break
    }
    case 'lime': {
      const dissolves = event.secondary > 0
      const f = ease(.16, .83, p)
      if (dissolves) {
        // CaCO3 + CO2 + H2O -> Ca²⁺ + 2 HCO3⁻
        const left = pair('mineral', at(-.354, -.083), 1, -.12, .88)
        const right = pair('gas', at(.365, -.339 + .256 * f), f, .12, .88)
        const ca = site('calcium', 'Ca', lerp(at(-.362, .348), at(0, .44), f), .122)
        const o = site('original', 'O', shift(left.p, .021, .17), .074)
        link(left, o)
        link(ca, o, 1 - change, 'ion')
        const other = site('solvent', 'O', lerp(at(.351, .333), shift(right.p, -.021, .17), f), .074)
        link(right, other, change)
        hydrogen('stay', other, .58, .89)
        transfer('proton', other, o, 2.404, 2.404, .89)
        crystal = at(-.354, .054)
        facet = .65 * (1 - f)
        if (!after) { label('CaCO₃(s)', -.36, -.62); label('CO₂', .362, -.653); label('H₂O', .375, .64) }
        else { label('2 HCO₃⁻', 0, -.574); label('Ca²⁺', 0, .708) }
        focus = ca.id
      } else {
        // Ca²⁺ + 2 OH⁻ + CO2 -> CaCO3 + H2O
        const c = pair('gas', lerp(at(0, -.36), at(-.273, -.121), f), f, .02, .96)
        const ca = site('calcium', 'Ca', lerp(at(.019, .409), at(-.244, .356), f), .132)
        const third = site('first', 'O', lerp(at(-.472, .07), shift(c.p, -.004, .185), f), .083)
        const water = site('second', 'O', at(.423, .074), .085)
        link(c, third, change)
        link(ca, third, change, 'ion')
        hydrogen('stay', water, .556)
        transfer('proton', third, water, -.28, 2.38)
        crystal = at(-.252, .064)
        facet = .76 * f
        if (!after) { label('CO₂', 0, -.673); label('Ca²⁺', 0, .71); label('OH⁻', -.53, .336); label('OH⁻', .55, .362) }
        else { label('CaCO₃(s)', -.309, .651); label('H₂O', .428, .405) }
        focus = c.id
      }
      break
    }
  }
  return { sites, edges, labels, focus, crystal, facet, p }
}


type Picture = ReturnType<typeof reactionPath>
const caches = new WeakMap<CanvasRenderingContext2D, ReturnType<typeof materials>>()

/** Each crystal silhouette is an optical cue that the sites share a solid
 * phase. No crystallographic structure or mechanism is inferred here. */
function facet(ctx: CanvasRenderingContext2D, view: Picture, id: Event['id'], r: number) {
  if (!view.crystal || view.facet <= 0) return
  const [x, y] = view.crystal
  const tone = id === 'copper' ? '56,158,255' : id === 'iron' ? '244,113,49' : '236,246,230'
  const span = r * view.facet * .552
  ctx.save()
  ctx.translate(x * r, y * r)
  glow(ctx, 0, 0, span * 1.6, tone, .295)
  ctx.rotate(-.30)
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    const b = a + tau / 6
    ctx.beginPath()
    ctx.moveTo(-.13 * span, .24 * span)
    ctx.lineTo(span * Math.cos(a), span * Math.sin(a) * .907)
    ctx.lineTo(span * Math.cos(b), span * Math.sin(b) * .907)
    ctx.closePath()
    ctx.fillStyle = 'rgba(' + tone + ',' + (.068 + .063 * (i % 3)) + ')'
    ctx.strokeStyle = 'rgba(' + tone + ',.38)'
    ctx.lineWidth = .86
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function surface(ctx: CanvasRenderingContext2D, id: Event['id'], r: number) {
  if (id !== 'plate' && id !== 'oxygen') return
  const y = r * (id === 'plate' ? .37 : .46)
  const span = .614 * r
  const metal = ctx.createLinearGradient(-span, 0, span, 0)
  const colors = id === 'plate'
    ? ['#2f443a00', '#5f7268', '#eef1ea', '#7c8f84', '#24382d00']
    : ['#2b2a2400', '#45423a', '#7a7466', '#38362f', '#2b292400']
  colors.forEach((c, i) => metal.addColorStop(i / 4, c))
  ctx.fillStyle = metal
  ctx.fillRect(-span, y, span * 2, .08 * r)
  ctx.beginPath()
  ctx.ellipse(0, y, span, .039 * r, 0, 0, tau)
  ctx.fill()
  ctx.strokeStyle = '#f3f7ea44'
  ctx.lineWidth = 1
  ctx.stroke()
}

function metalSphere(ctx: CanvasRenderingContext2D, node: Site, x: number, y: number, r: number) {
  const palette = node.element === 'Ag' ? ['#f7fbff', '#627384', '#22332b'] :
    node.element === 'Cu' ? node.metal ? ['#ffcb89', '#cc6c37', '#51200f'] : ['#7cdffe', '#1887d7', '#072b67'] :
      node.metal ? ['#e7eff3', '#81909c', '#26362e'] : node.id === 'iron' ?
        ['#b7ffe2', '#5bbaa9', '#13443f'] : ['#ffb161', '#c36a32', '#511c13']
  const reflect = ctx.createRadialGradient(x - .37 * r, y - .49 * r, .025 * r, x, y, r)
  reflect.addColorStop(0, '#ffffff')
  reflect.addColorStop(.114, palette[0])
  reflect.addColorStop(.48, palette[1])
  reflect.addColorStop(.778, palette[2])
  reflect.addColorStop(.976, palette[0])
  reflect.addColorStop(1, '#dfeff2')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = reflect
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(x - r * .286, y - r * .562, r * .456, r * .081, .29, 0, tau)
  ctx.fillStyle = '#fffdfad4'
  ctx.fill()
}

/** Electron bookkeeping only. The arcs do not specify a transfer mechanism. */
function electrons(ctx: CanvasRenderingContext2D, view: Picture, r: number) {
  const [from, to] = view.sites
  for (let i = 0; i < 2; i++) {
    const q = ease(.39 + .042 * i, .58 + .042 * i, view.p)
    if (!(q > 0 && q < 1)) continue
    const arc = 4 * q * (1 - q)
    const x = r * mix(from.p[0], to.p[0], q)
    const y = r * (mix(from.p[1], to.p[1], q) - (.418 - .134 * i) * arc)
    glow(ctx, x, y, r * .105, '255,199,80', .82)
    ctx.beginPath()
    ctx.arc(x, y, Math.max(2, .024 * r), 0, tau)
    ctx.fillStyle = '#fff3bc'
    ctx.fill()
  }
}

export function drawReaction(ctx: CanvasRenderingContext2D, frame: LabFrame) {
  const event = frame.active.reaction
  const { center, radius: r, progress } = frame.lens
  if (!event || !(event.extent > 0) || !(r > 0)) return
  const view = reactionPath(event, progress)
  let cache = caches.get(ctx)
  if (!cache) { cache = materials(); caches.set(ctx, cache) }
  ctx.save()
  try {
    ctx.translate(center.x, center.y)
    const alpha = ctx.globalAlpha
    const low = frame.quality === 'low'
    if (!low) ctx.imageSmoothingQuality = 'medium'
    // Points of scattered light, not additional sample particles.
    glow(ctx, -.13 * r, -.13 * r, .86 * r, '226,244,200', .16)
    for (let i = 0; i < (low ? 7 : 24); i++) {
      const angle = 2.39996 * i + (frame.reduced ? 0 : .135 * view.p)
      const d = r * (.643 + .238 * Math.sin(i * 8.47))
      glow(ctx, d * Math.cos(angle), d * Math.sin(angle), r * (.033 + .027 * Math.cos(1.9 * i)), '240,250,224', .16)
    }
    if (!low) {
      // Blurred, off-axis solvent stays outside the reaction centre.
      for (let i = 0; i < 7; i++) {
        const angle = i * tau / 7 + (frame.reduced ? .14 : .14 + .105 * view.p)
        const x = Math.cos(angle) * r * .844, y = Math.sin(angle) * r * .844
        glow(ctx, x, y, .093 * r, '150,184,158', .164)
        for (const sign of [-1, 1]) {
          const h = angle + sign * .912 + i * 1.58
          glow(ctx, x + Math.cos(h) * .083 * r, y + Math.sin(h) * .083 * r, .054 * r, '224,240,220', .169)
        }
      }
    }
    facet(ctx, view, event.id, r)
    surface(ctx, event.id, r)
    ctx.lineCap = 'round'
    for (const edge of view.edges) {
      const [ax, ay] = edge.a.p
      const [bx, by] = edge.b.p
      const angle = Math.atan2(by - ay, bx - ax)
      const dotted = edge.style === 'ion'
      ctx.globalAlpha = edge.amount * alpha
      ctx.strokeStyle = dotted ? '#f5fbe8c8' : '#cddbcd'
      ctx.lineWidth = dotted ? Math.max(1.15, r * .01) : r * (edge.style === 'double' ? .014 : .027)
      if (dotted) ctx.setLineDash([.5, Math.max(2.3, .021 * r)])
      for (const side of edge.style === 'double' ? [-.016, .016] : [0]) {
        const dx = side * Math.sin(angle), dy = -side * Math.cos(angle)
        ctx.beginPath()
        ctx.moveTo((ax + dx) * r, (ay + dy) * r)
        ctx.lineTo((bx + dx) * r, (by + dy) * r)
        ctx.stroke()
      }
      if (dotted) ctx.setLineDash([])
    }
    ctx.globalAlpha = alpha
    for (const node of view.sites.sort((a, b) => a.p[2] - b.p[2])) {
      const x = node.p[0] * r, y = node.p[1] * r, size = node.r * r * (1 + .14 * node.p[2])
      const picked = node.id === view.focus
      if (picked) glow(ctx, x, y, size * 2.55, '255,208,121', .29)
      const element = node.element
      if (element === 'Ag' || element === 'Cu' || element === 'Fe') metalSphere(ctx, node, x, y, size)
      else {
        cache.draw(ctx, { x, y, r: size, atom: { ...node, element, alpha: 1 } }, low)
      }
      if (picked) {
        ctx.strokeStyle = '#ffdc8e'
        ctx.lineWidth = 1.48
        for (let i = 0; i < 3; i++) {
          const angle = tau * i / 3 + view.p
          ctx.beginPath()
          ctx.arc(x, y, size + Math.max(3.7, size * .215), angle, angle + 1.62)
          ctx.stroke()
        }
      }
    }
    if (event.id === 'plate') electrons(ctx, view, r)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const tag of view.labels) {
      const fontSize = Math.max(12, Math.min(21, .086 * r))
      ctx.font = '620 ' + fontSize + 'px system-ui, sans-serif'
      ctx.lineWidth = Math.max(2.5, fontSize * .204)
      ctx.strokeStyle = '#17301fe6'
      ctx.fillStyle = tag.formula.includes('(s)') ? '#ffdda0' : '#fdfbef'
      ctx.strokeText(tag.formula, tag.x * r, tag.y * r)
      ctx.fillText(tag.formula, tag.x * r, tag.y * r)
    }
  } finally { ctx.restore() }
}
