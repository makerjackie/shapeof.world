/** Runs the picture: which age is shown, the eye, the visitor's hand on the globe, and how much the machine can take. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Eras } from './eras'
import { Globe, type Pictures, type Scene } from './globe'
import { Marks } from './marks'
import { ageAt, along, clamp, ease, lookAt, mix, moonAt, oldest, PLAY, seaDrop, SIGHTS, slowly, sweep, type Look, type Span } from './model'
import { latLon, Plates, spot, type V3 } from './plates'
import { Stage } from './stage'

export type Turn = { yaw: number; pitch: number; zoom: number }
export const ahead = (): Turn => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  span: Span
  /** Millions of years ago. */
  age: number
  playing: boolean
  /** The title is on; time drifts by itself. */
  opening: boolean
  /** Home, as a place of today. */
  lat: number; lon: number
  turn: Turn
  calm: boolean
}
/** What the page may want to say, a few times a second. `metres` is missing while the pictures are on their way. */
export type News = { age: number; lat: number; metres: number | null; warmest: number; mean: number; rain: number; since: number; readAt?: number }
export type Urls = { turns: string; plates: string; ground: string; eras: string; fine: string; finer: string; day: string; night: string; moon: string }

const RAD = Math.PI / 180, LENS = 0.2309
/** The place the opening drifts back to. */
export const FIRST = 480
const CRATER = spot(...SIGHTS.dinosaurs!)
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n] }
/** How far from the middle of the globe a home may be, in degrees, when the eye looks at something else: still in the light. */
const ASIDE = 46
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const around = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180

async function picture(gl: T.WebGLRenderer, url: string, colour: boolean, one = false) {
  const blob = await fetch(url).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob() }), image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const t = new T.Texture(image as unknown as HTMLImageElement); Object.assign(t, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping, generateMipmaps: true, flipY: false, unpackAlignment: 1, anisotropy: 4, colorSpace: colour ? T.SRGBColorSpace : T.NoColorSpace, needsUpdate: true }); if (one) Object.assign(t, { format: T.RedFormat, internalFormat: 'R8' })
  gl.initTexture(t); return t
}
const nothing = (r: number, g: number, b: number) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t }

export class Theatre {
  readonly stage: Stage
  globe: Globe | null = null
  eras: Eras
  plates: Plates | null = null
  private marks = new Marks()
  private canvas: HTMLCanvasElement
  private warming: Promise<unknown> = Promise.resolve()
  onReady: () => void = () => {}
  onTick: (delta: number, news: News) => void = () => {}
  /** The visitor's hand moved something: the page keeps the state. */
  onMove: (patch: Partial<Live>) => void = () => {}
  /** A tap on the globe: a place of today, or nothing when that ground is gone. */
  onPick: (place: { lat: number; lon: number } | null) => void = () => {}
  /** Where the names go, in screen pixels: the home then, the same home today, the equator. */
  onTags: (tags: { home?: [number, number]; today?: [number, number]; line?: [number, number] }) => void = () => {}
  seconds = 0
  readonly small: boolean
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  /** How much is left out: 0 is everything. */
  level = 0; private fine = new Fine()
  private raised = 0
  private wide = 1
  private tall = 1
  private bare = false
  private closed = false
  private watch: ResizeObserver
  private stopHands: () => void
  private spin = ahead()
  private extra = new Set<string>()
  /** Shown now, on the way to what is asked for. */
  private now = { age: 0, lon: 0, lat: 14, dusk: 0, line: 0, back: 1, open: 1, space: 0, over: -0.7, rise: 0.36 }
  private drift = 0
  /** On the way from one stop to the next. */
  private going: { from: number; to: number; at: number; long: number } | null = null
  /** Where the home was, every five million years, today first. */
  private way: { key: string; at: V3[] } = { key: '', at: [] }
  private moving = 0
  private view: Scene | null = null
  private news: News = { age: 0, lat: 0, metres: null, warmest: 0, mean: 0, rain: 0, since: 0 }
  look: Look = lookAt(0)

  constructor(private host: HTMLElement, readonly live: Live, private urls: Urls) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    const canvas = this.canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas); this.stage = new Stage(canvas); const gl = this.stage.gl
    if (!gl.getContext().getExtension('EXT_color_buffer_float') && !gl.getContext().getExtension('EXT_color_buffer_half_float')) { this.stage.dispose(); canvas.remove(); throw new Error('no float targets') }
    this.eras = new Eras(urls.eras, this.small ? 26 : 60, this.small ? 3 : 6); this.now.age = live.opening ? 0 : live.age; this.now.open = +live.opening; this.now.space = +(live.span === 'day'); this.spin = { ...live.turn }
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop); this.warming = this.build().catch(error => console.error(error))
  }
  private async build() {
    const gl = this.stage.gl, u = this.urls
    this.eras.want(this.now.age, 0)
    const [plates, ground, day, fine] = await Promise.all([Plates.load(u), picture(gl, u.ground, true), picture(gl, u.day, true), picture(gl, u.fine, false, true)])
    if (this.closed) return; ground.wrapS = T.ClampToEdgeWrapping; ground.generateMipmaps = false; ground.minFilter = T.LinearFilter
    this.plates = plates; this.globe = new Globe(gl, plates, { ground, day, fine, night: nothing(0, 0, 0), moon: nothing(120, 118, 114) }, this.small); this.fit()
    await Promise.race([Promise.all([this.globe.warm(), this.stage.warm()]), new Promise(done => setTimeout(done, 6000))]); if (this.closed) return
    const [lat, lon] = latLon(plates.was(spot(this.live.lat, this.live.lon), this.now.age)); this.now.lon = this.aim(this.now.age, lon); this.now.lat = this.leaning(lat); this.look = lookAt(this.now.age); this.counted = -40; this.onReady()
  }
  /** Bigger pictures and rare ones, when they are of use. */
  private more() {
    const g = this.globe!, gl = this.stage.gl, ask = (key: keyof Pictures, url: string, colour: boolean, one = false) => { if (this.extra.has(url)) return; this.extra.add(url); void picture(gl, url, colour, one).then(t => { if (this.closed) t.dispose(); else g.swap(key, t) }).catch(error => console.warn(error)) }
    if (this.seconds > 2.5 && !this.small) ask('fine', this.urls.finer, false, true)
    if (this.live.opening || this.live.span !== 'day') return
    if (this.now.age < 60) ask('night', this.urls.night, true)
    if (this.now.age < 3900) ask('moon', this.urls.moon, true)
  }
  /** Upright. A small phone held sideways is not: there the globe stands beside the words. */
  get narrow() { return this.wide / this.tall < 0.9 || (this.wide <= 720 && !this.flat) }
  private get flat() { return this.tall < 480 }
  /** A small phone: the words need the top, so the globe sits lower. */
  private get short() { return this.narrow && this.tall < 720 }
  /** Where the eye stands for a home at this latitude: close to level, so that the equator stays in the middle and the home is seen to go north and south. */
  private leaning(lat: number) { return clamp(lat * 0.36 + 3, -32, 27) }
  /** The longitude the eye follows. Close to a pole longitude means nothing and may leap, so the years before and after have a say. */
  private aim(age: number, lon: number) {
    if (!this.plates || age > 540) return lon; const today = spot(this.live.lat, this.live.lon); let x = 0, y = 0
    for (let k = -6; k <= 6; k++) { const p = this.plates.was(today, clamp(age + k * 7, 0, 540)), w = 7 - Math.abs(k); x += p[0] * w; y += p[1] * w } return Math.atan2(y, x) / RAD
  }
  /** Drifts from here to that age, slowly enough to follow. */
  travel(age: number) { this.eras.soon(age); const from = Math.min(this.now.age, 540); this.now.age = from; this.going = this.live.calm ? null : { from, to: age, at: 0, long: sweep(from, age) } }
  get travelling() { return !!this.going }
  /** The way the home came. The model turns the plates in jerks, one straight piece after another; here they are rounded over some ten million years. Both ends stay exact. */
  private trail(age: number): V3[] {
    const { lat, lon } = this.live, key = `${lat}|${lon}`, plates = this.plates!, today = spot(lat, lon)
    if (this.way.key !== key) { let at: V3[] = Array.from({ length: 109 }, (_, k) => plates.was(today, k * 5)); for (let i = 0; i < 9; i++) at = at.map((p, k) => (k && k < 108 ? unit(add(add(p, at[k - 1], 0.5), at[k + 1], 0.5)) : p)); this.way = { key, at } }
    const { at } = this.way, smooth = (t: number): V3 => { const k = Math.min(107, Math.floor(t / 5)), f = t / 5 - k; return add(add([0, 0, 0], at[k], 1 - f), at[k + 1], f) }
    const home = plates.was(today, Math.min(age, 540)), off = add(home, smooth(Math.min(age, 540)), -1), out: V3[] = [], n = Math.max(1, Math.round(age / 2)); for (let k = 0; k <= n; k++) { const t = Math.min(540, (age * k) / n); out.push(unit(add(smooth(t), off, Math.exp((t - age) / 14) * (k / n)))) } return out
  }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.small ? 1.45e6 : 2.5e6) * [1, 0.7, 0.48, 0.32][this.level], ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); this.globe?.resize(this.stage.light.width, this.stage.light.height)
  }

  private step(time: number) {
    const delta = Math.min(0.1, (time - this.last) / 1000); this.last = time; if (delta <= 0 || this.closed) return
    if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (!this.globe || !this.plates) return
    if (this.counted > 0 && this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    if (this.counted > 0) { this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted > 80 && this.slow > 0.0225 && this.level < 3) { this.level++; this.counted = -10; this.slow = 0; this.fit() } else if (this.counted > 1200 && this.slow < 0.0175 && this.level && this.raised < 2) { this.raised++; this.level--; this.counted = -10; this.slow = 0; this.fit() } }
    const l = this.live, n = this.now, s = this.stage, quick = l.calm, before = n.age; this.seconds += quick ? 0 : delta; this.more()
    if (l.opening) { // Back to the old sea and home again, slowly.
      if (this.eras.count > 3 || quick) this.drift += delta; const d = quick ? 999 : this.drift, there = ease(2.2, 17, d), again = quick ? 0 : ease(24, 46, d); if (d > 50 && !quick) this.drift = 0; n.age = quick ? FIRST : FIRST * (there - again); if (Math.abs(n.age - l.age) > 0.5) l.age = n.age
    } else {
      if (l.playing) { const at = along(l.span, l.age) + (delta / PLAY[l.span]) * (l.span === 'day' ? slowly(l.age) : 1); this.onMove(at >= 1 ? { age: 0, playing: false } : { age: ageAt(l.span, at) }) }
      if (this.going && Math.abs(this.going.to - l.age) > 1e-6) this.going = null
      if (this.going) { const g = this.going; g.at += delta; n.age = mix(g.from, g.to, ease(0, g.long, g.at)); if (g.at >= g.long) this.going = null }
      const gap = this.going ? 0 : l.age - n.age, e = quick || l.playing && Math.abs(gap) < oldest(l.span) * 0.02 ? 1 : 1 - Math.exp(-delta * 8); n.age += gap * e; if (!this.going && Math.abs(l.age - n.age) < oldest(l.span) * 0.00004) n.age = l.age
    }
    const pace = (n.age - before) / delta; this.moving = mix(this.moving, pace, 0.2); this.eras.want(n.age, Math.abs(this.moving) < 0.2 ? 0 : Math.sign(this.moving), l.opening && !quick ? 20 : 5, !l.opening || this.seconds > 12) // the opening does with one picture in four
    const era = this.eras.around(n.age); if (!era) return
    s.fade = quick ? 1 : Math.min(1, s.fade + delta / 1.1); this.paint(delta, era); s.show(); this.fine.show(s.gl)
  }

  private paint(delta: number, era: NonNullable<ReturnType<Eras['around']>>) {
    const l = this.live, n = this.now, plates = this.plates!, globe = this.globe!, quick = l.calm, e = quick ? 1 : 1 - Math.exp(-delta * 7), t = this.spin, look = this.look, want = lookAt(n.age), day = l.span === 'day' && !l.opening, soon = quick ? 1 : 1 - Math.exp(-delta * 9)
    if (!day) want.lights = 0 // the main story stays in daylight
    for (const key in want) { const at = key as keyof Look; look[at] = mix(look[at], want[at], soon) } // a fast hand must not make the whole globe blink
    t.yaw = mix(t.yaw, l.turn.yaw, e); t.pitch = mix(t.pitch, l.turn.pitch, e); t.zoom = mix(t.zoom, l.turn.zoom, e)
    // The eye goes along with the home: longitude cannot be measured for old times, latitude can, so only that is seen to change.
    const today = spot(l.lat, l.lon), { plate, since } = plates.plateOf(today), home = plates.was(today, n.age), [lat, lon] = latLon(home), k = quick ? 1 : 1 - Math.exp(-delta * 5)
    n.lon = around(n.lon + around(this.aim(n.age, lon) - n.lon) * k); n.space = mix(n.space, +day, k); n.lat = mix(n.lat, this.leaning(lat), k); const lava = look.lava; n.back = mix(n.back, 1 + (this.narrow ? 0.42 : 0.86) * lava, k); n.dusk = mix(n.dusk, l.opening ? 0 : look.lights, quick ? 1 : 1 - Math.exp(-delta * 1.8)); n.line = mix(n.line, look.known * (1 - n.dusk) * (day ? 0.6 : 1), k); n.open = mix(n.open, +l.opening, quick ? 1 : 1 - Math.exp(-delta * 2.4))
    const sway = quick || !l.opening ? 0 : Math.sin(this.seconds * 0.13) * 5, vlon = (n.lon + 7 + t.yaw + sway) * RAD, vlat = clamp(n.lat + t.pitch, -84, 84) * RAD
    const out: V3 = [Math.cos(vlat) * Math.cos(vlon), Math.cos(vlat) * Math.sin(vlon), Math.sin(vlat)], right: V3 = [-Math.sin(vlon), Math.cos(vlon), 0], up = cross(out, right), aspect = this.wide / this.tall
    const share = (this.narrow ? (this.wide / this.tall) * 0.95 : this.flat ? 0.9 : 0.74) * (this.bare ? 1.12 : 1), reach = Math.sqrt(1 + 1 / (share * LENS * t.zoom / n.back) ** 2), eye = add([0, 0, 0], out, reach)
    const lens: Scene['lens'] = [LENS * aspect, LENS, this.bare || this.narrow ? 0 : this.flat ? 0.36 : 0.3, this.bare ? 0 : this.short ? -0.15 : this.narrow ? mix(-0.165, -0.1, n.space) : this.flat ? 0.16 : 0.065], dusk = n.dusk
    // The Sun stands low at the left, so that hills throw shadows, and gives way when the home would be left in the dark.
    n.over = mix(n.over, mix(-0.7, -0.3, ease(0.15, 0.75, dot(home, right))), k); n.rise = mix(n.rise, 0.36 - 0.75 * clamp(-0.1 - dot(home, up), 0, 0.8), k)
    const sun = unit(add(add(add([0, 0, 0], right, mix(n.over, -0.93, dusk)), up, mix(n.rise, 0.22, dusk)), out, mix(0.62, -0.32, dusk)))
    // The Moon at its true distance: first between us and the young Earth, later far behind it. It waits until the eye has
    // stepped back: otherwise a fast hand would fly us right through it.
    const stepped = clamp((n.back - 1) / (this.narrow ? 0.42 : 0.86)), born = Math.min(n.age, stepped < 0.9 ? 4385 + 65 * (0.5 - Math.sin(Math.asin(1 - 2 * stepped) / 3)) : mix(4437, 4545, ease(0.9, 0.995, stepped)))
    const far = moonAt(born), see = (x: number, y: number, near: boolean): V3 => { const d = unit(add(add(add([0, 0, 0], out, -1), right, (x - lens[2]) * lens[0]), up, (y - lens[3]) * lens[1])), b = dot(eye, d), q = b * b - (reach * reach - far * far), z = q > 0 ? (near ? -b - Math.sqrt(q) : -b + Math.sqrt(q)) : -b; return unit(add(eye, d, Math.max(z, 0.9))) }
    const front = ease(4400, 4490, born), a = see(this.narrow ? 0.6 : 0.8, this.narrow ? 0.27 : 0.56, true), b = see(this.narrow ? 0.66 : 0.9, this.narrow ? 0.4 : 0.62, false), turnOf = (v: V3) => Math.atan2(dot(v, right), dot(v, out)), ta = turnOf(a), tb = turnOf(b), th = mix(tb < 0 ? tb + 2 * Math.PI : tb, ta, front), rise = mix(dot(b, up), dot(a, up), front), level = Math.sqrt(1 - rise * rise), moon = add(add(add([0, 0, 0], right, Math.sin(th) * level * far), out, Math.cos(th) * level * far), up, rise * far)
    if (!quick) globe.spin += delta * 0.006
    const scene: Scene = this.view = { eye, right, up, ahead: [-out[0], -out[1], -out[2]], lens, pixel: (2 * LENS) / this.stage.light.height, sun, moon, time: this.seconds + 20, line: n.line, hit: n.age < 80 ? plates.was(CRATER, Math.min(66, n.age)) : CRATER, now: 1 - ease(0.8, 4.2, n.age), space: n.space }
    film({ live: l, theatre: this, scene, look })
    globe.draw(n.age, look, era, scene, this.stage.light)
    const alive = n.age <= Math.max(since, 0) || since >= 1000, ringed = clamp(1 - ease(2300, 2900, n.age)) * (alive ? 1 : 0.35), px = this.stage.light.height / this.tall, big = (this.narrow ? 50 : 62) * px, gl = this.stage.gl, light = this.stage.light
    const apart = Math.acos(clamp(dot(home, today), -1, 1)) / RAD, trace = day ? 0 : ease(1.5, 9, apart) * clamp(look.known) * +alive
    if (trace > 0) { this.marks.trail(gl, light, scene, this.trail(n.age), trace, (this.narrow ? 5.2 : 6.2) * px); this.marks.draw(gl, light, scene, today, trace * 0.75, big * 0.62, false, true) }
    this.marks.draw(gl, light, scene, home, ringed, big, look.known > 0.5 && alive, quick)
    const place = (p: V3, lift: number): [number, number] | undefined => { const v = add(p, eye, -1), z = dot(v, scene.ahead); if (dot(p, unit([-v[0], -v[1], -v[2]])) < 0.09) return undefined; return [((dot(v, right) / z / lens[0] + lens[2]) * 0.5 + 0.5) * this.wide, (0.5 - (dot(v, up) / z / lens[1] + lens[3]) * 0.5) * this.tall + lift] }
    const rim = Math.acos(clamp(1 / reach)) * 0.74, lineAt: V3 = [Math.cos(vlon + rim), Math.sin(vlon + rim), 0]; this.onTags({ home: ringed > 0.5 ? place(home, 0) : undefined, today: trace > 0.6 && apart > (this.narrow ? 20 : 14) ? place(today, 0) : undefined, line: n.line > 0.3 && !this.flat ? place(lineAt, 0) : undefined })
    const w = this.news; w.age = n.age; w.lat = lat; w.since = since; void plate
    if (era.exact) { const A = Eras.read(era.a, plates.was(today, era.a.age)), B = Eras.read(era.b, plates.was(today, era.b.age)), up_ = (x: number, y: number) => mix(x, y, era.at); w.metres = up_(A.metres, B.metres) + seaDrop(n.age); w.warmest = up_(A.warmest, B.warmest) - 0.0065 * Math.max(0, w.metres); w.mean = up_(A.mean, B.mean) - 0.0065 * Math.max(0, w.metres); w.rain = up_(A.rain, B.rain) } else w.metres = null
    this.onTick(delta, w)
  }

  /** How to turn so that something that happened elsewhere, given as a place of today, comes into view while the home stays in the light. */
  toward(place: readonly [number, number], age: number): Turn {
    const p = this.plates; if (!p) return ahead(); const there = p.was(spot(...place), age), home = p.was(spot(this.live.lat, this.live.lon), age), [lat, lon] = latLon(home), apart = Math.acos(clamp(dot(there, home), -1, 1)) / RAD, f = apart < 1 ? 0 : Math.min(0.5, ASIDE / apart)
    const a = Math.sin((1 - f) * apart * RAD), b = Math.sin(f * apart * RAD), [mid, at] = latLon(f ? unit(add([home[0] * a, home[1] * a, home[2] * a], there, b)) : home)
    return { yaw: around(at - this.aim(age, lon) - 7), pitch: clamp(mid * 0.55, -34, 34) - this.leaning(lat), zoom: 1 }
  }

  /** Dragging turns the globe; wheel and two fingers go nearer; a tap picks a home. */
  private hands() {
    const el = this.canvas, held = new Map<number, [number, number]>(); let gap = 0, moved = 0, since = 0
    const down = (e: PointerEvent) => { if (e.button) return; el.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (held.size === 1) { moved = 0; since = performance.now() } else moved = 99 }
    const move = (e: PointerEvent) => {
      const old = held.get(e.pointerId); if (!old) return; const dx = e.clientX - old[0], dy = e.clientY - old[1], l = this.live; held.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy)
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap); gap = d; return }
      if (moved < 5) return; const k = 118 / Math.min(this.tall, this.wide * 1.3) / l.turn.zoom; this.onMove({ turn: { ...l.turn, yaw: around(l.turn.yaw - dx * k), pitch: clamp(l.turn.pitch + dy * k, -90, 90) } })
    }
    const up = (e: PointerEvent) => { const one = held.size === 1; held.delete(e.pointerId); gap = 0; if (one && e.type === 'pointerup' && moved < 6 && performance.now() - since < 450) this.pick(e.clientX, e.clientY) }
    const zoom = (k: number) => { const l = this.live; this.onMove({ turn: { ...l.turn, zoom: clamp(l.turn.zoom * k, 0.6, 3.2) } }) }
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0012)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }
  private pick(x: number, y: number) {
    const s = this.view, box = this.host.getBoundingClientRect(); if (!s || !this.plates || this.look.known < 0.5) return
    const kx = (((x - box.left) / box.width) * 2 - 1 - s.lens[2]) * s.lens[0], ky = (1 - ((y - box.top) / box.height) * 2 - s.lens[3]) * s.lens[1], d = unit(add(add(s.ahead, s.right, kx), s.up, ky)), b = dot(s.eye, d), h = b * b - dot(s.eye, s.eye) + 1; if (h < 0) return
    const today = this.plates.today(unit(add(s.eye, d, -b - Math.sqrt(h))), this.now.age); if (!today) { this.onPick(null); return } const [lat, lon] = latLon(today); this.onPick({ lat, lon })
  }
  snapshot() { try { this.stage.show(); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.canvas.remove(); this.eras.dispose()
    // Shaders that are still being built must finish before they can be thrown away.
    void this.warming.finally(() => { this.globe?.dispose(); this.marks.dispose(); this.stage.dispose(); this.stage.gl.forceContextLoss() })
  }
}
