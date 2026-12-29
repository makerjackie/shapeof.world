import { clamp } from './model'
import { bridges, dragon, group, orion, type Pattern } from './patterns'
import { ease } from './tour'
import { skyInk } from './ink'

type Layer = { figures: Pattern[]; ink: number; opacity: number }
export type Plot = { x: number; y: number; alt: number }
export type TraceStar = (id: number) => Plot

/** Keep the in-progress pen position when a drag reverses direction.
 * The same stars move every night, but the pen only restarts on a new set. */
export class SkyLines {
  private started = 0
  private previous?: Layer
  private live?: Layer
  drawing = false
  reset() {
    this.live = this.previous = undefined
    this.drawing = false
  }
  resume(pause: number) {
    this.started += pause
  }
  layers(day: number, western: boolean, time?: number) {
    const figures = group(day, western)
    if (time === undefined) {
      this.reset()
      this.live = { figures, ink: 1, opacity: 1 }
      return [this.live]
    }
    if (this.live?.figures !== figures) {
      if (this.live && this.live.ink > 0) this.previous = this.live
      // A rapid second crossing should not brighten the fading shapes again.
      if (!this.previous || this.live?.ink) this.started = time
      this.live = { figures, ink: 0, opacity: 1 }
    }
    const elapsed = time - this.started
    this.drawing = elapsed < 1500
    if (this.previous && elapsed < 240) return [{ ...this.previous, opacity: 1 - ease(elapsed / 240) }]
    this.previous = undefined
    this.live.ink = clamp((elapsed - 240) / 1260, 0, 1)
    return [this.live]
  }
}

// The short, bright leading edge travels from one star to the next.
// In a tight cluster shorten the gap at the ends instead of moving stars.
function line(c: CanvasRenderingContext2D, a: Plot, b: Plot, progress: number, width: number, bridge: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
  if (d < 0.65 || progress <= 0) return
  const inset = Math.min(0.113, 2.7 / d)
  const end = inset + (1 - 2 * inset) * progress
  const bend = bridge ? -0.28 * end * (1 - end) : 0
  const x = a.x + end * dx - bend * dy, y = a.y + end * dy + bend * dx
  c.beginPath()
  c.moveTo(a.x + inset * dx, a.y + inset * dy)
  if (bridge) {
    const t = end / 2
    c.quadraticCurveTo(a.x + t * (dx + 0.28 * dy), a.y + t * (dy - 0.28 * dx), x, y)
  } else c.lineTo(x, y)
  c.lineWidth = width + 1.6
  c.strokeStyle = '#180f1d50'
  c.stroke()
  c.lineWidth = width
  c.strokeStyle = bridge ? '#fcce84b0' : '#ffe0ab'
  c.stroke()
  if (progress < 1) {
    c.fillStyle = '#ffecd0'
    c.beginPath()
    c.arc(x, y, 0.91 + 0.43 * progress, 0, Math.PI * 2)
    c.fill()
  }
}

type Name = { x: number; y: number; half: number }
type Figure = { figure: Pattern; points: Plot[]; anchor: Plot; top: number; bottom: number }
type Paper = {
  c: CanvasRenderingContext2D
  w: number
  h: number
  en: boolean
  text?: Float32Array
  orbit?: { right: number; bottom: number }
  star: TraceStar
  sketch: (ra: number) => (x: number, y: number) => Plot
  label: (name: string, x: number, y: number, alpha: number, align: CanvasTextAlign) => void
}

export function drawSeason({ c, w, h, en, text, orbit, star, label, sketch }: Paper, layer: Layer, opacity: number) {
  const { figures, ink } = layer
  if (ink <= 0) return
  const tall = w / h < 0.9, short = h < 510
  const dragonNight = figures[0] === dragon[0]
  const cache = new Map<number, Plot>()
  const point = (hip: number) => {
    if (!cache.has(hip)) cache.set(hip, star(hip))
    return cache.get(hip)!
  }
  // Evaluate all positions before lettering so a later stroke never
  // runs through an earlier name. Stars below the ridge are not landmarks.
  const visible = (p: Plot) => p.alt > 4 && p.y < 0.801 * h && p.y > 0 && p.x > 0 && p.x < w
  const groups: Figure[] = figures.map(figure => {
    const points = figure.paths.flat().map(point).filter(visible)
    return {
      figure, points, anchor: point(figure.anchor),
      top: Math.min(...points.map(p => p.y)),
      bottom: Math.max(...points.map(p => p.y)),
    }
  })
  const named: Name[] = []
  const sample: Array<{ x: number; y: number }> = [...cache.values()].filter(visible)
  const gap = short ? 14 : tall ? 16 : 19
  const lines = (shape: Pattern) => shape.paths.reduce((n, p) => n + p.length - 1, 0)
  const weight = figures.map(f => 2 + Math.sqrt(lines(f) * 2))
  let remaining = ink * weight.reduce((a, b) => a + b, 0)
  const entered: number[] = []
  c.save()
  c.lineCap = 'round'
  if (dragonNight || figures[0] === orion)
    skyInk(c, sketch(dragonNight ? 280 : 84), opacity * layer.opacity, ink, tall, dragonNight)
  for (const [i, {figure}] of groups.entries()) {
    const part = clamp(remaining / weight[i], 0, 1)
    entered.push(part)
    remaining -= weight[i]
    const link = dragonNight && i <= bridges.length && i > 0 ? bridges[i - 1] : undefined
    let budget = part * (lines(figure) + Number(!!link))
    const paths = link ? [link, ...figure.paths] : figure.paths
    for (const path of paths) {
      for (let j = 1; j < path.length; ++j) {
        const a = point(path[j - 1]), b = point(path[j])
        const progress = clamp(budget--, 0, 1)
        if (!visible(a) || !visible(b) || Math.hypot(a.x - b.x, a.y - b.y) > h * 0.51) continue
        for (let k = 1; k < 5; ++k)
          sample.push({ x: a.x + (b.x - a.x) * k / 5, y: a.y + (b.y - a.y) * k / 5 })
        const margin = Math.min(a.x, b.x, w - a.x, w - b.x, a.y, b.y, h * 0.801 - Math.max(a.y, b.y))
        const alpha = ease((Math.min(a.alt, b.alt) - 4) / 7) * ease(margin / 12)
        c.globalAlpha = (0.58 + 0.37 * Math.sin(Math.PI * part)) * alpha * opacity * layer.opacity
        line(c, a, b, progress, tall ? 0.95 : 1.03, link === path)
      }
    }
  }
  c.restore()
  const offset = (tall ? 1 : 0.93) * gap
  const place = (x: number, y: number, half: number) => {
    if (x - half < 9 || x + half > w - 9 || y < (short ? 60 : 73) || y > h * (short ? 0.734 : 0.787)) return false
    if (dragonNight && y > h * (short ? 0.675 : 0.731) && x + half > 0.63 * w) return false
    if (text && x - half < text[0] * w + 15 && y < text[2] * h + Math.max(19, 0.049 * h)) return false
    if (orbit && x - half < orbit.right + 13 && y < orbit.bottom + 12) return false
    if (named.some(v => Math.abs(v.x - x) < half + v.half + 9 && Math.abs(v.y - y) < 19)) return false
    return !sample.some(p => Math.abs(x - p.x) < half + 4 && Math.abs(y - p.y) < 10)
  }
  // Reserve positions even before their names light up. This keeps the
  // labels still while a figure is being drawn.
  for (const [i, { figure, anchor: q, top, bottom, points }] of groups.entries()) {
    if (!points.length || !visible(q)) continue
    const name = en ? figure.en : figure.zh
    const half = c.measureText(name).width / 2
    const side = half + 11, x = clamp(q.x, half + 10, w - half - 10)
    const lower = dragonNight && i % 2 === 0 && i < 6
    const above = [x, top - gap], below = [x, bottom + (dragonNight && i === 0 ? gap * 1.94 : gap)]
    const options = [
      ...(tall && dragonNight && i === 0 ? [[x + side, q.y - offset]] : []),
      lower ? below : above, lower ? above : below,
      [x - side, q.y], [x + side, q.y], [x, q.y - offset], [x, q.y + offset],
      [x - side, q.y - offset], [x + side, q.y - offset],
      [x - side, q.y + offset], [x + side, q.y + offset],
      [x, top - gap * 1.91], [x, bottom + gap * 1.91],
      [x - side * 1.5, q.y - offset], [x + side * 1.5, q.y + offset],
      [x - side * 1.75, top - gap], [x + side * 1.75, top - gap],
      [x - side * 1.75, bottom + gap], [x + side * 1.75, bottom + gap],
      [x - side, top - gap], [x + side, top - gap],
      [x - side, bottom + gap], [x + side, bottom + gap],
      [x - side, q.y + 2 * offset], [x + side, q.y + 2 * offset],
    ]
    const clear = (u: number, v: number) => (v < q.y || q.alt > 10) && place(u, v, half)
    let best = options.find(([u, v]) => clear(u, v))
    if (!best) {
      // Dense regions at phone scale sometimes leave room between two
      // anchors. Search nearby, starting on the closest ring.
      for (let r = 15; r <= 62 && !best; r += 6) {
        for (let j = 0; j < 24; j++) {
          const a = (j * Math.PI) / 12
          const u = x + r * Math.sin(a), v = q.y + r * Math.cos(a)
          if (clear(u, v)) {
            best = [u, v]
            break
          }
        }
      }
    }
    if (!best) continue
    const [u, v] = best
    named.push({ x: u, y: v, half })
    const k = ease((entered[i] - 0.4) / 0.6) * ease((q.alt - 4) / 6)
    const edge = ease(Math.min(q.x, w - q.x) / 17)
    if (k > 0) label(name, u, v, k * layer.opacity * edge * (i >= 7 ? 0.84 : 0.96), 'center')
  }
}
