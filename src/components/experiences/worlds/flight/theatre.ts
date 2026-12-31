/** Runs the picture: which view is on, the camera, the visitor's hand on it, and how much the machine can take. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Clouds, WAKE } from './clouds'
import { Drive, loadHand } from './drive'
import { Ground } from './ground'
import { handPush, liftTonnes, parked, PLANE, roll, simLift, upsideLift, wingLift, type Roll } from './model'
import { GROUND, Plane } from './plane'
import { CLAY, KNOTS, pinch, REACH, type Own, type ShapeId } from './shapes'
import { skyLight } from './sky'
import { Stage } from './stage'
import { Tunnel } from './tunnel'
import { Whirls } from './whirls'

export const VIEWS = ['over', 'hand', 'tunnel', 'runway'] as const
export type View = (typeof VIEWS)[number]
export type Wing = Exclude<ShapeId, 'hand'>
export type Turn = { yaw: number; pitch: number; zoom: number }
export const ahead = (): Turn => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  view: View
  /** Close behind the plane, between the two whirls. */
  behind: boolean
  /** Degrees: the hand, and the wing in the tunnel. */
  hand: number
  angle: number
  shape: Wing
  own: Own
  /** km/h asked for, and whether the nose should come up. */
  speed: number
  nose: boolean
  turn: Turn
  calm: boolean
}
/** What the page may want to say, a few times a second. */
export type News = { /** Grams under the hand. */ grams: number; /** Share of the weight that the wings carry. */ carried: number; speed: number; height: number; /** Lift of one's own wing as a share of the ordinary one. */ share: number }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => { const v = clamp(t); return v * v * (3 - 2 * v) }, RAD = Math.PI / 180
type Shot = { eye: [number, number, number]; at: [number, number, number]; fov: number }
const between = (a: Shot, b: Shot, t: number): Shot => ({ eye: a.eye.map((v, k) => mix(v, b.eye[k], t)) as Shot['eye'], at: a.at.map((v, k) => mix(v, b.at[k], t)) as Shot['at'], fov: mix(a.fov, b.fov, t) })
/** The plane comes, passes just overhead and leaves its furrow. Seconds, then where the eye is and what it looks at. */
const PASS: [number, Shot][] = [
  [0, { eye: [-15, 8, -205], at: [1, 12, 0], fov: 27 }], [2.6, { eye: [-14, 5.5, -112], at: [0, 13, 0], fov: 31 }], [4.1, { eye: [-13, 4.5, -46], at: [0, 14, -4], fov: 48 }], [5.1, { eye: [-13, 5, -4], at: [4, 15, 8], fov: 62 }],
  [6.1, { eye: [-14, 9, 40], at: [0, 14, 0], fov: 56 }], [7.6, { eye: [-20, 26, 108], at: [0, 9, 0], fov: 46 }], [10.4, { eye: [-37, 58, 190], at: [4, -5, 0], fov: 38 }],
]
/** Brightness, contrast, strength of colour. */
const GRADES: Record<View, [number, number, number]> = { over: [0.8, 1.26, 1.1], hand: [0.97, 1.08, 1.04], tunnel: [1, 1, 1], runway: [0.95, 1.16, 1.08] }
export const PASS_TIME = 10.4
/** Smooth all the way through the list. */
function passAt(t: number): Shot {
  let k = 0; while (k < PASS.length - 2 && t > PASS[k + 1][0]) k++
  const p = PASS[Math.max(0, k - 1)], a = PASS[k], b = PASS[k + 1], n = PASS[Math.min(PASS.length - 1, k + 2)], h = b[0] - a[0], s = clamp((t - a[0]) / h), s2 = s * s, s3 = s2 * s
  const one = (get: (q: Shot) => number) => { const v = get(a[1]), w = get(b[1]), ma = k === 0 ? w - v : ((w - get(p[1])) / (b[0] - p[0])) * h, mb = k === PASS.length - 2 ? 0 : ((get(n[1]) - v) / (n[0] - a[0])) * h; return v * (2 * s3 - 3 * s2 + 1) + ma * (s3 - 2 * s2 + s) + w * (3 * s2 - 2 * s3) + mb * (s3 - s2) }
  return { eye: [0, 1, 2].map(i => one(q => q.eye[i])) as Shot['eye'], at: [0, 1, 2].map(i => one(q => q.at[i])) as Shot['at'], fov: one(q => q.fov) }
}

export class Theatre {
  readonly stage: Stage
  private canvas: HTMLCanvasElement
  private warming: Promise<unknown> = Promise.resolve()
  readonly plane: Plane
  clouds: Clouds | null = null
  whirls: Whirls | null = null
  ground: Ground | null = null
  drive: Drive | null = null
  tunnel: Tunnel | null = null
  run: Roll = parked()
  onReady: () => void = () => {}
  onTick: (delta: number, news: News) => void = () => {}
  /** The visitor's hand moved something: the page keeps the state. */
  onMove: (patch: Partial<Live>) => void = () => {}
  /** The plane has climbed into the cloud. */
  onAway: () => void = () => {}
  /** Places for the two name tags in the tunnel, in screen pixels. */
  onTags: (over: [number, number] | null, under: [number, number] | null) => void = () => {}
  /** Seconds since the opening began; past PASS_TIME it is over. */
  opening = PASS_TIME
  seconds = 0
  readonly small: boolean
  private shown: View | null = null
  private making: View | null = null
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(38, 1.6, 0.6, 14000)
  private skies: Partial<Record<View, T.WebGLRenderTarget>> = {}
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  /** How much is left out, for each view on its own: 0 is everything. */
  private levels: Record<View, number> = { over: 0, hand: 0, tunnel: 0, runway: 0 }
  private fine = new Fine(0.6)
  private wide = 1
  private tall = 1
  private bare = false
  private closed = false
  private watch: ResizeObserver
  private stopHands: () => void
  private spin = ahead()
  private near = 0
  private lifted = { y: 0, v: 0, x: 0 }
  private tilt = 0
  private away = 0
  /** Lift in the simulation, slowly averaged. */
  private steady = 0
  private news: News = { grams: 0, carried: 0, speed: 0, height: 0, share: 1 }

  constructor(private host: HTMLElement, readonly live: Live, private handUrl: string) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    const canvas = this.canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas); this.stage = new Stage(canvas, this.small ? 2 : 4); const gl = this.stage.gl
    if (!gl.getContext().getExtension('EXT_color_buffer_float') && !gl.getContext().getExtension('EXT_color_buffer_half_float')) { this.stage.dispose(); canvas.remove(); throw new Error('no float targets') }
    this.plane = new Plane(this.small ? 1024 : 2048); this.scene.add(this.plane.group, this.plane.sun, this.plane.sun.target)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.tilt = live.hand * RAD
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop); void this.enter(live.view)
  }
  private get level() { return this.levels[this.shown ?? this.live.view] }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private get aspect() { return this.wide / this.tall }

  /** Builds what a view needs, behind the veil, and lets the shaders get ready without stopping the page. */
  private async enter(view: View) {
    this.making = view; const gl = this.stage.gl, warm: Promise<unknown>[] = []
    const ground: [number, number, number][] = view === 'over' ? [[1, 0.72, 0.52], [0.42, 0.42, 0.55]] : view === 'runway' ? [[0.5, 0.42, 0.3], [0.2, 0.2, 0.16]] : [[0.5, 0.42, 0.34], [0.1, 0.16, 0.18]]
    try {
      if (view !== 'tunnel' && !this.skies[view]) this.skies[view] = skyLight(gl, ground.map(c => new T.Color(...c)) as [T.Color, T.Color])
      if (view === 'over') { if (!this.clouds) { this.clouds = new Clouds(gl, this.small ? 48 : 64); this.whirls = new Whirls(this.small ? 220 : 360); warm.push(this.clouds.warm()) } this.plane.env = this.skies.over!.texture }
      if (view === 'runway') { if (!this.ground) { this.ground = new Ground(); warm.push(this.ground.warm(gl)) } this.plane.env = this.skies.runway!.texture }
      if (view === 'hand' && !this.drive) { const mesh = await loadHand(this.handUrl); if (this.closed) return; this.drive = new Drive(mesh); this.drive.env = this.skies.hand!.texture; warm.push(this.drive.warm(gl)) }
      if (view === 'tunnel' || view === 'hand') { if (this.tunnel && this.tunnel.scenery !== (view === 'tunnel')) { this.tunnel.dispose(); this.tunnel = null } if (!this.tunnel) { this.tunnel = new Tunnel(gl, 96, 3, view === 'tunnel'); warm.push(this.tunnel.warm()) } }
      if (view === 'over' || view === 'runway') { gl.setRenderTarget(this.stage.light); warm.push(gl.compileAsync(this.scene, this.camera)); gl.setRenderTarget(null) }
      this.warming = Promise.allSettled([this.warming, ...warm]); await Promise.race([this.warming, new Promise(done => setTimeout(done, 6000))])
    } catch (error) { console.error(error); this.making = null; return }
    if (this.closed || this.making !== view) return
    this.making = null; const first = !this.shown; this.shown = view; this.fit(); this.spin = { ...this.live.turn }; this.near = this.live.behind ? 1 : 0; this.away = 0
    if (view === 'tunnel') { const t = this.tunnel!; t.want = this.live.angle * RAD; t.setShape(this.live.shape, this.live.own); this.layAir(); t.air!.angle = t.want }
    if (view === 'hand') { const t = this.tunnel!; t.setShape('hand'); this.tilt = this.live.hand * RAD; const p = handPush(this.live.hand); this.lifted = { y: p.up * 6e-5, v: 0, x: p.back * 2e-5 } }
    if (view === 'runway') this.run = { ...parked(), speed: this.live.speed, nose: this.live.nose && this.live.speed > 130 ? 1 : 0 }
    this.counted = -20; this.slow = 0; if (first) this.onReady()
  }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const cut = [1, 0.74, 0.52, 0.36][this.level], budget = (this.small ? 1.4e6 : 2.7e6) * cut, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1.25, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); const share = [0.5, 0.44, 0.38, 0.32][this.level] * (this.small ? 0.92 : 1), area = Math.sqrt(Math.min(1, ((this.small ? 1.2e5 : 2.6e5) * [1, 0.8, 0.62, 0.46][this.level]) / (this.stage.light.width * this.stage.light.height * share * share)))
    this.clouds?.resize(this.stage.light.width * share * area, this.stage.light.height * share * area); this.drive?.resize(this.aspect); this.layAir()
  }
  /** The sheet of air for this screen; fewer cells on slower machines. */
  private layAir() {
    const t = this.tunnel; if (!t) return; const cells = (this.shown === 'hand' ? [76, 68, 60, 52] : this.narrow ? [104, 92, 80, 64] : this.small ? [92, 80, 68, 56] : [148, 124, 100, 80])[this.level]
    if (t.cells !== cells) t.cells = cells
    if (this.shown === 'hand' && this.drive) { this.drive.pose(0); const w = this.drive.where(); t.fit(this.wide, this.tall, { wide: w.wide, at: [clamp(w.at[0], 0.3, 0.7), 0.5] }) }
    else if (this.shown === 'tunnel') t.fit(this.wide, this.tall, this.narrow ? { wide: 1.72, at: [0.5, 0.45] } : this.tall < 480 ? { wide: 4, at: [0.6, 0.47] } : { wide: 3 * clamp(this.aspect / 1.6, 0.86, 1.25), at: [0.58, 0.55] })
  }

  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0 || this.closed) return
    if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    if (this.counted > 0 && !this.making && this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    if (this.counted > 0 && !this.making) { this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted > 80 && this.slow > 0.0225 && this.level < 3) { this.levels[this.shown ?? this.live.view]++; this.counted = -10; this.slow = 0; this.fit() } }
    const l = this.live, s = this.stage, quick = l.calm; this.seconds += quick ? 0 : delta
    if (l.view !== this.shown && this.shown && !this.making) { s.veil = Math.min(1, s.veil + delta / (quick ? 0.12 : 0.34)); if (s.veil >= 1) void this.enter(l.view) }
    else if (this.making) { if (this.making !== l.view) void this.enter(l.view) }
    else if (this.shown && s.veil > this.away) s.veil = Math.max(this.away, s.veil - delta / (quick ? 0.2 : 0.75))
    else s.veil = Math.max(s.veil, this.away)
    if (!this.shown) return
    s.fade = quick ? 1 : Math.min(1, s.fade + delta / 0.8)
    const e = quick ? 1 : 1 - Math.exp(-delta * 7), t = this.spin; t.yaw = mix(t.yaw, l.turn.yaw, e); t.pitch = mix(t.pitch, l.turn.pitch, e); t.zoom = mix(t.zoom, l.turn.zoom, e)
    if (s.veil < 1 || this.away) this.paint(delta); s.show(); this.fine.show(s.gl); this.onTick(delta, this.news)
  }
  private paint(delta: number) { this.stage.grade = GRADES[this.shown!]; if (this.shown === 'over') this.paintOver(delta); else if (this.shown === 'hand') this.paintHand(delta); else if (this.shown === 'tunnel') this.paintTunnel(delta); else this.paintRunway(delta) }

  /** Points the camera, with the subject moved aside to leave room for the words. */
  private aim({ eye, at, fov }: Shot, aside: number, raise: number) {
    const c = this.camera, wide = clamp(1.6 / this.aspect, 1, 3.4); c.position.set(...eye); c.fov = (2 * Math.atan(Math.tan((fov * RAD) / 2) * wide ** 0.62)) / RAD; c.aspect = this.aspect; c.updateProjectionMatrix(); c.lookAt(...at)
    if (!this.bare) { c.projectionMatrix.elements[8] = -aside; c.projectionMatrix.elements[9] = -raise; c.projectionMatrixInverse.copy(c.projectionMatrix).invert() }
    c.updateMatrixWorld(); film({ camera: c, live: this.live, theatre: this })
  }
  private around(shot: Shot, low: number, high: number): Shot {
    const t = this.spin, x = shot.eye[0] - shot.at[0], y = shot.eye[1] - shot.at[1], z = shot.eye[2] - shot.at[2], far = Math.hypot(x, y, z) / t.zoom, yaw = Math.atan2(x, z) + t.yaw, pitch = clamp(Math.asin(y / Math.hypot(x, y, z)) + t.pitch, low, high)
    return { ...shot, eye: [shot.at[0] + Math.sin(yaw) * Math.cos(pitch) * far, shot.at[1] + Math.sin(pitch) * far, shot.at[2] + Math.cos(yaw) * Math.cos(pitch) * far] }
  }
  private paintOver(delta: number) {
    const { gl } = this.stage, l = this.live, clouds = this.clouds!, p = this.plane, time = this.seconds
    if (this.opening < PASS_TIME) this.opening = l.calm ? PASS_TIME : this.opening + delta
    this.near = l.calm ? +l.behind : mix(this.near, +l.behind, 1 - Math.exp(-delta * 1.5))
    const sway = l.calm ? 0 : Math.sin(time * 0.11), home: Shot = { eye: [-37 + sway * 9, 58, 190], at: [4, -5, 0], fov: 38 }, tail: Shot = { eye: [sway * 6, 33, 196], at: [0, -11, 40], fov: 40 }, shot = this.opening < PASS_TIME ? passAt(this.opening) : between(home, tail, ease(this.near))
    p.group.rotation.set(0.012 * Math.sin(time * 0.4), 0, 0.012 * Math.sin(time * 0.53 + 1)); p.group.position.set(Math.sin(time * 0.31) * 0.7, WAKE.height + Math.sin(time * 0.47) * 0.45, 0); p.flex = 2.2 + 0.18 * Math.sin(time * 2.3); p.flap = 0; p.gear.visible = false; p.sun.target.position.copy(p.group.position); p.sun.position.copy(p.group.position).addScaledVector(p.toSun, 120)
    const close = ease((this.opening - 2.4) / 2) * (1 - ease((this.opening - 5.6) / 3)); this.aim(this.around(shot, -0.05, 1.1), this.narrow ? 0 : 0.28 * (1 - close * 0.35) * (1 - this.near * 0.5), (this.narrow ? -0.13 : 0.02) * (1 - close)); if (this.camera.position.y < 4) this.camera.position.y = 4
    clouds.drift = time * 110; p.tick(time, this.stage.light.height); clouds.draw(this.stage.light, this.camera, time); gl.setRenderTarget(this.stage.light); gl.clearDepth(); gl.render(this.scene, this.camera)
    this.whirls!.draw(gl, this.camera, time, 0.12 + 0.7 * this.near, this.stage.light.height, clouds.depth)
  }
  private paintRunway(delta: number) {
    const { gl } = this.stage, l = this.live, p = this.plane, light = this.stage.light
    if (l.calm) { const nose = l.nose && l.speed > 130 ? 1 : 0, up = liftTonnes(l.speed, nose) >= PLANE.tonnes; this.run = { speed: l.speed, nose, height: up ? 14 : 0, climb: 0, gone: 0 } } else for (let k = 0; k < 4; k++) this.run = roll(this.run, l, delta / 4)
    const r = this.run, carried = liftTonnes(r.speed, r.nose) / PLANE.tonnes, time = this.seconds, rumble = l.calm || r.height > 0 ? 0 : Math.min(1, r.speed / 200) * 0.02
    const a = r.nose * 10.5 * RAD * (1 - 0.35 * ease((r.height - 30) / 90)), pivot = new T.Vector3(0, GROUND, 3.3), turned = pivot.clone().applyAxisAngle(new T.Vector3(1, 0, 0), a)
    p.group.rotation.set(a, 0, 0); p.group.position.copy(pivot).sub(turned); p.group.position.y += Math.sin(time * 31) * rumble; p.flex = mix(-0.7, 2.2, Math.min(1.15, carried)) + Math.sin(time * 9) * 0.5 * rumble * 20 * 0.1; p.flap = 0.4 * (1 - ease((r.height - 40) / 60))
    // The wheels fold away once it climbs.
    const fold = ease((r.height - 16) / 24); p.gear.visible = fold < 0.98; p.gear.position.y = fold * 2.6; p.gear.scale.y = 1 - fold * 0.75
    p.sun.target.position.set(0, 0, 0); p.sun.position.copy(p.toSun).multiplyScalar(120)
    // From in front while it rolls, round to behind as it leaves into the sunrise.
    const go = l.calm ? (r.height > 0 ? 1 : 0) : ease(r.height / 26 + (r.nose - 0.3) * 0.25), fast = r.speed / 320, front: Shot = { eye: [33 - 5 * fast, -2.9, -80 + 6 * fast], at: [0, 1.5, 0], fov: 29 }, back: Shot = { eye: [-46, -1.5 - Math.min(9, r.height * 0.2), 78], at: [2, 3, -8], fov: 34 }
    const t = go, yaw = mix(Math.atan2(front.eye[0], front.eye[2]), Math.atan2(back.eye[0], back.eye[2]), t), far = mix(Math.hypot(front.eye[0], front.eye[2]), Math.hypot(back.eye[0], back.eye[2]), t), shot: Shot = { eye: [Math.sin(yaw) * far, mix(front.eye[1], back.eye[1], t), Math.cos(yaw) * far], at: front.at.map((v, k) => mix(v, back.at[k], t)) as Shot['at'], fov: mix(front.fov, back.fov, t) }
    const c = this.around(shot, -0.09 - r.height * 0.002, 0.9); c.eye[1] = Math.max(c.eye[1], GROUND - r.height + 1.4); if (!l.calm && r.height === 0) { c.eye[1] += Math.sin(time * 27) * rumble; c.eye[0] += Math.sin(time * 19) * rumble }
    this.aim(c, this.narrow ? 0 : 0.16, this.narrow ? -0.12 : -0.04); p.tick(time * (0.35 + 0.65 * Math.min(1, 0.3 + fast)), light.height)
    this.ground!.draw(gl, light, this.camera, { time, gone: r.gone, height: r.height, speed: l.calm ? 0 : r.speed / 3.6 }); gl.setRenderTarget(light); gl.clearDepth(); gl.render(this.scene, this.camera); this.ground!.glow(gl, this.camera, r.gone, r.height, light.height)
    this.away = l.calm ? 0 : ease((r.height - 88) / 46); if (r.height > 136 && l.view === 'runway') { this.away = 1; this.onAway() }
    Object.assign(this.news, { carried, speed: r.speed, height: r.height })
  }
  private paintHand(delta: number) {
    const { gl, light } = this.stage, l = this.live, d = this.drive!, t = this.tunnel!, push = handPush(this.tilt / RAD), h = this.lifted
    this.tilt = l.calm ? l.hand * RAD : mix(this.tilt, l.hand * RAD, 1 - Math.exp(-delta * 11))
    // The arm is a soft spring: half a kilo of wind moves it about three centimetres.
    const goal = push.up * 6e-5; for (let k = 0; k < 4; k++) { h.v += ((goal - h.y) * 95 - h.v * 9) * (delta / 4); h.y += h.v * (delta / 4) } if (l.calm) { h.y = goal; h.v = 0 } h.x = mix(h.x, push.back * 2e-5, l.calm ? 1 : 1 - Math.exp(-delta * 6))
    d.tilt = this.tilt; d.up = h.y; d.back = h.x; d.calm = l.calm; const time = this.seconds; d.drawBack(gl, light, time, time * 27.8, this.bare || this.narrow ? 0 : 0.12, this.bare ? 0 : this.narrow ? -0.24 : 0)
    t.want = this.tilt; t.shown = d.where(); t.tick(l.calm ? 1 / 60 : delta, 1.7, this.small ? 30 : 60); t.drawThreads(light, this.aspect, 1); d.drawFront(gl, light, time); film({ camera: d.camera, live: l, theatre: this }); this.news.grams = push.up
  }
  private paintTunnel(delta: number) {
    const l = this.live, t = this.tunnel!, a = t.air!; if (t.shape !== l.shape) t.setShape(l.shape, l.own); else if (l.shape === 'own' && t.knots !== l.own) t.reshape(l.own)
    t.want = l.angle * RAD; const rate = l.calm ? 0.5 : 1; t.tick(delta, rate, this.small ? 26 : 44)
    const degrees = a.angle / RAD, wing = wingLift(degrees), measured = l.shape === 'wing' ? wing : l.shape === 'upside' ? upsideLift(degrees) : null, reading = measured ?? (a.lift * wing) / Math.max(0.2, simLift('wing', degrees)); this.steady = mix(this.steady || a.lift, a.lift, 1 - Math.exp(-delta * 0.8)); const shake = clamp(1 + ((a.lift - this.steady) / Math.max(0.5, Math.abs(this.steady))) * 0.9, 0.4, 1.5); const most = this.tall < 480 ? 0.35 : 0.42; t.arrow = mix(t.arrow, clamp(reading * 0.23 * shake, -most, most), 1 - Math.exp(-delta * 7)); this.news.share = a.lift / Math.max(0.2, simLift('wing', degrees))
    film({ live: l, theatre: this }); t.draw(this.stage.light, this.aspect)
    const place = (s: { x: number; y: number; seen: boolean }): [number, number] | null => { const [u, v] = t.place(s); return s.seen && u > (this.tall < 480 ? 0.33 : 0.03) && u < 0.97 ? [u * this.wide, v * this.tall] : null }; this.onTags(place(t.over), place(t.under))
  }

  /** Dragging: round the plane, the tilt of hand and wing, or a pull at the clay. Wheel and two fingers: nearer and farther. */
  private hands() {
    const el = this.stage.gl.domElement, held = new Map<number, [number, number]>(); let gap = 0, knob: 'top' | 'bottom' | null = null, spot = 0
    const at = (e: PointerEvent): [number, number] => { const b = el.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, 1 - (e.clientY - b.top) / b.height] }
    const down = (e: PointerEvent) => {
      if (e.button) return; el.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; knob = null; const l = this.live; if (this.opening < PASS_TIME) this.opening = Math.max(this.opening, 7.6)
      if (l.view === 'tunnel' && l.shape === 'own' && this.tunnel?.air) {
        const [x, y] = this.tunnel.toWing(...at(e), this.aspect); let best = this.small ? 0.13 : 0.09
        KNOTS.forEach((k, i) => { for (const side of ['top', 'bottom'] as const) { const d = Math.hypot(k - x, l.own[side][i] - y); if (d < best) { best = d; knob = side; spot = k } } })
      }
    }
    const move = (e: PointerEvent) => {
      const old = held.get(e.pointerId); if (!old) return; const dx = e.clientX - old[0], dy = e.clientY - old[1], l = this.live
      if (held.size === 2) { held.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap); gap = d; return }
      if (l.view === 'over' || l.view === 'runway') this.onMove({ turn: { ...l.turn, yaw: l.turn.yaw - (dx / this.wide) * 3.2, pitch: clamp(l.turn.pitch + (dy / this.tall) * 1.8, -0.5, 0.9) } })
      else if (l.view === 'hand') this.onMove({ hand: clamp(l.hand - (dy / this.tall) * 190, -30, 85) })
      else if (knob) { const [, y] = this.tunnel!.toWing(...at(e), this.aspect); this.onMove({ own: pinch(l.own, knob, spot, clamp(y, -REACH, REACH)) }) }
      else {
        // The wing turns about its middle, like something held between two fingers.
        const b = el.getBoundingClientRect(), frame = this.tunnel?.pivot ?? [0.5, 0.5], cx = b.left + frame[0] * b.width, cy = b.top + (1 - frame[1]) * b.height, rx = old[0] - cx, ry = old[1] - cy, r2 = rx * rx + ry * ry, least = (this.wide * 0.11) ** 2, side = rx <= 0 ? -1 : 1
        const by = r2 > least ? (rx * dy - ry * dx) / r2 : (side * dy) / Math.sqrt(least); this.onMove({ angle: clamp(l.angle + (by / RAD) * 0.8, -12, 22) })
      }
      held.set(e.pointerId, [e.clientX, e.clientY])
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0; knob = null }
    const zoom = (k: number) => { const l = this.live; if (l.view === 'over' || l.view === 'runway') this.onMove({ turn: { ...l.turn, zoom: clamp(l.turn.zoom * k, 0.6, 2.4) } }) }
    const wheel = (e: WheelEvent) => { if (this.live.view !== 'over' && this.live.view !== 'runway') return; e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0012)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }
  /** Back to the start of the runway. */
  again() { this.run = parked(); this.away = 0 }
  snapshot() { try { this.stage.show(); return this.stage.gl.domElement.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.canvas.remove()
    // Shaders that are still being built must finish before they can be thrown away.
    void this.warming.finally(() => this.free())
  }
  private free() {
    this.clouds?.dispose(); this.whirls?.dispose(); this.ground?.dispose(); this.drive?.dispose(); this.tunnel?.dispose(); this.plane.dispose(); for (const s of Object.values(this.skies)) s?.dispose(); this.stage.dispose(); this.stage.gl.forceContextLoss()
  }
}
export { CLAY }
