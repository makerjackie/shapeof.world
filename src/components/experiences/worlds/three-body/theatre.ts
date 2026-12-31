/** Runs the picture: which act is on, what day it is, where the eye is and what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { suns, type Course } from './course'
import { Crowd, YEAR, ellipse, realTriple } from './fate'
import { openHeights, openThings } from './files'
import { EYE, Ground } from './ground'
import type { Moment, Sky, Vec } from './moment'
import { Space, pathColours, planetColour, sunColours, type Colour } from './space'
import { Fill, Stage, lightTarget } from './stage'
import { HOME_YAW, crowdCourse, spin, twin, type Dance, type Twin } from './story'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'look' | 'space' | 'nudge' | 'fate' | 'dance'
export type FateId = 'jumble' | 'pair' | 'real'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** The opening title or its one-metre preview is still up. */
  opening: boolean
  day: number
  /** Which of the three nudges, and how far its two worlds have run. */
  nudge: number
  apart: number
  paths: boolean
  fate: FateId
  year: number
  /** Distance at which the real triple is seen, on a log scale from 0 to 1. */
  far: number
  dance: string
  /** Rounds since the dance was given a push; negative when it was not. */
  pushed: number
  hand: Hand
  playing: boolean
  still: boolean
}
export type Files = { land: string; slopes: string; sand: string; crust: string; things: string }

const RAD = Math.PI / 180, AU_KM = 149597870.7, PLANET_AU = 6371 / AU_KM
const mix = (a: number, b: number, t: number) => a + (b - a) * t, smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const clamp = T.MathUtils.clamp
/** Suns are drawn this many times too wide from far away, so they can be seen at all. The page says so too. */
const SUN_GROWN = 9
const TRAIL = 190

export class Theatre {
  readonly stage: Stage
  readonly space = new Space()
  ground: Ground | null = null
  onTick: (delta: number) => void = () => {}
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private seconds = 20
  private turn = 0
  private key = ''
  /** 0 on the ground, 1 in space. */
  private rise = 0
  private open = 0
  private openB = 0
  private follow = { yaw: 0, pitch: 0, fov: 50 }
  private closed = false
  private light: boolean
  private other = lightTarget(2, 2, { depthBuffer: true })
  private small = lightTarget(2, 2, { depthBuffer: true })
  private blend = new Fill('uniform sampler2D uFrom; uniform float uShare; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uFrom, vUv).rgb, uShare); }', { uFrom: { value: null }, uShare: { value: 1 } }, { transparent: true })
  private crowd: { kind: string; crowd: Crowd } | null = null
  private watch: ResizeObserver
  private stopHands: () => void
  private state = new Float64Array(24)
  private danceTrail: { id: string; points: Float32Array; count: number; size: number } | null = null

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live, private sky: Sky, private marks: ReadonlyMap<string, HTMLElement>, private danceOf: (id: string) => Dance | null) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, this.light ? 2 : 4); this.stage.fade = 0; this.space.sine = Math.sin(spin.latitude * RAD)
    this.rise = live.mode === 'look' ? 0 : 1
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void this.fetch()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }

  /** On the way up or down; time stands still meanwhile. */
  get travelling() { return this.key === 'story' && this.rise !== (this.live.mode === 'space' ? 1 : 0) }
  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  get ready() { return !!this.ground || this.live.mode === 'fate' || this.live.mode === 'dance' }

  private async fetch() {
    const bytes = (url: string) => fetch(url).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error(url))), picture = (url: string) => new T.TextureLoader().loadAsync(url), f = this.files
    const [heights, things, slopes, sand, crust] = await Promise.all([bytes(f.land).then(openHeights), bytes(f.things).then(openThings), picture(f.slopes), picture(f.sand), picture(f.crust)])
    if (this.closed) return
    this.ground = new Ground(heights, things, { slopes, sand, crust }, this.light); this.fit()
  }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wake()
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.45e6 : 3e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, ratio); const { width, height } = this.stage.light; this.other.setSize(width, height); this.ground?.resize(width, height, this.light ? 0.35 : 0.5)
  }

  // A static, reduced-motion view needs a new frame only on interaction,
  // asset arrival or resize. Keep consecutive initial frames for the poster.
  private awakeUntil = 0
  wake() { this.awakeUntil = Infinity }

  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.live.still && !this.live.playing && now > this.awakeUntil && this.stage.fade === 1) return
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
    if (this.counted > 80 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta)
    // The first shader compilation can take longer than the entire quiet
    // period. Count from the completed picture, not the old RAF timestamp.
    if (this.awakeUntil === Infinity && this.stage.fade === 1) this.awakeUntil = performance.now() + 200
  }

  private paint(delta: number) {
    const l = this.live, { stage } = this
    if (!l.still) this.seconds += delta
    this.turn++
    const key = l.mode === 'look' || l.mode === 'space' ? 'story' : l.mode === 'fate' ? `fate-${l.fate}` : l.mode
    if (this.key !== key) { stage.fade = 0; this.open = this.openB = 0; if (key === 'story') this.rise = l.mode === 'space' && (l.still || !this.key) ? 1 : 0 }
    this.key = key; if (this.ready) stage.fade = l.still ? 1 : Math.min(1, stage.fade + delta / 0.7)
    for (const el of this.marks.values()) el.style.visibility = 'hidden'
    if (key === 'story') this.story(delta); else if (l.mode === 'nudge') this.nudge(delta); else if (l.mode === 'fate') this.fate(delta); else this.dance(delta)
    stage.show()
  }

  // ————— On the ground and up —————

  /** Aims the ground camera. Returns its direction and its upward edge at our feet: east, north, up. */
  private aim(m: Moment, delta: number, height: number, follow = true) {
    const g = this.ground!, l = this.live, narrow = this.narrow, c = g.camera
    // The eye turns a little after the suns that are up; an upright picture is too thin for all of them and follows the brightest.
    // For a small sun high up it opens wider instead of losing the ground.
    let turn = 0, lift = 0, sum = 0, big = 0; for (const s of m.suns) { const near = smooth(2, 3.6, s.wide), w = Math.sqrt(s.light) ** (narrow ? 2.5 : 1) * smooth(-2, 4, s.lift) * (1 + near * 40), off = ((s.azimuth - HOME_YAW + 540) % 360) - 180; if (s.lift > -2) big = Math.max(big, near); if (Math.abs(off) < 120 || near > 0) { turn += w * (near > 0 ? off : clamp(off, -70, 70)); lift += w * s.lift; sum += w } }
    const seen = sum > 0.5 && follow, wanted = narrow ? { yaw: 0, pitch: 5, fov: 60 } : l.mode === 'nudge' ? { yaw: 0, pitch: 7, fov: 57 } : l.opening ? { yaw: -15, pitch: this.tall < 510 ? 12 : 7.4, fov: 54 } : { yaw: -7, pitch: 3, fov: 48 }
    if (seen && narrow) { const lifted = lift / sum; const all = m.suns.map(s => ((s.azimuth - HOME_YAW + 540) % 360) - 180); wanted.yaw = l.opening ? (Math.min(...all) + Math.max(...all)) / 2 : (turn / sum) * 0.94; wanted.pitch = mix(clamp(lifted - 2, 5, 28), Math.max(4, lifted - 3), big); wanted.fov = mix(72 + clamp(lifted - 30, 0, 15) * 0.6, 60, big) }
    else if (seen) { wanted.yaw += (turn / sum) * mix(0.62, 0.96, big); if (!l.opening) { const high = clamp(lift / sum - mix(14, 9, big), 0, 60) * mix(0.6, 1, big), kept = Math.min(high, mix(11, 60, big)); wanted.pitch += kept; wanted.fov += clamp(high - kept, 0, 18) * 0.9 } }
    // Leave the enlarged disc between the readings and the time bar.
    if (l.mode === 'look' && !l.opening && this.tall > this.wide) wanted.pitch += big * (this.tall < 700 ? 9 : 5)
    if (l.mode === 'look' && l.opening && this.wide > this.tall && this.tall < 510) {
      wanted.yaw = -28
      wanted.pitch = 12
      wanted.fov = 54
    }
    const ease = l.still || this.open === 0 ? 1 : 1 - Math.exp(-delta * 1.1), f = this.follow; f.yaw = mix(f.yaw, wanted.yaw, ease); f.pitch = mix(f.pitch, wanted.pitch, ease); f.fov = mix(f.fov, wanted.fov, ease)
    const yaw = (HOME_YAW + f.yaw + l.hand.yaw) * RAD, pitch = clamp(f.pitch + l.hand.pitch, -60, 88) * RAD
    c.fov = clamp(f.fov / l.hand.zoom, 14, 90); c.aspect = this.wide / this.tall; c.position.set(0, EYE + height * 1000, 0)
    const way: Vec = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)]; c.up.set(0, 1, 0); c.lookAt(way[0], c.position.y + way[2], -way[1]); c.updateProjectionMatrix(); c.updateMatrixWorld()
    return way
  }

  /** Sets light and weather for a moment and returns how long the shutter is open. Like an eye, it closes faster than it opens. */
  private expose(m: Moment, open: number, delta: number) {
    const g = this.ground!, b = g.brightness(m), wanted = Math.log(1.6 / Math.max(b, 2.4e-5) ** 0.88), now = open === 0 || this.live.still ? wanted : mix(open, wanted, 1 - Math.exp(-delta * (wanted < open ? 9 : 3.2))), u = g.uniforms
    u.uFrost.value = m.frost; u.uDry.value = m.dry; u.uDark.value = 1.5 * smooth(Math.log(0.006), Math.log(0.0004), Math.log(Math.max(b, 1e-6))); u.uTime.value = this.seconds; u.uClouds.value = 0.62 * (1 - m.dry * 0.8); u.uGlare.value.x = 1.5 / (1 + Math.max(...m.suns.map(s => s.lift > -s.wide ? s.wide : 0)) / 14)
    return now
  }

  private drawGround(m: Moment, target: T.WebGLRenderTarget, height: number) { const { gl } = this.stage; this.ground!.set(m, Math.exp(this.open), height); this.ground!.draw(gl, target, () => { gl.setClearColor(0, 1); gl.clear() }) }

  /** Temporary, exaggerated visual motion only. The integration always starts
   * from START and moved(START, 2, 0.001), independent of the pointer. */
  private shift = new T.Vector2()
  moveSun(dx: number, dy: number) { this.shift.set(dx, dy); this.wake() }
  private handle(m: Moment, camera: T.PerspectiveCamera) {
    const handle = this.marks.get('grab')
    if (!handle) return
    const sun = m.suns[2], [east, north, up] = sun.way
    const pos = new T.Vector3(east, up, -north).add(camera.position).project(camera)
    let x = (1 + pos.x) * this.wide / 2, y = (1 - pos.y) * this.tall / 2
    if (pos.z >= 1 || x < 24 || x > this.wide - 24 || y < 24 || y > this.tall - 24) return
    if (this.shift.lengthSq()) {
      x = clamp(x + this.shift.x, 42, this.wide - 42)
      y = clamp(y + this.shift.y, 68, this.tall - 84)
      const d = pos.set(2 * x / this.wide - 1, 1 - 2 * y / this.tall, 0).unproject(camera).sub(camera.position).normalize()
      sun.way = [d.x, -d.z, d.y]
      sun.lift = Math.asin(d.y) / RAD
      sun.azimuth = (Math.atan2(d.x, -d.z) / RAD + 360) % 360
    }
    handle.style.visibility = 'visible'
    handle.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }

  private story(delta: number) {
    const l = this.live, m = this.sky.at(l.day), { gl, light } = this.stage, want = l.mode === 'space' ? 1 : 0
    this.rise = l.still ? want : clamp(this.rise + (want - this.rise > 0 ? 1 : -1) * delta / 4.5, Math.min(this.rise, want), Math.max(this.rise, want))
    const p = this.rise, height = p === 0 ? 0.002 : 0.002 * (260 / 0.002) ** smooth(0, 0.42, p), cross = smooth(0.27, 0.42, p)
    if (!this.ground) { gl.setRenderTarget(light); gl.setClearColor(0, 1); gl.clear(); return }
    const way = this.aim(m, delta, Math.min(height, 260))
    if (l.opening && p === 0) this.handle(m, this.ground.camera)
    else this.shift.set(0, 0)
    this.open = this.expose(m, this.open, delta)
    if (cross < 1) this.drawGround(m, light, height)
    if (cross > 0) {
      const target = cross < 1 ? this.other : light; this.above(m, way, p, height); gl.setRenderTarget(target); gl.setClearColor(0, 1); gl.clear()
      film({ camera: this.space.camera, live: l, moment: m, rise: p, stage: this.stage, delta }); this.space.draw(gl, target, target.width, target.height, smooth(0.3, 0.7, cross))
      if (cross < 1) { const u = this.blend.material.uniforms; u.uFrom.value = this.other.texture; u.uShare.value = cross; gl.setRenderTarget(light); this.blend.draw(gl) }
      if (p > 0.93) { this.names(m, smooth(0.93, 1, p)); this.inset(m, delta) }
    } else film({ camera: this.ground.camera, live: l, moment: m, rise: p, stage: this.stage, delta })
  }

  /** Direction of the view from above: towards the camera, to the right and up. */
  private seat() { const h = this.live.hand, yaw = (-68 + h.yaw) * RAD, pitch = clamp(34 + h.pitch, -88, 88) * RAD, back = new T.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)), right = new T.Vector3(-Math.sin(yaw), Math.cos(yaw), 0); return { back, right, up: back.clone().cross(right) } }

  /** How far away the camera has to be for all four bodies to fit, now and in the weeks around this day. */
  private distanceFor(courses: Course[], day: number) {
    const { back, right, up } = this.seat(), tall = Math.tan(21 * RAD), wide = tall * (this.wide / this.tall), [x, y] = this.narrow ? [0.68, 0.32] : [0.72, 0.5], p = new T.Vector3(); let sum = 0, weight = 0, now = 0
    for (let k = -4; k <= 4; k++) for (const course of courses) {
      const s = course.at(clamp(day + k * 9, 0, course.last), this.state), w = 1 / (1 + Math.abs(k)); let far = 0.9
      for (let i = 0; i < 4; i++) { p.set(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]); far = Math.max(far, p.dot(back) + Math.max(Math.abs(p.dot(right)) / (wide * x), Math.abs(p.dot(up)) / (tall * y))) }
      far = Math.min(far, 24); sum += w * far ** 6; weight += w; if (k === 0) now = Math.max(now, far)
    }
    return Math.max(now, (sum / weight) ** (1 / 6))
  }

  /** The view from above. */
  private overview(far: number, beside: boolean) {
    const l = this.live, c = this.space.camera, { narrow, wide, tall } = this, away = far / l.hand.zoom; c.fov = 42; c.aspect = wide / tall
    const x = narrow || !beside ? 0 : l.mode === 'space' || l.mode === 'nudge' ? 0.05 : 0.12, y = narrow ? (l.mode === 'fate' ? -0.1 : l.mode === 'dance' ? -0.08 : 0.02) : l.mode === 'space' || l.mode === 'nudge' ? 0.035 : 0.03; c.setViewOffset(wide, tall, -x * wide, y * tall, wide, tall)
    return { at: this.seat().back.multiplyScalar(away), far: away }
  }
  /** Distance at which a ball of this size fits. */
  private around(size: number) { const half = Math.tan(21 * RAD); return this.narrow ? size / (half * Math.min(0.44, (this.wide / this.tall) * 0.84)) : size / (half * 0.7) }

  private above(m: Moment, way: Vec, p: number, height: number) {
    const s = this.space, c = s.camera, { frame } = m, home = new T.Vector3(...m.places[3]), out = (v: Vec) => new T.Vector3(0, 0, 0).addScaledVector(new T.Vector3(...frame.east), v[0]).addScaledVector(new T.Vector3(...frame.north), v[1]).addScaledVector(new T.Vector3(...frame.up), v[2])
    s.clear(); const end = this.overview(this.distanceFor([this.sky.course], m.day), true), ahead = out(way), up = out([0, 0, 1])
    // Straight up first, then out to where everything can be seen, always facing the suns.
    const q = smooth(0.3, 1, p), near = PLANET_AU + height / AU_KM, goal = end.at.clone().sub(home), dist = Math.exp(mix(Math.log(near), Math.log(goal.length()), q ** 0.8)), out1 = up.clone().lerp(goal.normalize(), smooth(0.44, 0.92, p)).normalize()
    c.position.copy(home).addScaledVector(out1, dist)
    const first = new T.Matrix4().lookAt(new T.Vector3(), ahead, up), second = new T.Matrix4().lookAt(c.position, new T.Vector3(), new T.Vector3(0, 0, 1)); c.quaternion.setFromRotationMatrix(first).slerp(new T.Quaternion().setFromRotationMatrix(second), smooth(0.43, 0.9, p))
    if (p < 1) { const g = this.ground!.camera, k = smooth(0.43, 0.95, p), v = c.view!; c.fov = mix(g.fov, 42, k); c.setViewOffset(this.wide, this.tall, v.offsetX * k, v.offsetY * k, this.wide, this.tall) }
    c.near = Math.max(1e-6, dist * 0.002); c.far = 900
    const grown = mix(1, SUN_GROWN, smooth(0.5, 1, p)), far = end.far, shown = smooth(0.55, 0.9, p)
    this.place(m, 0, sunColours, grown); const nearest = Math.min(...m.suns.map(sun => sun.away))
    const drawn = Math.max(PLANET_AU, mix(PLANET_AU, Math.min(far * 0.0145, nearest * 0.3), smooth(0.42, 0.9, p))); s.showPlanet(m, drawn, { frost: m.frost, dry: m.dry }); s.showHorizon(m, far * 0.075, shown, drawn)
    this.trails(this.sky.course, m.day, 0, shown); this.sight(m, 4, shown)
  }

  /** Draws the suns, larger than life but never so large that they touch something. */
  private place(m: Moment, first: number, colours: Colour[], grown: number, bright = 1) {
    m.suns.forEach((_, k) => { let room = Infinity; for (let i = 0; i < 4; i++) if (i !== k) room = Math.min(room, Math.hypot(m.places[k][0] - m.places[i][0], m.places[k][1] - m.places[i][1], m.places[k][2] - m.places[i][2])); const real = suns[k].radius; this.space.globes[first + k].place(m.places[k], Math.max(real, Math.min(real * grown, room * 0.4)), colours[k], this.seconds + k * 40, bright) })
  }

  /** The paths of the last months, fading with age. */
  private trails(course: Course, day: number, first: number, shown: number, colours: Colour[] = [...pathColours, planetColour], long = TRAIL, dim = 1) {
    const { ribbons } = this.space, step = long / 700, start = Math.ceil(Math.max(0, day - long) / step), count = Math.max(0, Math.floor(day / step) - start + 1)
    for (let n = 0; n <= count; n++) { const t = n === count ? day : (start + n) * step, s = course.at(t, this.state), strong = Math.max(0, 1 - (day - t) / long) ** 1.5; for (let i = 0; i < 4; i++) ribbons[first + i].data.set([s[i * 3], s[i * 3 + 1], s[i * 3 + 2], strong], n * 4) }
    for (let i = 0; i < 4; i++) ribbons[first + i].show(count + 1, colours[i], i === 3 ? 7 : 6, shown * dim * (i === 3 ? 1.1 : 0.95))
  }

  /** Lines of sight from the planet: solid to a sun that is up, dotted to one below the horizon. */
  private sight(m: Moment, first: number, shown: number) {
    const home = m.places[3]
    m.suns.forEach((sun, k) => { const r = this.space.ribbons[first + k], n = 121, up = sun.lift > -0.3; for (let i = 0; i < n; i++) { const f = i / (n - 1); r.data.set([mix(home[0], m.places[k][0], f), mix(home[1], m.places[k][1], f), mix(home[2], m.places[k][2], f), up ? 0.75 : i % 4 < 2 ? 0.4 : -1], i * 4) } r.show(n, sunColours[k], up ? 3.4 : 2.6, shown * (up ? 0.8 : 0.5)) })
  }

  private names(m: Moment, shown: number) { ['white', 'orange', 'red', 'planet'].forEach((id, k) => this.mark(id, m.places[k], shown, k === 3 ? -34 : this.pixels(m.places[k], this.space.globes[k].disc.scale.x) + 7)) }
  /** Radius on the picture of a ball at this place, in CSS pixels. */
  private pixels(at: Vec, radius: number) { return (radius / Math.max(1e-9, this.space.camera.position.distanceTo(new T.Vector3(...at)) * Math.tan((this.space.camera.fov / 2) * RAD))) * (this.tall / 2) }
  private mark(id: string, at: Vec, shown: number, below: number) {
    const el = this.marks.get(id); if (!el) return; const p = this.space.onScreen(at); el.style.visibility = p.seen && shown > 0.02 ? 'visible' : 'hidden'; el.style.opacity = String(shown); el.style.transform = `translate(${(p.x * this.wide).toFixed(1)}px, ${(p.y * this.tall + below).toFixed(1)}px)`
  }

  /** A small window with the other view, where the page has made room for it. */
  private insetBox() { const el = this.marks.get('inset'); if (!el) return null; el.style.visibility = 'visible'; const a = el.getBoundingClientRect(), b = this.host.getBoundingClientRect(), k = this.stage.light.width / b.width; return { x: Math.round((a.left - b.left) * k), y: Math.round((b.bottom - a.bottom) * k), w: Math.round(a.width * k), h: Math.round(a.height * k) } }
  private insetOf = ''
  private inset(m: Moment, delta: number, draw?: (target: T.WebGLRenderTarget) => void) {
    const box = this.insetBox(); if (!box || box.w < 8 || !this.ground) return
    const { gl, light } = this.stage, { small } = this; const fresh = small.width !== box.w || small.height !== box.h || this.insetOf !== this.key; this.insetOf = this.key; if (fresh) small.setSize(box.w, box.h)
    if (draw) draw(small); else if (fresh || this.live.still || this.turn % 3 === 0) { const hand = this.live.hand; this.live.hand = still(); const wide = this.wide, tall = this.tall; this.wide = box.w; this.tall = box.h; this.aim(m, delta, 0); this.ground.camera.fov = 52; this.ground.camera.aspect = box.w / box.h; this.ground.camera.updateProjectionMatrix(); this.wide = wide; this.tall = tall; this.live.hand = hand; this.drawGround(m, small, 0.002) }
    const u = this.blend.material.uniforms; u.uFrom.value = small.texture; u.uShare.value = 1; light.viewport.set(box.x, box.y, box.w, box.h); gl.setRenderTarget(light); this.blend.draw(gl); light.viewport.set(0, 0, light.width, light.height)
  }

  // ————— Two worlds at once —————

  private nudge(delta: number) {
    const l = this.live, { gl, light } = this.stage, t: Twin = twin(l.nudge); if (!this.ground) { gl.setRenderTarget(light); gl.setClearColor(0, 1); gl.clear(); return }
    const a = this.sky.at(Math.min(l.apart, this.sky.course.last)), b = t.sky.at(Math.min(l.apart, t.sky.course.last))
    const halves = (target: T.WebGLRenderTarget) => {
      const w = target.width, h = target.height, cut = Math.round(w / 2), look = this.ground!.camera.matrixWorld.elements.reduce((sum, v, i) => sum + v * (i + 1), w + h), whole = l.still || look !== this.lookedAt || !this.open0 || !this.openB; this.lookedAt = look
      // One picture cut in the middle. As long as the two worlds agree, the cut cannot be seen.
      // While the eye rests, the halves take turns being drawn, which costs half as much.
      ;[a, b].forEach((m, k) => { if (!whole && k !== this.turn % 2) return; this.open = this.expose(m, k ? this.openB : this.open0, whole ? delta : delta * 2); if (k) this.openB = this.open; else this.open0 = this.open; target.scissor.set(k ? cut : 0, 0, k ? w - cut : cut, h); target.scissorTest = true; this.drawGround(m, target, 0.002) }); target.scissorTest = false
    }
    const paths = (target: T.WebGLRenderTarget, small: boolean) => {
      const s = this.space, c = s.camera; s.clear(); const end = this.overview(Math.min(9, this.distanceFor([this.sky.course, t.sky.course], l.apart)) * (small ? 0.8 : 1), !small)
      if (small) { c.clearViewOffset(); c.aspect = target.width / target.height } c.position.copy(end.at); c.lookAt(0, 0, 0); c.near = end.far * 0.01; c.far = 900
      const cool: Colour[] = [[0.45, 0.8, 1], [0.35, 0.6, 1], [0.5, 0.45, 1], [0.6, 1, 0.95]]
      this.trails(t.sky.course, Math.min(l.apart, t.sky.course.last), 4, 1, cool, 150, small ? 0.8 : 0.85); this.trails(this.sky.course, Math.min(l.apart, this.sky.course.last), 0, 1, undefined, 150)
      const grown = SUN_GROWN * (small ? 1.7 : 1); this.place(b, 3, cool, grown * 0.98, 0.85); this.place(a, 0, sunColours, grown)
      ;[a, b].forEach((m, k) => { s.crowd.at.set(m.places[3], k * 3); s.crowd.look.set(k ? [1.2, 2, 1.9, 13] : [2.2, 1.9, 1.5, 13], k * 4) }); this.flush(2)
      gl.setRenderTarget(target); gl.setClearColor(0, 1); gl.clear(); s.draw(gl, target, target.width, target.height, 0.7)
      if (!small) { this.names(a, 1) }
    }
    this.aim(a, delta, 0, false)
    film({ camera: l.paths ? this.space.camera : this.ground.camera, live: l, moments: [a, b], stage: this.stage, delta })
    if (l.paths) { paths(light, false); this.inset(a, delta, halves) } else { halves(light); this.inset(a, delta, target => paths(target, true)) }
  }
  private open0 = 0
  private lookedAt = 0
  private flush(count: number) { const { geometry } = this.space.crowd; geometry.setDrawRange(0, count); geometry.attributes.position.needsUpdate = true; geometry.attributes.look.needsUpdate = true }

  // ————— How long planets last —————

  /** The crowd of planets for this act, run on to the year on the clock. */
  crowdNow() {
    const l = this.live; if (l.fate === 'real') return null
    if (!this.crowd || this.crowd.kind !== l.fate || this.crowd.crowd.day > l.year * YEAR + 1) this.crowd = { kind: l.fate, crowd: new Crowd(crowdCourse(l.fate), undefined, 4, l.fate === 'pair' ? 'pair' : 'all') }
    // A long jump is caught up over some frames, as a quick run through the years.
    this.crowd.crowd.runTo(l.year * YEAR, l.still ? undefined : 11); return this.crowd.crowd
  }

  private fate(delta: number) {
    const l = this.live, s = this.space, { gl, light } = this.stage, c = s.camera; s.clear(); gl.setRenderTarget(light); gl.setClearColor(0, 1); gl.clear()
    const detail = l.fate === 'real' ? this.real() : null
    if (!detail) {
      const crowd = this.crowdNow()!, day = Math.min(l.year * YEAR, crowd.day + 0.25), course = crowd.course, st = course.at(day, this.state).slice(), end = this.overview(this.around(l.fate === 'jumble' ? 1.55 : 1.25), true), mid = l.fate === 'pair' ? new T.Vector3((st[0] + st[3]) / 2, (st[1] + st[4]) / 2, 0) : new T.Vector3()
      c.position.copy(end.at).add(mid); c.lookAt(mid); c.near = end.far * 0.01; c.far = 900
      const { at, look } = s.crowd; let n = 0
      // Every planet with a short tail behind it.
      for (let i = 0; i < crowd.count; i++) {
        const lot = crowd.lot[i], since = day - crowd.lostOn[i]; if (lot && since > 90) continue
        const o = i * 3, k = lot ? 1 - since / 90 : 1, move = lot === 1 ? since : 0, colour = lot === 2 ? [3, 0.5, 0.2] : lot === 1 ? [1.7, 0.75, 0.25] : [0.55, 1.25, 2], tail = lot === 2 ? 1 : 9
        for (let q = 0; q < tail; q++) { const back = move - q * 0.62, f = k * (q ? 0.42 * (1 - q / tail) ** 1.6 : 1); at.set([crowd.at[o] + crowd.speed[o] * back, crowd.at[o + 1] + crowd.speed[o + 1] * back, crowd.at[o + 2] + crowd.speed[o + 2] * back], n * 3); look.set([colour[0] * f, colour[1] * f, colour[2] * f, lot === 2 ? 20 : q ? 7 : 11], n * 4); n++ }
      }
      this.flush(n); this.trails(course, day, 0, 0.75, undefined, l.fate === 'pair' ? 40 : 170); s.ribbons[3].mesh.visible = false
      for (let k = 0; k < 3; k++) s.globes[k].place([st[k * 3], st[k * 3 + 1], st[k * 3 + 2]], [0.00378, 0.00326, 0.00207][k] * SUN_GROWN * 1.3, sunColours[k], this.seconds + k * 40)
    }
    film({ camera: c, live: l, crowd: this.crowd?.crowd, stage: this.stage, delta }); s.draw(gl, light, light.width, light.height, 0.3)
    if (detail) this.closeUp(detail)
  }

  /** The magnified view is independent of orbital scale. Connect it only
   * when the actual position of Proxima is in the field of view. */
  private closeUp(star: Vec) {
    const box = this.insetBox()
    if (!box || !box.w || !box.h) return
    const { gl, light } = this.stage
    this.space.drawProxima(gl, light, box, this.seconds + 80)
    const p = this.space.onScreen(star), line = this.marks.get('leader')
    if (!p.seen || !line || p.x <= 0 || p.x >= 1 || p.y <= 0 || p.y >= 1 || this.live.far < 0.4) return
    const unit = this.wide / light.width, x = p.x * this.wide, y = p.y * this.tall
    const dx = (box.x + box.w / 2) * unit - x, dy = this.tall - (box.y + box.h / 2) * unit - y
    const gap = Math.hypot(dx, dy) - box.w * unit / 2 - 14
    if (gap < 4) return
    line.style.visibility = 'visible'
    line.style.width = `${gap}px`
    line.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(dy, dx)}rad) translateX(10px)`
  }

  /** Width of the picture of the real triple, in distances from the Earth to the Sun. */
  span = 0
  /** Alpha Centauri, from the close pair out to the third star. */
  private real() {
    const l = this.live, s = this.space, r = realTriple, c = s.camera, far = 34 * (13500 / 34) ** smooth(0, 1, l.far), end = this.overview(this.around(far), true), share = this.seconds / 26, whole = r.masses[0] + r.masses[1], unit = 1 / far
    const put = (n: number, ribbon: number, size: number, shape: number, turn: number, tilt: number, colour: Colour, strong: number) => { const d = s.ribbons[ribbon].data; for (let i = 0; i < n; i++) { const [x, y] = ellipse(size, shape, i / (n - 1)); d.set([...lay(x, y, turn, tilt), 0.55], i * 4) } s.ribbons[ribbon].show(n, colour, 5, strong) }
    const lay = (x: number, y: number, turn: number, tilt: number): Vec => { const a = x * Math.cos(turn) - y * Math.sin(turn), b = x * Math.sin(turn) + y * Math.cos(turn); return [a * unit, b * Math.cos(tilt) * unit, b * Math.sin(tilt) * unit] }
    // Keep the near pair on one side of the detail, with the outer star towards it.
    const portrait = this.wide < this.tall, compact = !portrait && this.tall < 510
    const width = this.wide, height = this.tall
    c.setViewOffset(width, height, (portrait ? 0.15 : -0.025) * width, (portrait ? -0.075 : compact ? 0.04 : 0.01) * height, width, height)
    end.at.applyAxisAngle(new T.Vector3(0, 0, 1), (portrait ? 70 : 101) * RAD)
    this.span = 2 * end.far * Math.tan(21 * RAD) * (this.wide / this.tall); c.position.copy(end.at).multiplyScalar(unit); c.lookAt(0, 0, 0); c.near = 0.001; c.far = 100
    const inner = smooth(0.62, 0.3, l.far), outer = smooth(0.25, 0.75, l.far), colours: Colour[] = [[1, 0.93, 0.8], [1, 0.74, 0.42], [1, 0.33, 0.16]]
    const a = (r.size * r.masses[1]) / whole, b = (r.size * r.masses[0]) / whole; put(400, 0, a, r.shape, 0.5, 0, colours[0], inner); put(400, 1, b, r.shape, 0.5 + Math.PI, 0, colours[1], inner); put(900, 2, r.farSize, r.farShape, -0.9, 0.5, colours[2], outer)
    const pa = lay(...ellipse(a, r.shape, share % 1), 0.5, 0), pb = lay(...ellipse(b, r.shape, share % 1), 0.5 + Math.PI, 0), pc = lay(...ellipse(r.farSize, r.farShape, 0.5), -0.9, 0.5), big = 0.03
    s.globes[0].place(pa, big * mix(1, 0.75, l.far), colours[0], this.seconds); s.globes[1].place(pb, big * 0.8 * mix(1, 0.75, l.far), colours[1], this.seconds + 40); s.globes[2].place(pc, big * 0.42, colours[2], this.seconds + 80, outer)
    c.updateMatrixWorld(); c.updateProjectionMatrix()
    const [qa, qb] = [s.onScreen(pa), s.onScreen(pb)]
    const split = smooth(22, 36, Math.hypot((qa.x - qb.x) * width, (qa.y - qb.y) * height))
    this.mark('alpha-a', pa, split, qa.y < qb.y ? -34 : 16)
    this.mark('alpha-b', pb, split, qb.y < qa.y ? -34 : 16)
    this.mark('alpha-ab', [0, 0, 0], 1 - split, compact ? -42 : -33)
    return pc
  }

  // ————— The perfect dances —————

  private dance(delta: number) {
    const l = this.live, d = this.danceOf(l.dance), s = this.space, { gl, light } = this.stage, c = s.camera; s.clear(); gl.setRenderTarget(light); gl.setClearColor(0, 1); gl.clear(); if (!d) return
    const turn = d.time(this.seconds), now = l.pushed >= 0 ? d.pushedAt(l.pushed) : d.at(turn), end = this.overview(this.around(d.size * 1.02), true); if (d.flat) { const pitch = clamp(74 + l.hand.pitch, -88, 88) * RAD, yaw = (-90 + l.hand.yaw + 9 * Math.sin(this.seconds * 0.07)) * RAD; end.at.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)).multiplyScalar(end.far) } else end.at.applyAxisAngle(new T.Vector3(0, 0, 1), this.seconds * 0.05)
    c.position.copy(end.at); c.lookAt(0, 0, 0); c.near = end.far * 0.01; c.far = 4000
    const colours: Colour[] = [[0.35, 0.85, 1], [1, 0.45, 0.3], [1, 0.82, 0.36]]
    for (let k = 0; k < 3; k++) {
      const r = s.ribbons[k], n = d.count; for (let i = 0; i < n; i++) { const age = l.pushed >= 0 ? 1 : (turn - i / (n - 1) + 1) % 1, strong = l.pushed >= 0 ? 0.16 : 0.2 + 0.8 * (1 - age) ** 5; r.data.set([d.path[k][i * 3], d.path[k][i * 3 + 1], d.path[k][i * 3 + 2], strong], i * 4) } r.show(n, colours[k], 7, 0.9)
      if (l.pushed >= 0) { const trail = d.pushedTrail(k, l.pushed), q = s.ribbons[4 + k]; q.data.set(trail.data.subarray(0, trail.count * 4)); q.show(trail.count, colours[k], 6, 0.95) }
      s.globes[k].place(now[k], d.size * 0.034 * Math.cbrt(d.masses[k]), colours[k], this.seconds + k * 30, 0.8)
    }
    film({ camera: c, live: l, dance: d, stage: this.stage, delta }); s.draw(gl, light, light.width, light.height, 0.6)
  }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0
    const swing = (dx: number, dy: number) => {
      this.wake()
      const l = this.live, h = l.hand, ground = l.mode === 'look' || (l.mode === 'nudge' && !l.paths)
      if (!ground) { h.yaw = (((h.yaw - dx * 0.32 + 540) % 360) + 360) % 360 - 180; h.pitch = clamp(h.pitch + dy * 0.3, -122, 54); return }
      const per = (this.ground?.camera.fov ?? 50) / this.tall; h.yaw = (((h.yaw - dx * per * 1.1 + 540) % 360) + 360) % 360 - 180; h.pitch = clamp(h.pitch + dy * per * 1.1, -30, 80)
    }
    const scale = (k: number) => { this.wake(); const h = this.live.hand; h.zoom = clamp(h.zoom * k, 0.5, 4) }
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) return
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      swing(e.clientX - before.x, e.clientY - before.y)
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }

  /** Dips to black, for a jump in time. */
  blink() { this.stage.fade = 0; this.open = this.open0 = this.openB = 0 }
  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.ground?.dispose(); this.space.dispose(); this.blend.dispose(); this.other.dispose(); this.small.dispose(); this.stage.dispose() }
}
