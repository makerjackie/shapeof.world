/** Runs the picture: which act is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { ECLIPSES, contactsAt, runAt, shadowAt, trackOf, viewFrom, type EclipseId, type View } from './besselian'
import { between, nearEarth, nearShadow, overPlace, overShadow, sideOn, turned } from './cameras'
import { planetsAt, placeAt, siderealAngle, type Meeting } from './ephemeris'
import { tiltStop, yearOf, yearTime, type StepId } from './tilt'
import { Lunar } from './lunar'
import { ALONG, TARIFA, type Place } from './places'
import { Sky, type Ground, type Star } from './sky'
import { Space, type Camera } from './space'
import { Stage, WHOLE, type Pane, type Shot } from './stage'
import { lunarStory, solarStory, type Story } from './story'
import { film } from '~/components/experiences/world-kit/film'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'under' | 'chase' | 'tilt' | 'moon' | 'play'
type Hand = { yaw: number; pitch: number; zoom: number }
export type Live = {
  mode: ModeId
  opening: boolean
  /** Through a telescope instead of the naked eye. */
  scope: boolean
  at: number
  run: number
  step: StepId
  /** 0 the Moon stands beside the Earth, 1 it is out at its true distance. */
  stretch: number
  year: number
  from: 'moon' | 'earth'
  lunar: number
  eclipse: EclipseId
  place: Place
  play: number
  hand: Hand
  globe: Hand
  still: boolean
  playing: boolean
}
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })

export const PICTURES = { day: '/assets/solar-system/earth-bmng-4k.webp', night: '/assets/solar-system/earth-night.webp', moon: '/assets/solar-system/moon-lroc-2k.webp', cloud: '/assets/earth-spin-orbit/clouds-nasa-2k.webp', stars: '/assets/solar-system/v2/stars.bin' }

/** Where the Moon stands at first, Earth radii from the Earth's centre. */
const BESIDE = 4.3
/** The Moon waits beside the Earth, goes out, and is there a little before the end. */
const outAt = (stretch: number) => ease(T.MathUtils.clamp((stretch - .28) / .6, 0, 1))
const RAD = Math.PI / 180, ease = (k: number) => k * k * (3 - 2 * k), mix = T.MathUtils.lerp
const storyCache = new Map<string, Story | null>()
/** The show for one eclipse seen from one place; null where the Moon never touches the Sun. */
export function storyFor(eclipse: EclipseId, lat: number, lon: number): Story | null {
  const key = `${eclipse},${lat},${lon}`
  if (!storyCache.has(key)) { const c = contactsAt(ECLIPSES[eclipse], lat, lon); if (storyCache.size > 60) storyCache.clear(); storyCache.set(key, c && solarStory(c)) }
  return storyCache.get(key)!
}
export const tarifaStory = () => storyFor('2027', TARIFA.lat, TARIFA.lon)!
export const chaseTrack = (() => { let t: [number, number] | null = null; return () => t ??= trackOf(ECLIPSES['2027']) })()
export const chaseTime = (run: number) => { const [a, b] = chaseTrack(); return a + (b - a) * run }
/** The new Moon that shows the tilt best: the one whose shadow flies past the Earth at the greatest distance. */
export const widest = (() => { let m: Meeting | null = null; return () => m ??= yearOf('new', 1).reduce((a, b) => Math.abs(b.miss) > Math.abs(a.miss) ? b : a) })()

export class Theatre {
  readonly stage: Stage
  readonly sky: Sky
  space: Space | null = null
  lunar: Lunar | null = null
  onPick: (lat: number, lon: number, ground: Ground) => void = () => {}
  onTick: (delta: number) => void = () => {}
  view: View
  private loader = new T.TextureLoader()
  private stars: Star[] = []
  private starData: Uint8Array | null = null
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private cap = 2
  private seen = true
  private seconds = 0
  private key = ''
  private since = 0
  private from: Camera | null = null
  private camera: Camera | null = null
  private sight = 0
  private far = 0
  private flat = 0
  private settledTilt = ''
  private slid = 0
  private wide = 1
  private tall = 1
  private pane: { sky: Pane; globe: Pane } = { sky: WHOLE, globe: WHOLE }
  private raysOf = ''
  private closed = false
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, corona: string, private ground: string, readonly live: Live, /** Elements that follow something in the picture. */ private marks: ReadonlyMap<string, HTMLElement>) {
    this.stage = new Stage(canvas, this.cap)
    const e = ECLIPSES['2027'], time = tarifaStory().timeAt(live.at)
    this.view = viewFrom(shadowAt(e, time), TARIFA.lat, TARIFA.lon)
    this.sky = new Sky(this.loader.load(corona), { eclipse: e, spot: { ...TARIFA, height: TARIFA.height! }, time, gaze: { azimuth: 95, altitude: 20, fov: 76, ax: .5, ay: .5 }, zoom: 14, filter: 0, rise: 0, seconds: 0 })
    this.sky.sidereal = siderealAngle
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host)
    this.stopHands = this.hands()
    this.fit()
    void fetch(PICTURES.stars).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error())).then(data => { if (!this.closed) { this.starData = new Uint8Array(data); this.readStars() } }).catch(() => {})
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (!this.seen || document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }

  /** Upright. A small phone held sideways has no room for one thing above another. */
  get narrow() { return (this.wide < 720 && this.tall > 510) || this.wide / this.tall < .9 }

  /** An upright phone with little height: the words take a larger share of it. */
  private get short() { return this.tall < 780 }

  private fit() {
    const box = this.host.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    this.settledTilt = ''
    this.stage.resize(box.width, box.height)
  }

  private readStars() {
    // Six bytes a star: right ascension, declination, brightness, colour (see solar-system/Sky.tsx).
    const d = this.starData!, list: Star[] = []
    for (let o = 0; o + 6 <= d.length; o += 6) list.push({ ra: (d[o] * 256 + d[o + 1]) / 65535 * 2 * Math.PI, dec: ((d[o + 2] * 256 + d[o + 3]) / 65535 - .5) * Math.PI, mag: d[o + 4] / 255 * 7.5 - 1.5, warm: T.MathUtils.clamp((d[o + 5] / 255 * 2.4 - .2) / 1.8, 0, 1) })
    this.stars = list; this.plantStars(this.sky.state.time)
    if (this.space) this.farStars(this.space)
  }

  /** The Earth, its pictures and the stars behind it, made the first time an act needs them. */
  private outside(): Space {
    if (this.space) return this.space
    const s = this.space = new Space({ time: 0, eclipse: null, camera: nearEarth(8, 0, .5, .5), track: 0, cones: 0, dusk: 0, chain: 0, orbit: 0, rays: 0, flat: 0, clouds: .8, night: 1, glow: 1, tilt: 1, apart: 1, pin: null, pinSize: .02 })
    for (const name of ['day', 'night', 'cloud', 'moon'] as const) this.loader.load(PICTURES[name], map => { if (this.closed) return; this.settledTilt = ''; s.picture(name, map); if (name === 'day') this.sample(map.image as HTMLImageElement) })
    if (this.stars.length) this.farStars(s)
    return s
  }
  private farStars(s: Space) {
    this.settledTilt = ''
    const list = this.stars.filter(star => star.mag < 5.4), at = new Float32Array(list.length * 3), look = new Float32Array(list.length * 4), tilt = 23.4393 * RAD
    list.forEach((star, i) => {
      const x = Math.cos(star.dec) * Math.cos(star.ra), y = Math.cos(star.dec) * Math.sin(star.ra), z = Math.sin(star.dec), ey = y * Math.cos(tilt) + z * Math.sin(tilt), ez = -y * Math.sin(tilt) + z * Math.cos(tilt)
      at.set([x, ez, -ey], i * 3); look.set([1 - .12 * (1 - star.warm), .9 + .05 * star.warm, 1 - .42 * star.warm, star.mag], i * 4)
    })
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('look', new T.BufferAttribute(look, 4)); s.setStars(g)
  }
  private night(): Lunar {
    if (this.lunar) return this.lunar
    const l = this.lunar = new Lunar({ time: 0, from: 'moon', span: 10, ax: .5, ay: .5, pan: 0, lift: 3.2, grain: 1 })
    this.loader.load(PICTURES.night, map => { if (!this.closed) l.picture('night', map) })
    this.loader.load(PICTURES.moon, map => { if (!this.closed) l.picture('moon', map) })
    this.loader.load(this.ground, map => { if (!this.closed) l.picture('ground', map) })
    return l
  }
  /** A small copy of the map tells sea from sand from grass wherever the visitor taps. */
  private colours: ImageData | null = null
  private sample(image: HTMLImageElement) {
    const c = document.createElement('canvas'); c.width = 720; c.height = 360
    const pen = c.getContext('2d', { willReadFrequently: true }); if (!pen) return
    pen.drawImage(image, 0, 0, 720, 360); this.colours = pen.getImageData(0, 0, 720, 360)
  }
  private groundAt(lat: number, lon: number): Ground {
    if (!this.colours) return 'land'
    const x = Math.min(719, Math.floor((lon + 180) * 2)), y = Math.min(359, Math.floor((90 - lat) * 2)), o = (y * 720 + x) * 4, [r, g, b] = [this.colours.data[o], this.colours.data[o + 1], this.colours.data[o + 2]]
    return b > r * 1.25 && b > g ? 'sea' : r > 140 && r > b * 1.25 ? 'desert' : 'land'
  }
  /** Fetch the later acts while the first one plays. */
  prepare() { this.outside(); this.night() }

  private step(now: number) {
    const delta = Math.min(.1, (now - this.last) / 1000); this.last = now
    if (delta <= 0) return
    if (!this.live.still) this.seconds += delta
    this.onTick(delta)
    // The calendar can be paused indefinitely. Once the camera, shadows
    // and dissolve have settled there is no reason to render the scene.
    const { mode, step, year, playing, still, hand } = this.live
    const settled = mode === 'tilt' && step !== 'far' && !playing && !this.from &&
      this.since > (still ? .1 : 2.8) && this.flat === Number(step === 'flat')
    const frame = settled ? [step, year, hand.yaw, hand.pitch, hand.zoom].join('/') : ''
    if (frame && frame === this.settledTilt) return
    this.settledTilt = frame
    // Only moving frames should affect the screen resolution budget.
    if (this.stage.fine.tick(delta)) { this.stage.cap = this.cap; this.counted = 0; this.slow = 0 }
    // A machine that cannot keep up gets a slightly softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), .06); this.counted++
    if (this.counted > 70 && this.slow > .027 && this.cap > .85) { this.cap = this.cap > 1.6 ? 1.5 : this.cap > 1.2 ? 1.15 : .85; this.stage.cap = this.cap; this.counted = 0; this.slow = 0 }
    this.paint(delta); this.stage.fine.show(this.stage.gl)
  }

  /** Where the Sun and the horizon should sit on the pane; from that, which way to look and how wide. */
  private gaze(view: View, sunY: number, skylineY: number, ax: number) {
    const high = Math.max(view.altitude, 2), low = high * .55, a = Math.tan((high - low) * RAD), b = Math.tan(low * RAD)
    const lens = T.MathUtils.clamp((a + b) / (skylineY - sunY), .85, 2.3), ay = (a + b) / lens < skylineY - sunY ? skylineY - b / lens : sunY + a / lens
    return { azimuth: view.azimuth, altitude: low, fov: 2 * Math.atan(lens / 2) / RAD, ax, ay }
  }

  private skyState(delta: number, eclipse: EclipseId, place: Place, time: number, pane: { w: number; h: number }, sunY: number, skylineY: number, ax: number, discY: number, /** Width of the Sun in the telescope, on an upright pane. */ share = .54) {
    const s = this.sky.state, l = this.live, elements = ECLIPSES[eclipse], aspect = this.wide * pane.w / (this.tall * pane.h)
    s.eclipse = elements; s.spot = { ...place, height: place.height ?? 60 }; s.time = time; s.seconds = this.seconds
    const view = this.view = viewFrom(shadowAt(elements, time), place.lat, place.lon)
    this.sight = l.still || delta > .4 ? (l.scope ? 1 : 0) : T.MathUtils.damp(this.sight, l.scope ? 1 : 0, 3.4, delta)
    const k = ease(T.MathUtils.clamp(this.sight * 1.02 - .01, 0, 1)), wide = this.gaze(view, sunY, skylineY, ax), h = l.hand
    // In the telescope the Sun fills about half of the free width.
    // The sky in the upper half of a small upright phone can be slightly
    // wider than it is tall. Still fit the eyepiece to the phone's width.
    const tight = aspect < 1 || (l.mode === 'play' && this.narrow) ? .5334 / share / aspect : 1.62
    const zoom = aspect < 1 ? 17 : 14
    s.gaze = {
      azimuth: view.azimuth + h.yaw * mix(1, .02, k), altitude: T.MathUtils.clamp(mix(wide.altitude, view.altitude, k) + h.pitch * mix(1, .02, k), -30, 89),
      fov: T.MathUtils.clamp(Math.exp(mix(Math.log(wide.fov), Math.log(tight), k)) / h.zoom, k > .5 ? .35 : 18, 104), ax, ay: mix(wide.ay, discY, k),
    }
    s.zoom = Math.exp(mix(Math.log(zoom), 0, k)); s.filter = k; s.rise = 0
  }

  /** One pixel of the slider is worth up to two minutes of the eclipse, so under a hand the sky glides from one pixel to the next. */
  private glide(to: number, delta: number) { return this.slid = this.live.playing || this.live.still ? to : T.MathUtils.clamp(T.MathUtils.damp(this.slid, to, 16, delta), to - .006, to + .006) }

  private paint(delta: number) {
    const l = this.live, { narrow, short } = this, aspect = this.wide / this.tall
    const act = l.mode === 'tilt' ? 'tilt' : l.mode === 'moon' ? `moon-${l.from}` : l.mode, afresh = l.mode === 'tilt' && l.step === 'far' && this.stepKey !== 'far', changed = act !== this.key || afresh
    if (changed) {
      if (this.key) this.stage.dissolve(l.still ? .01 : this.key === 'under' && act === 'chase' ? 1.5 : .9)
      this.key = act; this.since = 0; this.from = null; this.camera = null; this.stepKey = ''; l.hand = still(); l.globe = still()
      if (afresh && this.space) Object.assign(this.space.state, { cones: 0, chain: 0, orbit: 0, rays: 0, dusk: 0 })
      this.sky.blink(); this.lunar?.blink(); this.sight = l.scope ? 1 : 0; this.flat = l.step === 'flat' ? 1 : 0
      this.far = l.still ? .56 : .24
    }
    this.since += delta
    let shot: Shot, glow = 1
    if (l.mode === 'under') {
      const time = tarifaStory().timeAt(this.glide(l.at, delta))
      if (narrow) this.skyState(delta, '2027', TARIFA, time, WHOLE, (l.opening ? .53 : .525) + (short ? .07 : 0), l.opening ? .83 : .81, .5, l.opening ? .60 : .58)
      else this.skyState(delta, '2027', TARIFA, time, WHOLE, .34, .79, .655, .44)
      shot = [{ painter: this.sky, pane: WHOLE }]
    } else if (l.mode === 'play') {
      shot = this.paintPlay(delta, narrow)
    } else if (l.mode === 'moon') {
      const n = this.night(), s = n.state
      s.time = lunarStory.timeAt(l.lunar); s.from = l.from; s.pan = l.hand.yaw * .25
      s.span = (l.from === 'moon' ? (narrow ? 7.2 : 9.4) : (narrow ? 7.4 : 4.4)) / l.hand.zoom; s.ax = !narrow ? .62 : aspect > 1.2 ? .76 : .5; s.lift = narrow ? 1.75 : 3.2; s.grain = narrow ? 1.9 : 1; s.ay = l.from === 'moon' ? (narrow ? .775 : .74) : narrow ? .56 : .46
      shot = [{ painter: n, pane: WHOLE }]
    } else {
      const space = this.outside(), s = space.state; s.apart = 1
      let aim: Camera, travel = l.still ? .01 : 1.6
      if (l.mode === 'chase') {
        s.time = chaseTime(l.run); s.eclipse = ECLIPSES['2027']; s.track = 1; s.cones = s.dusk = s.chain = s.orbit = s.rays = 0; s.clouds = .55; s.tilt = 1; s.pin = null
        this.far = T.MathUtils.damp(this.far, .56, .7, delta)
        const here = space.shadowSpot(s.time), a = space.shadowSpot(Math.max(s.time - 90_000, chaseTrack()[0] + 1000)), b = space.shadowSpot(Math.min(s.time + 90_000, chaseTrack()[1] - 1000))
        aim = here && a && b ? overShadow(here, b.sub(a), new T.Vector3().setFromMatrixColumn(space.turned, 2), T.MathUtils.clamp(this.far - Math.log2(l.hand.zoom) * .3, .2, 1), narrow ? .5 : .60, narrow ? .60 : .56, narrow) : this.camera ?? nearEarth(4, 0, .5, .5)
        aim = turned(aim, l.hand.yaw * RAD, l.hand.pitch * RAD, 1); travel = 0
      } else {
        s.eclipse = null; s.track = 0; s.clouds = .7; s.pin = null
        const far = l.step === 'far', full = l.step === 'full', kind = full ? 'full' : 'new'
        if (!far && this.raysOf !== kind) { space.setRays(yearOf(l.step, 1), yearOf(l.step, 0), full); this.raysOf = kind }
        const target = Number(l.step === 'flat')
        this.flat = l.still || full || far || Math.abs(this.flat - target) < .01 ? target : T.MathUtils.damp(this.flat, target, 3.2, delta)
        s.flat = ease(this.flat); s.tilt = 1 - s.flat; s.time = far ? widest().time : yearTime(l.step, l.year)
        const fast = (now: number, to: number) => l.still ? to : T.MathUtils.damp(now, to, 2.4, delta)
        const moon = placeAt(s.time, s.tilt).moon, pull = far ? outAt(l.stretch) : 1, there = pull > .97, away = moon.length()
        if (far) { s.apart = (BESIDE / away) ** (1 - pull); moon.multiplyScalar(s.apart) }
        s.cones = fast(s.cones, far && there ? 1 : 0); s.dusk = fast(s.dusk, full ? 1 : 0); s.orbit = fast(s.orbit, far && there ? 1 : 0); s.rays = fast(s.rays, far ? 0 : 1)
        // Earth after Earth falls into the gap right behind the Moon.
        s.chain = far && !there && !l.still ? Math.max(0, away * s.apart / 80 - .035) : fast(s.chain, far ? 1 : 0)
        if (far) aim = sideOn(moon, narrow, aspect, mix(narrow ? .28 : .40, narrow ? .36 : .76, pull), mix(narrow ? .5 : .57, narrow ? .5 : .53, pull), narrow ? .65 : .62)
        else if (full) aim = nearShadow(narrow ? 23.5 : 14.5, 60.5, narrow ? .5 : .62, narrow ? .54 : .44)
        else aim = nearEarth(narrow ? 21 : 13.5, 0, narrow ? .5 : .62, narrow ? .565 : .47)
        aim = turned(aim, l.hand.yaw * RAD, l.hand.pitch * RAD, l.hand.zoom)
        const step = tiltStop(l.step)
        if (step !== this.stepKey) { if (!l.still && this.stepKey && this.camera) { this.from = this.camera; this.since = 0; this.long = 1.45 } else this.long = 0; this.stepKey = step }
        travel = this.long
      }
      const k = this.from && travel ? T.MathUtils.clamp(this.since / travel, 0, 1) : 1
      this.camera = s.camera = k < 1 ? between(this.from!, aim, ease(k)) : aim
      if (k >= 1) this.from = null
      shot = [{ painter: space, pane: WHOLE }]; glow = l.mode === 'chase' ? .8 : 1
    }
    if (l.mode !== 'tilt') this.stepKey = ''
    film({ theatre: this, live: l, shot, delta })
    this.stage.frame(shot, delta, glow)
    this.placeMarks()
  }
  private stepKey = ''
  private long = 1.6

  private paintPlay(delta: number, narrow: boolean): Shot {
    const { live: l, short } = this, story = storyFor(l.eclipse, l.place.lat, l.place.lon), e = ECLIPSES[l.eclipse], track = trackOf(e)
    const at = this.glide(l.play, delta), time = story ? story.timeAt(at) : track[0] + (track[1] - track[0]) * at
    this.pane = narrow ? { sky: { x: 0, y: 0, w: 1, h: .545 }, globe: { x: 0, y: .545, w: 1, h: .455 } } : { sky: { x: 0, y: 0, w: .66, h: 1 }, globe: { x: .66, y: 0, w: .34, h: 1 } }
    const { sky, globe } = this.pane
    if (narrow) this.skyState(delta, l.eclipse, l.place, time, sky, .77, .985, short ? .75 : .5, short ? .82 : .84, short ? .24 : .3)
    else this.skyState(delta, l.eclipse, l.place, time, sky, .36, .78, this.wide <= 720 ? .75 : .66, .46)
    const space = this.outside(), s = space.state
    s.time = time; s.eclipse = e; s.track = 1; s.cones = s.dusk = s.chain = s.orbit = s.rays = 0; s.clouds = .35; s.tilt = 1; s.pin = l.place; s.pinSize = .028
    const mid = (track[0] + track[1]) / 2, c = runAt(e, mid) ?? { lat: 0, lon: 0 }
    const face = space.onGround(T.MathUtils.clamp(mix(c.lat, l.place.lat, .35), -60, 60), c.lon), aim = overPlace(face, narrow ? (short ? 8.9 : 7.5) : 8.4, .5, narrow ? (short ? .235 : .275) : .45)
    this.camera = s.camera = turned(aim, l.globe.yaw * RAD, l.globe.pitch * RAD, l.globe.zoom)
    return [{ painter: this.sky, pane: sky }, { painter: space, pane: globe }]
  }

  /** Move the labels onto the things they name. */
  private placeMarks() {
    const { space, live: l } = this
    if (!this.marks.size || !space) return
    const at = new Map<string, { x: number; y: number; hidden?: boolean } | null>()
    if (l.mode === 'chase') for (const p of ALONG) at.set(p.id, space.spotOn(space.onGround(p.lat, p.lon)))
    if (l.mode === 'tilt' && l.step === 'far') {
      const moon = space.moonAt, up = new T.Vector3(0, 1, 0), near = 1 - outAt(l.stretch), out = near < .03
      // Upright on a phone, so the names go beside the things instead of above them.
      const beside = (point: T.Vector3, right: number) => { const p = space.spotOn(point); return p && { ...p, x: p.x + right, y: p.y - .02 } }
      if (this.narrow) { at.set('earth', beside(up.clone().multiplyScalar(0), .13 + .15 * near)); at.set('moon', beside(moon, .155 + .02 * near)); at.set('gap', out ? beside(moon.clone().multiplyScalar(.5), .23) : null) }
      else { at.set('earth', space.spotOn(up.clone().multiplyScalar(-1.4))); at.set('moon', space.spotOn(moon.clone().addScaledVector(up, -.7))); at.set('gap', out ? space.spotOn(moon.clone().multiplyScalar(.5).addScaledVector(up, 6)) : null) }
      at.set('miss', space.spotOn(up.clone().multiplyScalar(widest().miss)))
    }
    if (l.mode === 'tilt' && l.step !== 'far') { at.set('earth', space.spotOn(new T.Vector3(0, l.step === 'full' ? 0 : -1.25, 0))); at.set('shade', space.spotOn(new T.Vector3(this.narrow ? 63 : 67, .1, 0))) }
    if (l.mode === 'tilt') {
      // One anchor for both solar paths, in the gap between the northward misses and the planet.
      const far = l.step === 'far', full = l.step === 'full'
      if (this.narrow) at.set('sun', far ? { x: .26, y: .465 } : { x: .18, y: full ? .4 : this.tall < 700 ? .62 : .49 })
      else if (this.tall < 510) at.set('sun', far ? { x: .29, y: .72 } : { x: .59, y: full ? .23 : .285 })
      else at.set('sun', far ? { x: .075, y: .585 } : { x: .42, y: full ? .335 : .385 })
    }
    if (l.mode === 'play') {
      const p = space.spotOn(space.onGround(l.place.lat, l.place.lon)), g = this.pane.globe
      at.set('place', p && { x: g.x + p.x * g.w, y: g.y + p.y * g.h, hidden: p.hidden })
    }
    for (const [id, el] of this.marks) {
      const p = at.get(id), name = id === 'place' || l.mode === 'chase' ? el.offsetWidth : 0
      // A name that would run off the right edge: your own place puts it on the left of the dot, clear of the buttons, a town along the path waits.
      const over = !!p && name > 0 && p.x * this.wide + name > this.wide - (id === 'place' && this.narrow ? 72 : 10), flip = over && id === 'place'
      const on = !!p && !p.hidden && (!over || flip) && p.x > -.05 && p.x < 1.05 && p.y > 0 && p.y < 1
      el.style.visibility = on ? 'visible' : 'hidden'
      if (!on) continue
      el.toggleAttribute('data-flip', flip)
      el.style.transform = `translate(${(p.x * this.wide - (flip ? name : 0)).toFixed(1)}px, ${(p.y * this.tall).toFixed(1)}px)`
    }
  }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>()
    let moved = 0, onGlobe = false, gap = 0, start = { x: 0, y: 0 }
    const place = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height } }
    const inside = (p: { x: number; y: number }) => { const g = this.pane.globe; return this.live.mode === 'play' && p.x >= g.x && p.x <= g.x + g.w && p.y >= g.y && p.y <= g.y + g.h }
    const swing = (dx: number, dy: number) => {
      const l = this.live, h = onGlobe ? l.globe : l.hand, sky = l.mode === 'under' || (l.mode === 'play' && !onGlobe)
      if (sky) { const f = this.sky.state.gaze.fov, k = l.scope ? 50 : 1; h.yaw = T.MathUtils.clamp(h.yaw - dx * f * (this.wide / this.tall) * k, -180, 180); h.pitch = T.MathUtils.clamp(h.pitch + dy * f * k, -60, 70) }
      else if (l.mode === 'moon') h.yaw = T.MathUtils.clamp(h.yaw - dx * 30, -14, 14)
      else { h.yaw = T.MathUtils.clamp(h.yaw - dx * 170, l.mode === 'play' ? -180 : -75, l.mode === 'play' ? 180 : 75); h.pitch = T.MathUtils.clamp(h.pitch - dy * 120, -50, 50) }
    }
    const scale = (k: number) => { const l = this.live, h = onGlobe ? l.globe : l.hand; h.zoom = T.MathUtils.clamp(h.zoom * k, .5, l.mode === 'under' && l.scope ? 4 : 3) }
    const press = (e: PointerEvent) => { const p = place(e); down.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId); if (down.size === 1) { moved = 0; start = p; onGlobe = inside(p) } gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) return
      const p = place(e); down.set(e.pointerId, p)
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot((a.x - b.x) * this.wide, (a.y - b.y) * this.tall); if (gap) scale(d / gap); gap = d; moved = 1; return }
      moved = Math.max(moved, Math.hypot((p.x - start.x) * this.wide, (p.y - start.y) * this.tall))
      if (moved > 5) swing(p.x - before.x, p.y - before.y)
    }
    const lift = (e: PointerEvent) => {
      const p = down.get(e.pointerId); down.delete(e.pointerId); gap = 0
      if (e.type !== 'pointerup' || !p || moved > 8 || !onGlobe || !this.space) return
      const g = this.pane.globe, spot = this.space.pick((p.x - g.x) / g.w, (p.y - g.y) / g.h)
      if (spot) this.onPick(Math.round(spot.lat * 100) / 100, Math.round(spot.lon * 100) / 100, this.groundAt(spot.lat, spot.lon))
    }
    const wheel = (e: WheelEvent) => { e.preventDefault(); const b = canvas.getBoundingClientRect(); onGlobe = inside({ x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }); scale(Math.exp(-e.deltaY * .0012)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }

  /** After a jump in time the eye should not have to get used to the light. */
  jump(soft = false) { this.sky.blink(); this.lunar?.blink(); if (soft && !this.live.still) this.stage.dissolve(.8) }
  set visible(on: boolean) { this.seen = on }

  /** The planets change place from one eclipse to another. */
  plantStars(time: number) { this.sky.setStars([...this.stars, ...planetsAt(time)]) }

  snapshot(): string | null {
    try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', .92) } catch { return null }
  }

  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands()
    this.sky.dispose(); this.space?.dispose(); this.lunar?.dispose(); this.stage.dispose()
  }
}
