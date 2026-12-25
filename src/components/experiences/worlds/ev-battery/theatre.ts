/** Runs the picture: which view is on, where the camera is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { Car, cellAt, GRID, wheel } from './car'
import { shared } from './light'
import { WARM, COLD, type Help, type Way } from './model'
import { Miles } from './miles'
import { GAP_MARKS, Micro } from './micro'
import { charge, CRUISE_KW, FULL_KW, powerAt, push, THIEVES, trip, type Push } from './model'
import { Night } from './night'
import { FACE, Layers, Roll, STACK } from './roll'
import { Stage } from './stage'
import { rig, type Rig } from './view'

export type ModeId = 'night' | 'miles' | 'inside' | 'charge'
/** Which set of names is on the picture. */
export type MarkSet = 'road' | 'layers' | 'gap' | 'fill' | ''
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Outside, °C, as set by the visitor. */
  temp: number
  way: Way
  help: Help
  /** How far in: 0 is the whole car, 1 is the gap between two layers. */
  deep: number
  playing: boolean
  /** Foot on the pedal. */
  pedal: boolean
  /** Charging power, 0 slow to 1 fast, and whether the battery has been warmed first. */
  power: number
  warmed: boolean
  hand: Hand
  still: boolean
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** The cell that is taken out, and how far it is lifted. */
const PICKED = 44 * GRID.across + 12, CHOSEN = cellAt(PICKED), LIFT = 0.17
type Key = [at: number, tx: number, ty: number, tz: number, yaw: number, pitch: number, away: number]
const OPEN = 1.6, face = FACE + OPEN / 2, METRES: Key[] = [[0.2, 0.12, 0.26, -0.05, -0.98, 0.58, 3], [0.38, CHOSEN[0], CHOSEN[1] + LIFT * 0.8, CHOSEN[2], -0.86, 0.34, 0.62], [0.55, CHOSEN[0], CHOSEN[1] + LIFT + 0.005, CHOSEN[2], -0.95, 0.42, 0.225], [0.63, CHOSEN[0] + Math.cos(face) * 0.003, CHOSEN[1] + LIFT + 0.02, CHOSEN[2] + Math.sin(face) * 0.003, -0.98, 0.56, 0.075], [0.72, CHOSEN[0] + Math.cos(face) * 0.0068, CHOSEN[1] + LIFT + 0.0313, CHOSEN[2] + Math.sin(face) * 0.0068, -1.02, 0.5, 0.0075], [0.8, CHOSEN[0] + Math.cos(face) * 0.0068, CHOSEN[1] + LIFT + 0.0315, CHOSEN[2] + Math.sin(face) * 0.0068, -1.02, 0.48, 0.0016]]
const MICRONS: Key[] = [[0.72, 6, -12, -20, 0.34, 0.5, 900], [0.8, 4, -14, -16, 0.34, 0.46, 560], [0.94, 0, -8, 0, 0.12, 0.22, 90]]
/** The camera at `d` on its way, eased between the places in the list; distances shrink by equal factors. */
function path(keys: Key[], d: number, start: Rig): Rig {
  const all: Key[] = keys === METRES ? [[0, start.tx, start.ty, start.tz, start.yaw, start.pitch, start.away], ...keys] : keys; let i = 0; while (i < all.length - 2 && d > all[i + 1][0]) i++
  const p = all[i], q = all[i + 1], t = clamp((d - p[0]) / (q[0] - p[0])), m = (k: 1 | 2 | 3 | 4 | 5) => { const a = all[Math.max(0, i - 1)], b = all[Math.min(all.length - 1, i + 2)], near = q[6] / p[6], w = Math.abs(near - 1) < 0.01 ? t : (1 - near ** t) / (1 - near); void a; void b; return k <= 3 ? mix(p[k], q[k], w) : mix(p[k], q[k], t * t * (3 - 2 * t)) }
  return { ...start, tx: m(1), ty: m(2), tz: m(3), yaw: m(4), pitch: m(5), away: p[6] * (q[6] / p[6]) ** t }
}

export class Theatre {
  readonly stage: Stage
  readonly car: Car
  readonly night: Night
  readonly miles: Miles
  readonly roll: Roll
  readonly layers: Layers
  readonly micro: Micro
  /** What the pack is doing right now, for the readings on the page. */
  now: Push = push(CRUISE_KW, WARM)
  /** Battery temperature while charging. */
  packTemp = COLD
  onTick: (delta: number) => void = () => {}
  /** Where the names go, in pixels, and whether each is to be seen. */
  onPlace: (set: MarkSet, spots: Array<[x: number, y: number, seen: boolean]>) => void = () => {}
  opening = false
  /** A card is open on the right; the road makes room for it. */
  carded = false
  seconds = 0
  /** Outside temperature on show; it follows the slider softly. */
  temp: number
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  wide = 1
  tall = 1
  private light: boolean
  private closed = false
  private bare = false
  private aim: Rig | null = null
  private spin = still()
  private was: ModeId | '' = ''
  private wasDeep = 0
  /** How far the change from the last view to this one has come. */
  private turn = 1
  readonly camera = new T.PerspectiveCamera(30, 1, 0.05, 900)
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, this.light ? 2 : 4); this.car = new Car(this.light); this.night = new Night(this.light); this.miles = new Miles(this.light); this.roll = new Roll(this.light); this.layers = new Layers(this.light); this.micro = new Micro(this.light, wheel(this.light)); this.roll.group.scale.setScalar(0.001); this.temp = live.temp; this.chosenSeed = (this.car.cells.geometry.getAttribute('aAt') as T.BufferAttribute).getW(PICKED)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    window.setTimeout(() => void this.warm(), 1200); this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  /** Builds the shaders of the other views ahead of time, so that nobody waits when they get there. */
  private async warm() { const { gl } = this.stage; for (const scene of [this.miles.scene, this.roll.group, this.layers.scene, this.micro.scene]) { if (this.closed) return; await gl.compileAsync(scene, this.camera).catch(() => {}) } }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.5e6 : 3.1e6) * this.quality; this.stage.resize(box.width, box.height, this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))))
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || delta, delta, 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }
  private paint(delta: number) {
    if (this.closed) return
    const l = this.live, quick = l.still, soft = (rate: number) => (quick ? 1 : 1 - Math.exp(-delta * rate)); this.seconds += quick ? 0 : delta; this.stage.fade = quick ? 1 : Math.min(1, this.stage.fade + delta / 0.9)
    this.temp = mix(this.temp, l.temp, soft(5)); const cold = clamp((WARM - this.temp) / (WARM - COLD))
    shared.uTime.value = this.seconds; shared.uCold.value = cold; shared.uSnow.value = ease(0.42, 0.86, cold); shared.uHeat.value = l.mode === 'inside' ? mix(1, 0.34, ease(0.18, 0.42, l.deep)) : 1
    const cut = this.was !== '' && (l.mode !== this.was ? !(l.mode === 'inside' && this.was === 'night' && l.deep < 0.2) : l.mode === 'inside' && Math.abs(l.deep - this.wasDeep) > 0.4)
    if (cut) { this.stage.keep(); this.turn = 0; this.aim = null; this.spin = { ...l.hand } } this.was = l.mode; this.wasDeep = l.deep; this.turn = quick ? 1 : Math.min(1, this.turn + delta / 0.8)
    const to = rig(l.mode === 'inside' ? 'night' : l.mode, this.narrow, this.wide / this.tall, this.opening, this.bare, this.tall < 480), a = this.aim ??= { ...to }; if (this.carded && l.mode === 'miles' && !this.narrow && !this.bare) to.x -= 0.24; const k = soft(2.6); for (const key of Object.keys(to) as Array<keyof Rig>) a[key] = mix(a[key], to[key], k)
    const s = this.spin, e = soft(7); s.yaw = mix(s.yaw, l.hand.yaw, e); s.pitch = mix(s.pitch, l.hand.pitch, e); s.zoom = mix(s.zoom, l.hand.zoom, e)
    if (l.mode === 'miles') this.above(a, cold, soft(3.2)); else if (l.mode === 'inside') this.inward(a, cold, delta); else if (l.mode === 'charge') this.filling(a, delta); else this.outside(a, cold); if (this.turn < 1) this.stage.melt(1 - ease(0, 1, this.turn)); film({ theatre: this, live: l, seconds: this.seconds, aim: a }); this.stage.show(); this.name()
  }
  private spot = new T.Vector3()
  private at(x: number, y: number, z: number, seen = true): [number, number, boolean] { const p = this.spot.set(x, y, z).project(this.camera); return [(p.x + 1) * 0.5 * this.wide, (1 - p.y) * 0.5 * this.tall, seen && p.z < 1] }
  private name() {
    const l = this.live, m = this.miles
    if (l.mode === 'miles') { const t = trip(l.temp, l.way, l.help); this.onPlace('road', [...THIEVES.map((k, i) => this.at(m.places[i].x, m.places[i].y + 0.1, m.places[i].z, t.lost[k] / t.full > 0.022)), this.at(m.end.x, m.end.y + 2.5, m.end.z), this.at(m.here.x, m.here.y + 0.7, m.here.z)]) }
    else if (l.mode === 'inside' && l.deep > 0.78 && l.deep < 0.885) this.onPlace('layers', ([['copper', 40], ['graphite', 26], ['separator', 62], ['cathode', 0], ['aluminium', 16]] as const).map(([k, top]) => this.at((STACK[k][0] + STACK[k][1]) / 2, top + 6, 0)))
    else if (l.mode === 'inside' && l.deep > 0.95) this.onPlace('gap', GAP_MARKS.map(([x, y, z]) => this.at(x, y, z)))
    else if (l.mode === 'charge') this.onPlace('fill', GAP_MARKS.map(([x, y, z], k) => this.at(k === 4 ? -12 : x, k === 4 ? 16 : y + (k === 1 ? 5 : 2), z, k !== 3 && (k !== 4 || this.micro.metal > 0.3))))
    else this.onPlace('', [])
  }
  /** The picture without the page, for a shared card. */
  snapshot() {
    const { aim, bare, stage } = this, fade = stage.fade; this.bare = true; this.aim = null; stage.fade = 1; this.paint(1e-4); const picture = this.canvas.toDataURL('image/jpeg', 0.92)
    this.aim = aim; this.bare = bare; stage.fade = fade; this.paint(1e-4); return picture
  }
  /** Points the camera at a place, with that place shifted on the screen to where there is room. */
  look(a: Rig, yaw: number, pitch: number, zoom: number) {
    const c = this.camera, away = a.away / zoom; c.fov = a.fov; c.near = away * 0.04; c.far = Math.max(900, away * 60); if (away < 1) c.far = away * 900; c.aspect = this.wide / this.tall; c.position.set(a.tx + Math.cos(yaw) * Math.cos(pitch) * away, a.ty + Math.sin(pitch) * away, a.tz + Math.sin(yaw) * Math.cos(pitch) * away)
    c.lookAt(a.tx, a.ty, a.tz); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -a.x; c.projectionMatrix.elements[9] = -a.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); shared.uEye.value.copy(c.position)
  }
  private outside(a: Rig, cold: number) {
    const gl = this.stage.gl, s = this.spin, drift = this.live.still ? 0 : Math.sin(this.seconds * 0.12) * 0.05, pitch = clamp(a.pitch + s.pitch, 0.02, 1.3)
    this.look(a, a.yaw + s.yaw + drift, pitch, s.zoom); if (this.camera.position.y < 0.35) { this.camera.position.y = 0.35; this.camera.lookAt(a.tx, a.ty, a.tz); this.camera.updateMatrixWorld() }
    this.garage(cold, 0); gl.setRenderTarget(this.stage.light); gl.clear(); this.night.draw(gl, this.camera, this.stage.light.height)
  }
  /** From the car down to the gap between two layers, in one move. */
  private inward(a: Rig, cold: number, delta: number) {
    const gl = this.stage.gl, d = this.live.deep, s = this.spin, { light, old } = this.stage, melt = d < 0.8 ? ease(0.73, 0.79, d) : 1 + ease(0.88, 0.94, d)
    this.power(delta, cold)
    const draw = (which: number, into: T.WebGLRenderTarget) => {
      if (which === 0) { const v = path(METRES, d, a); this.look(v, v.yaw + s.yaw * (1 - ease(0.6, 0.75, d) * 0.7), clamp(v.pitch + s.pitch * 0.6, 0.05, 1.4), s.zoom); this.garage(cold, d); gl.setRenderTarget(into); gl.clear(); this.night.draw(gl, this.camera, into.height) }
      else if (which === 1) { const v = path(MICRONS, d, a); if (this.narrow) { v.away *= 1.5; v.y = this.bare ? 0 : -0.12 } else if (!this.bare) { const g = ease(0.86, 0.95, d); v.x = mix(this.tall < 480 ? 0.42 : 0.36, v.x, g); v.y = 0 } this.look(v, Math.PI / 2 + v.yaw + s.yaw * 0.4, clamp(v.pitch + s.pitch * 0.4, 0.05, 1.2), s.zoom); gl.setRenderTarget(into); gl.clear(); gl.render(this.layers.scene, this.camera) }
      else { this.gap(into, 1, ease(0.88, 1, d)) }
    }
    const first = Math.floor(melt), part = melt - first; if (part > 0.001 && first < 2) { draw(first, old); draw(first + 1, light); this.stage.melt(1 - part) } else draw(first, light)
  }
  /** The battery answers the foot on the pedal. */
  private power(delta: number, cold: number) { const m = this.micro, t = WARM + (COLD - WARM) * cold; this.now = push(this.live.pedal ? FULL_KW : CRUISE_KW, t); m.way = 1; m.celsius = t; m.stuck = 0; m.amps = mix(m.amps, this.now.amps, 1 - Math.exp(-delta * 4)); if (this.live.deep > 0.86) m.tick(Math.min(delta, 0.05) * (this.live.still ? 0.35 : 1), 0) }
  private gap(into: T.WebGLRenderTarget, way: 1 | -1, near: number) {
    const gl = this.stage.gl, s = this.spin, v = rig(way > 0 ? 'inside' : 'charge', this.narrow, this.wide / this.tall, this.opening, this.bare, this.tall < 480), m = this.micro; m.wheel.visible = way > 0; const away = v.away * (1 + 1.4 * (1 - near) ** 2)
    this.look({ ...v, away }, Math.PI / 2 + v.yaw + clamp(s.yaw, -0.8, 0.8) + (this.live.still ? 0 : 0.03 * Math.sin(this.seconds * 0.17)), clamp(v.pitch + s.pitch * 0.7, -0.5, 1.2), s.zoom); m.u.uMilk.value = away / s.zoom - 34; m.u.uSize.value.set(into.width, into.height); m.u.uShift.value.set(v.x, v.y)
    gl.setRenderTarget(into); gl.clear(); gl.render(m.scene, this.camera)
  }
  private filling(a: Rig, delta: number) {
    void a; const l = this.live, m = this.micro, want = l.warmed ? 35 : COLD + 10, c = charge(powerAt(l.power), this.packTemp); this.packTemp = l.still ? want : this.packTemp + clamp(want - this.packTemp, -delta * 22, delta * 9); shared.uCold.value = clamp((WARM - this.packTemp) / (WARM - COLD))
    m.way = -1; m.celsius = this.packTemp; m.stuck = c.stuck; m.amps = mix(m.amps, 1 + c.rate * 5, 1 - Math.exp(-delta * 3)); m.tick(Math.min(delta, 0.05) * (l.still ? 0.35 : 1), clamp(c.stuck * 1.1 * Math.min(1, 0.25 + c.rate / 1.6))); this.gap(this.stage.light, -1, 1)
  }
  /** Puts the car into the snow, takes it apart as far as `d` says, and lifts one cell out. */
  private garage(cold: number, d: number) {
    const group = this.car.group; if (group.parent !== this.night.scene) { group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.setScalar(1); this.night.scene.add(group); group.updateMatrixWorld(true) } shared.uHome.value.identity()
    const u = this.car.uniforms, r = this.roll; u.uFrost.value = ease(0.45, 1, cold); u.uGlowCabin.value = (0.25 + 0.75 * cold) * (1 - ease(0.03, 0.16, d)); u.uGhost.value = 1 - ease(0.05, 0.2, d); this.car.peel.value = d > 0 ? mix(1.6, 0.31, ease(0.03, 0.2, d)) : 9; this.night.snowfall.value = ease(0.55, 0.95, cold) * (1 - ease(0.3, 0.45, d))
    const out = ease(0.22, 0.4, d); if (out > 0 && r.group.parent !== this.night.scene) this.night.scene.add(r.group); r.group.visible = out > 0; u.uHide.value = out > 0 ? this.chosenSeed : -1; r.group.position.set(CHOSEN[0], CHOSEN[1] + LIFT * out, CHOSEN[2]); r.uniforms.uOpen.value = OPEN * ease(0.42, 0.56, d); r.uniforms.uLift.value = ease(0.4, 0.55, d)
    this.night.shade(this.stage.gl, group)
  }
  private chosenSeed = 0
  private above(a: Rig, cold: number, k: number) {
    const gl = this.stage.gl, s = this.spin, sway = this.live.still ? 0 : Math.sin(this.seconds * 0.1) * 0.03, l = this.live
    this.look(a, a.yaw + clamp(s.yaw, -0.9, 0.9) + sway, clamp(a.pitch + s.pitch, 0.3, 1.35), s.zoom); this.miles.lay(trip(l.temp, l.way, l.help), this.car.group, this.narrow ? 0.62 : 0.5, k)
    if (this.car.group.parent !== this.miles.scene) this.miles.scene.add(this.car.group)
    { const u = this.car.uniforms; u.uFrost.value = ease(0.45, 1, cold); u.uGhost.value = 1; u.uGlowCabin.value = 0.4; u.uHide.value = -1; this.car.peel.value = 9 } gl.setRenderTarget(this.stage.light); gl.clear(); gl.render(this.miles.scene, this.camera)
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return; const dx = e.clientX - was.x, dy = e.clientY - was.y
      if (held.size === 1) { l.hand.yaw = clamp(l.hand.yaw + (dx / this.tall) * 2.2, -3.2, 3.2); l.hand.pitch = clamp(l.hand.pitch + (dy / this.tall) * 1.6, -0.6, 1) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 2) { const [p, q] = [...held.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.6, 3.5); gap = d }
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * 0.0014), 0.6, 3.5) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel) }
  }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.car.dispose(); this.night.dispose(); this.miles.dispose(); this.roll.dispose(); this.layers.dispose(); this.micro.dispose(); this.stage.dispose() }
}
