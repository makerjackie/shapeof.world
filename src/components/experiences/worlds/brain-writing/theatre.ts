/** Runs the picture: the camera around the brain, the pen on its wire, and the firing that moves it. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Chips, MIDDLE, PLACES } from './chips'
import type { Cortex, Region } from './cortex'
import { Ink, layWord, strokeOf, Wire } from './ink'
import { BINS, ELECTRODES, REPEATS, type Letter, type Mind, type Path } from './mind'
import { Studio, Wall } from './studio'
import { shots, type ModeId, type Shot } from './view'

export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Letter being thought of in the first view. */
  letter: string
  word: string
  /** How many of his 27 attempts are averaged. */
  repeats: number
  /** How many electrodes are switched on. */
  heard: number
  hand: Hand
  still: boolean
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const FOV = 24, TAN = Math.tan((FOV * Math.PI) / 360)
/** Letters that follow each other in the first view. */
export const TOUR = 'emhdcwbrlnuk'
/** The writing is shown at about half its real pace. */
export const PACE = 0.55

export class Theatre {
  readonly studio: Studio
  readonly wall = new Wall()
  readonly chips: Chips
  readonly wire = new Wire()
  readonly ink = new Ink()
  readonly camera = new T.PerspectiveCamera(FOV, 1, 4, 4000)
  private front = new T.PerspectiveCamera(FOV, 1, 4, 4000)
  private scene = new T.Scene()
  private air = new T.Scene()
  cortex: Cortex | null = null
  opening = false
  onTick: (delta: number) => void = () => {}
  onLetter: (letter: string) => void = () => {}
  onRegion: (region: Region | null, spot: [number, number] | null) => void = () => {}
  onElectrode: (e: number) => void = () => {}
  /** Every spike that was heard in this frame, for the ear. */
  onSpikes: (counts: Uint8Array, bins: number) => void = () => {}
  wantLetter: (name: string) => void = () => {}
  readonly letters = new Map<string, Letter>()
  /** Seconds in the pen's own time. */
  clock = -0.4
  seconds = 0
  /** The path of each letter of the word, as it is heard at the moment. */
  private wordPaths: Path[] = []
  private wordStarts: number[] = []
  private wordWidth = 1
  private rest = 0
  private gone = 1
  private next = 0
  private take = 9
  private heardTo = 0
  private written = ''
  private aim: Shot | null = null
  private spin = still()
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private light: boolean
  private bare = false
  private closed = false
  private tipNow = new T.Vector3()
  private lit = 0
  private spot: T.Vector3 | null = null
  private watch: ResizeObserver
  private stopHands: () => void
  private heard = new Uint8Array(ELECTRODES)

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live, readonly mind: Mind) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.studio = new Studio(canvas, 4); this.chips = new Chips(mind.head.grid); this.scene.add(this.chips.group); this.air.add(this.wire.group, this.ink.mesh)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  place(cortex: Cortex) { this.cortex = cortex; this.scene.add(cortex.mesh) }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const b = this.host.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return
    this.wide = b.width; this.tall = b.height; const budget = (this.light ? 1.5e6 : 3.7e6) * this.quality; this.studio.resize(b.width, b.height, Math.min(clamp(window.devicePixelRatio || 1, 1.35, 2), Math.sqrt(budget / (b.width * b.height))))
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || delta, delta, 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.74; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta)
  }

  /** Puts a letter, or a word, under the pen. */
  private set(strokes: Parameters<Ink['write']>[0], thick: number, from = -0.45) { this.ink.write(strokes, thick); this.clock = this.live.still ? this.ink.length : from; this.heardTo = 0; this.rest = 0; this.gone = 0; this.ink.uniforms.uShow.value = 1 }
  letter(name: string) { this.live.letter = name; this.written = name; this.set([strokeOf(this.mind.whole(name))], 0.036); this.wantLetter(name); this.take = (this.take + 4) % REPEATS; this.onLetter(name) }
  word(paths: Path[], names: string, again: boolean) {
    const { strokes, width, starts } = layWord(paths, names), at = this.clock, was = this.written === `${names} ` ; this.wordPaths = paths; this.wordStarts = starts; this.wordWidth = width; this.written = `${names} `
    this.set(strokes, 0.036); if (!again && was) this.clock = at
  }
  replay() { this.clock = -0.45; this.heardTo = 0; this.rest = 0; this.gone = 0 }
  forget() { this.written = ''; this.cortex?.light(null); this.spot = null; this.onRegion(null, null) }

  /** Moves the pen on and lets the electrodes hear what they heard at that moment. */
  private write(delta: number) {
    const l = this.live, end = this.ink.length
    if (l.mode === 'think') {
      if (this.written !== l.letter) this.letter(l.letter)
      if (this.clock < end) this.clock = Math.min(end, this.clock + delta * PACE); else if (!l.still) { this.rest += delta; if (this.rest > 1.7) { this.gone += delta / 0.5; this.ink.uniforms.uShow.value = clamp(1 - this.gone); if (this.gone >= 1) { this.next = (TOUR.indexOf(l.letter) + 1) % TOUR.length; this.letter(TOUR[this.next]) } } }
      this.listen(l.letter, this.take, this.mind.whole(l.letter).from, this.clock)
    } else if (l.mode === 'word' && this.wordPaths.length) {
      if (this.clock < end) this.clock = Math.min(end, this.clock + delta * 0.8)
      let k = 0; while (k < this.wordStarts.length - 1 && this.clock >= this.wordStarts[k + 1]) k++; const name = this.written.trim()[k]; if (name) this.listen(name, (this.take + k * 5) % l.repeats, this.wordPaths[k].from, this.clock - this.wordStarts[k], k)
    }
    this.chips.fade(delta)
  }
  private listen(name: string, take: number, from: number, at: number, slot = 0) {
    const data = this.letters.get(name); if (!data || this.live.still) return
    const now = clamp(from + at * 100, 0, BINS - 1), key = slot * 1000 + now, was = this.heardTo; if (key <= was || Math.abs(key - was) > 12) { this.heardTo = key; return }
    this.heardTo = key; const a = Math.round(this.mind.bin(data, take, now - (key - was))), b = Math.round(this.mind.bin(data, take, now)); if (b <= a) return
    this.heard.fill(0); for (let e = 0; e < ELECTRODES; e++) if (this.chips.on[e]) for (let i = a + 1; i <= b; i++) this.heard[e] += this.mind.count(data, take, e, i)
    this.hear(b - a)
  }
  private hear(bins: number) { for (let e = 0; e < ELECTRODES; e++) if (this.heard[e]) { this.chips.hear(e, this.heard[e]); if (Math.random() < 0.014) this.wire.spike(e < 96 ? 0 : 1) } this.onSpikes(this.heard, bins) }

  private paint(delta: number) {
    if (this.closed) return
    const l = this.live, gl = this.studio.gl, quick = l.still ? 1 : 0; this.seconds += delta; if (this.cortex) this.studio.fade = quick ? 1 : Math.min(1, this.studio.fade + delta / 1.1)
    const to = shots(l.mode, this.narrow, this.opening, this.bare, this.tall < 480), a = this.aim ??= { ...to, at: to.at.clone(), ink: [...to.ink] }, k = quick || 1 - Math.exp(-delta * 1.9)
    a.far = Math.exp(mix(Math.log(a.far), Math.log(to.far), k)); for (const key of ['yaw', 'pitch', 'x', 'y'] as const) a[key] = mix(a[key], to[key], k); a.at.lerp(to.at, k); for (let i = 0; i < 4; i++) a.ink[i] = mix(a.ink[i], to.ink[i], k)
    const s = this.spin, e = quick || 1 - Math.exp(-delta * 7); s.yaw = mix(s.yaw, l.hand.yaw, e); s.pitch = mix(s.pitch, l.hand.pitch, e); s.zoom = mix(s.zoom, l.hand.zoom, e)
    const t = l.still ? 2 : this.seconds, near = clamp((Math.log(560) - Math.log(a.far)) / Math.log(560 / 100)), sway = mix(0.1, 0.02, near), yaw = a.yaw + s.yaw + sway * Math.sin(t * 0.21), pitch = clamp(a.pitch + s.pitch + sway * 0.4 * Math.sin(t * 0.17 + 1), -0.35, 1.45), far = a.far / s.zoom, c = this.camera, aspect = this.wide / this.tall
    c.position.set(-Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(far).add(a.at); c.up.set(0, 1, 0); c.lookAt(a.at)
    c.aspect = aspect; c.near = Math.max(1, far * 0.02); c.far = far * 6 + 400; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -a.x; c.projectionMatrix.elements[9] = -a.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); this.front.projectionMatrix.copy(c.projectionMatrix); this.front.projectionMatrixInverse.copy(c.projectionMatrixInverse)

    this.write(delta); this.pen(a, far, aspect, delta, t)
    const w = this.wall.uniforms; w.uAspect.value = aspect; w.uSpot.value.set(a.x, a.y, clamp(330 / far, 0.3, 1.4)); w.uNear.value = near; gl.setRenderTarget(this.studio.light); gl.clear(); this.wall.draw(gl)
    if (this.cortex) { this.lit = mix(this.lit, this.spot ? 1 : 0, quick || 1 - Math.exp(-delta * 6)); this.cortex.uniforms.uLit.value = this.lit; this.cortex.uniforms.uLamp.value = smoothstep(0.55, 1, near); gl.render(this.scene, c); gl.render(this.air, this.front) }
    if (this.spot) this.onRegion(null, this.toScreen(this.spot))
    film({ theatre: this, live: l, seconds: this.seconds, camera: c, aim: a }); this.studio.show()
  }
  /** Stands the writing in the air at its place on the screen and leads the wire to the pen. */
  private pen(a: Shot, far: number, aspect: number, delta: number, t: number) {
    const [x, y, tall, wide] = a.ink, m = this.ink.mesh, away = far * 0.86, half = TAN * away, room = (wide * half * aspect * 2) / (this.live.mode === 'word' ? this.wordWidth : 1), size = Math.min(tall * half * 2, room), px = (x - a.x) * half * aspect, py = (y - a.y) * half
    m.position.set(px, py - (this.live.mode === 'word' ? size * 0.42 : 0), -away); m.scale.setScalar(size); m.rotation.set(0.05 * Math.sin(t * 0.33), 0.09 * Math.sin(t * 0.27 + 1), 0); m.updateMatrix(); this.ink.uniforms.uPen.value = this.clock; m.visible = this.clock > 0
    const [tx, ty] = this.ink.tip(this.clock), tip = new T.Vector3(tx, ty, 0).applyMatrix4(m.matrix); if (this.tipNow.lengthSq() === 0 || this.live.still) this.tipNow.copy(tip); else this.tipNow.lerp(tip, this.clock > 0 ? 1 - Math.exp(-delta * 40) : 1 - Math.exp(-delta * 6))
    const view = this.camera.matrixWorldInverse, up = new T.Vector3(0, 0, 0); for (const p of PLACES) up.addScaledVector(p.up, 0.5); up.normalize(); const reach = clamp(far * 0.04, 5, 17), knot = MIDDLE.clone().addScaledVector(up, reach).applyMatrix4(view), span = this.tipNow.distanceTo(knot), slack = 0.02 * Math.sin(t * 0.7)
    const over = new T.Vector3(knot.x + (this.tipNow.x - knot.x) * 0.16, knot.y + span * (0.34 + slack), knot.z + span * 0.05), last = new T.Vector3(this.tipNow.x - span * (0.16 + slack), Math.max(this.tipNow.y, over.y) + span * 0.13, this.tipNow.z - span * 0.04), r = far * 0.00125
    this.wire.lay(PLACES.map((p, i) => { const edge = new T.Vector3(i ? 1.2 : -1.2, -2, 0.1).applyMatrix4(this.chips.frames[i]), rise = edge.clone().addScaledVector(p.up, reach * 0.36); return [edge.applyMatrix4(view), rise.applyMatrix4(view), knot.clone().add(new T.Vector3((i ? 1 : -1) * r * 0.8, 0, 0)), over, last, this.tipNow.clone()] }), r); this.wire.run(this.live.still ? 0 : delta, r)
  }
  toScreen(p: T.Vector3): [number, number] { const v = p.clone().project(this.camera); return [((v.x + 1) / 2) * this.wide, ((1 - v.y) / 2) * this.tall] }
  private ray(x: number, y: number) { const o = new T.Vector3().setFromMatrixPosition(this.camera.matrixWorld), d = new T.Vector3(x, y, 0.5).unproject(this.camera).sub(o).normalize(); return new T.Ray(o, d) }
  private tap(x: number, y: number) {
    const ray = this.ray(x, y), e = this.chips.hit(ray)
    if (this.live.mode === 'word') { if (e >= 0) this.onElectrode(e); return }
    if (this.live.mode !== 'think') return
    const hit = this.cortex?.hit(ray); this.spot = hit ? hit.point.addScaledVector(hit.normal, 1.5) : null; this.cortex?.light(hit?.region ?? null); this.onRegion(e >= 0 ? 'none' : (hit?.region ?? null), this.spot ? this.toScreen(this.spot) : null)
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0, moved = 0, many = false
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 1) { moved = 0; many = false } else many = true; try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return
      const dx = e.clientX - was.x, dy = e.clientY - was.y, soft = l.mode === 'think' ? 1 : 0.35; moved += Math.hypot(dx, dy)
      if (held.size === 1 && moved > 6) { l.hand.yaw = clamp(l.hand.yaw - (dx / this.tall) * 3 * soft, l.mode === 'think' ? -9 : -0.6, l.mode === 'think' ? 9 : 0.6); l.hand.pitch = clamp(l.hand.pitch + (dy / this.tall) * 2.4 * soft, l.mode === 'think' ? -0.85 : -0.35, l.mode === 'think' ? 0.9 : 0.4) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.75, 5); gap = d }
    }
    const up = (e: PointerEvent) => { const was = held.get(e.pointerId); held.delete(e.pointerId); gap = 0; if (was && moved < 7 && !many && e.type === 'pointerup') { const b = c.getBoundingClientRect(); this.tap(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2) } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * 0.0014), 0.75, 5) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel) }
  }
  /** For the share card: words away, picture in the middle, for one frame. */
  snapshot() {
    const { aim, bare } = this, fade = this.studio.fade, clock = this.clock; this.bare = true; this.aim = null; this.studio.fade = 1; this.clock = this.ink.length; this.paint(1e-4); const picture = this.canvas.toDataURL('image/jpeg', 0.92)
    this.aim = aim; this.bare = bare; this.studio.fade = fade; this.clock = clock; this.paint(1e-4); return picture
  }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.cortex?.dispose(); this.chips.dispose(); this.wire.dispose(); this.ink.dispose(); this.wall.dispose(); this.studio.dispose() }
}
