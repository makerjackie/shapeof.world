/** Runs the picture: the clock, the camera, the hand, and which place is on show. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { unpack } from './molecules'
import { crowds } from './palette'
import type { Frame, Live, ModeId, Place, View } from './place'
import { light, Press } from './press'
import { Copier } from './copier'
import { Crowd } from './crowd'
import { Factory } from './factory'
import { Street } from './street'
import { Whole } from './whole'
import { strain } from '~/lib/frame-pace'

export type Files = { road: string; crowd: string; ribosome: string; copier: string; body: string }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
export class Theatre {
  readonly press: Press
  readonly camera = new T.PerspectiveCamera(50, 1, 2, 4000)
  readonly places: Partial<Record<ModeId, Place>> = {}
  shown: ModeId; time = 0; veil = 0
  /** How far the visitor has turned the view and come closer. */
  readonly turn = { yaw: 0, pitch: 0, far: 1 }
  view: View | null = null
  /** Set by a film script to hold the camera. */
  held: View | null = null
  onTick: (dt: number) => void = () => {}
  private raf = 0; private last = 0; private ratio = 0; private slow = 1 / 60; private frame: Frame = { width: 1, height: 1, tall: false, small: false }
  private watch: ResizeObserver; private undo: (() => void)[] = []; private fingers = new Map<number, { x: number; y: number }>(); private taken = false; private want = { yaw: 0, pitch: 0, far: 1 }

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live) {
    this.press = new Press(canvas); this.shown = live.mode
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize(); this.place(live.mode)
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(name, f, o); this.undo.push(() => canvas.removeEventListener(name, f)) }
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e))
    on('wheel', e => { e.preventDefault(); this.want.far = clamp(this.want.far * Math.exp(e.deltaY * 0.0011), 0.45, 1.9) }, { passive: false })
    this.raf = requestAnimationFrame(this.run)
  }
  /** The neighbours stand behind every place in the watery part of the cell. */
  readonly crowd = new Crowd()
  private asked = false
  private async gather(url: string) {
    const all = await unpack(url), whole = Object.values(crowds).reduce((s, c) => s + c.share, 0), many = this.frame.small ? 1300 : 3600, rest = () => new Promise(r => setTimeout(r))
    while (!this.places[this.shown]?.ready) { if (this.gone) return; await rest() }
    for (const where of ['middle', 'back', 'front', 'fill'] as const) for (const [name, { share }] of Object.entries(crowds)) { if (this.gone) return; const list = all.get(name); if (!list) continue; this.crowd.add(name, list, Math.max(1, Math.round(many * share / whole * { middle: 0.3, back: 0.76, front: 0.16, fill: this.frame.small ? 0.6 : 0.3 }[where])), where); await rest() }
  }
  private gone = false
  private make(mode: ModeId): Place { const { files, frame, live } = this; return mode === 'make' ? new Factory(files.ribosome, frame, live.letters, this.crowd) : mode === 'copy' ? new Copier(files.copier, frame) : mode === 'whole' ? new Whole(files.body, frame, live) : new Street(files, frame, this.crowd) }
  place(mode: ModeId) { return this.places[mode] ??= this.make(mode) }
  get street() { return this.places.walk as Street | undefined }
  get copier() { return this.places.copy as Copier | undefined }
  get whole() { return this.places.whole as Whole | undefined }
  get factory() { return this.places.make as Factory | undefined }

  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2), small = Math.min(width, height) <= 520
    if (!this.ratio) this.ratio = small ? Math.min(dpr, 1.6) : clamp(dpr, 1.25, 1.6)
    this.frame = { width, height, tall: width / height < (width <= 720 ? 1.3 : 0.9), small }; this.press.resize(width, height, this.ratio)
  }
  private spot(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  private down(e: PointerEvent) { this.canvas.setPointerCapture(e.pointerId); const p = this.spot(e); this.fingers.set(e.pointerId, p); if (this.fingers.size === 1) this.taken = this.places[this.shown]?.down?.(p.x, p.y) ?? false; else if (this.taken) { this.places[this.shown]?.up?.(); this.taken = false } }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId), p = this.spot(e); if (!old) { if (e.pointerType === 'mouse') this.canvas.dataset.grab = String(this.places[this.shown]?.over?.(p.x, p.y) ?? false); return }
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.entries()].map(([id, v]) => id === e.pointerId ? p : v), [c, d] = [...this.fingers.values()]; this.want.far = clamp(this.want.far * Math.hypot(c.x - d.x, c.y - d.y) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.45, 1.9) }
    else if (this.taken) this.places[this.shown]?.move?.(p.x, p.y)
    else { this.want.yaw -= (p.x - old.x) * 0.0045; this.want.pitch = clamp(this.want.pitch + (p.y - old.y) * 0.0035, -0.75, 1) }
    this.fingers.set(e.pointerId, p)
  }
  private up(e: PointerEvent) { if (!this.fingers.delete(e.pointerId)) return; if (this.taken) { this.places[this.shown]?.up?.(); this.taken = false } }
  /** Back to where the place itself would stand. */
  straighten() { this.want.yaw = 0; this.want.pitch = 0; this.want.far = 1 }

  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run); const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now
    // Draw fewer pixels when the frames come slowly.
    this.slow = mix(this.slow, strain(dt), 0.04); if (this.slow > 1 / 32 && this.ratio > 1 && this.time > 4) { this.ratio = Math.max(1, this.ratio * 0.84); this.slow = 0; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    const { live, camera, frame, press } = this, fresh = this.place(live.mode); this.time += dt; light.uTime.value = this.time
    // One place goes under in haze before the next comes out of it.
    if (this.shown !== live.mode) { this.veil = Math.max(0, this.veil - dt * (live.still ? 99 : 3.4)); if (this.veil === 0 && fresh.ready) { this.shown = live.mode; this.view = null; this.straighten(); Object.assign(this.turn, this.want) } }
    else if (fresh.ready) this.veil = Math.min(1, this.veil + dt * (live.still ? 99 : 1.7))
    const now = this.places[this.shown]; if (!now?.ready) return
    if (now.moved) { now.moved = false; this.view = null; this.straighten(); Object.assign(this.turn, this.want) }
    const aim = now.aim(live, frame), k = 1 - Math.exp(-dt * 2.4), t = 1 - Math.exp(-dt * 11); this.view ??= { ...aim, at: [...aim.at] }
    for (const key of ['yaw', 'pitch', 'far', 'fov', 'x', 'y'] as const) this.view[key] = live.still ? aim[key] : mix(this.view[key], aim[key], k)
    this.view.at = this.view.at.map((v, i) => live.still ? aim.at[i] : mix(v, aim.at[i], k)) as View['at']
    for (const key of ['yaw', 'pitch', 'far'] as const) this.turn[key] = mix(this.turn[key], this.want[key], t)
    this.look(this.held ?? this.view); now.step(dt, this.time, live, camera, frame); this.onTick(dt)
    film({ theatre: this, camera, live, time: this.time })
    if (this.shown === 'walk' || this.shown === 'make') { if (!this.asked) { this.asked = true; this.gather(this.files.crowd).catch(e => console.error(e)) } if (this.crowd.group.parent !== now.scene) now.scene.add(this.crowd.group) }
    press.paint(now.air); press.fade = this.veil * this.veil * (3 - 2 * this.veil) * (now.seen ?? 1)
    press.smear.uSmear.value.set(live.still ? 0 : (now.rush ?? 0) * 1.1, 0, 0).transformDirection(camera.matrixWorldInverse).multiplyScalar(Math.abs(live.still ? 0 : now.rush ?? 0) * 1.1)
    press.print(now.scene, camera)
  }
  private look(view: View) {
    const { camera, frame, turn } = this, yaw = view.yaw + turn.yaw, pitch = clamp(view.pitch + turn.pitch, -1.4, 1.4), far = view.far * turn.far, [x, y, z] = view.at
    camera.fov = view.fov; camera.aspect = frame.width / frame.height; camera.near = Math.max(1, far * 0.05); camera.far = far * 40 + 600
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, z + Math.cos(yaw) * Math.cos(pitch) * far); camera.lookAt(x, y, z); camera.updateMatrixWorld()
    camera.setViewOffset(frame.width, frame.height, -view.x * frame.width, -view.y * frame.height, frame.width, frame.height); camera.updateProjectionMatrix()
  }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { this.gone = true; this.crowd.dispose(); cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); Object.values(this.places).forEach(p => p?.dispose()); this.press.dispose() }
}
