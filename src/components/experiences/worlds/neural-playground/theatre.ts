/** Runs the picture: which mode is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import type { Act, Page } from './act'
import { Apart } from './apart'
import { Boards } from './boards'
import { Engine } from './engine'
import { Hill } from './hill'
import { Learn } from './learn'
import { Learner } from './learner'
import type { Size } from './net'
import type { PaintingId } from './pictures'
import { Fill, Stage } from './stage'
import { around, clamp, frame, mix, RAD, still, type Hand, type View } from './view'

export { still }
export const MODES = ['learn', 'hill', 'parts', 'test', 'play'] as const
export type ModeId = (typeof MODES)[number]
export type Live = {
  mode: ModeId
  /** In `learn`: false while the title stands beside the picture, true once the mistakes stand up. */
  opened: boolean
  playing: boolean
  /** In `hill`: how long a step is, as a power of ten. */
  stride: number
  /** In `parts`: how many pieces are laid on, and the piece picked, or -1. */
  laid: number
  pick: number
  /** In `test`: what is hidden from it. */
  hide: 'eye' | 'pearl' | 'few' | 'mine'
  /** In `play`: what it copies, and how large it is. */
  copy: PaintingId | 'mine'
  size: Size
  hand: Hand
  still: boolean
}
export type Files = { fast: string; plain: string; hill: string }

export class Theatre {
  readonly stage: Stage
  readonly learner: Learner
  readonly learn: Learn
  readonly hill: Hill
  readonly parts: Apart
  readonly test: Boards
  readonly play: Boards
  readonly camera = new T.PerspectiveCamera(30, 1, 0.05, 400)
  readonly page: Page = { wide: 1, tall: 1, narrow: false, free: { left: 0, right: 1, top: 0.12, bottom: 0.85 }, bare: false, light: false }
  onTick: (delta: number) => void = () => {}
  onPicture: (c: HTMLCanvasElement) => void = () => {}
  /** Where the names of the two boards belong, in pixels of the page; null when there are none. */
  onNames: (at: { x: number; y: number }[] | null) => void = () => {}
  readonly bytes: Promise<ArrayBuffer>
  private act: Act
  private waiting: Act | null = null
  private dark = new Fill('varying vec2 vUv; void main() { gl_FragColor = vec4(vec3(.0012, .0015, .0024), 1.); }', {})
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private climbs = 0
  private eye = { at: new T.Vector3(), yaw: 0, pitch: 0, far: 6, fov: 30, x: 0, y: 0 }
  private placed = false
  private watch: ResizeObserver
  private seconds = 0
  private seen = ''
  private idle = 0
  private measured = 0
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live) {
    this.page.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.bytes = fetchBytes(files.fast).then(b => WebAssembly.validate(b) ? b : fetchBytes(files.plain))
    this.stage = new Stage(canvas); this.learner = new Learner(this.bytes)
    this.learn = new Learn(this.stage, this.learner, c => this.onPicture(c)); this.hill = new Hill(this.stage, this, files.hill); this.parts = new Apart(this.stage, files.hill); this.test = new Boards(this.stage, this.learner, this.engine(), 'test'); this.play = new Boards(this.stage, this.learner, this.engine(), 'play'); this.act = this.actFor(live.mode)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.fit(); this.stopHands = this.hands()
  }
  start() {
    this.act.enter(this.live, this.page); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.beat(now) }
    this.raf = requestAnimationFrame(loop)
  }
  engine() { return this.bytes.then(b => Engine.open(b)) }
  private actFor(mode: ModeId): Act { return this[mode] }
  private sharpen(by: number) { this.quality = clamp(this.quality * by, 0.35, 1); this.counted = 0; this.slow = 0; const { placed } = this; this.fit(); this.placed = placed }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    Object.assign(this.page, { wide: box.width, tall: box.height, narrow: box.width < 720 || box.width / box.height < 0.9 })
    const budget = (this.page.light ? 1.2e6 : 3.2e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.5, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio); this.placed = false
  }
  private beat(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || delta, delta, 0.05); this.counted++
    if (this.counted > 90 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.36) this.sharpen(0.75)
    else if (this.counted > 300 && this.slow < 0.0178 && this.quality < 1 && this.climbs < 3) { this.climbs++; this.sharpen(1 / 0.75) }
    this.onTick(delta); this.paint(delta)
  }

  /** The part of the page that no words, strip, card or bar covers, however long the words are in this language. */
  private measure(delta: number) {
    this.measured -= delta; if (this.measured > 0 && this.placed) return; this.measured = 0.15; const root = this.host.parentElement, box = this.host.getBoundingClientRect(); if (!root || !box.height) return
    const find = (name: string) => { const r = root.querySelector(name)?.getBoundingClientRect(); return r?.height ? r : undefined }, y = (v: number) => (v - box.top) / box.height, x = (v: number) => (v - box.left) / box.width
    const words = find('.wk-title'), card = find('.wk-card'), bar = find('.np-bar') ?? find('.wk-transport') ?? find('.wk-modes'), strip = find('.wk-tabs'), gap = 12 / box.height, p = this.page; p.bare = !words
    p.free = p.narrow ? { left: 0, right: 1, top: words ? Math.min(0.6, y(words.bottom) + gap) : 0.1, bottom: (card ?? bar) ? y((card ?? bar)!.top) - gap : 0.86 } : { left: words ? Math.min(0.42, x(words.right) + 0.012) : 0, right: card ? x(card.left) - 0.012 : 1, top: strip ? y(strip.bottom) + gap : 0.08, bottom: bar ? y(bar.top) - gap : 1 }
  }

  private target: ReturnType<typeof frame> | null = null
  private key = ''
  private aim(v: View) { const key = JSON.stringify([v.yaw, v.pitch, v.fov, v.room.map(r => r.toFixed(3)), v.points[0].toArray(), v.points.at(-1)!.toArray(), this.page.wide, this.page.tall]); if (key !== this.key || !this.target) { this.key = key; this.target = frame(v, this.page.wide / this.page.tall) } return this.target }
  paint(delta: number, now = false) {
    const { live: l, camera, eye, stage, page } = this, wanted = this.actFor(l.mode)
    // Another mode is another room: the picture goes dark for a moment in between.
    if (wanted !== this.act) { if (this.waiting !== wanted) { this.waiting = wanted } stage.fade -= delta / 0.22; if (stage.fade <= 0 || l.still) { stage.fade = 0; this.act.leave(); this.act = wanted; this.waiting = null; this.act.enter(l, page); this.placed = false } }
    const act = this.act; let busy = act.step(delta, l, page, stage) || now || !this.placed
    if (!act.ready) { stage.fade = 0; stage.show(new T.Scene(), camera, this.dark); return }
    if (wanted === act) stage.fade = Math.min(1, stage.fade + delta / 0.5); if (stage.fade < 1) busy = true
    if (!l.still) this.seconds += delta
    const cut = now || !this.placed || l.still; this.measure(delta); const v = act.view(l, page), f = this.aim(v), k = cut ? 1 : 1 - Math.exp(-3 * delta), h = l.hand; this.placed = true
    eye.at.lerp(f.at, k); eye.yaw = mix(eye.yaw, v.yaw * RAD, k); eye.pitch = mix(eye.pitch, v.pitch * RAD, k); eye.far = mix(eye.far, f.far, k); eye.fov = mix(eye.fov, v.fov, k); eye.x = mix(eye.x, f.x, k); eye.y = mix(eye.y, f.y, k)
    const t = v.turn ?? [-0.9, 0.9, -0.5, 0.7]; h.yaw = clamp(h.yaw, t[0], t[1]); h.pitch = clamp(h.pitch, t[2], t[3])
    camera.fov = eye.fov; camera.aspect = page.wide / page.tall; camera.position.copy(around(eye.at, eye.yaw + h.yaw, clamp(eye.pitch + h.pitch, -1.45, 1.45), eye.far / h.zoom)); camera.lookAt(eye.at)
    camera.setViewOffset(page.wide, page.tall, (-eye.x * page.wide) / 2, (eye.y * page.tall) / 2, page.wide, page.tall); camera.updateMatrixWorld()
    this.onNames(act instanceof Boards && stage.fade > 0.5 ? act.names.map(n => { const p = this.spot.copy(n).project(camera); return { x: ((p.x + 1) / 2) * page.wide, y: ((1 - p.y) / 2) * page.tall } }) : null)
    film({ camera, live: l, theatre: this, act, stage, delta, seconds: this.seconds })
    const seen = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, this.canvas.width].map(x => x.toFixed(4)).join()
    if (!busy && !('__film' in globalThis) && seen === this.seen && ++this.idle > 8) return
    if (busy || seen !== this.seen) this.idle = 0; this.seen = seen; stage.show(act.scene, camera, act.room)
  }

  private spot = new T.Vector3()
  private ray = new T.Raycaster()
  private cast(e: { clientX: number; clientY: number }) { const box = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera); return this.ray.ray }
  private hands() {
    const { canvas, live } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0, moved = 0, taken = false
    const press = (e: PointerEvent) => { canvas.setPointerCapture(e.pointerId); if (down.size === 0) { moved = 0; taken = this.act.press?.(this.cast(e), live) ?? false } down.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) { canvas.style.cursor = this.act.cursor?.(this.cast(e), live) ?? 'grab'; return }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY }); const dx = e.clientX - before.x, dy = e.clientY - before.y; moved += Math.abs(dx) + Math.abs(dy)
      if (taken) { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.act.drag?.(this.cast(q), live); return }
      const h = live.hand; if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) h.zoom = clamp((h.zoom * d) / gap, 0.75, 2.6); gap = d; return }
      h.yaw -= dx * 0.0042; h.pitch += dy * 0.0036
    }
    const lift = (e: PointerEvent) => { if (!down.delete(e.pointerId)) return; gap = 0; if (down.size === 0) { this.act.lift?.(this.cast(e), live, e.type === 'pointerup' ? moved : 99); taken = false } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); live.hand.zoom = clamp(live.hand.zoom * Math.exp(-e.deltaY * 0.0012), 0.75, 2.6) }
    const hold = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('touchmove', hold, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('touchmove', hold) }
  }

  snapshot(): string | null { try { this.paint(1 / 60, true); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.learner.dispose(); this.learn.dispose(); this.hill.dispose(); this.parts.dispose(); this.test.dispose(); this.play.dispose(); this.dark.dispose(); this.stage.dispose() }
}
function fetchBytes(url: string) { return fetch(url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error(url))) }
