import { Body } from 'astronomy-engine'
import { project, type View } from './camera'
import type { Field } from './field'
import { bodyAt, direction, horizontal, rotate, starVector, type Sky, type Vec } from './model'
import { chinese, orion, western } from './patterns'
import type { Visit } from './visits'
import { northPole, poleStar } from './precession'
import { pick } from './targets'
import { skyInk } from './ink'
import { drawSeason, SkyLines } from './skyLines'
import { ease, newest, oldest, type Options, type Waypoint } from './tour'

type Point = { x: number; y: number }
const circle = (ctx: CanvasRenderingContext2D, p: Point, r: number) => {
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, 2 * Math.PI)
}
const cycle = Array.from({ length: 321 }, (_, i) => northPole(oldest + ((newest - oldest) * i) / 320))

function polePath(c: CanvasRenderingContext2D, dots: Point[], colour: string, fadeEnd: boolean) {
  // Fade out through several dashes. A single stroke keeps the dash phase
  // continuous, and the small mismatch of the two endpoints stays physical.
  const [a, b] = [dots[0], dots[fadeEnd ? 34 : Math.floor(dots.length * 0.41)]]
  const ramp = c.createLinearGradient(a.x, a.y, b.x, b.y)
  ramp.addColorStop(0, colour + '00')
  ramp.addColorStop(0.45, colour + '60')
  ramp.addColorStop(1, colour)
  const stroke = (from: number, to: number, style: string | CanvasGradient, offset: number) => {
    c.beginPath()
    c.lineDashOffset = -offset
    c.strokeStyle = style
    c.moveTo(dots[from].x, dots[from].y)
    for (let i = from + 1; i <= to; ++i) {
      const p = dots[i], q = dots[i - 1]
      c.lineTo(p.x, p.y)
      offset += Math.hypot(p.x - q.x, p.y - q.y)
    }
    c.stroke()
    return offset
  }
  const end = dots.length - 1
  if (fadeEnd) {
    const u = dots[end], v = dots[end - 34]
    const other = c.createLinearGradient(u.x, u.y, v.x, v.y)
    other.addColorStop(0, colour + '00')
    other.addColorStop(0.45, colour + '60')
    other.addColorStop(1, colour)
    const first = stroke(0, 34, ramp, 0)
    const mid = stroke(34, end - 34, colour, first)
    stroke(end - 34, end, other, mid)
  } else stroke(0, end, ramp, 0)
  c.lineDashOffset = 0
}

export class Annotations {
  readonly pick = pick
  private context: CanvasRenderingContext2D
  orbit?: { right: number; bottom: number }
  private pen = new SkyLines()
  get drawing() {
    return this.pen.drawing
  }
  resume(pause: number) {
    this.pen.resume(pause)
  }
  private used = false
  constructor(
    private canvas: HTMLCanvasElement,
    private english: boolean,
    private currentYear: number,
  ) {
    this.context = canvas.getContext('2d')!
  }
  resize(w: number, h: number) {
    const ratio = Math.min(devicePixelRatio || 1, 2.5)
    this.canvas.width = Math.round(w * ratio)
    this.canvas.height = Math.round(h * ratio)
    this.context.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.used = false
  }
  draw(sky: Sky, view: View, field: Field, p: Waypoint, options: Options, opacity: number, mark?: Point, time?: number, textArea?: Float32Array, visit?: Visit) {
    const c = this.context,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight,
      tall = w / h < 0.9
    const seasons = p.step === 'seasons',
      free = p.step === 'free'
    const lines = free && options.lines && bodyAt(sky, Body.Sun).alt < -7
    if (!seasons) this.pen.reset()
    if (this.used) c.clearRect(0, 0, w + 1, h + 1)
    this.used = false
    if (opacity <= 0 || (!seasons && !lines && p.step !== 'ages' && p.step !== 'south' && !mark && visit !== 'padua')) return
    this.used = true
    c.save()
    c.font = '500 ' + (h < 505 ? 12 : tall ? 13 : 14) + 'px system-ui, sans-serif'
    c.textBaseline = 'middle'
    c.lineWidth = 0.9
    const label = (text: string, x: number, y: number, k: number, align: CanvasTextAlign = 'left') => {
      c.save()
      c.fillStyle = '#ffeac8'
      c.shadowColor = '#070510'
      c.shadowBlur = 7
      c.textAlign = align
      c.globalAlpha = k * opacity
      // Keep a small gutter when an arc passes behind lettering.
      // Only remove ink from the annotation layer, leaving the sky intact.
      c.save()
      c.shadowBlur = 0
      c.globalCompositeOperation = 'destination-out'
      c.lineJoin = 'round'
      c.lineWidth = 3.3
      c.strokeStyle = '#000'
      c.strokeText(text, x, y)
      c.restore()
      c.fillText(text, x, y)
      c.restore()
    }
    const ring = (q: Point, r: number, k: number) => {
      c.globalAlpha = opacity * k
      c.strokeStyle = '#fbdba6'
      circle(c, q, r)
      c.stroke()
    }
    const locate = (icrs: Vec) => {
      const d = horizontal(rotate(sky.rotation, icrs))
      const q = project(view, w / h, d.ray)
      return { x: q.x * w, y: q.y * h, alt: d.apparent }
    }
    const star = (hip: number) => locate(starVector(sky, field.find(hip)))
    const sketch = (ra: number) => (x: number, y: number) => locate(direction(x / 10 - ra, -y / 10))
    if (seasons) {
      const paper = { c, w, h, en: this.english, text: textArea, orbit: this.orbit, star, label, sketch }
      for (const layer of this.pen.layers(p.day, options.western, time)) drawSeason(paper, layer, opacity)
    }
    if (p.step === 'south') {
      const q = star(11767)
      if (q.alt > 0) {
        const k = ease(q.alt / 0.55)
        ring(q, 8, k * 0.83)
        label(this.english ? 'Polaris' : '北极星', q.x + 13, q.y - (q.alt < 6 ? 11 : 0), k)
      }
      if (p.lat < -23) {
        const k = ease((-p.lat - 23) / 13)
        for (const [ra, dec, zh, en] of [
          [186.6, -60, '南十字', 'Crux'],
          [80.9, -69.75, '大麦哲伦云', 'Large Magellanic Cloud'],
          [13.2, -72.8, '小麦哲伦云', 'Small Magellanic Cloud'],
        ] as const) {
          const a = locate(direction(-ra, dec)),
            offset = h * (dec === -60 ? 0.052 : 0.066)
          const name = this.english ? en : zh
          if (a.alt < 6 || a.x < 0 || a.x > w || a.y < 0.18 * h || a.y + offset > 0.83 * h) continue
          const edge = c.measureText(name).width / 2 + 10
          const byPine = a.x > w * 0.76 && a.y + offset > 0.66 * h
          label(name, Math.max(edge, Math.min(w - edge, a.x)), a.y + (byPine ? -1.15 : 1) * offset, k * 0.9, 'center')
        }
      }
    }
    if (p.step === 'ages') {
      const at = locate(northPole(p.year))
      c.lineWidth = 0.95
      c.setLineDash([2.4, 3.3])
      c.globalAlpha = 0.49 * opacity
      polePath(c, cycle.map(locate), '#e4dad2', true)
      c.setLineDash([])
      c.globalAlpha = 0.86 * opacity
      c.lineWidth = 1.27
      // Trace back towards the starting epoch, never past it.
      const span = Math.max(-6100, Math.min(6100, this.currentYear - p.year))
      if (Math.abs(span) > 10) {
        c.globalAlpha *= ease(Math.abs(span) / 640)
        polePath(c, Array.from({length: 72}, (_, j) => locate(northPole(p.year + span * (1 - j / 71)))), '#ffd18e', false)
      }
      c.lineWidth = 0.95
      c.globalAlpha = opacity
      c.fillStyle = '#ffcf81'
      circle(c, at, 2.25)
      c.fill()
      ring(at, 6, 0.8)
      const object = poleStar(p.year)
      if (object) {
        const q = star(object.hip)
        const left = q.x > w * 0.74 || object.hip === 11767
        ring(q, 10, 0.54)
        label(
          this.english ? object.en : object.zh,
          q.x + (left ? -16 : 16),
          q.y + 1,
          0.96,
          left ? 'right' : 'left',
        )
      }
      const nearby = object && star(object.hip)
      const name = this.english ? 'North celestial pole' : '北天极'
      const half = c.measureText(name).width / 2 + 9
      const below = nearby && Math.abs(nearby.y - at.y) > 8 ? nearby.y < at.y : at.y < h * 0.5
      const dx = view.x * w - at.x
      const shift = Math.min(half * 0.95, Math.abs(dx) * 0.41) * Math.sign(dx)
      const x = Math.max(half, Math.min(w - half, at.x + shift))
      label(name, x, at.y + (below ? 31 : -29), 0.91, 'center')
    }
    if (visit === 'padua' && !mark) {
      const jupiter = project(view, w / h, bodyAt(sky, Body.Jupiter).ray)
      const q = { x: jupiter.x * w, y: jupiter.y * h }
      if (q.x > 12 && q.x < w - 12 && q.y > 62 && q.y < 0.78 * h) {
        ring(q, 11, 0.87)
        const left = q.x > w - 80
        label(this.english ? 'Jupiter' : '木星', q.x + (left ? -17 : 17), q.y, 0.95, left ? 'right' : 'left')
      }
    }
    if (lines) {
      // Rank on angular proximity to the optical axis, then fade before
      // reaching the edge. No labels or connecting segments below ground.
      // Reserve the area of the date note even before React mounts it.
      const remote = free && (sky.time.date.getUTCFullYear() < 1900 || sky.time.date.getUTCFullYear() > 2100)
      const captioned: { x: number; y: number; half: number }[] = []
      const shapes = (options.western ? visit === 'sydney' ? [orion] : western : chinese)
        .map(v => {
          const q = star(v.anchor)
          const dx = (q.x / w - view.x) / (tall ? 0.485 : 0.265),
            dy = (q.y / h - 0.46) / 0.424
          return { v, q, d: Math.hypot(dx, dy) }
        })
        .filter(v => v.q.alt > 6 && v.q.x > 8 && v.q.x < w - 8 && v.d < 1.08)
        .sort((a, b) => a.d - b.d)
      for (const [i, { v, q, d }] of shapes.slice(0, 3).entries()) {
        // Crossfade neighbours near a boundary without popping the third
        // outline on and off. Keep the space occupied by the text clear.
        const next = shapes[3]
        const fade = next && i > 0 ? ease((next.d - d) / 0.19) : 1
        const k = (1 - ease((d - 0.62) / 0.46)) * fade
        if (k < 0.025) continue
        if (visit === 'sydney' && v === orion) skyInk(c, sketch(84), k * opacity, 1, tall, false)
        c.globalAlpha = k * 0.51 * opacity
        c.strokeStyle = '#ffe5be'
        c.lineWidth = 0.84
        c.beginPath()
        let y = q.y,
          top = q.y,
          segments = 0
        for (const path of v.paths) {
          let last: Point | undefined
          for (const hip of path) {
            const a = star(hip)
            if (a.alt < 4 || a.y > h * 0.79) {
              last = undefined
              continue
            }
            y = Math.max(y, a.y)
            top = Math.min(top, a.y)
            if (last) {
              const n = Math.hypot(last.x - a.x, last.y - a.y)
              const dx = ((last.x - a.x) * 3) / n,
                dy = ((last.y - a.y) * 3) / n
              if (n > 7 && n < h * 0.48) {
                segments++
                c.moveTo(last.x - dx, last.y - dy)
                c.lineTo(a.x + dx, a.y + dy)
              }
            }
            last = a
          }
        }
        c.stroke()
        if (!segments) continue
        const text = this.english ? v.en : v.zh,
          half = c.measureText(text).width / 2
        const x = Math.min(w - half - 10, Math.max(q.x, half + 10))
        const gap = h < 510 ? 16 : 21
        const row = [y + gap, top - gap, q.y + gap].find(row => {
          if (row > h * 0.769 || row < 80 || row > h - (h < 510 ? 76 : 138)) return false
          if (remote && row < (h < 510 ? 128 : 174) && x - half < 490) return false
          if (mark && Math.abs(x - w * mark.x) < half + 16 && Math.abs(row - h * mark.y) < 19) return false
          return !captioned.some(v => Math.abs(v.y - row) < 20 && Math.abs(v.x - x) < half + v.half + 12)
        })
        if (row === undefined) continue
        captioned.push({ x, y: row, half })
        label(text, x, row, k * 0.97, 'center')
      }
    }
    if (mark) ring({ x: w * mark.x, y: h * mark.y }, 10, 0.92)
    c.restore()
  }
}
