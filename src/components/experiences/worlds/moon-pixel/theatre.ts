/** Runs the picture: which act is on, what the hand does, and one frame after another. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { clamp, mix, type Filler } from './model'
import { Gap } from './gap'
import type { Place } from './cities'
import type { CityFiles } from './city'
import { Ground, SPOTS, type GroundView, type Spot } from './ground'
import { Mirror, Opening } from './opening'
import { Road, type Frame } from './road'
import { Sky } from './sky'
import { Pictures, Stage } from './stage'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'ride' | 'gap' | 'ball'
export type Files = { disc: string; limb: string; sky: string; city: CityFiles & { region: string } }
export type Live = {
  mode: ModeId
  /** On the road; before that, the first picture. */
  started: boolean
  /** Signs and posts taken away. */
  bare: boolean
  filled: Filler[]
  /** Kilometres between the middles of the Earth and the Moon. */
  apart: number
  month: boolean
  /** Shrunken world: on the grass beside one of the beads, over the city at some height, or above the globe with the ball at some place. */
  view: GroundView
  spot: Spot
  rise: number
  place: Place
  still: boolean
}
type Drag = { x: number; y: number; id: number; moved: number; time: number; way: 0 | 1 | -1; last: number }

export class Theatre {
  readonly stage: Stage
  readonly road: Road
  readonly gap: Gap
  ground: Ground | null = null
  onTick: (dt: number) => void = () => {}
  /** Called by a swipe on the first picture. */
  onStart: () => void = () => {}
  /** A change made by hand on the picture itself. */
  onChange: (patch: Partial<Live>) => void = () => {}
  private pictures: Pictures
  private sky: Sky
  private opening: Opening
  private mirror: Mirror
  private frame: Frame = { width: 1, height: 1, tall: false }
  private gone = 0
  private glass = 0
  private shown: ModeId
  private fade = 0
  private raf = 0
  private last = 0
  private time = 0
  private ratio = 1
  private slow = 0
  private drag: Drag | null = null
  private wheel = 0
  private wheelAt = 0
  private watch: ResizeObserver
  private undo: (() => void)[] = []

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live, english: boolean, private names: Record<string, string>, private marks: Map<string, HTMLElement>) {
    this.stage = new Stage(canvas); const { gl } = this.stage
    this.pictures = new Pictures(gl); this.sky = new Sky(this.pictures, files.sky)
    this.road = new Road(this.sky, this.pictures, files, english, Math.min(8, gl.capabilities.getMaxAnisotropy()), () => live.still)
    this.opening = new Opening(files); this.mirror = new Mirror(this.road.mirror.texture); this.opening.scene.add(this.mirror.mesh)
    this.gap = new Gap(this.sky, this.pictures); this.shown = live.mode; this.gone = live.started ? 1 : 0; this.glass = this.gone
    this.ratio = Math.min(window.devicePixelRatio || 1, window.innerWidth <= 720 ? 1.75 : 2)
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize()
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { el.addEventListener(name, f as EventListener, o); this.undo.push(() => el.removeEventListener(name, f as EventListener, o)) }
    on(canvas, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.move(e)); on(window, 'pointerup', e => this.up(e)); on(window, 'pointercancel', e => this.up(e))
    on(host.parentElement ?? host, 'wheel', e => { if (!(e.target as HTMLElement).closest('[role="dialog"], [role="tablist"]')) this.roll(e) }, { passive: false }); on(window, 'keydown', e => this.key(e))
    const seen = () => { cancelAnimationFrame(this.raf); if (!document.hidden) { this.last = 0; this.raf = requestAnimationFrame(this.run) } }
    document.addEventListener('visibilitychange', seen); this.undo.push(() => document.removeEventListener('visibilitychange', seen)); seen()
  }
  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight)
    this.frame = { width, height, tall: width <= 720 || width / height < .9 }
    this.stage.resize(width, height, this.ratio); this.road.resize(this.frame); this.gap.resize(this.frame); this.ground?.resize(this.frame)
    const k = Math.min(this.ratio, 2), g = this.glassSize(); this.road.mirror.setSize(Math.round(g.w * k), Math.round(g.h * k)); this.road.back.aspect = g.w / g.h; this.road.back.updateProjectionMatrix()
  }
  private glassSize() { const { width, height, tall } = this.frame, low = height < 520 && !tall, w = tall ? Math.min(width * .66, 330) : low ? 220 : clamp(width * .27, 260, 460); return { w, h: w / 3.5 } }

  // ---- the hand
  private down(e: PointerEvent) {
    if (this.drag) return
    this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0, time: performance.now(), way: 0, last: 0 }
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    if (this.live.mode === 'gap') this.gap.down(x, y); if (this.live.mode === 'ball') this.ground?.down(x, y)
  }
  private move(e: PointerEvent) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return
    const r = this.canvas.getBoundingClientRect(), dx = e.clientX - d.x, dy = e.clientY - d.y
    if (this.live.mode === 'gap') return this.gap.move(e.clientX - r.left, e.clientY - r.top)
    if (this.live.mode === 'ball') return this.ground?.move(this.live, dx, dy)
    // Pushing the picture up or to the left moves on, as when reading.
    const along = Math.abs(dx) > Math.abs(dy) ? -dx : -dy, ride = this.road.ride
    d.moved = along; if (!this.live.started) return
    if (!d.way && Math.abs(along) > 8) { if (ride.flight && ride.flight.auto && ride.flight.tau < .6) return; d.way = along > 0 ? 1 : -1; if (!ride.push(d.way, false)) d.way = 0 }
    if (d.way && ride.flight && !ride.flight.auto) ride.flight.tau = clamp(along * d.way / (Math.min(this.frame.height, 900) * .72), 0, .9)
  }
  private up(e: PointerEvent) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return
    this.drag = null; if (this.live.mode === 'gap') return this.gap.up(); if (this.live.mode === 'ball') return this.ground?.up(this.live)
    const ride = this.road.ride, quick = Math.abs(d.moved) / Math.max(performance.now() - d.time, 16)
    if (!this.live.started) { if (d.moved > 40) this.onStart(); return }
    if (d.way && ride.flight && !ride.flight.auto) { if (d.moved * d.way > 34 || (quick > .25 && d.moved * d.way > 12)) ride.flight.auto = true; else { ride.flight = null } }
  }
  private roll(e: WheelEvent) {
    e.preventDefault()
    if (this.live.mode === 'ball') return this.ground?.roll(this.live, e.deltaY, rise => this.onChange({ rise }))
    if (this.live.mode !== 'ride') return
    const now = performance.now(); if (now - this.wheelAt > 260) this.wheel = 0
    this.wheelAt = now; this.wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    if (Math.abs(this.wheel) < 36) return
    const way = this.wheel > 0 ? 1 : -1; this.wheel = 0; this.nudge(way)
  }
  /** Fly on to the next stop, or back to the one before. */
  nudge(way: 1 | -1) {
    if (!this.live.started) { if (way > 0) this.onStart(); return }
    const f = this.road.ride.flight; if (f && f.tau < .62) return
    this.road.ride.push(way)
  }
  /** One bead further out, or back towards the ball. */
  walk(way: 1 | -1) { const i = SPOTS.indexOf(this.live.spot) + way; if (i >= 0 && i < SPOTS.length) this.onChange({ spot: SPOTS[i] }) }
  /** Arrow down belongs to the site: it leads to the next world. */
  private key(e: KeyboardEvent) {
    if (this.live.mode === 'gap' || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea, select, [role="dialog"]')) return
    const way = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!way || (this.live.mode === 'ball' && this.live.view !== 'pitch')) return
    e.preventDefault(); if (this.live.mode === 'ball') this.walk(way as 1 | -1); else this.nudge(way as 1 | -1)
  }

  // ---- the picture
  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run)
    const dt = this.last ? Math.min(.25, (now - this.last) / 1000) : 1 / 60; this.last = now
    // Draw fewer pixels when the frames come slowly.
    this.slow = mix(this.slow, strain(dt), .04); if (this.slow > 1 / 34 && this.ratio > 1 && this.time > 2) { this.ratio = Math.max(1, this.ratio * .82); this.slow = 0; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    const { live, road, frame, stage } = this; this.time += dt
    if (this.shown !== live.mode) { this.fade = Math.max(0, this.fade - dt * (live.still ? 99 : 4.5)); if (this.fade === 0) this.shown = live.mode } else this.fade = Math.min(1, this.fade + dt * (live.still ? 99 : 2.6))
    if (live.mode === 'ball' && !this.ground) { this.ground = new Ground(this.pictures, this.files.city, this.names, frame); this.ground.onSpot = way => this.walk(way); this.ground.onPlace = place => this.onChange({ place }) }
    this.gone = live.still ? Number(live.started) : clamp(this.gone + (live.started ? dt / 2.6 : -dt / .5))
    this.glass = live.still ? this.gone : mix(this.glass, live.started && this.gone > .72 ? 1 : 0, 1 - Math.exp(-dt * 5))
    if (live.started && !road.ride.running && this.gone > .66) road.ride.begin()
    if (!live.started) { road.ride.running = false; road.ride.at = -1 }
    if (live.mode === 'ride') road.ride.step(this.shown === 'ride' ? dt : 0)
    road.furniture = live.started && !live.bare ? 1 : 0
    const low = frame.height < 520 && !frame.tall
    road.shift.x = frame.tall ? 0 : mix(low ? .24 : .16, .30, clamp(road.yaw)); road.shift.y = frame.tall ? mix(-.13, .02, clamp(road.yaw)) : mix(0, -.07, clamp(road.yaw))
    this.onTick(dt)
    film({ theatre: this, road, gap: this.gap, ground: this.ground, camera: road.camera, live, time: this.time })
    stage.fade = this.fade; stage.gain = 1; stage.glow = mix(.55, 1, this.gone)
    if (this.shown === 'ride') this.drawRide(dt)
    else if (this.shown === 'gap') { this.gap.update(live, dt, this.time, this.stage.gl.getPixelRatio()); this.gap.draw(stage.gl, stage.light) }
    else if (this.ground) { this.ground.update(live, dt, this.time); this.ground.draw(stage) }
    this.place(); stage.show()
  }
  private drawRide(dt: number) {
    const { road, frame, stage, opening } = this, { width, height, tall } = frame, gl = stage.gl
    road.update(dt, this.time, gl.getPixelRatio())
    if (this.gone < 1) {
      // The head turns from the Sun to the road ahead.
      const k = 1 - this.gone, turn = k * k * (3 - 2 * k); road.camera.rotation.set(0, -road.yaw + turn * 1.9, 0, 'YXZ'); road.camera.updateMatrixWorld()
    }
    const aim = { x: road.shift.x * width / 2, y: road.shift.y * height / 2 }, g = this.glassSize()
    opening.update(frame, this.pictures, this.gone, aim, this.time, dt)
    const y = tall ? -height / 2 + 236 : height / 2 - (height < 520 ? 58 : 76) - g.h / 2, x = tall ? 0 : aim.x
    this.mirror.place(x, mix(tall ? y : height / 2 + g.h, y, this.glass), g.w, g.h, this.gone > 0 ? this.glass : 0)
    road.draw(gl, stage.light, this.glass > .01)
    gl.setRenderTarget(stage.light); gl.clearDepth(); gl.render(opening.scene, opening.camera)
  }
  private place() {
    const { width, height } = this.frame, put = (id: string, x: number, y: number, show: boolean, flip = false) => { const el = this.marks.get(id); if (!el) return; el.toggleAttribute('data-flip', flip); el.style.visibility = show ? 'visible' : 'hidden'; if (show) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }
    const o = this.opening.spot; put('home', o.x, o.y, this.shown === 'ride' && this.gone < .02 && this.live.mode === 'ride')
    const seen = new Set<string>()
    if (this.shown === 'ride' && this.gone >= 1) for (const m of this.road.marks()) { v.copy(m.at).project(this.road.camera); if (v.z < 1) { seen.add(m.id); put(m.id, (v.x + 1) * width / 2, (1 - v.y) * height / 2, true) } }
    if (this.shown === 'gap') for (const m of this.gap.marks()) { seen.add(m.id); put(m.id, m.x, m.y, m.show) }
    if (this.shown === 'ball' && this.ground) for (const m of this.ground.marks(this.live)) { seen.add(m.id); put(m.id, m.x, m.y, m.show, this.live.view === 'globe' && m.x > width * (this.frame.tall ? .7 : .9)) }
    for (const id of this.marks.keys()) if (id !== 'home' && !seen.has(id)) put(id, 0, 0, false)
  }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', .92) }
  dispose() {
    cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f())
    this.road.dispose(); this.opening.dispose(); this.mirror.dispose(); this.gap.dispose(); this.ground?.dispose(); this.sky.dispose(); this.pictures.dispose(); this.stage.dispose()
  }
}
const v = new T.Vector3()
