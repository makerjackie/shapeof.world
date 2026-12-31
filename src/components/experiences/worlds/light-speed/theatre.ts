/** Runs the picture: which view is on, how fast the ship is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Cabin } from './cabin'
import type { Pictures } from './lamplight'
import { along, gammaOf, glowOf, headings, hue, places, starlight, type PlaceId } from './physics'
import { emberAt, heading, Sky, skyUniforms } from './sky'
import { Stage, target } from './stage'
import { aim, eyeUniforms, View } from './view'
import type { SidePictures } from './outside'
import { Body, starsAt } from './there'
import { Yard } from './yard'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'fly' | 'lamp' | 'clock' | 'far'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Rapidity chosen with the throttle. */
  push: number
  /** The big title is on screen, on the left. */
  opening: boolean
  go: PlaceId
  /** How much of the trip is behind, 0 to 1; `home` is the way back. */
  trip: number
  home: boolean
  hand: Hand
  playing: boolean
  still: boolean
}
export type Files = { cabin: string; stars: string; band: string; pictures: Pictures; sides: SidePictures; earth: { day: string; clouds: string } }
export type Words = { ship: string; earth: string; behind: string; sun: string; galaxy: string; seconds: (s: number) => string; years: (y: number) => string }

const RAD = Math.PI / 180, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The throttle's own heading: toward Carina, with the Milky Way running across the window. */
const away: readonly [number, number, number] = [161.3, -59.7, 0]

/** Share of the timeline spent flying; the rest is turning round to look at the place. */
export const FLIGHT = 0.93
/** The ship's angle to its flight: it turns its engine forward halfway, and back at the end. */
export function turnAt(trip: number) { const s = trip / FLIGHT; return Math.PI * (smooth(0.462, 0.538, s) + smooth(FLIGHT + 0.008, 0.995, trip)) }

const lightTable = new Map<number, [number, number]>()
/** Starlight through the big window, and from everywhere else, against the whole sky at rest. */
function lightAt(push: number) {
  const step = 0.1, i = Math.floor(push / step), k = push / step - i, at = (n: number) => { let v = lightTable.get(n); if (!v) { const a = starlight(n * step, 0.42); v = [a, Math.max(0, starlight(n * step) - a)]; lightTable.set(n, v) } return v }, a = at(i), b = at(i + 1)
  return [mix(a[0], b[0], k), mix(a[1], b[1], k)] as const
}

export class Theatre {
  readonly stage: Stage
  readonly view = new View()
  readonly cabin: Cabin
  readonly sky: Sky
  onTick: (delta: number) => void = () => {}
  /** Rapidity drawn right now. */
  push: number
  /** Seconds on both clocks since the visitor sat down. */
  readonly spent = { ship: 0, earth: 0 }
  private eye = eyeUniforms()
  private su = skyUniforms()
  private scene = new T.Scene()
  private behind = target({ samples: 0 })
  private back = new View()
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private light: boolean
  private closed = false
  private key = ''
  private lens = { fov: 0, x: 0, y: 0 }
  private head = { x: 0, y: 0, tx: 0, ty: 0 }
  private seconds = 0
  private watch: ResizeObserver
  private yard?: Yard
  private body = new Body(this.eye)
  private strangers = new Map<PlaceId, T.BufferGeometry>()
  private aimed = -1
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live, private words: Words, private marks: Map<string, HTMLElement>) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.push = live.push; this.stage = new Stage(canvas, this.light ? 2 : 4); this.stage.fade = 0; this.behind.setSize(this.light ? 224 : 384, this.light ? 156 : 268)
    this.cabin = new Cabin(this.behind.texture); this.sky = new Sky(this.su, this.eye, undefined, this.cabin.light); this.scene.add(this.sky.group, this.body.mesh, this.cabin.group); this.name(words)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); void this.fetch()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  name(words: Words) { this.words = words; this.cabin.ship.print(words.ship); this.cabin.earth.print(words.earth); this.cabin.screen.print(words.behind, words.sun, words.galaxy) }
  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  get short() { return this.tall < 510 && this.wide > this.tall }
  get ready() { return this.sky.stars.visible && (this.live.mode === 'fly' || this.live.mode === 'far' ? this.cabin.here : !!this.yard?.here) }
  /** The light has run its course and both people have their answer. */
  get settled() { return !!this.yard && this.yard.run >= this.yard.lanes.long }
  /** How often each clock has ticked, and whether the lamp's flash is on its way: for the sound. */
  get beats() { const t = this.yard?.reading.ticks, m = this.live.mode; return { ship: m === 'fly' ? Math.floor(this.spent.ship) : m === 'clock' ? t?.ship ?? 0 : 0, earth: m === 'fly' ? Math.floor(this.spent.earth) : m === 'clock' ? t?.mark ?? 0 : 0, lit: m === 'lamp' && !!this.yard && this.yard.run > 0 } }
  get ember() { return this.live.mode === 'far' ? this.su.uSun.value.w * Math.max(0, this.su.uFly.value.z * -1) : 0 }
  /** Lights the lamp again, or sets the clocks to zero. */
  again() { if (this.yard) this.yard.run = this.live.mode === 'lamp' ? -0.2 * this.yard.lanes.long : 0; this.spent.ship = this.spent.earth = 0 }

  private async fetch() {
    void fetch(this.files.stars).then(r => r.arrayBuffer()).then(b => { if (!this.closed) this.sky.plant(new Uint8Array(b)) }).catch(() => { this.sky.stars.visible = true })
    void new T.TextureLoader().loadAsync(this.files.band).then(t => { if (this.closed) return; t.colorSpace = T.NoColorSpace; t.wrapS = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; this.su.uBand.value = t }).catch(() => {})
    if (this.live.mode === 'lamp' || this.live.mode === 'clock') this.outdoors()
    await this.cabin.open(this.files.cabin, this.files.pictures, this.light)
    this.outdoors()
  }
  /** The two views from outside are fetched once the cabin is there, or first if the visitor starts with them. */
  private outdoors() { if (this.closed || this.yard) return; this.yard = new Yard(this.su, this.sky.stars.geometry); void this.yard.open(this.files.sides).catch(() => {}) }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.5e6 : 3.4e6) * this.quality, ratio = Math.min(clamp(window.devicePixelRatio || 1, 1.25, 2), Math.sqrt(budget / (box.width * box.height))); this.stage.resize(box.width, box.height, ratio)
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    if (this.counted > 80 && this.stage.fade > 0.99 && this.slow > 0.0215 && this.quality > 0.3) { this.quality *= 0.72; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta)
  }

  private paint(delta: number) {
    const l = this.live, { stage } = this, key = l.mode
    if (key !== this.key && (key === 'lamp' || key === 'clock') && this.key) this.outdoors()
    if (key !== this.key) { if (this.key) stage.cut(); this.lens.fov = 0; this.key = key; this.aimed = -1; if (l.mode === 'fly') this.push = l.push; if (this.yard) this.yard.push = l.push }
    if (this.ready) { stage.fade = Math.min(1, stage.fade + delta / 0.8); stage.keep = Math.max(0, stage.keep - delta / 0.7) }
    if (!l.still) this.seconds += delta
    if (l.mode === 'fly' || l.mode === 'far') this.inside(delta); else if (this.yard) this.outside(this.yard, l.mode, delta)
    stage.show()
  }

  private inside(delta: number) {
    const l = this.live, { cabin: c, view: v, su, narrow } = this, far = l.mode === 'far', h = l.hand
    // How fast, and which way the ship points.
    let turn = 0
    if (far) { const at = along(places[l.go], clamp(l.trip / FLIGHT)); this.push = at.push; turn = turnAt(l.trip) } else this.push = l.still ? l.push : T.MathUtils.damp(this.push, l.push, 3.2, delta)
    const push = this.push, out = l.home && far, s = l.trip / FLIGHT, there = far && (out ? s < 0.5 : s > 0.5), [ra, dec, roll] = far ? (there && l.go === 'andromeda' ? [281, -9, 118] : headings[l.go]) : away
    heading(out ? ra + 180 : ra, out ? -dec : dec, out ? -roll : roll, su.uSky.value); const spin = new T.Matrix3().set(Math.cos(turn), 0, -Math.sin(turn), 0, 1, 0, Math.sin(turn), 0, Math.cos(turn)); su.uSky.value.premultiply(spin)
    su.uFly.value.set(Math.sin(turn), 0, -Math.cos(turn)); su.uGrow.value = Math.exp(push); const ember = emberAt(push); su.uSun.value.set(...ember)
    // Halfway, while the stars cannot be seen, the sky of Earth is exchanged for the sky of the other place.
    su.uSwarm.value = there && l.go === 'centre' ? (out ? -1 : 1) : 0; const own = this.sky.stars.geometry
    let crowd = own; if (there && this.sky.stars.visible) { crowd = this.strangers.get(l.go) ?? starsAt(l.go, own, !this.light); this.strangers.set(l.go, crowd) }
    const arrived = far && l.trip > FLIGHT, body = arrived && out ? 'earth' : arrived && l.go === 'proxima' ? 'dwarf' : far && out && l.go === 'proxima' && l.trip < 0.004 ? 'dwarf' : null; if (out) this.body.fetch(this.files.earth); this.body.put(body, su.uFly.value, this.seconds)
    const shine = body ? smooth(FLIGHT + 0.02, 0.99, l.trip) : 0

    // Light in the cabin follows from the sky outside.
    const [ahead, rest] = lightAt(push), facing = smooth(0.80, 0.97, Math.cos(turn)), side = smooth(-0.92, 0.3, Math.cos(turn)) * (1 - facing), warm = hue(glowOf(5000 * Math.min(40, Math.exp(push * 0.72)))), bright = ahead ** 0.6 * 1.15, glare = ember[3] ** 2.4 * 16, crowded = su.uSwarm.value > 0 ? 1 - smooth(1, 3, push) : 0
    c.light.uKnot.value.set(...warm).multiplyScalar(bright * facing).addScaledVector(new T.Vector3(ember[0], ember[1], ember[2]), glare * facing)
    if (body) c.light.uKnot.value.addScaledVector(body === 'earth' ? new T.Vector3(0.62, 0.86, 1.25) : this.body.u.uHue.value, shine * (body === 'earth' ? 0.9 : 1.1)); if (crowded) c.light.uKnot.value.addScaledVector(new T.Vector3(1.2, 0.95, 0.7), crowded * facing * 0.5)
    c.light.uAll.value.set(0.9, 0.97, 1.12).multiplyScalar(rest ** 0.6 * 0.20).add(new T.Vector3(...warm).multiplyScalar(bright * side * 0.35)).add(new T.Vector3(ember[0], ember[1], ember[2]).multiplyScalar(glare * side * 0.3)); c.light.uLamps.value.setScalar(1.7); this.stage.exposure = 1.35

    // Clocks.
    if (far) { const at = along(places[l.go], clamp(l.trip / FLIGHT)), rate = 1 / 0.8, before = l.home ? along(places[l.go], 1) : { ship: 0, earth: 0 }; c.ship.turn(at.ship * 60 * rate, 0.02); c.earth.turn(at.earth * 60 * rate, gammaOf(push) * 0.02); c.ship.show(this.words.years(at.ship + before.ship)); c.earth.show(this.words.years(at.earth + before.earth)); c.plant.age(at.ship + before.ship) }
    else { const g = gammaOf(push); if (!l.still) { this.spent.ship += delta; this.spent.earth += delta * g } c.ship.turn(this.spent.ship, 0); c.earth.turn(this.spent.earth, g / 60 / 60); c.ship.show(this.words.seconds(this.spent.ship)); c.earth.show(this.words.seconds(this.spent.earth)); c.plant.age(0) }
    c.lever.set(far ? (l.trip > 0 && l.trip < FLIGHT ? 1 : 0) : l.push / 4.952); c.plant.u.uSway.value = l.still ? 0 : Math.sin(this.seconds * 0.7)

    // The eye: a seat in front of the window. The head moves a little with the pointer.
    const goal = narrow ? { fov: 88, x: 0, y: l.opening ? -0.10 : -0.06 } : { fov: 60, x: l.opening ? 0.24 : 0.1, y: 0.20 }
    if (!this.lens.fov || l.still) this.lens = { ...goal }
    for (const k of ['fov', 'x', 'y'] as const) this.lens[k] = T.MathUtils.damp(this.lens[k], goal[k], 3, delta)
    this.head.x = T.MathUtils.damp(this.head.x, this.head.tx, 4, delta); this.head.y = T.MathUtils.damp(this.head.y, this.head.ty, 4, delta)
    v.eye.set(this.head.x * 0.035 + 0.004 * Math.sin(this.seconds * 0.31), this.head.y * 0.022 + 0.003 * Math.sin(this.seconds * 0.43), 0)
    const yaw = h.yaw * RAD, pitch = h.pitch * RAD; v.look(new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), new T.Vector3(0, 1, 0))
    v.slope = Math.tan(this.lens.fov / 2 * RAD) / h.zoom; v.aspect = this.wide / this.tall; v.shift.set(this.lens.x, this.lens.y)
    film({ view: v, live: l, stage: this.stage, cabin: c, delta })

    const { gl } = this.stage, stars = crowd; this.sky.stars.geometry = crowd; c.screen.mark(arrived && !out && l.trip > 0.985 ? (l.go === 'proxima' ? 1 : l.go === 'andromeda' ? 2 : 0) : 0)
    // The sky behind, for the small screen.
    const b = this.back; b.look(new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0)); b.slope = 0.62; b.aspect = this.behind.width / this.behind.height; aim(this.eye, b); su.uPixel.value = this.behind.width / 260; su.uGain.value = 1.5; su.uCrowd.value = 6.2; su.uGlass.value = 0
    c.group.visible = false; gl.setRenderTarget(this.behind); stars.setDrawRange(0, 5600); gl.render(this.scene, v.camera); c.group.visible = c.here
    aim(this.eye, v); su.uPixel.value = this.stage.gl.getPixelRatio() * clamp(Math.sqrt(this.tall / 1560 / Math.tan(this.lens.fov / 2 * RAD)), 0.55, 1.4); su.uGain.value = 1; su.uCrowd.value = 9; su.uGlass.value = 0.045; stars.setDrawRange(0, Infinity)
    gl.setRenderTarget(this.stage.light); gl.setClearColor(0, 1); gl.clear(); gl.render(this.scene, v.settle()); this.sky.stars.geometry = own
  }

  private outside(y: Yard, mode: 'lamp' | 'clock', delta: number) {
    const l = this.live, { stage } = this, long = y.lanes.long
    // A new speed starts the measurement over.
    if (Math.abs(this.aimed - l.push) > 1e-4) { this.aimed = l.push; this.again() }
    if (l.still) y.run = mode === 'lamp' ? long : 455; else if (stage.fade > 0.6 && stage.keep < 0.4) y.run = mode === 'lamp' ? Math.min(long, y.run + delta * long / 4) : y.run + delta * (this.narrow ? 48 : 56)
    y.frame(mode, this.wide, this.tall, stage.gl.getPixelRatio(), this.narrow, l.push, l.still, delta); stage.exposure = 1.25
    film({ view: y.view, live: l, stage, yard: y, delta })
    const { gl } = stage; gl.setRenderTarget(stage.light); gl.setClearColor(0, 1); gl.clear(); gl.render(y.scene, y.view.camera)
    this.label(y, mode)
  }
  /** Words and rulers that ride along with the picture. */
  private label(y: Yard, mode: 'lamp' | 'clock') {
    const put = (id: string, x: number, at: number, wide?: number, value?: string) => {
      const el = this.marks.get(id); if (!el) return
      el.style.transform = `translate(${x.toFixed(1)}px, ${at.toFixed(1)}px)`; el.style.visibility = this.stage.fade > 0.3 && this.stage.keep < 0.6 ? 'visible' : 'hidden'; if (wide !== undefined) el.style.width = `${Math.max(0, wide).toFixed(1)}px`
      if (value !== undefined) { const b = el.querySelector('[data-value]'); if (b && b.textContent !== value) b.textContent = value }
    }, { ship, mark, split } = y.lanes, r = y.reading, count = (v: number) => v >= 9.95 || v === 0 ? String(Math.round(v)) : v >= 0.995 ? v.toFixed(1) : v.toFixed(2)
    if (mode === 'lamp') {
      const short = this.short, edge = short ? ship.x - 150 : this.narrow ? 16 : 28, above = this.narrow || short ? 52 : 74; put('who-ship', edge, ship.y + (short ? 28 : this.narrow ? 40 : 84)); put('who-mark', edge, split + (short ? 4 : this.narrow ? 8 : 14))
      put('gap-ship', ship.x, ship.y - above, r.ship * ship.scale, count(r.ship)); put('gap-mark', mark.x + (r.light - r.mark) * mark.scale, mark.y - (this.narrow || short ? 40 : 60), r.mark * mark.scale, count(r.mark))
    } else { const side = !this.narrow, x = ship.x + (side ? 28 / gammaOf(y.push) * ship.scale + 84 : 0); put('tick-ship', x, this.short ? ship.y - 12 : side ? ship.y - 28 : ship.y - 12 * ship.scale - 32, undefined, String(r.ticks.ship)); put('tick-mark', x, mark.y - 10 * ship.scale - (side && !this.short ? 58 : 26), undefined, String(r.ticks.mark)) }
  }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0
    const swing = (dx: number, dy: number) => { const h = this.live.hand, per = 2 * Math.atan(this.view.slope) / RAD / this.tall; h.yaw = clamp(h.yaw - dx * per * 1.1, -78, 78); h.pitch = clamp(h.pitch + dy * per * 1.1, -34, 42) }
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, 0.8, 3) }
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') { this.head.tx = e.clientX / this.wide * 2 - 1; this.head.ty = 1 - e.clientY / this.tall * 2 }
      const before = down.get(e.pointerId); if (!before) return
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      if (this.live.mode === 'lamp' || this.live.mode === 'clock') return
      swing(e.clientX - before.x, e.clientY - before.y)
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }
  snapshot(): string | null { try { this.paint(1 / 60); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.yard?.dispose(); this.body.dispose(); this.strangers.forEach(g => g.dispose()); this.sky.dispose(); this.cabin.dispose(); this.behind.dispose(); this.stage.dispose() }
}
