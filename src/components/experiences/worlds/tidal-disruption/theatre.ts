/** Runs the picture: the star in the visitor's hand, the hole behind it, the eye, and how much the machine can take. */
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import sunFace from './assets/sun.webp?url&no-inline'
import { isBuilt, openGl } from './gl'
import { AU, BEFORE, bright, holeRadius, PEAK, SUN_KM, tearRadius } from './orbit'
import { MILKY } from './words'
import { Scene, type V3 } from './scene'
import { Flyby, type Places } from './flyby'
import { Sketch } from './sketch'
import { ease, POINTS, Star } from './tide'
import { between, placeOf, shifted, viewOf, type Eye, type View } from './view'

export const VIEWS = ['tear', 'heavy'] as const, MOMENTS = ['none', 'edge', 'flood'] as const
export type Page = (typeof VIEWS)[number]
export type Moment = (typeof MOMENTS)[number]
/** suns: weight of the hole on the page of holes. */
export type Live = { view: Page; moment: Moment; suns: number; calm: boolean; fragment?: { radius: number; mass: number } }
/** hold: the star goes round and can be moved. tear: it is past the line. ring: what is left goes round. glow: the disc shines. */
export type Phase = 'hold' | 'tear' | 'ring' | 'glow'
export type News = {
  /** Distance to the middle of the hole, in radii of the Sun; what is left of the star; how much it spills. */
  away: number; mass: number; over: number; held: boolean; moved: boolean; phase: Phase
  /** Where the star is on the page, and how large, in pixels. */
  at: [number, number]; wide: number
  /** Days since the brightest, on the curve of a real one. */
  curve: number
  since: number
}

/** Where the page begins: as far from the hole as the Earth is from the Sun. */
export const START = AU / SUN_KM
/** How near and how far the star can be brought, in radii of the Sun. */
export const NEAR = 104, FAR = 620
/** Pictures of the Milky Way that the world black-hole-flyby already uses. */
const SKY = '/assets/black-hole-flyby/v1/'

const D = Math.PI / 180, SKY_AT = 163 * D, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Turns the frame of the orbit into the frame of the sky. */
function skyTurn(angle: number, tilt: number) { const c = Math.cos(angle), s = Math.sin(angle), y = Math.cos(tilt), z = -Math.sin(tilt); return [c, s * y, s * z, -s, c * y, c * z, 0, -z, y] }
/** Where the star goes round a hole of this weight on the page of holes: at the tearing line, or as near as anything can go round. */
export const place = (suns: number) => Math.max(tearRadius(suns) * 1.02, 3 * holeRadius(suns))

export class Theatre {
  private canvas: HTMLCanvasElement
  scene: Scene | Sketch
  // A live, cheap view of the very same star while shaders and the sky
  // load. The GL canvas stays mounted so its pointer captures survive.
  private preview?: { canvas: HTMLCanvasElement; view: Sketch; painted: boolean }
  get diagram() { return this.scene instanceof Sketch || !!this.preview }
  star = new Star(MILKY, START)
  /** The eye, and where on the picture the star rests. A film may set these, with `guided` off. */
  eye: Eye = { yaw: 0, pitch: 0, far: 4, fov: 60, at: [0, 0], roll: 0 }
  guided = true
  /** Where the star is on the picture right now, −1 to 1. */
  spot: [number, number] = [0, 0]
  /** Where the hand wants it to be: its distance to the hole. */
  aim = START
  phase: Phase = 'hold'
  private stopped = false
  private redraw = 0
  get paused() { return this.stopped }
  set paused(value: boolean) {
    this.stopped = value
    this.refresh()
  }
  /** Allow the camera and the first picture to settle; do not shade a static frame forever. */
  private refresh() { this.redraw = 1.35 }
  private composed = false
  private playFrom = START
  private readonly idle = () => { this.last = performance.now() }
  /** Seconds since this phase began. */
  since = 0
  /** Units of time for each second (one is 26.5 minutes), and the clock of everything that boils. */
  rate = 0.07
  clock = 0
  /** Where the sky stands. */
  sky = { from: SKY_AT, tilt: 54 * D }
  /** How much of the ring behind the star is still empty, as an angle: at first the river has not come all the way round. */
  private gap = 2.2
  private turn: [number, number] = [0, 0]
  private closer = 1
  private hurry = 0
  private born = 1
  private curve = -BEFORE
  private held = false
  private moved = false
  private show = -1
  private lines = new Float32Array(POINTS * 8)
  private view!: View
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private level = 0
  private stalls = 0
  // Begin at native density on a 1× screen. Fine can raise it once
  // rendering has settled; it must not undo a performance downgrade.
  private fine = new Fine(.25)
  private wide = 1
  private tall = 1
  private ratio = 1
  private closed = false
  private ready = false
  private begun = false
  private watch: ResizeObserver
  private stopHands: () => void
  readonly small: boolean
  onReady: () => void = () => {}
  onError: () => void = () => {}
  get demonstrating() { return this.show >= 0 }
  onNews: (news: News) => void = () => {}
  onDrag: (radius: number) => void = () => {}
  /** One pass on a parabola, in place of the star that goes round. */
  flyby?: Flyby
  onPlaces: (places: Places) => void = () => {}
  /** The hand has moved the point nearest to the hole. */
  onAim: (radius: number) => void = () => {}
  private places?: Places

  constructor(private host: HTMLElement, readonly live: Live) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    this.canvas = document.createElement('canvas')
    try {
      const gl = openGl(this.canvas)
      if (!gl) throw new Error('Float targets unavailable')
      this.scene = new Scene(gl, this.small)
    } catch {
      // A canvas with an allocated GL context cannot switch to a 2D context.
      this.canvas = document.createElement('canvas')
      this.scene = new Sketch(this.canvas)
    }
    this.canvas.setAttribute('aria-hidden', 'true')
    this.canvas.addEventListener('webglcontextlost', this.lost)
    host.appendChild(this.canvas)
    this.scene.fade = 0
    if (this.scene instanceof Scene) {
      const canvas = document.createElement('canvas')
      canvas.setAttribute('aria-hidden', 'true')
      canvas.style.cssText = 'position:absolute;inset:0;pointer-events:none'
      try {
        this.preview = { canvas, view: new Sketch(canvas), painted: false }
        host.appendChild(canvas)
      } catch { /* GL is still available if allocation of a preview failed. */ }
    }
    document.addEventListener('visibilitychange', this.idle)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.enter()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }
  private readonly loop = (now: number) => {
    if (this.closed) return
    if (document.hidden) this.last = now
    else {
      try { this.frame(now) }
      catch (error) { this.fail(error); return }
    }
    this.raf = requestAnimationFrame(this.loop)
  }
  get sideways() { return this.tall <= 510 && this.wide > this.tall }
  get narrow() { return !this.sideways && (this.wide <= 720 || this.wide / this.tall <= .9) }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.refresh()
    this.wide = box.width; this.tall = box.height
    const budget = (this.small ? 1.45e6 : 2.2e6) * [1, .7, .48, .32][this.level]
    const usual = Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))
    const ratio = this.ratio = this.level ? usual : this.fine.ratio(box.width, box.height, usual)
    if (this.preview) {
      const k = Math.min(1, ratio)
      this.preview.canvas.width = Math.round(box.width * k)
      this.preview.canvas.height = Math.round(box.height * k)
    }
    this.canvas.width = Math.round(box.width * ratio); this.canvas.height = Math.round(box.height * ratio); if (this.scene instanceof Scene) this.scene.resize(this.canvas.width, this.canvas.height); if (this.guided) this.rest(1)
    this.flyby?.fit(box.width / box.height, this.narrow, this.sideways)
  }

  /** Goes over to one pass on a parabola, or starts it again. */
  pass(radius: number, go: boolean) {
    this.releaseHands?.()
    this.turn = [0, 0]; this.closer = 1; this.paused = false; this.held = false; this.show = -1
    this.scene.fade = Math.min(this.scene.fade, this.flyby ? .6 : .1)
    const flyby = this.flyby = new Flyby(radius, () => this.live.calm)
    flyby.fit(this.wide / this.tall, this.narrow, this.sideways)
    if (go) flyby.go()
  }
  /** Back to the star that goes round. */
  land() {
    if (!this.flyby) return
    this.releaseHands?.()
    this.flyby = undefined; this.places = undefined
    this.turn = [0, 0]; this.closer = 1
    this.scene.fade = Math.min(this.scene.fade, .1)
    this.rest(1)
  }
  /** Goes to the page that `live` names. */
  enter() {
    this.releaseHands?.()
    this.turn = [0, 0]; this.closer = 1; this.guided = true
    this.paused = false; this.composed = false; this.show = -1; this.held = false; this.moved = false
    this.scene.fade = Math.min(this.scene.fade, 0.2)
    if (this.live.view === 'heavy') this.weigh(); else if (this.live.moment !== 'none') this.freeze(this.live.moment); else this.again()
    this.rest(1)
  }
  /** Another weight of the hole on the page of holes. */
  weigh() { const { suns } = this.live, a = place(suns); this.set('hold'); this.star = new Star(suns, a); this.aim = a; this.star.step(1e-3); if (this.star.over > 0) this.star.step(14 / this.star.turning, 0, 0.024 / this.star.turning); this.sky.from = SKY_AT - this.star.frame }
  /** A new star, back where the page begins. */
  again() {
    if (this.live.view === 'heavy') { this.weigh(); return }
    this.turn = [0, 0]; this.closer = 1; this.paused = false; this.composed = false
    this.set('hold'); this.star = new Star(MILKY, START); this.star.step(14 / this.star.turning, 0, 0.02); this.sky.from = SKY_AT - this.star.frame; this.gap = 1.4; this.aim = START; this.born = this.begun ? 0 : 1; this.held = this.moved = false; this.show = -1; this.curve = -BEFORE; this.hurry = 0; this.guided = true; this.rest(1); if (this.begun) this.scene.fade = 0.12
  }
  /** Runs up to one moment and lets time almost stop there. */
  freeze(moment: Exclude<Moment, 'none'>) {
    this.again()
    this.moved = true
    const flood = moment === 'flood', star = this.star
    const fragment = flood ? this.live.fragment : undefined
    const to = fragment?.radius ?? (flood ? 138 : 166)
    for (let i = 1; i <= 90; i++) {
      star.move(START * (to / START) ** (i / 90))
      if (flood && !fragment && star.a < tearRadius(MILKY)) star.doomed = true
      star.step(.03, flood && !fragment ? .12 : 0)
    }
    if (fragment) star.restoreFragment(fragment.mass)
    else star.step(.6, flood ? .2 : 0)
    this.gap = 0
    this.sky.from = SKY_AT - star.frame
    this.aim = star.a
    if (flood) { this.set('tear'); this.since = 2; this.paused = true }
  }
  private set(phase: Phase) { this.phase = phase; this.since = 0 }
  /** Does it once by itself, for whoever would rather watch. */
  play() {
    if (this.phase !== 'hold' || this.star.mass < .8) this.again()
    this.composed = false; this.paused = false; this.moved = true
    this.live.moment = 'none'; this.playFrom = this.star.a; this.show = 0
  }

  /** Set up an orbit without silently spending the star while someone reads. */
  orbit(away: number, immediate = false) {
    if (this.live.view !== 'tear') { this.live.view = 'tear'; this.again() }
    if (this.phase !== 'hold' || this.star.mass < .97) this.again()
    this.live.moment = 'none'
    this.paused = false; this.composed = true; this.held = false
    this.show = -1; this.moved = false; this.aim = clamp(away, NEAR, FAR)
    if (immediate || this.live.calm) this.star.move(this.aim)
  }

  /** Skip ahead using the same orbit and outflow as normal playback. */
  seek(phase: 'ring' | 'glow', days = -BEFORE) {
    if (this.live.view === 'heavy') { this.live.view = 'tear'; this.again() }
    this.live.moment = 'none'
    // A long-settled disc no longer has a star or fresh gas at the neck.
    // Replaying the collision needs fresh trajectories, not that old frame.
    if (phase === 'ring' && (this.phase === 'ring' || this.phase === 'glow')) {
      this.star = new Star(MILKY, START)
      this.star.step(14 / this.star.turning, 0, .02)
      this.sky.from = SKY_AT - this.star.frame
      this.set('hold')
    }
    if (this.phase === 'hold' || this.phase === 'tear') {
      if (this.phase === 'hold') {
        this.star.move(132.66)
        this.aim = this.star.a
        this.star.doomed = true
        this.set('tear')
      }
      this.show = -1; this.held = false
      for (let i = 0; i < 310 && !this.star.gone; i++) this.star.step(.02, .62)
    }
    this.composed = true; this.paused = false; this.moved = true
    this.gap = 0; this.held = false; this.show = -1
    this.set(phase); this.since = phase === 'ring' ? 3.2 : 2
    this.curve = clamp(days, -BEFORE, 170)
    this.rest(1)
  }

  setDay(days: number) {
    this.curve = clamp(days, -BEFORE, 170)
    this.since = Math.max(2, this.since)
    this.paused = true
  }

  /** The place the eye goes back to. k = 1: at once. */
  private rest(k: number) {
    const slab = this.narrow, heavy = this.live.view === 'heavy', still = this.live.moment !== 'none' && !heavy, gone = 1 - this.star.mass, t = this.phase === 'tear' ? ease(0, 1, gone) : this.phase === 'hold' ? 0 : 1
    // Beside a light hole the whole ring fits into the picture.
    const light = heavy ? 1 + 1.9 * (1 - ease(4, 6.2, Math.log10(this.live.suns))) : 1
    const aspect = this.wide / this.tall
    const want: Eye = slab
      ? { yaw: (8 + 12 * t) * D * clamp(aspect / .5, .78, 1.55), pitch: (22 + 7 * t) * D, far: 6.3, fov: 92, at: [-.19, -.25], roll: 0 }
      : { yaw: (28 + 10 * t) * D * clamp(aspect / 1.6, .65, 1.22), pitch: (21 + 14 * t) * D, far: 6.1, fov: 62, at: still || heavy ? [-.08, -.24] : [-.025, -.267], roll: 0 }
    if (this.sideways) {
      // On a short screen the title needs its own left column, and the
      // bottom 110 pixels belong to the orbit controls. Keep both bodies up.
      want.at = [.20, .07]
      want.yaw = (19 + 6 * t) * D * clamp(aspect / 1.7, .75, 1.2)
      want.pitch = (12 + 10 * t) * D
      want.fov = 70
      want.far = 6.7
    }
    if (heavy) {
      // At three Schwarzschild radii the shadow spans nearly a right angle.
      // Look along its limb, keeping part of the lensed sky in the frame.
      const turn = ease(6.64, 7.56, Math.log10(this.live.suns))
      const lift = ease(7.95, 9.86, Math.log10(this.live.suns))
      want.yaw += (this.sideways ? 19 : slab ? 4 : 9) * D * turn
      want.pitch += ((this.sideways ? 9 : slab ? 15 : 4) * turn + 13 * lift) * D
      want.at[1] -= (slab ? .04 : .08) * turn
    }
    want.far *= mix(1, 1.7, t) * light * this.closer; want.yaw += this.turn[0]; want.pitch = clamp(want.pitch + this.turn[1], -1.35, 1.35)
    for (const key of ['yaw', 'pitch', 'far', 'fov'] as const) this.eye[key] = mix(this.eye[key], want[key], k); this.eye.at = [mix(this.eye.at[0], want.at[0], k), mix(this.eye.at[1], want.at[1], k)]; if (k === 1) this.spot = [...this.eye.at]
  }
  private look(): View {
    const { star, eye } = this, shape = this.wide / this.tall, target: V3 = [star.a, 0, 0], near = shifted(viewOf(eye, target, shape), target, eye.far, this.spot)
    if (this.phase !== 'ring' && this.phase !== 'glow') return near
    // Out of the picture's plane, until the whole ring can be seen.
    const t = this.phase === 'glow' ? 1 : ease(0.2, 7.5, this.since), slab = this.narrow, r = holeRadius(star.suns), far = viewOf({ yaw: 40 * D + this.turn[0], pitch: clamp(9 * D + this.turn[1], -1.4, 1.4), far: 30 * r * this.closer, fov: this.sideways ? 65 : slab ? 86 : 52, at: this.sideways ? [this.phase === 'ring' ? .24 : .07, .12] : slab ? [0, 0.02] : [0.2, -0.02], roll: -7 * D }, [0, 0, 0], shape)
    return between(near, far, t)
  }

  private frame(now: number) {
    const delta = Math.min(.12, (now - this.last) / 1000); this.last = now; if (delta <= 0 || this.closed) return
    if (!this.ready) {
      const scene = this.scene
      // Draw before asking the driver about readiness. On drivers without
      // parallel shader compilation, the first GL draw can block the thread.
      if (!this.preview || this.preview.painted) {
        if (!this.begun && (!(scene instanceof Scene) || scene.programs.every(p => isBuilt(scene.gl, p)))) {
          this.begun = true
          void this.begin().catch(error => { if (this.scene === scene) this.fail(error) })
        }
        if (!this.preview) return
      } else this.scene.fade = 1
    }
    // Fade and resize belong to presentation time. A paused share link can
    // arrive with days set before the GPU has drawn its very first frame.
    if (this.paused && this.redraw <= 0 && this.scene.fade === 1) return
    this.redraw -= delta
    this.scene.fade = Math.min(1, this.scene.fade + delta / (this.live.calm ? .12 : .65))
    this.born = Math.min(1, this.born + delta / .8)
    if (!this.paused && this.ready) {
      if (!this.level && !this.diagram && this.fine.tick(delta)) {
        this.counted = this.slow = this.stalls = 0
        this.fit()
      }
      this.counted++
      this.slow = mix(this.slow || strain(delta), strain(delta), .05)
      // Three consecutive stalls below 12 fps need relief before the
      // normal 90-frame window. Ignore a single decode or tab switch.
      this.stalls = this.counted > 2 && delta > .085 ? this.stalls + 1 : 0
      const severe = this.stalls >= 3
      if (this.level < 3 && (severe || (this.counted > 90 && this.slow > .0225))) {
        this.level = Math.min(3, this.level + (severe ? 2 : 1))
        this.counted = -20; this.slow = this.stalls = 0
        this.fit()
      }
    }
    if (this.flyby) { this.clock += delta; this.flyby.look(0, this.turn, this.closer); this.flyby.step(delta) }
    else if (!this.paused) this.advance(delta)
    else if (this.guided) this.rest(1 - Math.exp(-delta * 5))
    film({ theatre: this, star: this.star, eye: this.eye, live: this.live }); this.draw()
    if (this.ready && this.preview) this.dropPreview()
    else if (this.preview && !this.preview.painted) { this.preview.painted = true; this.onReady() }
    if (!this.level && this.ready && this.scene instanceof Scene) this.fine.show(this.scene.gl)
    if (this.flyby) { if (this.places) this.onPlaces(this.places); return }
    const { star } = this, p = this.phase === 'hold' || this.phase === 'tear' ? placeOf(this.view, [star.a, 0, 0]) : null
    this.onNews({ away: star.a, mass: star.mass, over: star.over, held: this.held, moved: this.moved, phase: this.phase, at: p ? [(p[0] * 0.5 + 0.5) * this.wide, (0.5 - p[1] * 0.5) * this.tall] : [-999, 0], wide: this.size, curve: this.curve, since: this.since })
  }
  /** Radius of the star on the page, in pixels. */
  private get size() { const { star, eye } = this, r = star.body; return (Math.tan(Math.asin(Math.min(0.95, r / eye.far)) / 2) / Math.tan((eye.fov * D) / 4)) * this.tall * 0.5 }
  private advance(delta: number) {
    const { star, live } = this, still = live.moment !== 'none' && !this.held && this.show < 0; this.since += delta; this.clock += delta * (still ? 0.5 : 1);
    if (this.show >= 0) {
      this.show += delta; const t = ease(0, 5, this.show); this.pull(t * 0.42); if (this.show > 6.5) { this.show = -1; this.held = false }
    }
    const was = star.a; if ((this.phase === 'hold' || this.phase === 'tear') && Math.abs(this.aim / was - 1) > 1e-6) star.move(mix(was, this.aim, 1 - Math.exp(-delta * (this.composed ? 3.8 : 16))))
    // While the hand moves the star, time passes a little faster, and the sky with it.
    const speed = Math.abs(Math.log(star.a / was)) / delta; this.hurry = Math.max(this.hurry * Math.exp(-delta * 1.6), Math.min(0.3, speed * 0.4))
    const calm = live.calm ? 0.45 : 1, base = live.view === 'heavy' ? 0.07 / Math.max(star.turning, 0.05) : still ? 0.012 : this.phase === 'hold' ? 0.07 : 0.30; this.rate = mix(this.rate, Math.max(base * calm, this.hurry), 1 - Math.exp(-delta * 5))
    if (this.moved) this.gap = Math.max(0, this.gap - delta * .35)
    if (this.composed && this.phase === 'hold') this.gap = mix(this.gap, 1.4, 1 - Math.exp(-delta * 2))
    star.step(delta * this.rate, still ? 0 : this.phase === 'tear' ? 0.62 / calm : this.moved && live.view === 'tear' ? 0.05 : 0)
    if (this.phase === 'hold' && live.view === 'tear' && star.a < tearRadius(star.suns)) { star.doomed = true; this.set('tear') }
    if (this.phase === 'tear' && star.gone) { this.held = false; this.show = -1; this.set('ring') }
    if (this.phase === 'ring' && this.since > 9) this.set('glow'); if (this.phase === 'glow') this.curve = Math.min(170, this.curve + delta * 5)
    if (!this.guided) return
    const k = 1 - Math.exp(-delta * (this.phase === 'tear' ? 0.9 : 2.4)); this.rest(k); if (!this.held && this.show < 0) this.spot = [mix(this.spot[0], this.eye.at[0], k * 0.7), mix(this.spot[1], this.eye.at[1], k * 0.7)]
  }

  draw() {
    const scene = !this.ready && this.preview ? this.preview.view : this.scene
    scene.fade = this.scene.fade
    if (this.flyby) {
      const { shot, places } = this.flyby.shot(this.clock, this.ratio / clamp(window.devicePixelRatio || 1, 1, 2), skyTurn)
      if (scene instanceof Scene) scene.expose = 1
      scene.draw({ ...shot, scale: this.canvas.width / this.wide, plan: this.small ? 448 : 640 })
      this.places = places
      return
    }
    const { star } = this, v = this.view = this.look(), late = this.phase === 'ring' ? this.since : this.phase === 'glow' ? 9 + this.since : 0, reach = Math.max(1, this.eye.far / 6.1), field = clamp(60 * reach, 60, 150); star.lines(this.lines)
    // How full its room is: a drop with two tips once it spills, nearly a ball when it has plenty.
    const { axes, tide, shear } = star.shape
    // The ring, first a thread, then a broad band whose inner edge moves in until gas falls into the hole.
    const spread = ease(1.5, 9, late), inward = ease(3, 11, late), rs = holeRadius(star.suns), q = star.a / rs, light = this.phase === 'glow' ? Math.pow(.004 + .996 * bright(this.curve) / PEAK, .60) : mix(1, Math.pow(.004, .60), ease(6.5, 9, late))
    if (scene instanceof Scene) scene.expose = 1
    scene.draw({
      eye: v.eye, from: v.from, cam: v.cam, tan: v.tan, sky: skyTurn(star.frame + this.sky.from, this.sky.tilt), hole: rs, lines: this.lines, time: this.clock, dpr: this.ratio / clamp(window.devicePixelRatio || 1, 1, 2),
      values: { uWide: field, uAxes: axes, uTide: tide, uShear: shear * (star.doomed ? ease(0, .14, star.mass) : 1), uStar: star.gone ? 0 : this.born * ease(0, .12, star.mass), uSpill: Math.min(1, star.over * 4), uRiver: late ? 1 - ease(.5, 5, late) : this.phase === 'hold' ? ease(0, .1, star.over) : 1, uRing: star.a, uEnds: star.ends(this.lines, field * 0.8), uGap: this.phase === 'hold' || this.phase === 'tear' ? this.gap : 0, uRingWide: 2.4 + 25 * spread, uRingLight: (1 - ease(6, 11, late)) * (late ? 1 : ringOf(star)), uDisc: ease(2.5, 9, late) * light, uDiscIn: mix(q * 0.9, 3, inward), uDiscOut: mix(q * 1.25, 13.6, inward), uTurn: this.clock },
    })
  }

  /** Brings the star nearer (s > 0) or farther, s being a share of the way across the picture to the hole; the star is shown there too. */
  private pull(s: number, side: [number, number] = [0, 0]) {
    const h = this.holeAt, from = this.eye.at; this.spot = [from[0] + (h[0] - from[0]) * s + side[0], from[1] + (h[1] - from[1]) * s + side[1]]; this.held = true; this.aim = mix(this.playFrom, START * Math.exp(-.42 * GAIN), s / .42)
  }
  /** Where the hole is on the picture, −1 to 1. */
  private get holeAt(): [number, number] { return placeOf(viewOf(this.eye, [this.star.a, 0, 0], this.wide / this.tall), [0, 0, 0]) ?? [0.7, 0.5] }

  private releaseHands?: () => void
  private hands() {
    const el = this.canvas, fingers = new Map<number, [number, number]>(); let gap = 0, off: [number, number] = [0, 0], from = START, start: [number, number] = [0, 0], way: [number, number] = [1, 0], long = 1
    const at = (e: PointerEvent): [number, number] => { const box = el.getBoundingClientRect(); return [((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2] }
    const pass = (e: PointerEvent) => {
      const grip = this.places?.grip; if (!grip) return false
      const p = at(e); return Math.hypot((p[0] - grip[0]) * this.wide / 2, (p[1] - grip[1]) * this.tall / 2) < Math.max(44, this.places!.size * this.wide / 2 * 1.2)
    }
    const takes = () => this.live.view === 'tear' && (this.phase === 'hold' || (this.phase === 'tear' && this.star.mass > 0.15))
    const over = (e: PointerEvent) => { if (this.flyby) return pass(e); if (!takes()) return false; const p = at(e), x = (p[0] - this.spot[0]) * this.wide * 0.5, y = (p[1] - this.spot[1]) * this.tall * 0.5; return Math.hypot(x, y) < Math.max(54, this.size * 1.3) }
    const down = (e: PointerEvent) => {
      if (e.button || (!this.ready && !this.preview?.painted)) return
      el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); gap = 0
      if (fingers.size > 1) { if (this.show < 0) this.held = false; return }
      if (!over(e)) return
      if (this.flyby) {
        this.flyby.held = true
        from = this.flyby.radius - (this.flyby.radiusAt(at(e)) ?? this.flyby.radius)
        el.style.cursor = 'grabbing'
        return
      }
      this.show = -1; this.composed = false; this.paused = false; this.live.moment = 'none'; this.held = this.moved = true; const p = at(e), h = this.holeAt; off = [this.spot[0] - p[0], this.spot[1] - p[1]]; start = p; from = this.aim
      this.onDrag(this.aim)
      // Along the line from the star to the hole, in pixels.
      const x = (h[0] - this.eye.at[0]) * this.wide * 0.5, y = (h[1] - this.eye.at[1]) * this.tall * 0.5; long = Math.max(160, Math.hypot(x, y)); way = Math.hypot(x, y) > 1e-4 ? [x / Math.hypot(x, y), y / Math.hypot(x, y)] : [0, 1]
    }
    const move = (e: PointerEvent) => {
      const old = fingers.get(e.pointerId); if (!old) { el.style.cursor = over(e) ? 'grab' : 'default'; return } const dx = e.clientX - old[0], dy = e.clientY - old[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]); el.style.cursor = 'grabbing'
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && d > 0) zoom(gap / d); gap = d; return }
      if (this.flyby?.held) {
        const radius = this.flyby.radiusAt(at(e))
        if (radius !== null) this.onAim(radius + from)
        return
      }
      if (this.held && this.show < 0) { const p = at(e), s = ((p[0] - start[0]) * this.wide * 0.5 * way[0] + (p[1] - start[1]) * this.tall * 0.5 * way[1]) / long; this.spot = [clamp(p[0] + off[0], -0.96, 0.96), clamp(p[1] + off[1], -0.94, 0.94)]; this.aim = clamp(from * Math.exp(-s * GAIN), NEAR, FAR); this.onDrag(this.aim); return }
      this.refresh()
      this.turn = [this.turn[0] - (dx / this.wide) * 3, clamp(this.turn[1] + (dy / this.tall) * 2, -1.7, 1.2)]
    }
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      gap = 0
      if (this.flyby) this.flyby.held = false
      if (!fingers.size && this.show < 0) { this.held = false; el.style.cursor = over(e) ? 'grab' : 'default' }
    }
    const zoom = (k: number) => { this.refresh(); this.closer = clamp(this.closer * k, 0.62, 2.6) }, wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0011)) }
    this.releaseHands = () => {
      for (const id of fingers.keys()) if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
      fingers.clear(); gap = 0; this.held = false; if (this.flyby) this.flyby.held = false; el.style.cursor = 'default'
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { this.releaseHands?.(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('lostpointercapture', up); el.removeEventListener('wheel', wheel) }
  }
  /** Fills the noise and waits for the pictures: the star first, the sky as soon as it is there. */
  private async begin() {
    const { scene } = this
    if (scene instanceof Scene) {
      scene.begin()
      const sky = scene.sky.load(SKY).then(() => {
        if (this.scene === scene && !this.closed) { scene.sky.light = 1; this.refresh() }
      }).catch(() => { /* A missing star field still leaves a working orbit. */ })
      await Promise.all([scene.loadSun(sunFace), Promise.race([sky, new Promise(done => setTimeout(done, 6000))])])
    }
    if (this.closed || this.scene !== scene) return
    this.ready = true
    this.last = performance.now()
    this.counted = this.slow = 0
    this.refresh()
    this.onReady()
  }
  private dropPreview() {
    this.preview?.canvas.remove()
    this.preview = undefined
    if (this.ready) this.onReady()
  }
  private readonly lost = (event: Event) => this.fail(event)
  private fail(error: unknown) {
    if (this.closed) return
    cancelAnimationFrame(this.raf)
    if (this.scene instanceof Scene) {
      // Preserve the orbit, current step, controls and any paused share state.
      // In particular, a context loss must not silently reset the experiment.
      try {
        const next = document.createElement('canvas')
        const sketch = new Sketch(next)
        next.setAttribute('aria-hidden', 'true')
        this.stopHands()
        this.canvas.removeEventListener('webglcontextlost', this.lost)
        this.canvas.replaceWith(next)
        this.canvas = next
        this.scene.dispose()
        this.scene = sketch
        this.stopHands = this.hands()
        this.ready = false
        this.dropPreview()
        this.begun = false
        this.fit()
        this.raf = requestAnimationFrame(this.loop)
        return
      } catch { /* report the original failure below */ }
    }
    console.error(error)
    this.onError()
  }
  snapshot() {
    if ((!this.ready && !this.preview?.painted) || this.closed) return null
    // A share can arrive during a fade from black. Exposure for the card
    // should not depend on the delay between the tap and the first frame.
    const scene = this.scene, fade = scene.fade
    try {
      scene.fade = 1
      this.draw()
      const canvas = !this.ready && this.preview ? this.preview.canvas : this.canvas
      return canvas.toDataURL('image/jpeg', .92)
    } catch { return null }
    finally { scene.fade = fade }
  }
  dispose() {
    this.closed = true
    document.removeEventListener('visibilitychange', this.idle)
    cancelAnimationFrame(this.raf)
    this.watch.disconnect()
    this.stopHands()
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.remove()
    this.preview?.canvas.remove()
    this.preview = undefined
    if (this.scene instanceof Scene) {
      this.scene.dispose()
      this.scene.gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
/** How strongly the distance follows the hand. */
const GAIN = 1.15
/** The ring is as bright as the star is generous. */
const ringOf = (star: Star) => ease(.04, .55, star.over)
