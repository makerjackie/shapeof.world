/** Runs the picture: the clock, the camera, the hand, and which place is on show. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Crowd, crowdLook } from './crowd'
import { STEP, Walk } from './gait'
import { unpack } from './molecules'
import { airs, crowds } from './palette'
import { Parcel } from './parcel'
import { light, Press } from './press'
import { Road } from './road'
import { Walker } from './walker'

export type Live = { mode: 'walk'; started: boolean; still: boolean }
export type Files = { road: string; crowd: string }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Where the eye stands: around `at`, at a distance, with the subject shifted off the middle of the picture. */
export type View = { yaw: number; pitch: number; far: number; at: T.Vector3; fov: number }

export class Theatre {
  readonly press: Press
  readonly camera = new T.PerspectiveCamera(50, 1, 2, 1500)
  readonly scene = new T.Scene()
  readonly walk = new Walk()
  view: View = { yaw: 0.62, pitch: 0.02, far: 66, at: new T.Vector3(1, 33, 0), fov: 62 }
  walker?: Walker; parcel?: Parcel; road?: Road; crowd?: Crowd
  scroll = 0; time = 0; ready = false
  onTick: (dt: number) => void = () => {}
  private raf = 0; private last = 0; private ratio = 1; private slow = 1 / 60; private gone = false
  private frame = { width: 1, height: 1, tall: false }
  private ball = new T.Vector3(-20, 90, 0); private ballV = new T.Vector3(); private hold = new T.Vector3()
  private watch: ResizeObserver; private undo: (() => void)[] = []

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live) {
    this.press = new Press(canvas); this.press.paint(airs.cell); this.walk.rate = 1.15
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize()
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(name, f, o); this.undo.push(() => canvas.removeEventListener(name, f)) }
    let hand: { x: number; y: number } | null = null
    on('pointerdown', e => { hand = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) }); on('pointerup', () => { hand = null }); on('pointercancel', () => { hand = null })
    on('pointermove', e => { if (!hand) return; this.view.yaw -= (e.clientX - hand.x) * 0.005; this.view.pitch = clamp(this.view.pitch + (e.clientY - hand.y) * 0.004, -0.5, 1.2); hand = { x: e.clientX, y: e.clientY } })
    on('wheel', e => { e.preventDefault(); this.view.far = clamp(this.view.far * Math.exp(e.deltaY * 0.001), 30, 260) }, { passive: false })
    void this.build(files)
    this.raf = requestAnimationFrame(this.run)
  }
  private async build(files: Files) {
    const small = this.frame.width <= 720, rest = () => new Promise(r => setTimeout(r))
    const parts = await unpack(files.road); if (this.gone) return
    this.walker = new Walker(parts, small ? 0.3 : 0.24); await rest()
    this.parcel = new Parcel(parts, small ? 22 : 40, small ? 0.6 : 0.45); await rest()
    this.road = new Road(parts.get('tubulin')!, small ? 0.5 : 0.38, [{ y: 0, z: 0, long: 24, near: 6 }, { y: -58, z: -92, long: 30, turn: 0.3 }, { y: 128, z: -128, long: 34, turn: 0.7 }])
    if (this.gone) return
    this.scene.add(this.walker.group, this.parcel.group, this.road.group); this.ready = true; await rest()
    const all = await unpack(files.crowd); if (this.gone) return
    this.crowd = new Crowd(); this.scene.add(this.crowd.group); const whole = Object.values(crowds).reduce((s, c) => s + c.share, 0), many = small ? 1300 : 3600; let faces = 0
    for (const where of ['middle', 'back', 'front'] as const) for (const [name, { share }] of Object.entries(crowds)) { const list = all.get(name); if (!list || this.gone) continue; faces += this.crowd.add(name, list, Math.round(many * share / whole * { middle: 0.24, back: 0.76, front: 0.05 }[where]), where); await rest() }
    ;(this as unknown as { faces: number }).faces = faces
  }
  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (this.ratio === 1 && !this.time) this.ratio = width <= 720 ? Math.min(dpr, 1.6) : Math.max(1.25, Math.min(dpr, 1.6))
    this.frame = { width, height, tall: width <= 720 || width / height < 0.9 }; this.press.resize(width, height, this.ratio)
  }
  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run); const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now
    this.slow = mix(this.slow, dt, 0.04); if (this.slow > 1 / 32 && this.ratio > 1 && this.time > 4) { this.ratio = Math.max(1, this.ratio * 0.84); this.slow = 0; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    this.time += dt; light.uTime.value = this.time; if (!this.ready) return
    this.walk.step(dt); const lead = this.walk.walked * STEP - 4; this.scroll = mix(this.scroll, lead, 1 - Math.exp(-dt * 3.2)); light.uScroll.value = this.scroll
    // The parcel hangs back a little and sways, the way a balloon follows a child.
    const x = lead - this.scroll, want = new T.Vector3(x * 0.6 - 17, 80 + Math.sin(this.time * 0.6) * 1.6, -3 + Math.sin(this.time * 0.43) * 2.2), a = want.sub(this.ball).multiplyScalar(9).addScaledVector(this.ballV, -3.4)
    this.ballV.addScaledVector(a, dt); this.ball.addScaledVector(this.ballV, dt)
    const grip = new T.Vector3(0.42, -0.9, 0.12).normalize(); this.hold.copy(this.ball).addScaledVector(grip, this.parcel!.radius + 3)
    this.parcel!.group.position.copy(this.ball); this.parcel!.pull.copy(grip).multiplyScalar(3.4); light.uShadow.value.set(this.ball.x, this.ball.y, this.ball.z, this.parcel!.radius)
    this.walker!.pose(this.walk, this.scroll, this.hold, this.time); this.road!.update(this.scroll)
    crowdLook.uBall.value.set(this.ball.x, this.ball.y, this.ball.z, this.parcel!.radius + 2); crowdLook.uTick.value = Math.floor(this.time * 24) % 512
    this.look(); this.onTick(dt)
    film({ theatre: this, camera: this.camera, live: this.live, time: this.time })
    this.press.print(this.scene, this.camera)
  }
  private look() {
    const { camera, view, frame } = this, { yaw, pitch, far, at } = view
    camera.fov = view.fov; camera.aspect = frame.width / frame.height; camera.near = 2; camera.far = 1500
    camera.position.set(at.x + Math.sin(yaw) * Math.cos(pitch) * far, at.y + Math.sin(pitch) * far, at.z + Math.cos(yaw) * Math.cos(pitch) * far); camera.lookAt(at)
    const x = frame.tall ? 0 : -0.15 * frame.width, y = frame.tall ? -0.06 * frame.height : 0
    camera.setViewOffset(frame.width, frame.height, x, y, frame.width, frame.height); camera.updateProjectionMatrix()
  }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); this.walker?.dispose(); this.parcel?.dispose(); this.road?.dispose(); this.crowd?.dispose(); this.press.dispose() }
}
