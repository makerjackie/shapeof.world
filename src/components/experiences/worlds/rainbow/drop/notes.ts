/** Everything written over the big drop, and a plain drawing of it for browsers without WebGL 2. */
import { wavelengthToRgb } from '../rainbow-optics'
import { COMES, EDGE, leaves, middle, outOf, STRAND, type Order, type Point } from './light'
import { lightWay, tight, toPage, type Place } from './place'

const FACE = 'Manrope, system-ui, sans-serif'
const DEG = Math.PI / 180

export type DropWords = { sun: string; in: string; bounce: string; again: string; out: string; back: string; eye: string; red: string; violet: string; once: string; twice: string; most: string; least: string }
export type NoteBounds = { left: number; top: number; right: number; bottom: number }
export type DropNotes = Place & {
  bounds?: NoteBounds[]
  width: number
  height: number
  order: Order
  impact: number
  /** Where along its path the light has got to. Words come up as it passes. */
  front: number
  alpha: number
  /** Which words belong to this step. */
  show: 'path' | 'angle' | 'both'
  /** The turning point the visitor has already found by dragging, in degrees. */
  found: number
  words: DropWords
}

/** A colour of the spectrum, light enough to be read on a dark picture. */
const ink = (nm: number) => `rgb(${wavelengthToRgb(nm).map(v => Math.round(v * .52 + 122)).join(', ')})`
const RED = 640, VIOLET = 425

export function drawNotes(ctx: CanvasRenderingContext2D, notes: DropNotes) {
  const { width, height, radius, order, impact, front, alpha, show, words } = notes
  if (alpha < .01) return
  const tall = height > width, small = Math.min(width, height) < 520, short = tight(width, height)
  const at = (p: Point) => toPage(notes, p)
  const { path } = middle(impact, order)
  const [ax, ay] = lightWay(notes.sun)
  const back: Point = [-ax, ay] // the way back to the Sun, on a page whose y goes down
  const occupied = [...(notes.bounds ?? [])]
  const text = (value: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = 'center', weight = 650) => {
    ctx.font = `${weight} ${size}px ${FACE}`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    const textWidth = ctx.measureText(value).width
    const left = align === 'left' ? 10 : align === 'right' ? textWidth + 10 : textWidth / 2 + 10
    const right = align === 'left' ? textWidth + 10 : align === 'right' ? 10 : textWidth / 2 + 10
    const px = Math.min(Math.max(x, left), width - right)
    // The angle stays visible. An end label leaves with its part of the fan,
    // instead of travelling over a different colour or a control.
    const start = px - (align === 'left' ? 0 : align === 'right' ? textWidth : textWidth / 2)
    const rise = size * .55 + 2
    if (weight !== 700 && (y - rise < 0 || y + rise > height)) return
    if (weight === 700) {
      for (const box of occupied) {
        if (start < box.right && start + textWidth > box.left && y + rise > box.top && y - rise < box.bottom) {
          y = y > height / 2 ? box.top - rise : box.bottom + rise
        }
      }
    } else if (occupied.some(box => start < box.right + 2 && start + textWidth > box.left - 2 && y + rise > box.top && y - rise < box.bottom)) return
    if (ctx.globalAlpha > .15) occupied.push({ left: start, top: y - rise, right: start + textWidth, bottom: y + rise })
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(10, 13, 14, .62)'
    ctx.strokeText(value, px, y)
    ctx.fillStyle = colour
    ctx.fillText(value, px, y)
  }
  /** How far the light had to come to reach each corner of its path. */
  const reached: number[] = [COMES + path[0][0]]
  for (let i = 1; i < path.length; i++) reached.push(reached[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
  const shown = (i: number, after = .1) => Math.min(1, Math.max(0, (front - reached[i] - after) / .5))

  ctx.save()
  const base = small ? 13 : 15

  // The beam can be taken by hand: a small grip on it, out in the air.
  const room = (width - 24 - notes.cx) / radius
  const sense = order === 1 ? 1 : -1
  let far = Math.min(1.85, room)
  while (far > 1 && (at([-far, sense * impact])[1] < (!short ? 92 : tall ? notes.cy - radius * 1.2 : 62) || at([-far, sense * impact])[0] > width - 24)) far -= .05
  const grip = at([-far, sense * impact])
  ctx.globalAlpha = alpha * shown(0, -1.5)
  ctx.beginPath()
  ctx.arc(grip[0], grip[1], small ? 13 : 15, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(22, 27, 28, .82)'
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(255, 224, 160, .95)'
  ctx.stroke()
  ctx.beginPath()
  for (const way of [-1, 1]) {
    ctx.moveTo(grip[0] - 4, grip[1] + way * 3)
    ctx.lineTo(grip[0], grip[1] + way * 7)
    ctx.lineTo(grip[0] + 4, grip[1] + way * 3)
  }
  ctx.lineWidth = 1.8
  ctx.stroke()

  if (show === 'path') {
    // One word at each corner, as the light gets there.
    const [ex, ey] = at([path[0][0] * 1.1, path[0][1] * 1.13])
    ctx.globalAlpha = alpha * shown(0)
    if (short) {
      // The words of the page end just above: this one goes under the beam.
      const [nx, ny] = at(path[0])
      text(words.in, nx + radius * .55, ny + radius * .07, base, '#fff4dc', 'left')
    } else text(words.in, ex, ey - (tall ? 8 : 4), base, '#fff4dc', 'center')
    for (let hit = 1; hit <= order; hit++) {
      const [bx, by] = at([path[hit][0] * (tall ? .46 : .55), path[hit][1] * (tall ? .46 : .55)])
      ctx.globalAlpha = alpha * shown(hit)
      text(hit === 1 ? words.bounce : words.again, bx, by, base, '#fff4dc')
    }
    const last = path[path.length - 1], [ox, oy] = at([last[0] * 1.16, last[1] * 1.14])
    ctx.globalAlpha = alpha * shown(path.length - 1)
    // On a short page the slider is right below the drop, so this word goes above the colours instead.
    if (!short) text(words.out, ox - (tall ? 4 : 10), oy + 6, base, '#fff4dc', 'center')
  }

  // The two ends of the colours, written where they have come apart.
  const span = (which: Order, nm: number) => (tall ? (short ? (which === 2 ? 1.1 : nm === RED ? .52 : 1.25) : 1.3) : short ? 1.9 : 1.68)
  const ends = (which: Order, height2: number, level: number) => {
    ctx.globalAlpha = alpha * level
    for (const [nm, name] of [[RED, words.red], [VIOLET, words.violet]] as const) {
      const { from, out: way } = outOf(height2, which, nm)
      // Beside the fan, on the side where this colour is.
      const outside = (nm === RED) === (which === 1) ? 1 : -1
      const along = span(which, nm)
      const [x, y] = at([from[0] + way[0] * along, from[1] + way[1] * along])
      const [vx, vy] = at([from[0] + way[0] * (along + 1), from[1] + way[1] * (along + 1)])
      const long = Math.hypot(vx - x, vy - y), away = (small ? 16 : 22)
      text(name, x - (vy - y) / long * away * outside, y + (vx - x) / long * away * outside, base, ink(nm))
    }
  }

  const corner = path[path.length - 1], [cx, cy] = at(corner), deg = leaves(impact, order)
  if (show !== 'path') {
    // The angle: from the way back to the Sun down to the light that leaves.
    const level = alpha * shown(path.length - 1, 0)
    const from = Math.atan2(back[1], back[0]), turn = (d: number) => from + d * DEG
    const arc = radius * (order === 2 ? .82 : 1.02), long = radius * (tall ? 1.45 : 1.75)
    ctx.globalAlpha = level * .9
    ctx.setLineDash([6, 7])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255, 240, 208, .8)'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + back[0] * long, cy + back[1] * long)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, arc, from, turn(deg))
    ctx.closePath()
    ctx.fillStyle = 'rgba(255, 214, 138, .13)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, cy, arc, from, turn(deg))
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(255, 220, 150, .96)'
    ctx.stroke()
    const mid = turn(deg * .5), big = small ? 25 : 36
    ctx.globalAlpha = level
    text(`${Math.round(deg)}°`, cx + Math.cos(mid) * arc * .66, cy + Math.sin(mid) * arc * .66, big, '#ffe6b0', 'center', 700)
    const line = cy + back[1] * long - 14
    // Never under the page's own buttons: on a low page the step before has already named this line.
    if (tall || line > 60) text(words.back, cx + back[0] * long, line, small ? 12 : 13, 'rgba(255, 244, 220, .92)', tall ? 'right' : 'center', 600)
    // The turning point, once it has been found: light never leaves beyond it.
    const edge = EDGE[order].deg, been = order === 1 ? notes.found > edge - 1.2 : notes.found > 0 && notes.found < edge + 1.6
    if (been) {
      const a = turn(edge), x = Math.cos(a), y = Math.sin(a)
      ctx.beginPath()
      ctx.moveTo(cx + x * (arc - 9), cy + y * (arc - 9))
      ctx.lineTo(cx + x * (arc + 15), cy + y * (arc + 15))
      ctx.lineWidth = 3
      ctx.strokeStyle = '#ff9d7a'
      ctx.stroke()
      // Two fans and their words leave no room for it on a small page.
      if (Math.abs(deg - edge) > 3.2 && !(small && order === 2)) text(`${order === 1 ? words.most : words.least} ${Math.round(edge)}°`, cx + x * (arc + 26), cy + y * (arc + 26) + 6, small ? 12 : 14, '#ffc0a4', 'center', 650)
    }
  }
  /** A word beside a fan, on the side of its violet edge. */
  const beside = (which: Order, height2: number, long: number, value: string, level: number) => {
    const { path: way, out: go } = middle(height2, which), from = way[way.length - 1]
    const [x, y] = at([from[0] + go[0] * long, from[1] + go[1] * long])
    const [vx, vy] = at([from[0] + go[0] * (long + 1), from[1] + go[1] * (long + 1)])
    const run = Math.hypot(vx - x, vy - y), off = (which === 1 ? 1 : -1) * (small ? 24 : 36)
    ctx.globalAlpha = alpha * level
    text(value, x + (vy - y) / run * off, y - (vx - x) / run * off, base, '#fff4dc')
  }
  if (show === 'path') {
    ends(order, impact, shown(path.length - 1, 1.1))
    if (short) beside(order, impact, tall ? .7 : .62, words.out, shown(path.length - 1))
    else if (!tall) beside(order, impact, 2.35, words.eye, shown(path.length - 1, 1.6))
  }
  if (show === 'both') {
    ends(2, impact, shown(path.length - 1, 1.1))
    // On a small page the second fan swings across the first one's words, which step aside for it.
    const clear = small ? Math.min(1, Math.max(0, (66 - deg) / 6)) : 1
    ends(1, EDGE[1].impact, clear)
    beside(1, EDGE[1].impact, tall ? .7 : .62, words.once, clear)
    beside(2, impact, tall ? .5 : .7, words.twice, shown(path.length - 1, .6))
  }
  const [sx, sy] = at([-far - (tall ? 0 : .1), sense * (impact - sense * (small ? .24 : .19))])
  ctx.globalAlpha = alpha * shown(0, -2)
  if (!short) text(words.sun, sx, sy, small ? 12 : 13, 'rgba(255, 244, 220, .95)', tall ? 'right' : 'center', 600)
  ctx.restore()
}

/** The same strands on an ordinary canvas. */
export function drawPlain(ctx: CanvasRenderingContext2D, place: Place, width: number, height: number, veil: number, data: Float32Array, front: number) {
  const { cx, cy, radius } = place
  ctx.save()
  ctx.globalAlpha = veil
  const back = ctx.createLinearGradient(0, 0, 0, height)
  back.addColorStop(0, '#2c3236')
  back.addColorStop(.6, '#3a3f3a')
  back.addColorStop(1, '#2b3020')
  ctx.fillStyle = back
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1
  const water = ctx.createRadialGradient(cx - radius * .1, cy + radius * .25, radius * .1, cx, cy, radius)
  water.addColorStop(0, '#8b979a')
  water.addColorStop(.7, '#4d5a5e')
  water.addColorStop(.93, '#22292c')
  water.addColorStop(1, '#b9c6ca')
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fillStyle = water
  ctx.fill()
  ctx.globalCompositeOperation = 'lighter'
  const byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2))
  for (let i = 0; i < data.length; i += STRAND) {
    if (data[i + 4] > front) continue
    const a = toPage(place, [data[i], data[i + 1]]), b = toPage(place, [data[i + 2], data[i + 3]])
    const tone = (g: number) => `rgba(${byte(data[i + 8] * 5)}, ${byte(data[i + 9] * 5)}, ${byte(data[i + 10] * 5)}, ${Math.min(1, g * .3).toFixed(3)})`
    const line = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
    line.addColorStop(0, tone(data[i + 6]))
    line.addColorStop(1, tone(data[i + 7]))
    ctx.strokeStyle = line
    ctx.lineWidth = Math.max(1, data[i + 11] * radius * 2.4)
    ctx.beginPath()
    ctx.moveTo(a[0], a[1])
    ctx.lineTo(b[0], b[1])
    ctx.stroke()
  }
  ctx.restore()
}
