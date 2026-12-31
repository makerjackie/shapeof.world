/** Runs the picture: which scene is on, where the eye is, what the hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Beams, type Beam } from './beams'
import { Boat } from './boat'
import { LONG } from './delta'
import { Ground } from './ground'
import { heightAt, Isles, NAMED, SEA, type Atlas } from './isles'
import { Light, type HourId } from './light'
import { LookBack, type Gaze } from './lookback'
import type { Tale } from './model'
import { Reeds, sheetOf } from './reeds'
import { Printer, Signs, type Sign } from './signs'
import { Stage } from './stage'
import { CHASE, Voyage, type Mark } from './voyage'

export type ModeId = 'drift' | 'back' | 'map' | 'myth'
export type Live = {
  mode: ModeId
  /** False while the opening words are on the page and the boat finds its own way. */
  started: boolean
  bold: number
  auto: boolean
  /** Looking down on the whole river. */
  high: boolean
  /** The word that looks back, and the word picked on the map (-1 for none). */
  gaze: number
  pick: number
  still: boolean
}
type Shown = { signs: Sign[]; clear: [number, number, number][]; beams: Beam[]; lamp: { x: number; y: number; z: number } }
type Pose = { x: number; z: number; yaw: number; pitch: number; far: number; fov: number; /** Shift of the middle of the picture, in parts of its width and height. */ sx: number; sy: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (t: number) => t * t * (3 - 2 * t), RAD = Math.PI / 180
export const FONT = "'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', system-ui, sans-serif"

export class Theatre {
  readonly stage: Stage
  readonly camera = new T.PerspectiveCamera(42, 1, .3, 1200)
  readonly light: Light
  readonly ground: Ground
  readonly reeds: Reeds
  readonly signs: Signs
  readonly boat: Boat
  readonly beams = new Beams()
  voyage: Voyage | null = null
  lookback: LookBack | null = null
  isles: Isles | null = null
  /** Places of the words that can be pressed now. */
  marks: readonly Mark[] = []
  onPick: (word: number) => void = () => {}
  /** The name of an island was pressed. */
  onName: (island: number) => void = () => {}
  /** Where the eye hangs over the islands: place, and height of the view. */
  readonly over = { x: 0, z: 0, far: 150 }
  private to = { x: 0, z: 0, far: 150 }
  /** The scene on the page now; lags behind the choice while the picture darkens. */
  private shown: ModeId
  onTick: (delta: number) => void = () => {}
  /** Called once a frame with a way to find any place on the screen. */
  onPlaced: (at: (x: number, y: number, z: number) => { x: number; y: number; seen: boolean }) => void = () => {}
  private printer = new Printer(FONT)
  private view = new T.Vector2(1, 1)
  private back = new T.Scene()
  private front = new T.Scene()
  private wide = 1
  private tall = 1
  private raf = 0
  private last = 0
  private time = 0
  private high = 0
  private pose: Pose | null = null
  private hand = { yaw: 0, pitch: 0, zoom: 1 }
  private watch: ResizeObserver
  private lite: boolean
  private quality = 1; private fine = new Fine()
  private slow = 0
  private counted = 0
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.lite = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.shown = live.mode; this.stage = new Stage(canvas); this.light = new Light(hourOf(live.mode)); this.ground = new Ground(this.light, this.lite ? 1500 : 4000, !this.lite)
    this.ground.uniforms.uPool.value = this.beams.pool.texture
    this.reeds = new Reeds(this.light, { uMap: this.ground.uniforms.uMap, uFrame: this.ground.uniforms.uFrame, uPool: this.ground.uniforms.uPool }, this.lite ? 60 : 104, 3)
    this.signs = new Signs(this.light, this.ground.field.texture, this.printer, this.view); this.boat = new Boat(this.light, this.ground.field.texture, this.view)
    this.back.add(this.signs.down, this.boat.down); this.front.add(this.reeds.mesh, this.signs.up, this.boat.up); this.stage.fade = 0
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide / this.tall < .9 }
  /** Words that grow on the banks. */
  plant(words: readonly string[]) { this.reeds.sheet = sheetOf(words, FONT) }
  /** Sets the boat on a new river. */
  launch(tale: Tale) { this.voyage = new Voyage(tale, this.narrow, this.signs); this.pose = null; this.high = 0; this.stage.fade = 0; return this.voyage }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.lite ? 1.45e6 : 3.2e6) * this.quality, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); const w = this.stage.gl.domElement.width, h = this.stage.gl.domElement.height; this.ground.resize(w, h); this.view.set(w, h); if (this.voyage) this.voyage.delta.narrow = this.narrow; if (this.lookback && this.lookback.narrow !== this.narrow) this.ask(this.lookback.gaze)
  }
  private step(now: number) {
    const delta = Math.min(.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    this.slow = mix(this.slow || strain(delta), strain(delta), .05); this.counted++; if (this.counted > 90 && this.slow > .0225 && this.quality > .35) { this.quality *= .75; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }

  /** Behind the boat, or above the whole river. */
  private aim(v: Voyage): { near: Pose; high: Pose } {
    const n = this.narrow, b = v.boat(), d = v.delta, eye = CHASE[n ? 'narrow' : 'wide'], ahead = n ? 9 : 9.8, run = eye.behind + ahead, yaw = d.last.turn * .9, open = !this.live.started && this.live.mode === 'drift'
    const near: Pose = { x: b.x + Math.sin(yaw) * ahead, z: b.z - Math.cos(yaw) * ahead, yaw, pitch: Math.atan2(eye.up, run) / RAD, far: Math.hypot(run, eye.up), fov: n ? 60 : 45, sx: n ? 0 : open ? .17 : .12, sy: n ? (open ? -.12 : -.04) : open ? 0 : -.015 }
    let x0 = 9e9, x1 = -9e9, z0 = 9e9, z1 = -9e9; for (const r of d.road) for (const [x, z] of [[r.x0, r.z0], [r.x, r.z]]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    // A phone shows the last few forks, a wide screen the whole leaf.
    const aspect = this.wide / this.tall, long = clamp(z1 - z0 + LONG * 2.2, 78, 170), x = (x0 + x1) / 2, z = n ? z0 + 19 : z0 - LONG * 1.1 + long / 2
    // Wide screens see the river run from left to right, so that the words read as a line.
    const high: Pose = n ? { x: x * .5 + b.x * .5, z, yaw: 0, pitch: 60, far: 58 / (2 * Math.tan(25 * RAD) * aspect), fov: 50, sx: 0, sy: -.12 } : { x, z, yaw: -90 * RAD, pitch: 58, far: Math.max(long / aspect, 54) / (2 * Math.tan(21 * RAD) * .92), fov: 42, sx: .02, sy: -.045 }
    return { near, high }
  }

  /** The sentence that looks back at itself. */
  ask(gaze: Gaze) { this.lookback = new LookBack(gaze, this.narrow, this.signs, this.live.gaze); this.pose = null }
  chart(atlas: Atlas) { this.isles?.dispose(); if (this.isles) this.front.remove(this.isles.mesh); this.isles = new Isles(atlas, this.light, FONT, (this.narrow ? 19 * 2 * Math.tan(25 * RAD) : 23 * 2 * Math.tan(20 * RAD)) / this.tall, atlas.names.map(([n]) => this.signs.wide(n, this.nameTall) * .5)); this.isles.mesh.visible = false; this.front.add(this.isles.mesh); this.to.far = this.over.far = this.farthest }
  /** Height of the islands' names for every unit of distance. */
  private get nameTall() { return this.narrow ? .031 : .0275 }
  get farthest() { return this.narrow ? 235 : 196 }
  /** Flies to a place on the map; `far` is how high the view stays. */
  fly(x: number, z: number, far: number) { this.to = { x, z, far } }

  paint(delta: number) {
    const l = this.live, { light, ground, stage, camera } = this; if (!l.still) this.time += delta
    // The picture goes dark for a moment between two scenes.
    if (this.shown !== l.mode) { stage.fade = l.still ? 0 : stage.fade - delta / .28; if (stage.fade <= 0) { stage.fade = 0; this.shown = l.mode; this.pose = null; light.go(hourOf(l.mode), 1) } } else stage.fade = Math.min(1, stage.fade + delta / .8)
    light.go(hourOf(this.shown), 1); light.uniforms.uTime.value = this.time; light.aside = this.narrow ? this.shown === 'drift' ? 15 : 0 : this.shown === 'map' ? -40 : 0
    const mode = this.shown, ready = mode === 'back' ? this.lookback : mode === 'map' ? this.isles : this.voyage; if (!ready) { stage.fade = 0; this.marks = []; this.placed(); stage.show(); return }
    ground.lay(mode === 'map' ? this.isles!.chart : null); ground.uniforms.uIslands.value = mode === 'map' ? 1 : 0; this.reeds.uniforms.uTall.value = mode === 'map' ? .34 : 1; if (this.isles) this.isles.mesh.visible = mode === 'map'; this.boat.up.visible = this.boat.down.visible = mode !== 'map'
    const { signs, clear, beams, lamp } = mode === 'back' ? this.gazing(delta) : mode === 'map' ? this.flying(delta) : this.sailing(this.voyage!, delta)
    this.beams.shine(lamp, beams); this.look(this.pose!); const at = camera.position; light.uniforms.uFog.value /= 1 + Math.max(0, at.y - 9) * (mode === 'map' ? .03 : .12)
    ;(this.reeds.uniforms.uClear.value as T.Vector3[]).forEach((c, i) => { const q = clear[i]; if (!q) return void c.set(0, 0, 0); const l = Math.hypot(at.x - q[0], at.z - q[1]) || 1; c.set(q[0] + (at.x - q[0]) / l * q[2] * .55, q[1] + (at.z - q[1]) / l * q[2] * .55, q[2] * 1.25) })
    this.signs.show(signs); this.frame()
    film({ camera, live: l, theatre: this, voyage: this.voyage, light, stage, delta })
    const { gl } = stage; ground.survey(gl, camera); this.beams.paint(gl, ground.frame.value); gl.setRenderTarget(stage.light); gl.clear(); ground.draw(gl, camera); gl.render(this.back, camera); gl.render(this.front, camera); this.beams.draw(gl, camera); stage.show(); this.placed()
  }
  private sailing(v: Voyage, delta: number): Shown {
    const l = this.live; v.bold = l.bold; v.auto = l.auto; v.step(delta, l.still); this.high = l.still ? +l.high : mix(this.high, +l.high, 1 - Math.exp(-1.5 * delta)); if (Math.abs(this.high - +l.high) < .002) this.high = +l.high
    const hi = smooth(this.high), d = v.delta; d.high = hi; this.light.uniforms.uAbove.value = hi; this.ground.pour(d.flow(l.still ? 99 : delta, d.road.length - 1 + v.t)); const b = v.boat()
    const { near, high } = this.aim(v), k = this.pose && !l.still ? 1 - Math.exp(-2.6 * delta) : 1, was = this.pose ?? near
    const goal: Pose = { x: mix(near.x, high.x, hi), z: mix(near.z, high.z, hi), yaw: mix(near.yaw, high.yaw, hi), pitch: mix(near.pitch, high.pitch, hi), far: mix(near.far, high.far, hi ** 1.5), fov: mix(near.fov, high.fov, hi), sx: mix(near.sx, high.sx, hi), sy: mix(near.sy, high.sy, hi) }
    const pose = this.pose = Object.fromEntries(Object.entries(goal).map(([key, to]) => [key, mix(was[key as keyof Pose], to, k)])) as Pose, { signs, clear } = v.scene(hi), afloat = v.phase === 'sail' || v.phase === 'back'
    this.marks = v.marks; this.boat.put(b.x, b.z, b.turn + 1.08 + .16 * Math.sin(this.time * .31), this.time, mix(.68, this.narrow ? 2.2 : 2.6, hi)); this.ground.uniforms.uBoat.value.set(b.x, b.z, b.turn, (afloat ? 1 : .3) * (1 - hi)); const lamp = { x: b.x, y: .6, z: b.z }; this.light.uniforms.uLampAt.value.copy(lamp)
    return { signs, clear, beams: [], lamp }
  }
  private gazing(delta: number): Shown {
    this.light.uniforms.uAbove.value = 0
    const g = this.lookback!, l = this.live, n = this.narrow, { signs, beams, lamp } = g.scene(clamp(l.gaze, 0, g.places.length - 1), delta, l.still), aspect = this.wide / this.tall, fov = n ? 50 : 40, across = 2 * Math.tan(fov * RAD / 2) * aspect
    this.pose = n ? { x: 0, z: g.box.z, yaw: 0, pitch: 47, far: Math.max(g.box.deep * .96 / (2 * Math.tan(fov * RAD / 2)) / .62, 8.4 / across / .9), fov, sx: 0, sy: -.062 } : { x: g.box.x, z: g.box.z, yaw: 0, pitch: 29, far: g.box.wide / across / .90, fov, sx: 0, sy: this.tall < 520 ? -.15 : -.07 }
    this.ground.pour(g.channels); this.marks = g.places.map(p => ({ x: p.x, y: g.tall, z: p.z })); this.boat.put(lamp.x, lamp.z, lamp.turn, this.time, n ? .42 : .5); this.ground.uniforms.uBoat.value.set(0, 0, 0, 0); const at = { x: lamp.x, y: 1.0, z: lamp.z }; this.light.uniforms.uLampAt.value.copy(at)
    const to = beams.reduce<Beam | null>((b, c) => c.power > (b?.power ?? 0) ? c : b, null), lane = n && to ? [.2, .4, .6, .8].map((k): [number, number, number] => [mix(at.x, to.x, k), mix(at.z, to.z, k), 1.7]) : []
    return { signs, clear: [...lane, ...g.places.slice(0, 12).map((p): [number, number, number] => [p.x, p.z, g.tall])], beams, lamp: at }
  }
  private flying(delta: number): Shown {
    this.light.uniforms.uAbove.value = 0
    const l = this.live, o = this.over, k = l.still ? 1 : 1 - Math.exp(-3 * delta); o.x = mix(o.x, this.to.x, k); o.z = mix(o.z, this.to.z, k); o.far = Math.exp(mix(Math.log(o.far), Math.log(this.to.far), k)); const up = smooth(clamp((Math.log(o.far) - Math.log(22)) / (Math.log(this.farthest) - Math.log(22))))
    this.pose = { x: o.x, z: o.z, yaw: 0, pitch: mix(27, this.narrow ? 66 : 56, up), far: o.far, fov: this.narrow ? 50 : 40, sx: this.narrow ? 0 : mix(.08, .13, up), sy: this.narrow ? -.05 : mix(0, .075, up) }; this.isles!.far = o.far; this.marks = []; this.light.uniforms.uLampAt.value.set(0, -99, 0)
    const m = this.isles!, near = smooth(clamp((o.far - NAMED + 8) / 16)), tall = o.far * this.nameTall
    const signs = near < .3 || l.pick >= 0 ? [] : m.atlas.names.map(([word, x, z]): Sign => ({ word, x: x * SEA, y: tall * .55, z: z * SEA, tall, grow: near, tint: GOLD, lit: .12, solid: near })); this.named = signs.length > 0
    return { signs, clear: [], beams: [], lamp: { x: 0, y: 0, z: 0 } }
  }
  private look(p: Pose) {
    const { camera } = this, h = this.hand, yaw = p.yaw + h.yaw, pitch = clamp(p.pitch * RAD + h.pitch, .09, 1.45), far = p.far / h.zoom, flat = Math.cos(pitch) * far
    camera.fov = p.fov; camera.aspect = this.wide / this.tall; camera.position.set(p.x - Math.sin(yaw) * flat, Math.sin(pitch) * far, p.z + Math.cos(yaw) * flat); camera.lookAt(p.x, 0, p.z); camera.setViewOffset(this.wide, this.tall, -p.sx * this.wide, p.sy * this.tall, this.wide, this.tall); camera.updateMatrixWorld(); this.light.uniforms.uEye.value.copy(camera.position)
  }
  /** Fits the growth on the banks and the land seen from above to what the eye sees. */
  private frame() {
    const { camera } = this, at = camera.position, f = camera.getWorldDirection(new T.Vector3()), flat = Math.hypot(f.x, f.z) || 1, space = this.lite ? .60 : .46, side = this.lite ? 60 : 104, whole = 2 ** Math.floor(Math.max(0, Math.log2(at.y / 15))), reach = side * .5 * space * whole * 4, steep = clamp(-f.y / flat, .1, 3), centre = Math.min(at.y / steep, reach * .62), ahead = Math.max(reach * .30, centre)
    this.reeds.stand(at.x + f.x / flat * ahead * .72, at.z + f.z / flat * ahead * .72, at.y, 15, space); this.ground.frame.value.set(at.x + f.x / flat * ahead, at.z + f.z / flat * ahead, reach * .92)
  }
  /** The word on the map under the pointer, or -1. */
  private under(e: { clientX: number; clientY: number }) {
    const m = this.isles; if (!m) return -1; const box = this.canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, tall = heightAt(this.over.far, m.scale); let best = 26, pick = -1
    for (let i = 0; i < m.count; i++) { if (m.seen[i] < this.over.far * .95 && this.live.pick < 0) continue; const p = this.spot.set(m.atlas.x[i] * SEA, tall * .5, m.atlas.z[i] * SEA).project(this.camera); if (p.z > 1) continue; const px = (p.x + 1) / 2 * this.wide, py = (1 - p.y) / 2 * this.tall, unit = this.tall / (2 * Math.tan(this.camera.fov * RAD / 2) * this.camera.position.distanceTo(this.spot.set(m.atlas.x[i] * SEA, 0, m.atlas.z[i] * SEA))), dx = Math.max(0, Math.abs(px - x) - m.half[i] * tall * unit), dy = Math.max(0, Math.abs(py - y) - tall * .5 * unit), d = Math.hypot(dx, dy); if (d < best) { best = d; pick = i } }
    return pick
  }
  private named = false
  /** From high up, where the islands wear their names: the island under the pointer (its name or its land), or -1. */
  private nameUnder(e: { clientX: number; clientY: number }) {
    const m = this.isles; if (!m || !this.named) return -1; const box = this.canvas.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top, tall = this.over.far * this.nameTall, unit = this.tall / (2 * Math.tan(this.camera.fov * RAD / 2) * this.over.far)
    const name = m.atlas.names.findIndex(([n, x, z]) => { const p = this.spot.set(x * SEA, tall * .9, z * SEA).project(this.camera); return Math.abs((p.x + 1) / 2 * this.wide - px) < Math.max(26, this.signs.wide(n, tall) * .5 * unit + 6) && Math.abs((1 - p.y) / 2 * this.tall - py) < 26 }); if (name >= 0) return name
    const eye = this.camera.position, ray = this.spot.set(px / this.wide * 2 - 1, 1 - py / this.tall * 2, .5).unproject(this.camera).sub(eye), far = -eye.y / ray.y, gx = eye.x + ray.x * far, gz = eye.z + ray.z * far; let best = 13, at = -1
    m.atlas.names.forEach(([, x, z], i) => { const d = Math.hypot(x * SEA - gx, z * SEA - gz); if (d < best) { best = d; at = i } }); return at
  }
  private spot = new T.Vector3()
  private placed() { this.onPlaced((x, y, z) => { const p = this.spot.set(x, y, z).project(this.camera); return { x: (p.x + 1) / 2 * this.wide, y: (1 - p.y) / 2 * this.tall, seen: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 } }) }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0, moved = 0
    const zoom = (k: number) => { if (this.live.mode === 'map') this.to.far = clamp(this.to.far / k, 14, this.farthest * 1.1); else this.hand.zoom = clamp(this.hand.zoom * k, .6, 2.2) }
    const press = (e: PointerEvent) => { canvas.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY }); gap = 0; moved = 0 }
    const move = (e: PointerEvent) => {
      const was = down.get(e.pointerId); if (!was) return; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); const h = this.hand
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) zoom(d / gap); gap = d; moved = 99; return }
      moved += Math.abs(e.clientX - was.x) + Math.abs(e.clientY - was.y)
      if (this.live.mode === 'map') { const s = this.over.far * 2 * Math.tan(this.camera.fov * RAD / 2) / this.tall; this.to.x = this.over.x = clamp(this.over.x - (e.clientX - was.x) * s, -SEA, SEA); this.to.z = this.over.z = clamp(this.over.z - (e.clientY - was.y) * s * 1.25, -SEA, SEA); return }
      h.yaw = clamp(h.yaw - (e.clientX - was.x) * .003, -1.2, 1.2); h.pitch = clamp(h.pitch + (e.clientY - was.y) * .0025, -.25, .9)
    }
    const lift = (e: PointerEvent) => { if (!down.delete(e.pointerId)) return; gap = 0; if (moved < 7 && e.type === 'pointerup' && this.live.mode === 'map') { const name = this.nameUnder(e); if (name >= 0) this.onName(name); else this.onPick(this.under(e)) } }, wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0011)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }
  recentre() { this.hand = { yaw: 0, pitch: 0, zoom: 1 } }
  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', .92) } catch { return null } }
  dispose() { cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.printer.dispose(); this.isles?.dispose(); this.beams.dispose(); this.signs.dispose(); this.boat.dispose(); this.reeds.dispose(); this.ground.dispose(); this.light.dispose(); this.stage.dispose() }
}
const GOLD = [1.75, 1.06, .30] as const
const hourOf = (mode: ModeId): HourId => ({ drift: 'evening', back: 'dusk', map: 'day', myth: 'mist' } as const)[mode]
