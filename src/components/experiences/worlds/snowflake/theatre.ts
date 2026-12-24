/** Runs the picture: which view is on, how old the crystal is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Flake, Growers } from './flake'
import { Form } from './form'
import { Backdrop, Plate, type Pose } from './ice'
import { LIFE, MICRONS, SPAN, type Sky } from './life'
import { Stage } from './stage'

export type ModeId = 'watch' | 'grow' | 'inside' | 'arms' | 'fall'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = { mode: ModeId; age: number; playing: boolean; hand: Hand; still: boolean }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t

export class Theatre {
  readonly stage: Stage
  readonly growers = new Growers()
  readonly plate: Plate
  readonly backdrop = new Backdrop()
  readonly form: Form
  onTick: (delta: number) => void = () => {}
  flake: Flake
  opening = false
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private seconds = 0
  private light: boolean
  private closed = false
  private bare = false
  private reach = 12
  private lens = new T.Vector2()
  private pose: Pose = { turn: new T.Matrix3(), away: 7.6, x: 0, y: 0 }
  private watch: ResizeObserver
  private stopHands: () => void
  private spin = { yaw: 0, pitch: 0, zoom: 1 }

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live, sky: Sky) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 0); this.plate = new Plate(this.light ? 14 : 22); this.form = new Form(this.light ? 768 : 1280, false, !this.light)
    this.flake = new Flake(this.growers, [sky], SPAN)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.6e6 : 4e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.6, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio)
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || delta, delta, 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.growers.tick(); this.onTick(delta); this.paint(delta)
  }
  private paint(delta: number) {
    const l = this.live, f = this.flake, gl = this.stage.gl; if (this.closed) return
    this.seconds += delta; this.stage.fade = Math.min(1, this.stage.fade + delta / 0.9)
    f.age = Math.min(l.age, f.ready); const b = f.build(), want = Math.max(9, b.tip) * 1.06; this.reach = l.still ? want : mix(this.reach, want, 1 - Math.exp(-delta * 5))
    const s = this.spin, ease = 1 - Math.exp(-delta * 7); s.yaw += (l.hand.yaw - s.yaw) * ease; s.pitch += (l.hand.pitch - s.pitch) * ease; s.zoom += (l.hand.zoom - s.zoom) * ease
    const t = l.still ? 3 : this.seconds, half = Math.tan((13 * Math.PI) / 180), aspect = this.wide / this.tall; this.lens.set(half * aspect, half)
    const turn = new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.42 + 0.16 * Math.sin(t * 0.31) + s.pitch, 0.3 + 0.2 * Math.sin(t * 0.23 + 1) + s.yaw, 0.16 + t * 0.012, 'YXZ'))
    this.pose.turn.setFromMatrix4(turn)
    const size = this.narrow ? 0.86 * aspect : 0.86, unit = size * half
    this.pose.away = 1 / unit / s.zoom; this.pose.x = this.bare || this.narrow ? 0 : 0.3; this.pose.y = this.narrow ? (this.bare ? 0 : 0) : 0
    this.form.draw(gl, f.cells, f.age, 0.12, this.reach * 1.03)
    gl.setRenderTarget(this.stage.light); this.backdrop.uniforms.uTime.value = t; this.backdrop.draw(gl, this.lens, this.pose.x, this.pose.y)
    this.plate.uniforms.uThick.value = (b.thick * 0.42) / this.reach; this.plate.uniforms.uAge.value = Math.max(0.5, f.age); this.plate.draw(gl, this.form, this.pose, this.lens, this.reach, this.stage.light.height)
    film({ theatre: this, live: l, seconds: this.seconds, pose: this.pose })
    this.stage.show()
  }
  /** Width of the crystal, tip to tip, in millimetres. */
  get across() { return (this.flake.build().tip * 2 * MICRONS) / 1000 }

  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); c.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return
      if (held.size === 1) { l.hand.yaw = clamp(l.hand.yaw + ((e.clientX - was.x) / this.tall) * 2.4, -1.5, 1.5); l.hand.pitch = clamp(l.hand.pitch + ((e.clientY - was.y) / this.tall) * 2.4, -1.2, 1.6) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.7, 5); gap = d }
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0 }
    const wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * 0.0014), 0.7, 5) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel) }
  }
  snapshot() { this.paint(1e-4); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.flake.dispose(); this.growers.dispose(); this.form.dispose(); this.plate.dispose(); this.backdrop.dispose(); this.stage.dispose() }
}
export { LIFE }
