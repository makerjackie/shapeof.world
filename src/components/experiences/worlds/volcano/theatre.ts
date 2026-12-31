/** Runs the picture: which view is on, the camera, the visitor's hand on it, and how much the machine can take. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { skyGlsl } from './dusk'
import { Land, loadLand, VENT } from './land'
import { AIRLINER, cubeSide, DEEP, eruption, LID, pipeAt, stepUnder, TEAR_DEPTH, under, underAt, type EruptionId, type Under } from './model'
import { billows, cells, packing } from './noise'
import { Pipe, ROWS } from './pipe'
import { Plume, type Column } from './plume'
import { CUBE, PEAK, Rulers, TRAIL } from './size'
import { Fountain, Lightning } from './sparks'
import { Fill, Stage } from './stage'

export const VIEWS = ['erupt', 'lid', 'thick', 'dive', 'size'] as const
export type View = (typeof VIEWS)[number]
export type Turn = { yaw: number; pitch: number; zoom: number }
export const ahead = (): Turn => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  view: View
  /** The mountain cut open, or whole and seen from the town. */
  open: boolean
  /** How far the lid is up, and whether the melt under it is thin. */
  lift: number; thin: boolean
  /** 0 is thin melt, 1 thick. */
  thick: number
  /** Kilometres down the pipe; whether it goes down by itself. */
  depth: number; falling: boolean
  which: EruptionId
  turn: Turn
  calm: boolean
}
/** What the page may want to say, a few times a second, and what can be heard. */
export type News = { under: Under; rumble: number; hiss: number; bubbles: number; strikes: number; bangs: number }
export type Tag = 'top' | 'cube' | 'peak' | 'plane'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }, RAD = Math.PI / 180
type V3 = [number, number, number]
type Shot = { eye: V3; at: V3; fov: number }
const between = (a: Shot, b: Shot, t: number): Shot => ({ eye: a.eye.map((v, k) => mix(v, b.eye[k], t)) as V3, at: a.at.map((v, k) => mix(v, b.at[k], t)) as V3, fov: mix(a.fov, b.fov, t) })
const lerp = <X extends Record<string, number>>(a: X, b: X, t: number) => Object.fromEntries(Object.keys(a).map(k => [k, mix(a[k], b[k], t)])) as X

/** One mountain, four ways to erupt. Between them everything changes smoothly. */
type Style = Column & { /** Fountain: height, separate bursts, share of the clots, spread. */ high_: number; burst: number; share: number; spread: number; lava: number; flash: number; ash: number }
const STYLES: [number, Style][] = [
  [0.08, { vent: 2.42, cap: 4.9, wide: 0.75, high: 0.6, neck: 0.1, grow: 0.2, dense: 0.2, gaps: 0, wind: 2.2, fire: 1.5, pale: 0.9, dome: 0, high_: 1.15, burst: 0, share: 1, spread: 0.17, lava: 1, flash: 0, ash: 0.1 }],
  [0.36, { vent: 2.42, cap: 4.7, wide: 1, high: 0.8, neck: 0.12, grow: 0.26, dense: 0.8, gaps: 0.35, wind: 1, fire: 1.2, pale: 0.2, dome: 0, high_: 0.8, burst: 1, share: 0.45, spread: 0.5, lava: 0.3, flash: 0, ash: 0.4 }],
  [0.64, { vent: 2.42, cap: 6.6, wide: 2.1, high: 1.1, neck: 0.17, grow: 0.29, dense: 1, gaps: 0, wind: 0.7, fire: 1, pale: 0.3, dome: 0, high_: 0.3, burst: 1, share: 0.2, spread: 0.5, lava: 0, flash: 0.35, ash: 0.7 }],
  [0.92, { vent: 2.42, cap: 8.4, wide: 9.5, high: 1.15, neck: 0.2, grow: 0.27, dense: 1, gaps: 0, wind: 0.5, fire: 1, pale: 0.5, dome: 0, high_: 0.1, burst: 1, share: 0, spread: 0.5, lava: 0, flash: 1, ash: 0.8 }],
]
export function styleAt(thick: number): Style { let k = 0; while (k < STYLES.length - 2 && thick > STYLES[k + 1][0]) k++; const [a, from] = STYLES[k], [b, to] = STYLES[k + 1]; return lerp(from, to, ease(a, b, thick)) }

const HOME: Shot = { eye: [-3.2, 1.6, 13], at: [0, 1.95, 0], fov: 50 }, FAR: Shot = { eye: [-3.4, 2.5, 15.5], at: [0, 3.4, 0], fov: 50 }, TOWN: Shot = { eye: [10.6, 0.34, 6.3], at: [1.6, 3.1, 0.2], fov: 56 }
const NEAR: Shot = { eye: [-2.6, 2.3, 8.2], at: [0, 2.35, 0], fov: 44 }, WIDE: Shot = { eye: [-3, 1.9, 12], at: [0, 2.9, 0], fov: 52 }, TRUE: Shot = { eye: [-7, 8, 140], at: [0, 34.5, 0], fov: 37 }, LOW: Shot = { eye: [-11, 11, 227], at: [0, 34.5, 0], fov: 37 }
/** Half of the slice, and how far its middle is turned to the right of the eye. */
const SLICE = 0.54, ASIDE = 0.13
/** In the comparison one step of the smoke is five kilometres. */
const FIVE = 5
/** Units of the picture for each kilometre of the pipe. */
const LONG = 5
/** Seconds: whole mountain, then the slice opens. */
export const OPENS = [1.5, 5] as const
const GRADES: Record<View, [number, number, number]> = { erupt: [1, 1.17, 1.05], lid: [1, 1.1, 1.05], thick: [1, 1.17, 1.05], dive: [1, 1.1, 1.05], size: [1.02, 1.14, 1.05] }

type Hill = { land: Land; plume: Plume; fountain: Fountain; bolts: Lightning; sky: Fill; scene: T.Scene; after: T.Scene; rulers?: Rulers }

export class Theatre {
  readonly stage: Stage
  private canvas: HTMLCanvasElement
  private warming: Promise<unknown> = Promise.resolve()
  private noise: T.WebGL3DRenderTarget
  private cell: T.WebGL3DRenderTarget
  hill: Hill | null = null
  pipe: Pipe | null = null
  private pack: Awaited<ReturnType<typeof packing>> | null = null
  private packing: Promise<void> | null = null
  onReady: () => void = () => {}
  onTick: (delta: number, news: News) => void = () => {}
  /** The visitor's hand moved something: the page keeps the state. */
  onMove: (patch: Partial<Live>) => void = () => {}
  /** Places for the name tags, in screen pixels. */
  onTags: (tags: Partial<Record<Tag, [number, number]>>) => void = () => {}
  /** Seconds since the opening began. */
  opening: number = OPENS[1]
  seconds = 0
  readonly small: boolean
  private shown: View | null = null
  private making: View | null = null
  readonly camera = new T.PerspectiveCamera(46, 1.6, 0.05, 600)
  private far = new T.PerspectiveCamera(46, 1.6, 0.05, 600)
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  /** How much is left out, for each view on its own: 0 is everything. */
  private levels: Record<View, number> = { erupt: 0, lid: 0, thick: 0, dive: 0, size: 0 }
  private fine = new Fine()
  private wide = 1
  private tall = 1
  private bare = false
  private closed = false
  private watch: ResizeObserver
  private stopHands: () => void
  private spin = ahead()
  /** Shown now, on the way to what is asked for. */
  private now = { open: 1, thick: 0.5, depth: 0, lift: 0, top: 24, side: 0, lava: 0, town: 0, shake: 0 }
  private state = under()
  private flow = { shift: 0, flung: 0, rise: 0 }
  private news: News = { under: under(), rumble: 0, hiss: 0, bubbles: 0, strikes: 0, bangs: 0 }

  constructor(private host: HTMLElement, readonly live: Live, private urls: { land: string; a: string; b: string }) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    const canvas = this.canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas); this.stage = new Stage(canvas, this.small ? 2 : 4); const gl = this.stage.gl
    if (!gl.getContext().getExtension('EXT_color_buffer_float') && !gl.getContext().getExtension('EXT_color_buffer_half_float')) { this.stage.dispose(); canvas.remove(); throw new Error('no float targets') }
    this.noise = billows(gl); this.cell = cells(gl, this.small ? 72 : 96); gl.setRenderTarget(null)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop); void this.enter(live.view)
  }
  private get level() { return this.levels[this.shown ?? this.live.view] }
  get narrow() { return (this.wide <= 720 && this.tall > 510) || this.wide / this.tall < 0.9 }
  private get flat() { return this.tall < 480 }
  private get aspect() { return this.wide / this.tall }
  private inPipe(view: View | null) { return view === 'lid' || view === 'dive' }

  /** Builds what a view needs, behind the veil, and lets the shaders get ready without stopping the page. */
  private async enter(view: View) {
    this.making = view; const gl = this.stage.gl, warm: Promise<unknown>[] = []
    try {
      if (this.inPipe(view)) { if (!this.pipe) { this.packing ??= packing(gl, 96, () => this.closed).then(pack => { this.pack = pack }); this.warming = Promise.allSettled([this.warming, this.packing]); await this.packing; if (this.closed) return; this.pipe ??= new Pipe(this.noise.texture, this.cell.texture, this.pack!, this.small ? 58 : 72); warm.push(this.pipe.warm(gl)) } }
      else {
        if (!this.hill) {
          const data = await loadLand(this.urls); if (this.closed) return
          const land = new Land(data, this.noise.texture, this.cell.texture, this.small ? 0.72 : 1), plume = new Plume(gl, this.noise.texture, this.small ? 48 : 68), fountain = new Fountain(this.noise.texture, this.small ? 4800 : 9000), bolts = new Lightning(), scene = new T.Scene(), after = new T.Scene(); scene.add(land.group); after.add(fountain.group, bolts.mesh)
          const sky = new Fill(`uniform vec3 uEye; uniform mat4 uUnproject; uniform float uTime; out vec4 o; ${skyGlsl} void main() { vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.); o = vec4(skyFull(normalize(far.xyz / far.w - uEye), uTime), 1.); }`, { uEye: { value: new T.Vector3() }, uUnproject: { value: new T.Matrix4() }, uTime: { value: 0 } })
          this.hill = { land, plume, fountain, bolts, sky, scene, after }; warm.push(plume.warm(), sky.warm(gl))
        }
        if (view === 'size' && !this.hill.rulers) { this.hill.rulers = new Rulers(this.hill.land.uniforms); this.hill.scene.add(this.hill.rulers.group) }
        gl.setRenderTarget(this.stage.light); warm.push(gl.compileAsync(this.hill.scene, this.camera), gl.compileAsync(this.hill.after, this.camera)); gl.setRenderTarget(null)
      }
      this.warming = Promise.allSettled([this.warming, ...warm]); await Promise.race([this.warming, new Promise(done => setTimeout(done, 7000))])
    } catch (error) { console.error(error); this.making = null; return }
    if (this.closed || this.making !== view) return
    this.making = null; const first = !this.shown, l = this.live, n = this.now; this.shown = view; this.fit(); this.spin = { ...l.turn }; this.hill?.plume.cut()
    n.open = +l.open; n.town = +!l.open; n.thick = l.thick; n.depth = l.depth; n.lift = l.lift; n.top = eruption(l.which).top; n.side = cubeSide(eruption(l.which)); n.lava = view === 'thick' ? styleAt(l.thick).lava : 0; n.shake = 0
    if (view === 'lid') { this.state = under(); if (l.lift > 0) for (let k = 0; k < 240; k++) this.state = stepUnder(this.state, l, 1 / 60) }
    this.counted = -25; this.slow = 0; if (first) this.onReady()
  }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const pipe = this.inPipe(this.shown ?? this.live.view), cut = [1, 0.72, 0.5, 0.34][this.level], budget = (pipe ? (this.small ? 0.6e6 : 1.1e6) : this.small ? 1.45e6 : 2.6e6) * cut, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); const { width, height } = this.stage.light, most = (this.small ? 1.1e5 : 3e5) * [1, 0.78, 0.58, 0.42][this.level], share = Math.min(0.5, Math.sqrt(most / (width * height)))
    this.hill?.plume.resize(width * share, height * share)
  }

  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0 || this.closed) return
    if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 0 && !this.making && this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    if (this.counted > 0 && !this.making) { this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted > 80 && this.slow > 0.0225 && this.level < 3) { this.levels[this.shown ?? this.live.view]++; this.counted = -10; this.slow = 0; this.fit() } }
    const l = this.live, s = this.stage, quick = l.calm; this.seconds += quick ? 0 : delta
    if (l.view !== this.shown && this.shown && !this.making) { s.veil = Math.min(1, s.veil + delta / (quick ? 0.12 : 0.32)); if (s.veil >= 1) void this.enter(l.view) }
    else if (this.making) { if (this.making !== l.view) void this.enter(l.view) }
    else if (this.shown && s.veil > 0) s.veil = Math.max(0, s.veil - delta / (quick ? 0.2 : 0.7))
    if (!this.shown) return
    s.fade = quick ? 1 : Math.min(1, s.fade + delta / 0.8)
    const e = quick ? 1 : 1 - Math.exp(-delta * 7), t = this.spin; t.yaw = mix(t.yaw, l.turn.yaw, e); t.pitch = mix(t.pitch, l.turn.pitch, e); t.zoom = mix(t.zoom, l.turn.zoom, e)
    s.grade = GRADES[this.shown]; if (this.shown === 'lid') this.paintLid(delta); else if (this.shown === 'dive') this.paintDive(delta); else this.paintHill(delta); s.show(); this.fine.show(s.gl); this.onTick(delta, this.news)
  }

  /** Points the camera, with the subject moved aside to leave room for the words. */
  private aim({ eye, at, fov }: Shot, aside: number, raise: number) {
    const c = this.camera, wide = clamp(1.6 / this.aspect, 0.8, 3.4); c.position.set(...eye); c.fov = (2 * Math.atan(Math.tan((fov * RAD) / 2) * wide ** 0.55)) / RAD; c.aspect = this.aspect; c.updateProjectionMatrix(); c.lookAt(...at)
    if (!this.bare) { c.projectionMatrix.elements[8] = -aside; c.projectionMatrix.elements[9] = -raise; c.projectionMatrixInverse.copy(c.projectionMatrix).invert() }
    c.updateMatrixWorld()
  }
  private around(shot: Shot, low: number, high: number): Shot {
    const t = this.spin, x = shot.eye[0] - shot.at[0], y = shot.eye[1] - shot.at[1], z = shot.eye[2] - shot.at[2], long = Math.hypot(x, y, z), far = long / t.zoom, yaw = Math.atan2(x, z) + t.yaw, pitch = clamp(Math.asin(y / long) + t.pitch, low, high)
    return { ...shot, eye: [shot.at[0] + Math.sin(yaw) * Math.cos(pitch) * far, shot.at[1] + Math.sin(pitch) * far, shot.at[2] + Math.cos(yaw) * Math.cos(pitch) * far] }
  }

  /** The mountain: erupting, by kinds of melt, or at its true size beside others. */
  private paintHill(delta: number) {
    const { land, plume, fountain, bolts, sky, scene, after, rulers } = this.hill!, { gl } = this.stage, l = this.live, n = this.now, time = this.seconds + 40, e = l.calm ? 1 : 1 - Math.exp(-delta * 2.6), size = this.shown === 'size', thick = this.shown === 'thick'
    if (this.opening < OPENS[1]) this.opening = l.calm ? OPENS[1] : this.opening + delta
    n.open = l.calm ? +l.open : mix(n.open, +l.open, e); n.town = l.calm ? +!l.open : mix(n.town, +!l.open, 1 - Math.exp(-delta * 1.7)); n.thick = l.calm ? l.thick : mix(n.thick, l.thick, 1 - Math.exp(-delta * 4)); const goal = eruption(l.which); n.top = Math.exp(mix(Math.log(n.top), Math.log(goal.top), e)); n.side = mix(n.side, cubeSide(goal), e)
    // Where the eye is.
    const sway = l.calm ? 0 : Math.sin(time * 0.09), arrive = ease(OPENS[0] * 0.4, OPENS[1], this.opening), slab = this.narrow
    let shot: Shot = size ? (this.flat ? LOW : TRUE) : thick ? between(NEAR, WIDE, ease(0.3, 0.9, n.thick)) : between(between(FAR, HOME, arrive), TOWN, ease(0, 1, n.town)); if (!size) shot = { ...shot, eye: [shot.eye[0] + sway * 0.35, shot.eye[1], shot.eye[2]] }
    shot = this.around(shot, size ? -0.24 : -0.42, size ? 0.5 : 1.15); const c = this.camera, under_ = land.heightAt(shot.eye[0], shot.eye[2]) + (size ? 0.6 : 0.12); shot.eye[1] = Math.max(shot.eye[1], under_)
    this.aim(shot, slab ? 0 : size ? 0.2 : this.flat ? 0.2 : 0.17 * (1 - n.town * 0.4), slab ? (size ? -0.16 : -0.14) : size ? 0.12 : 0.06)
    // How it erupts.
    const s = thick ? styleAt(n.thick) : styleAt(1), col = plume.column, u = land.uniforms, cut = size ? 0 : thick ? 1 : ease(OPENS[0], OPENS[1], this.opening) * ease(0.02, 0.98, n.open), eyeAt = Math.atan2(c.position.x, c.position.z), px = this.stage.light.height / Math.tan((c.fov * RAD) / 2), fire = s.fire * (l.calm ? 1 : 1 + 0.07 * Math.sin(time * 7.3) * Math.sin(time * 2.1))
    n.lava = l.calm ? s.lava : mix(n.lava, s.lava, 1 - Math.exp(-delta * (s.lava > n.lava ? 0.7 : 1.6)))
    if (size) {
      const tall = n.top / FIVE, vent = VENT / FIVE, big = ease(3, 14, n.top), wide = tall * (0.2 + 0.23 * big); Object.assign(col, { vent, cap: vent + (tall - vent) * 0.72, wide, high: tall * 0.085, neck: 0.05 + tall * 0.005, grow: 0.19 + 0.03 * big, dense: big, gaps: 0, wind: 0.22 * big, fire: 0.55, pale: 0.42, dome: (tall - vent) * 0.27 })
    } else for (const k of Object.keys(col) as (keyof Column)[]) col[k] = k === 'fire' ? fire : s[k]
    plume.clock = size ? time * 0.45 : time; plume.rim = size || cut > 0.3 ? 0 : 2.62
    // Lightning, where the smoke is thick enough.
    const often = l.calm || size ? 0 : s.flash * 0.5; bolts.tick(this.seconds, often, () => { const r = Math.random, a = eyeAt + (r() - 0.5) * 1.5, b = eyeAt + (r() - 0.5) * 1.3, high = VENT + 2.1 + r() * (s.cap - VENT - 1.7) * 0.8, low = VENT + 0.45 + r() * 1.1, ra = 0.34 + 0.27 * (high - VENT) * (0.75 + 0.4 * r()), rb = 0.28 + 0.27 * (low - VENT); this.news.strikes++; return [new T.Vector3(Math.sin(a) * ra + 0.2, high, Math.cos(a) * ra), new T.Vector3(Math.sin(b) * rb, low, Math.cos(b) * rb)] }, c.position, px)
    bolts.mesh.visible = !bolts.quiet; for (let k = 0; k < 2; k++) { plume.flash[k].copy(bolts.glow[k]); (u.uFlash.value as T.Vector4[])[k].copy(bolts.glow[k]) }
    u.uTime.value = time; u.uEye.value.copy(c.position); const F = size ? 0.6 * ease(3, 14, n.top) + 0.3 : fire; u.uFire.value.setRGB(3.2 * F, 0.95 * F, 0.17 * F); u.uCut.value.set(eyeAt + ASIDE, SLICE * cut); u.uLava.value = thick ? n.lava : 0; u.uAsh.value = size ? 0.8 * ease(3, 14, n.top) : s.ash; u.uFoam.value = thick ? 0.3 + 0.7 * n.thick : 1; u.uPixel.value = px; u.uAir.value = size ? 13 : 1
    const f = fountain.uniforms, spray = size ? { high_: Math.min(n.top, 0.58), burst: 0, share: 1 - ease(1, 3, n.top), spread: 0.2 } : s; f.uTime.value = time; f.uEye.value.copy(c.position); f.uPixel.value = px; fountain.group.visible = (thick || size) && spray.share > 0.01; f.uHigh.value = spray.high_; f.uBurst.value = spray.burst; f.uShare.value = spray.share; f.uSpread.value = spray.spread; f.uGain.value = size ? 2.4 : 1
    if (rulers) { rulers.group.visible = size; if (size) rulers.set(n.side, land.heightAt(CUBE.x, CUBE.z) - 0.05) }
    film({ camera: c, live: l, theatre: this })
    if (size) { const k = this.far; k.copy(c); k.position.copy(c.position).multiplyScalar(1 / FIVE); k.updateMatrixWorld(); k.projectionMatrix.copy(c.projectionMatrix); k.projectionMatrixInverse.copy(c.projectionMatrixInverse); plume.think(k) } else plume.think(c)
    this.stage.begin(); sky.u.uEye.value.copy(c.position); sky.u.uUnproject.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); sky.u.uTime.value = time; sky.draw(gl); gl.render(scene, c); plume.draw(); gl.render(after, c)
    if (size) { const top = n.top + (goal.fountain ? VENT : 0); this.onTags({ top: this.place(0.9, top + 0.6, 0), ...(n.side > 0.3 && !(this.flat && goal.fountain) ? { cube: this.place(CUBE.x, n.side, CUBE.z) } : {}), peak: this.place(PEAK.x, -0.6, PEAK.z + 9), ...(this.flat && goal.fountain ? {} : { plane: this.place(TRAIL.to, AIRLINER, TRAIL.z) }) }) } else this.onTags({})
    const loud = size ? 0.4 : s.dense * 0.75 + 0.25; Object.assign(this.news, { rumble: loud, hiss: thick ? 0.55 * (1 - ease(0.1, 0.5, n.thick)) : 0, bubbles: 0 })
  }
  /** A place in the world, in screen pixels; nothing when it is out of sight. */
  private place(x: number, y: number, z: number): [number, number] | undefined { const v = new T.Vector3(x, y, z).project(this.camera); return v.z < 1 && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97 ? [(v.x * 0.5 + 0.5) * this.wide, (0.5 - v.y * 0.5) * this.tall] : undefined }

  private fill(at: (y: number) => [number, number, number, number]) { const p = this.pipe!, { from, to } = p.look; for (let k = 0; k < ROWS; k++) { const v = at(from + ((to - from) * (k + 0.5)) / ROWS); p.strip.set(v, k * 4) } }
  /** Room for the words: to the right on a wide page, below on a phone. */
  private frame(tall: number) { const p = this.pipe!, slab = this.narrow; p.look.tall = slab ? Math.max(tall, 2.45 / this.aspect) : this.flat ? tall * 0.86 : tall; p.look.aside = this.bare ? 0 : slab ? 0 : 0.24; return this.bare ? 0 : slab ? p.look.tall * 0.17 : 0 }
  private paintLid(delta: number) {
    const l = this.live, p = this.pipe!, look = p.look, before = this.state, n = this.now
    if (l.calm && before.torn >= 0 && l.lift >= 0.35) { for (let k = 0; k < 200 && this.state.torn < 3; k++) this.state = stepUnder(this.state, l, 1 / 60) } else { const parts = Math.max(1, Math.ceil(delta / 0.02)); for (let k = 0; k < parts; k++) this.state = stepUnder(this.state, l, delta / parts) }
    const u = this.state; if (u.torn >= 0 && before.torn < 0) { this.news.bangs++; n.shake = l.calm ? 0 : 1; if (l.lift < 1) this.onMove({ lift: 1 }) }
    n.shake *= Math.exp(-delta * 1.9); const t = this.seconds, k = n.shake * 0.05 + (u.torn >= 0 && !l.calm ? 0.004 : 0), raise = this.frame(3)
    look.y = raise + Math.sin(t * 61) * k; look.aside += Math.sin(t * 47) * k * 0.3; look.from = -4.4; look.to = 4.4; look.lid = u.lid; look.tilt = u.lean; const free = l.thin ? ease(1.15, 1.75, u.lid) : 0; look.top = free > 0 ? mix(u.lid, 0.42, free) : 99; look.eye = mix(0.28, 1.05, free)
    look.shift = u.shift; look.flung = u.flung; look.tear = u.torn >= 0 ? u.front : 99; look.rise = u.rise; look.big = u.big; look.fine = 3.4; look.rock = 0.42; look.sea = -3.4; look.ground = 99; look.glow = 1 + n.shake * 0.9 + (u.torn >= 0 ? 0.12 : 0)
    this.fill(y => { const v = underAt(u, y, l.lift, l.thin); return [v.gas, v.torn, 0, 1] }); film({ live: l, theatre: this }); this.stage.begin(); p.draw(this.stage.gl, this.seconds + 10, this.aspect); this.onTags({})
    Object.assign(this.news, { under: u, rumble: u.torn >= 0 ? 0.9 : 0.12 + u.gas * 0.2, hiss: u.torn >= 0 ? 0.6 : Math.min(0.5, Math.max(0, l.lift - n.lift) * 6 + u.big * 0.12), bubbles: u.torn >= 0 ? 0 : clamp(u.gas * 1.3 + u.big * 0.4) }); n.lift = mix(n.lift, l.lift, 1 - Math.exp(-delta * 6))
  }
  private paintDive(delta: number) {
    const l = this.live, p = this.pipe!, look = p.look, n = this.now, f = this.flow
    if (l.falling && !l.calm) { const depth = Math.min(DEEP, l.depth + delta * (0.16 + 0.24 * ease(0.5, 2.4, l.depth))); this.onMove({ depth, falling: depth < DEEP }) }
    n.depth = l.calm ? l.depth : mix(n.depth, l.depth, 1 - Math.exp(-delta * 6)); if (!l.calm) { f.flung += delta * 2; f.shift += delta * 0.35 }
    const raise = this.frame(3.2), y = -n.depth * LONG - 0.35, half = 9; look.y = y + raise; look.from = y - half; look.to = y + half; look.top = look.lid = 99; look.tilt = 0; look.big = 0; look.eye = 0.28; look.shift = f.shift; look.flung = f.flung; look.tear = -TEAR_DEPTH * LONG; look.fine = 3.4; look.rock = 1 / LONG; look.sea = -VENT * LONG; look.ground = 0; look.glow = 1
    this.fill(v => { const km = -v / LONG, w = pipeAt(Math.max(0, km)), flare = 1 + 0.5 * ease(0.13, 0, km); return [w.gas, w.torn, w.crystals, flare] }); film({ live: l, theatre: this }); this.stage.begin(); p.draw(this.stage.gl, this.seconds + 10, this.aspect); this.onTags({})
    const w = pipeAt(n.depth); Object.assign(this.news, { rumble: 0.2 + w.torn * 0.7, hiss: w.torn * 0.5, bubbles: w.torn > 0 ? 0 : clamp(w.gas * 1.2) })
  }

  /** Dragging: round the mountain, the lid up and down, or along the pipe. Wheel and two fingers: nearer and farther. */
  private hands() {
    const el = this.stage.gl.domElement, held = new Map<number, [number, number]>(); let gap = 0
    const down = (e: PointerEvent) => { if (e.button) return; el.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0 }
    const move = (e: PointerEvent) => {
      const old = held.get(e.pointerId); if (!old) return; const dx = e.clientX - old[0], dy = e.clientY - old[1], l = this.live; held.set(e.pointerId, [e.clientX, e.clientY])
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap); gap = d; return }
      if (l.view === 'lid') this.onMove({ lift: clamp(l.lift - (dy / this.tall) * 1.7) })
      else if (l.view === 'dive') this.onMove({ depth: clamp(l.depth - (dy / this.tall) * (this.pipe?.look.tall ?? 3) / LONG, 0, DEEP), falling: false })
      else this.onMove({ turn: { ...l.turn, yaw: l.turn.yaw - (dx / this.wide) * 3, pitch: clamp(l.turn.pitch + (dy / this.tall) * 1.6, -0.5, 1) } })
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0 }
    const zoom = (k: number) => { const l = this.live; if (!this.inPipe(l.view)) this.onMove({ turn: { ...l.turn, zoom: clamp(l.turn.zoom * k, 0.62, 2.1) } }) }
    const wheel = (e: WheelEvent) => { const l = this.live; if (l.view === 'lid') return; e.preventDefault(); if (l.view === 'dive') this.onMove({ depth: clamp(l.depth + e.deltaY * 0.0011, 0, DEEP), falling: false }); else zoom(Math.exp(-e.deltaY * 0.0012)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }
  snapshot() { try { this.stage.show(); return this.stage.gl.domElement.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.canvas.remove()
    // Shaders that are still being built must finish before they can be thrown away.
    void this.warming.finally(() => this.free())
  }
  private free() {
    const h = this.hill; if (h) { h.land.dispose(); h.plume.dispose(); h.fountain.dispose(); h.bolts.dispose(); h.sky.dispose(); h.rulers?.dispose() } this.pipe?.dispose(); this.pack?.dispose(); this.noise.dispose(); this.cell.dispose(); this.stage.dispose(); this.stage.gl.forceContextLoss()
  }
}

