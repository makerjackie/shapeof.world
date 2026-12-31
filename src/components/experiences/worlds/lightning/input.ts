import { clamp, tips, type Layout, type Point } from './model'
import { walkerX, walkerZ, project, personScale, type Lens } from './view'
import type { Storm } from './storm'
import { clearing, landing } from './places'

export type Grab = 'rod' | 'tree' | 'person'
type Grip = {
  id: number
  at: Point
  target?: Grab
  layout: Layout
  progress: number
  running: boolean
  moved: boolean
  opening: number
}
const grabs: Grab[] = ['rod', 'tree', 'person']

export function pick(l: Lens, layout: Layout, point: Point) {
  let target: Grab | undefined,
    best = Infinity
  for (const p of tips(layout)) {
    if (p.site === 'tower') continue
    const actor = p.site === 'person'
    const top = actor ? project(l, { x: walkerX(l, p.x), y: p.y * personScale(l) }, walkerZ) : project(l, p)
    const bottom = actor ? project(l, { x: 0, y: 0 }, walkerZ).y : p.site === 'tree' ? top.y + l.v * p.y * 0.89 : l.ground
    const r = p.site === 'tree' ? Math.max(26, l.v * 7.5) : 24
    const d = Math.hypot(top.x - point.x, Math.max(0, top.y - point.y, point.y - bottom))
    if (d < r && d < best) {
      best = d
      target = p.site as Grab
    }
  }
  return target
}

export class Input {
  private fingers = new Map<number, Point>()
  private span = 0
  private gap = 0
  private grip?: Grip
  private chosen: Grab = 'rod'
  private events = new AbortController()
  constructor(
    private canvas: HTMLCanvasElement,
    private world: Storm,
  ) {
    const opts = { signal: this.events.signal }
    canvas.addEventListener('pointerdown', this.down, opts)
    canvas.addEventListener('pointermove', this.move, opts)
    canvas.addEventListener('pointerup', this.release, opts)
    canvas.addEventListener('pointercancel', this.release, opts)
    canvas.addEventListener('lostpointercapture', this.release, opts)
    canvas.addEventListener('keydown', this.key, opts)
    canvas.addEventListener(
      'focus',
      () => {
        if (canvas.matches(':focus-visible')) world.focus(this.chosen)
      },
      opts,
    )
    canvas.addEventListener('blur', () => world.focus(), opts)
  }
  reset() {
    this.fingers.clear()
    this.grip = undefined
    this.cursor()
  }
  private local(e: PointerEvent) {
    const box = this.canvas.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  private cursor(p?: Point) {
    const w = this.world,
      phase = w.m.phase
    this.canvas.style.cursor =
      phase === 'clear'
        ? 'default'
        : phase === 'thunder'
          ? 'crosshair'
          : phase === 'cloud' ||
              phase === 'charge' ||
              phase === 'shelter' ||
              (phase === 'reach' && p && pick(w.lens, w.layout, p))
            ? 'grab'
            : 'ew-resize'
  }
  private between() {
    const [a, b] = this.fingers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  private down = (e: PointerEvent) => {
    const w = this.world,
      m = w.m
    if (e.button !== 0 || m.phase === 'clear' || (this.grip && m.phase !== 'cloud' && m.phase !== 'charge')) return
    const at = this.local(e)
    this.canvas.setPointerCapture(e.pointerId)
    if (w.keys) w.focus()
    this.fingers.set(e.pointerId, at)
    if (this.fingers.size > 1) {
      if (m.phase === 'cloud') w.go('charge', true)
      this.span = this.between()
      this.gap = m.opening
      return
    }
    if (m.phase === 'thunder') {
      w.strike(landing(w.lens.width, w.lens.height, at))
      return
    }
    w.interrupt()
    const target = m.phase === 'reach' ? pick(w.lens, w.layout, at) : undefined
    this.grip = {
      at,
      id: e.pointerId,
      layout: w.layout,
      progress: m.progress,
      moved: false,
      running: w.playing,
      target,
      opening: m.opening,
    }
    if (target) this.chosen = target
    w.grab(target)
    this.canvas.style.cursor = 'grabbing'
  }
  private move = (e: PointerEvent) => {
    const p = this.local(e),
      g = this.grip,
      w = this.world,
      { m, lens: l } = w
    if (!g) {
      this.cursor(p)
      return
    }
    if (!this.fingers.has(e.pointerId)) return
    this.fingers.set(e.pointerId, p)
    if (this.fingers.size > 1) {
      g.moved = true
      w.spread(this.gap + ((this.between() - this.span) / Math.min(l.width, l.height)) * 1.67, 0)
      return
    }
    if (e.pointerId !== g.id) return
    const dx = p.x - g.at.x,
      dy = p.y - g.at.y
    if (!g.moved && Math.hypot(dx, dy) < 3) return
    g.moved = true
    if (m.phase === 'cloud') w.go('charge', true)
    if (m.phase === 'charge') {
      const opening = Math.max(0.42, g.opening) + (Math.abs(dx) / l.width) * 1.8
      w.spread(opening, clamp((-dy / l.height) * 4.2))
    } else if (m.phase === 'shelter') w.walk(p)
    else if (g.target) w.moveThing(g.layout, g.target, dx / l.v, dy / l.v)
    else {
      const delta = Math.abs(dx) >= Math.abs(dy) ? dx / l.width : dy / l.height
      w.seek(g.progress + delta * (m.phase === 'repeat' ? 1.16 : 1.52))
    }
  }
  private release = (e: PointerEvent) => {
    if (!this.fingers.delete(e.pointerId)) return
    const g = this.grip,
      w = this.world
    if (!g || this.fingers.size > 0) return
    this.grip = undefined
    this.cursor(this.local(e))
    const phase = w.m.phase
    if (phase === 'cloud') w.go('charge')
    else if (phase === 'charge') {
      if (!g.moved) w.stir()
    } else if (phase === 'shelter') {
      const v = clearing(w.lens.width, w.lens.height)
      w.takeShelter(v.near(v.ground(this.local(e)), !g.moved))
    } else w.release(g.target, g.moved, g.running, g.progress)
  }
  private key = (e: KeyboardEvent) => {
    const w = this.world,
      { m } = w,
      k = e.key
    if (e.metaKey || e.altKey || e.ctrlKey) return
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ', '1', '2', '3', 'Home', 'End'].includes(k)) return
    const dx = +(k === 'ArrowRight') - +(k === 'ArrowLeft'),
      dy = +(k === 'ArrowDown') - +(k === 'ArrowUp'),
      enter = k === 'Enter' || k === ' '
    if (m.phase === 'clear' || (m.phase === 'cloud' && !enter && !dy)) return
    e.preventDefault()
    if (enter && e.repeat) return
    if (m.phase === 'cloud') w.go('charge')
    else if (m.phase === 'charge') w.stir()
    else if (m.phase === 'shelter') w.nextSpot(dx || dy || 1)
    else if (m.phase === 'thunder') w.listenAt(dx, dy, k)
    else if (m.phase === 'reach') {
      if (['1', '2', '3'].includes(k)) this.chosen = grabs[Number(k) - 1]
      else if (enter) w.repeat()
      else if (dx || dy) {
        w.moveThing(w.layout, this.chosen, dx * 2, dy * 2)
        w.release(this.chosen, true, false, 0)
      }
    } else if (enter) w.toggle()
    else w.seek(k === 'Home' ? 0 : k === 'End' ? 1 : m.progress + (dx || -dy) * (e.shiftKey ? 0.01 : 0.075))
    w.focus(this.chosen)
  }
  dispose() {
    this.events.abort()
  }
}
