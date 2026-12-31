/** Runs the picture: which view is on, which crystal is shown and how old it is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Flake, Growers } from './flake'
import { Form } from './form'
import { Backdrop, Plate, type Pose } from './ice'
import { LIFE, MICRONS, SPAN, type Sky, type Weather } from './life'
import { Net } from './net'
import { Prism } from './prism'
import { Fill, lightTarget, Stage } from './stage'
import { Storm } from './storm'
import { shots, type Shot } from './view'

export type ModeId = 'watch' | 'grow' | 'inside' | 'arms' | 'fall'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Age of the crystal on show, in minutes. */
  age: number
  playing: boolean
  /** How far in: 0 is the whole crystal, 1 is its molecules. */
  deep: number
  /** Number of the crystal picked out of the snowfall, or -1. */
  picked: number
  hand: Hand
  still: boolean
}
/** Something grown at one place of the crystal. */
export type Mark = { minute: number; weather: Weather }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const TAN = Math.tan((13 * Math.PI) / 180)
/** Ångströms from the middle of the piece of ice to its corners when it is first seen. */
const RINGS = 3.6

export class Theatre {
  readonly stage: Stage
  readonly growers = new Growers()
  readonly plate: Plate
  readonly prism: Prism
  readonly backdrop = new Backdrop()
  readonly net: Net
  readonly storm: Storm
  onTick: (delta: number) => void = () => {}
  onMark: (mark: Mark | null) => void = () => {}
  onPick: (index: number) => void = () => {}
  onThrow: () => void = () => {}
  /** Places the marks that sit on the picture: the touched spot, and the six tips. Screen pixels. */
  onPlace: (spot: [number, number] | null, tips: Array<[number, number]>) => void = () => {}
  opening = false
  /** Shows a second copy turned by half a corner, stuck to the first: twelve corners. */
  twin = false
  wanted: Flake | null = null
  shown: Flake | null = null
  readonly pose: Pose = { turn: new T.Matrix3(), away: 7.6, x: 0, y: 0 }
  private form: Form
  private whole: Form | null = null
  private behind = lightTarget(2, 2)
  /** The sky is soft everywhere, so half the size is enough for it. */
  private sky = lightTarget(2, 2)
  private copy = new Fill('uniform sampler2D uFrom; varying vec2 vUv; void main() { gl_FragColor = texture2D(uFrom, vUv); }', { uFrom: { value: null } })
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  private wide = 1
  private tall = 1
  private light: boolean
  private closed = false
  private bare = false
  private reach = 12
  private lean = 0
  private swap = 1
  private lens = new T.Vector2()
  private aim: Shot | null = null
  private snow = 0
  private far = 0
  private picked: { index: number; flake: Flake } | null = null
  private spot: { x: number; y: number } | null = null
  private netSize = 16
  private netPose: Pose = { turn: new T.Matrix3(), away: 7, x: 0, y: 0 }
  private camera = new T.PerspectiveCamera(39.6, 1, 0.1, 80)
  private watch: ResizeObserver
  private stopHands: () => void
  private spin = still()
  /** Seconds since a hand last turned the picture. A plate seen edge on is only a line, so it never goes that far, and comes back by itself. */
  private rested = 9
  private holding = false
  seconds = 0

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 0); this.plate = new Plate(this.light ? 14 : 22); this.prism = new Prism(this.light ? 5 : 8); this.form = new Form(this.light ? 768 : 1280, false, !this.light)
    this.net = new Net(RINGS, 2, this.light); this.storm = new Storm(this.growers, this.light ? 90 : 220, this.light ? 64 : 112, this.light)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    const gl = this.stage.gl; gl.setRenderTarget(this.stage.light); gl.compile(this.net.scene, this.camera); gl.compile(this.storm.scene, this.camera); this.prism.warm(gl)
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return (this.wide <= 720 && this.tall > 510) || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.6e6 : 4e6) * this.quality, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1.6, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); for (const half of [this.behind, this.sky]) half.setSize(this.stage.light.width >> 1, this.stage.light.height >> 1); this.lens.set((TAN * this.wide) / this.tall, TAN)
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.growers.tick(); this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }

  /** Shows a crystal; the one before it fades out first. */
  show(flake: Flake | null) { this.wanted = flake; if (!this.shown) { this.shown = flake; this.swap = 1; if (flake) this.reach = this.fitTo(flake) } }
  private fitTo(f: Flake) { const b = f.build(), k = f.radius / SPAN, wide = Math.max(b.tip, b.stout), long = b.long + b.thick / 2; return Math.max(9, wide, long, b.long > 1.2 ? Math.hypot(long, wide) * 1.12 * ease(0.1, 0.5, long / wide) : 0) * k * 1.05 }
  forget() { this.spot = null; this.onMark(null) }

  private paint(delta: number) {
    if (this.closed) return
    const l = this.live, gl = this.stage.gl, quick = l.still ? 1 : 0; this.seconds += delta; this.stage.fade = quick ? 1 : Math.min(1, this.stage.fade + delta / 0.9)
    // The crystal picked out of the snowfall is the very one that was falling, drawn large.
    if (l.mode === 'fall' && l.picked >= 0 && this.picked?.index !== l.picked) { const s = this.storm.seeds[l.picked]; if (s) { this.picked?.flake.dispose(); this.picked = { index: l.picked, flake: Flake.from(this.growers, s.sky, s.news, 110) } } }
    const target = l.mode === 'fall' && l.picked >= 0 && this.picked ? this.picked.flake : this.wanted
    if (target !== this.shown) { this.swap -= delta / 0.22 + quick; if (this.swap <= 0) { this.shown = target; this.swap = 0; this.spot = null; if (target) { target.age = target === this.picked?.flake ? LIFE : Math.min(l.age, target.ready); this.reach = this.fitTo(target); this.lean = this.leaning(target) } } } else this.swap = Math.min(1, this.swap + delta / 0.4 + quick)
    if (this.picked && l.picked < 0 && this.shown !== this.picked.flake) { this.picked.flake.dispose(); this.picked = null }
    const f = this.shown; if (f) f.age = f === this.picked?.flake ? LIFE : Math.min(l.age, f.ready)

    const to = shots(l.mode, this.narrow, this.wide / this.tall, this.opening, this.bare, l.picked >= 0, this.tall < (this.narrow ? 720 : 480)), k = quick || !this.aim ? 1 : 1 - Math.exp(-delta * 2.6), a = this.aim ??= { ...to }
    for (const key of ['x', 'y', 'size', 'yaw', 'pitch', 'sway'] as const) a[key] = mix(a[key], to[key], k)
    this.rested = this.holding ? 0 : this.rested + delta
    if (this.rested > 1.1) { const back = l.still ? 0 : Math.exp(-delta * 1.5 * ease(1.1, 2, this.rested)); l.hand.yaw *= back; l.hand.pitch *= back }
    const s = this.spin, e = quick || 1 - Math.exp(-delta * 7); s.yaw = mix(s.yaw, l.hand.yaw, e); s.pitch = mix(s.pitch, l.hand.pitch, e); s.zoom = mix(s.zoom, l.hand.zoom, e)
    if (f) { this.reach = quick ? this.fitTo(f) : mix(this.reach, this.fitTo(f), 1 - Math.exp(-delta * 4)); this.lean = quick ? this.leaning(f) : mix(this.lean, this.leaning(f), 1 - Math.exp(-delta * 1.6)) }
    const t = l.still ? 3 : this.seconds, lean = this.lean, sway = a.sway
    this.pose.turn.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(mix(a.pitch, -1.18, lean) + 0.16 * sway * Math.sin(t * 0.31) + s.pitch, a.yaw * (1 - lean) + 0.2 * sway * Math.sin(t * 0.23 + 1) + s.yaw, 0.16 + t * 0.012 * (1 - lean), 'YXZ')).premultiply(new T.Matrix4().makeRotationZ(-0.72 * lean)))
    // Going in: the crystal swells and gives way to its molecules. Snowfall: it drops back among the others.
    const deep = l.mode === 'inside' ? l.deep : 0; this.far = quick ? (l.mode === 'fall' && l.picked < 0 ? 1 : 0) : mix(this.far, l.mode === 'fall' && l.picked < 0 ? 1 : 0, 1 - Math.exp(-delta * 1.7))
    const swell = Math.exp(Math.log(18) * clamp(deep / 0.42)) * mix(1, 0.09, this.far), aspect = this.wide / this.tall, size = Math.min(a.size, a.size * aspect * 1.16)
    this.pose.away = 1 / (size * TAN) / s.zoom / swell; this.pose.x = a.x; this.pose.y = a.y
    if (this.pose.away < 0.35) this.pose.away = 0.35

    const land = this.snow; this.backdrop.uniforms.uTime.value = t; this.backdrop.uniforms.uLand.value = land; this.backdrop.uniforms.uDusk.value = mix(1, 0.34, ease(0.2, 0.62, deep)); this.backdrop.uniforms.uFlakes.value = 1 - Math.max(land, ease(0.3, 0.6, deep) * 0.6); gl.setRenderTarget(this.sky); this.backdrop.draw(gl, this.lens, l.mode === 'fall' ? 0.2 : this.pose.x, this.pose.y); gl.setRenderTarget(this.stage.light); gl.clear(); this.copy.material.uniforms.uFrom.value = this.sky.texture; this.copy.draw(gl)
    this.snow = quick ? (l.mode === 'fall' ? 1 : 0) : clamp(this.snow + (l.mode === 'fall' ? delta / 1.6 : -delta / 0.6))
    if (this.snow > 0.002) { this.camera.aspect = aspect; this.camera.fov = 39.6; this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(); gl.setRenderTarget(this.stage.light); this.storm.draw(gl, this.camera, this.stage.light.height, delta, ease(0, 1, this.snow) * (l.picked >= 0 ? 0.55 : 1), l.picked >= 0 ? 30 : 4.2, this.picked?.index ?? -1) }
    const seen = this.swap * (1 - ease(0.2, 0.36, deep)) * (1 - ease(0.75, 0.97, this.far))
    if (f && seen > 0.003) this.crystal(f, seen)
    if (deep > 0.26) this.molecules(deep, delta, a)
    this.place(f, deep)
    film({ theatre: this, live: l, seconds: this.seconds, pose: this.pose, aim: a })
    this.stage.show()
  }
  private leaning(f: Flake) { const b = f.build(); return ease(0.7, 2.4, b.long / Math.max(6, b.tip, b.stout)) }

  /** Draws a crystal: one plate; or a column, with a plate on each end once those have grown. */
  private crystal(f: Flake, show: number) {
    const gl = this.stage.gl, b = f.build(), size = f.radius / SPAN, r = this.reach, half = (b.thick * 0.42 * size) / r, long = ((b.long + b.thick / 2) * size) / r, stout = (b.stout * size) / r, column = b.long > 1.2, plates = !column || b.tip > b.stout + 2
    const form = f.cells.blocks > 1 ? (this.whole ??= new Form(this.light ? 1024 : 2048, true, !this.light)) : this.form, u = this.plate.uniforms, light = this.stage.light
    if (plates) form.draw(gl, f.cells, f.age >= LIFE ? LIFE : Math.floor(f.age * 40) / 40, 0.12, Math.min(f.radius + 2, r * 1.03)); u.uThick.value = half; u.uAge.value = Math.max(0.5, f.age); u.uFilm.value = b.tip > 60 ? 1 : 0.4
    gl.setRenderTarget(light); if (!column) {
      if (this.twin) { const m = this.pose.turn.clone(), z = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationZ(Math.PI / 6)); this.plate.draw(gl, form, { ...this.pose, turn: m.multiply(z) }, this.lens, r * 1.12, light.height, { show, lift: -0.03 }) }
      this.plate.draw(gl, form, this.pose, this.lens, r, light.height, { show })
    }
    else {
      const near = this.pose.turn.elements[8] >= 0 ? 1 : -1
      if (plates) this.plate.draw(gl, form, this.pose, this.lens, r, light.height, { show, lift: -near * long })
      this.prism.draw(gl, { wide: stout, long, hollow: 0.62 * ease(12, 60, b.long) }, this.pose, this.lens, show)
      if (plates) { this.copy.material.uniforms.uFrom.value = light.texture; gl.setRenderTarget(this.behind); this.copy.draw(gl); gl.setRenderTarget(light); this.plate.draw(gl, form, this.pose, this.lens, r, light.height, { show, lift: near * long, behind: this.behind.texture }) }
    }
    if (b.posts > 1.5) for (let k = 0; k < 6; k++) { const g = (k * Math.PI) / 3, d = ((b.postAt - 5) * size) / r; this.prism.draw(gl, { wide: (Math.min(9, 4 + b.posts * 0.12) * size) / r, long: ((b.posts + b.thick / 2) * size) / r, hollow: 0.4, x: Math.cos(g) * d, y: Math.sin(g) * d, z: 0 }, this.pose, this.lens, show) }
  }
  private molecules(deep: number, delta: number, a: Shot) {
    const l = this.live, t = l.still ? 3 : this.seconds, near = 1 - (1 - clamp((deep - 0.26) / 0.74)) ** 2, size = Math.min(a.size, a.size * (this.wide / this.tall) * 1.16); let far = 0; for (const s of this.net.sites) far = Math.max(far, Math.abs(s.i + s.b / 3), Math.abs(s.j + s.b / 3), Math.abs(s.i + s.j + (s.b * 2) / 3)); const want = Math.max(16, far * 4.51 + 1.5)
    this.netSize = mix(this.netSize, want, 1 - Math.exp(-delta * 1.4)); const p = this.netPose, unit = 1 / this.netSize
    p.turn.setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.4 + 0.07 * Math.sin(t * 0.3) + this.spin.pitch, 0.16 * Math.sin(t * 0.21) + this.spin.yaw, 0.22 + t * 0.016, 'YXZ')))
    p.away = (1 / (size * 1.12 * TAN) / this.spin.zoom) * Math.exp(1.4 * (1 - near)); p.x = a.x; p.y = a.y
    this.net.draw(this.stage.gl, this.camera, p, this.lens, unit, ease(0.26, 0.42, deep), l.still ? 0.0001 + delta : delta, l.still ? 0 : 0.045, this.net.thrown ? Math.max(0, 1 - this.net.thrown / 12) : ease(0.8, 1, deep))
  }
  /** How many times larger than life the picture is, taking a screen as 96 dots to the inch. */
  get times() {
    const css = 0.0254 / 96, l = this.live; if (l.mode === 'inside' && l.deep > 0.34) { const m = 1 / this.netSize / this.netPose.away / TAN; return (m * this.tall * 0.5 * css) / 1e-10 }
    return ((1 / this.reach / this.pose.away / TAN) * this.tall * 0.5 * css) / (MICRONS * 1e-6 * (SPAN / (this.shown?.radius ?? SPAN)))
  }
  /** Width of the crystal on show, from tip to tip, and its length along the axis, in millimetres. */
  get across() { const b = this.shown?.build(); return b ? (Math.max(b.tip, b.stout) * 2 * MICRONS) / 1000 : 0 }
  get along() { const b = this.shown?.build(); return b ? ((b.long * 2 + b.thick) * MICRONS) / 1000 : 0 }

  private toScreen(x: number, y: number, z = 0): [number, number] { const m = this.pose.turn.elements, p = this.pose, vx = m[0] * x + m[3] * y + m[6] * z, vy = m[1] * x + m[4] * y + m[7] * z, vz = p.away - (m[2] * x + m[5] * y + m[8] * z); return [((vx / vz / this.lens.x + p.x + 1) / 2) * this.wide, ((1 - (vy / vz / this.lens.y + p.y)) / 2) * this.tall] }
  /** From a point on the screen (-1 to 1) to the plane of a crystal, in units of its size. */
  private toPlane(p: Pose, sx: number, sy: number): [number, number] {
    const m = p.turn.elements, d = [(sx - p.x) * this.lens.x, (sy - p.y) * this.lens.y, -1], o = [0, 0, p.away], back = (v: number[]) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]], q = back(o), r = back(d), t = -q[2] / (Math.abs(r[2]) < 1e-4 ? 1e-4 : r[2]); return [q[0] + r[0] * t, q[1] + r[1] * t]
  }
  private place(f: Flake | null, deep: number) {
    const s = this.spot, tips: Array<[number, number]> = []; if (this.live.mode === 'arms') for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; tips.push(this.toScreen(Math.cos(a) * 1.13, Math.sin(a) * 1.13)) }
    this.onPlace(s && f && deep === 0 ? this.toScreen(s.x / this.reach, s.y / this.reach) : null, tips)
  }
  /** A tap: asks the ice when it grew here, throws a molecule, or picks a falling crystal. */
  private tap(sx: number, sy: number) {
    const l = this.live
    if (l.mode === 'inside' && l.deep > 0.7) { const [x, y] = this.toPlane(this.netPose, sx, sy); if (Math.hypot(x, y) < 3) { this.net.throwAt(x * this.netSize, y * this.netSize); this.onThrow() } return }
    if (l.mode === 'fall' && l.picked < 0) { const k = this.storm.pick(this.camera, sx, sy); if (k >= 0) this.onPick(k); return }
    const f = this.shown; if (!f || l.mode === 'inside') return
    const [x, y] = this.toPlane(this.pose, sx, sy), cx = x * this.reach, cy = y * this.reach, born = f.build().long > 1.2 ? undefined : f.cells.bornAt(cx, cy, f.age)
    if (born === undefined) { this.forget(); return }
    this.spot = { x: cx, y: cy }; const part = f.skies.length === 1 ? 0 : this.part(cx, cy, f.skies.length), sky = f.skies[part], m = Math.min(sky.length - 1, Math.floor(born)); this.onMark({ minute: born, weather: sky[m] })
  }
  private part(x: number, y: number, n: number) { return Math.floor(((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * n + (n === 6 ? 0.5 : 0)) % n }

  /** Turns the picture by hand. The nearer to the edge, the heavier it gets. A column has no face to lose, so it may go further. */
  private turn(yaw: number, pitch: number) {
    const h = this.live.hand, free = this.live.mode === 'inside' ? 0 : this.lean, base = this.aim ? mix(this.aim.pitch, 0, free) : 0, wide = 0.82 + free * 1.2, high = 0.82 + free * 0.5
    const push = (at: number, by: number, lo: number, hi: number) => clamp(at + by * (by > 0 ? clamp((hi - at) / 0.35, 0.08) : clamp((at - lo) / 0.35, 0.08)), lo, hi)
    h.yaw = push(h.yaw, yaw, -wide, wide); h.pitch = push(h.pitch, pitch, -high - base, high - base)
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0, moved = 0, many = false
    const down = (e: PointerEvent) => { this.holding = true; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 1) { moved = 0; many = false } else many = true; try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return
      const dx = e.clientX - was.x, dy = e.clientY - was.y; moved += Math.hypot(dx, dy)
      if (held.size === 1 && moved > 6 && !(l.mode === 'fall' && l.picked < 0)) { this.turn((dx / this.tall) * 2.6, (dy / this.tall) * 2.6) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.6, 7); gap = d }
    }
    const up = (e: PointerEvent) => { const was = held.get(e.pointerId); held.delete(e.pointerId); this.holding = held.size > 0; gap = 0; if (was && moved < 7 && !many && e.type === 'pointerup') { const b = c.getBoundingClientRect(); this.tap(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2) } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * 0.0014), 0.6, 7) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel) }
  }
  /** A falling crystal that is near and large. */
  pickOne() { return this.storm.nearest(this.camera) }
  /** For the share card: the crystal goes to the middle for one picture, then everything is put back before the page is shown again. */
  snapshot() {
    const { aim, bare, fade } = { aim: this.aim, bare: this.bare, fade: this.stage.fade }; this.bare = true; this.aim = null; this.stage.fade = 1; this.paint(1e-4); const picture = this.canvas.toDataURL('image/jpeg', 0.92)
    this.aim = aim; this.bare = bare; this.stage.fade = fade; this.paint(1e-4); return picture
  }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.picked?.flake.dispose(); this.growers.dispose()
    for (const x of [this.form, this.whole, this.plate, this.prism, this.backdrop, this.net, this.storm, this.behind, this.sky, this.copy, this.stage]) x?.dispose()
  }
}
