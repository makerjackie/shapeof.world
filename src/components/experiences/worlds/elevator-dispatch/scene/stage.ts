/** Runs the picture: the clock, the camera, the hand, and one or two buildings side by side. */
import * as T from 'three'
import { act, direct, type Actor, type Track } from '../cast'
import { carAt, FLOORS, LEVELS, ZONES, type CarView, type Run } from '../model'
import { Fine } from '~/lib/fine-screen'
import { cancelWorldFrame, requestWorldFrame } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import lightUrl from '../assets/light.webp?url'
import { Building } from './building'
import type { Views } from '../views'
import { loadBuilding, loadPeople, type Seat } from './data'
import { SHADOW, sharedUniforms, SUN } from './light'
import { Parts } from './parts'
import { People, Wardrobe } from './people'
import { Sky } from './sky'

export type Hit = { tower: number; person: number | null; car: number | null; floor: number | null }
export type Anchor = { tower: number; car?: number; person?: number; /** the third choice: a fixed place */ at?: [number, number, number]; dy?: number }
/** Middle of the picture in metres, metres per pixel, and where on the page (in pixels) that middle lies for each building. */
type Look = { x: number; y: number; scale: number; sx: number; sy: number; sx2: number }

const HALF = Math.tan(T.MathUtils.degToRad(12)), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

class Tower {
  readonly shared = sharedUniforms(); readonly scene = new T.Scene(); readonly people: People; readonly parts: Parts; readonly building: Building; readonly folk: T.WebGLRenderTarget
  readonly shade = new T.Scene(); run: Run | null = null; tracks: Track[] = []; actors: Actor[] = []; cars: CarView[] = []; marked = -1; jumped = true; lit = Array.from({ length: FLOORS }, () => new T.Vector3()); first: number[][] = []
  constructor(wardrobe: Wardrobe, make: (s: ReturnType<typeof sharedUniforms>) => Building, readonly seats: Seat[], size: number) {
    this.people = new People(wardrobe, this.shared); this.parts = new Parts(this.shared); this.building = make(this.shared); this.folk = depthTarget(size)
    const sky = new Sky(this.shared.uTime); this.scene.add(sky.group, this.building.solid, this.building.lifts, this.building.beams, this.people.group, this.people.feet, this.parts.group); this.shade.add(this.people.shadows); this.sky = sky
  }
  private sky: Sky
  cast(run: Run | null, pace: number) {
    if (run === null) { this.run = null; return }
    this.run = run; this.tracks = direct(run, this.seats, pace); this.jumped = true
    // A room is lit as soon as somebody sits down in it.
    this.first = Array.from({ length: FLOORS }, () => [Infinity, Infinity]); for (const t of this.tracks) if (t.sit) { const s = t.sit.x < 0 ? 0 : 1, at = t.person ? t.person.exit + 2 * pace : -1e9; this.first[t.sit.f][s] = Math.min(this.first[t.sit.f][s], at) }
  }
  step(t: number, pace: number, dt: number, still: boolean) {
    const run = this.run!; this.cars = run.legs.map((l, i) => carAt(l, run.from[i], t)); this.actors = []
    for (const tr of this.tracks) { const a = act(tr, t, pace, i => this.cars[i].y, run.late); if (a) this.actors.push(a) }
    this.people.update(this.actors, dt, this.jumped); const calls = Array(FLOORS).fill(false) as boolean[]
    for (const p of run.people) if (p.at <= t && p.board > t) calls[p.from - 1] = true
    for (let f = 0; f < FLOORS; f++) { const v = this.lit[f], k = this.jumped || still ? 1 : 1 - Math.exp(-dt * 3.2), hall = this.actors.some(a => a.riding < 0 && Math.abs(a.x) < 5 && Math.abs(a.y - LEVELS[f]) < .1) ? 1 : .55; v.x += ((f === 0 ? .5 : this.first[f][0] <= t ? 1 : .06) - v.x) * k; v.y += ((f === 0 ? .5 : this.first[f][1] <= t ? 1 : .06) - v.y) * k; v.z += ((f === 0 ? .8 : hall) - v.z) * k; this.shared.uLamps.value[f].copy(v) }
    this.cars.forEach((c, i) => { this.shared.uCars.value[i].set(c.y, c.door, 1); this.building.place.setXYZ(i, [-2.9, 0, 2.9][i], c.y, i) }); this.building.place.needsUpdate = true
    this.shared.uTime.value += dt
    this.parts.update({ cars: this.cars, rule: run.rule, calls, marked: this.marked, zones: run.rule === 'ask' ? ZONES : null, lamps: this.lit }, this.shared.uTime.value); this.jumped = false
  }
  dispose() { this.people.dispose(); this.parts.dispose(); this.building.dispose(); this.sky.dispose(); this.folk.dispose() }
}

function depthTarget(size: number) {
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType); depth.compareFunction = T.LessEqualCompare; depth.minFilter = depth.magFilter = T.LinearFilter
  return new T.WebGLRenderTarget(size, size, { depthTexture: depth, depthBuffer: true, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
}

export class Stage {
  readonly renderer: T.WebGLRenderer; readonly camera = new T.PerspectiveCamera(24, 1, 1, 1500); towers: Tower[] = []; ready = false
  time = 0; pace = 4; playing = true; until = Infinity; /** go round again instead of stopping */ from = 0; loop = false; still = false
  onTime: (t: number) => void = () => {}; onEnd: () => void = () => {}; onTap: (hit: Hit) => void = () => {}; onReady: () => void = () => {}; onRest: (moved: boolean) => void = () => {}
  /** page elements that follow something in the picture */
  readonly anchors = new Map<HTMLElement, Anchor>()
  private runs: Run[] = []; private view: Views | null = null; private aim: Look = { x: 0, y: 15, scale: .04, sx: 0, sy: 0, sx2: 0 }; private look: Look | null = null; private hand = { yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 }; private held = { ...this.hand }
  private width = 1; private height = 1; private ratio = 1; private fine = new Fine(.6); private raf = 0; private last = 0; private slow = 1 / 60; private age = 0; private told = 0; private pause = 0; private gone = false
  private sun = new T.OrthographicCamera(); private solid: T.WebGLRenderTarget | null = null; private solidDone = false; private make: (() => Tower) | null = null
  private watch: ResizeObserver; private undo: (() => void)[] = []; private fingers = new Map<number, { x: number; y: number; ox: number; oy: number }>(); private dragged = false; private small = false; private dirty = true

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.autoClear = false; this.renderer.toneMapping = T.NoToneMapping; this.renderer.outputColorSpace = T.LinearSRGBColorSpace
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize(); this.hands()
    this.raf = requestWorldFrame(this.run_)
  }
  async load() {
    const [building, people, light] = await Promise.all([loadBuilding(), loadPeople(), new T.TextureLoader().loadAsync(lightUrl)]); if (this.gone) return
    light.colorSpace = T.NoColorSpace; light.generateMipmaps = false; light.minFilter = light.magFilter = T.LinearFilter; const wardrobe = new Wardrobe(people), size = this.small ? 1024 : SHADOW
    this.solid = depthTarget(size); this.make = () => { const t = new Tower(wardrobe, s => new Building(building, light, s), building.seats, size); t.shared.uSolid.value = this.solid!.depthTexture; t.shared.uFolk.value = t.folk.depthTexture; t.shared.uSunView.value.copy(this.sunView()); t.shared.uTexel.value = 1 / size; return t }
    this.undo.push(() => { wardrobe.dispose(); light.dispose() }); this.ready = true; this.setRuns(this.runs); this.onReady()
  }
  private sunView() {
    // Everything the sun can reach between the street on the left and the far end of the house.
    const c = this.sun, mid = new T.Vector3(-2, 15, -3); c.position.copy(mid).addScaledVector(SUN, -90); c.up.set(0, 1, 0); c.lookAt(mid); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert()
    const b = new T.Box3(); for (const x of [-20, 13]) for (const y of [-.2, 34]) for (const z of [-7, 1]) b.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(c.matrixWorldInverse)); c.left = b.min.x; c.right = b.max.x; c.bottom = b.min.y; c.top = b.max.y; c.near = -b.max.z - 30; c.far = -b.min.z + 5; c.updateProjectionMatrix()
    return new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
  }

  setRuns(runs: Run[]) {
    this.runs = runs; if (!this.ready || !runs.length) return
    while (this.towers.length < runs.length) this.towers.push(this.make!()); while (this.towers.length > runs.length) this.towers.pop()!.dispose()
    runs.forEach((r, i) => { if (this.towers[i].run !== r) this.towers[i].cast(r, this.pace) }); this.dirty = true; this.settle()
  }
  setPace(pace: number) { if (pace === this.pace) return; this.pace = pace; this.towers.forEach(t => { if (t.run) t.cast(t.run, pace) }); this.dirty = true }
  seek(t: number) { this.time = t; this.towers.forEach(x => { x.jumped = true }); this.dirty = true }
  /** `from`: begin close to this place and pull back slowly. */
  setView(v: Views, cut = false, from?: { y: number; zoom: number; sy: number }) { this.view = v; this.ease = 3.4; this.held = { yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 }; if (cut || this.still) { this.look = null; this.hand = { ...this.held } } this.settle(); if (cut && from && !this.still) { this.look = { ...this.aim, y: from.y, scale: this.aim.scale * from.zoom, sy: from.sy * this.height }; this.ease = 1.35 } this.onRest(false) }
  private ease = 3.4
  get turned() { const h = this.held; return Math.abs(h.yaw) + Math.abs(h.pitch) > .02 || Math.abs(h.zoom - 1) > .02 || Math.abs(h.dx) + Math.abs(h.dy) > .1 }
  straighten() { this.held = { yaw: 0, pitch: 0, zoom: 1, dx: 0, dy: 0 }; this.dirty = true; this.onRest(false) }

  private resize() {
    this.width = Math.max(1, this.host.clientWidth); this.height = Math.max(1, this.host.clientHeight); this.small = Math.min(this.width, this.height) <= 520; const dpr = window.devicePixelRatio || 1
    this.ratio = this.fine.ratio(this.width, this.height, Math.min(dpr, this.small ? 2 : 1.75) * this.scale); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(this.width, this.height, false); this.settle(); this.dirty = true
  }
  private scale = 1
  /** The strip of the page that belongs to one building. */
  private port(i: number) { const c = this.runs.length > 1 ? Math.round((this.view?.cut ?? .5) * this.width) : this.width; return i ? { x: c, w: Math.max(1, this.width - c) } : { x: 0, w: Math.max(1, c) } }
  private at(i: number, l: Look = this.look ?? this.aim) { return i ? l.sx2 : l.sx }
  private settle() {
    const v = this.view; if (!v) return; const w = this.width, h = this.height, [a, b = a] = v.views, mid = (x: typeof a) => (x.room.left + x.room.right) / 2 * w
    this.aim = { x: (a.x0 + a.x1) / 2, y: (a.y0 + a.y1) / 2, scale: Math.max(...v.views.map(q => Math.max((q.x1 - q.x0) / ((q.room.right - q.room.left) * w), (q.y1 - q.y0) / ((q.room.bottom - q.room.top) * h)))), sx: mid(a), sy: (a.room.top + a.room.bottom) / 2 * h, sx2: mid(b) }; this.dirty = true
  }

  // ---- hands
  private hands() {
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(name, f, o); this.undo.push(() => c.removeEventListener(name, f)) }
    const at = (e: { clientX: number; clientY: number }) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const zoom = (k: number, p: { x: number; y: number }) => {
      const l = this.look ?? this.aim, z = clamp(this.held.zoom * k, .16, 1.35), s0 = this.aim.scale * this.held.zoom, s1 = this.aim.scale * z, i = this.towerAt(p.x), px = p.x - this.at(i, l), py = p.y - l.sy
      this.held.dx += px * (s0 - s1); this.held.dy -= py * (s0 - s1); this.held.zoom = z; this.keep(); this.dirty = true; this.onRest(true)
    }
    on('pointerdown', e => { const p = at(e); c.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, { ...p, ox: p.x, oy: p.y }); if (this.fingers.size === 1) this.dragged = false; else this.dragged = true })
    on('pointermove', e => {
      const f = this.fingers.get(e.pointerId), p = at(e); if (!f) { if (e.pointerType === 'mouse') { const h = this.pick(p.x, p.y); c.dataset.over = h && (h.person !== null || h.car !== null) ? 'true' : 'false' } return }
      if (this.fingers.size === 2) { const [a, b] = [...this.fingers.entries()].map(([id, v]) => id === e.pointerId ? p : v), [u, v] = [...this.fingers.values()], s = this.aim.scale * this.held.zoom; zoom(Math.hypot(u.x - v.x, u.y - v.y) / Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); this.held.dx -= ((a.x + b.x) - (u.x + v.x)) / 2 * s; this.held.dy += ((a.y + b.y) - (u.y + v.y)) / 2 * s; this.keep() }
      else { if (!this.dragged && Math.hypot(p.x - f.ox, p.y - f.oy) > 6) this.dragged = true; if (this.dragged) { const s = this.aim.scale * this.held.zoom; if (this.held.zoom < .8) { this.held.dx -= (p.x - f.x) * s; this.held.dy += (p.y - f.y) * s; this.keep() } else { this.held.yaw = clamp(this.held.yaw - (p.x - f.x) * .0022, -.62, .62); this.held.pitch = clamp(this.held.pitch + (p.y - f.y) * .0018, -.16, .42) } this.onRest(true) } }
      f.x = p.x; f.y = p.y; this.dirty = true
    })
    const up = (e: PointerEvent) => { const f = this.fingers.get(e.pointerId); this.fingers.delete(e.pointerId); if (f && !this.dragged && e.type === 'pointerup' && !this.fingers.size) { const p = at(e); this.onTap(this.pick(p.x, p.y, e.pointerType !== 'mouse') ?? { tower: 0, person: null, car: null, floor: null }) } }
    on('pointerup', up); on('pointercancel', up); on('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0016), at(e)) }, { passive: false })
  }
  private keep() { const h = this.held, a = this.aim; h.dx = clamp(a.x + h.dx, -18, 15) - a.x; h.dy = clamp(a.y + h.dy, 0, 32) - a.y; if (h.zoom >= 1) { h.dx *= .6; h.dy *= .6 } }

  /** Page position of a place in the building, in pixels. */
  project(tower: number, x: number, y: number, z: number) { const v = this.spot.set(x, y, z).project(this.camera), l = this.look ?? this.aim; return { x: this.at(tower, l) + v.x * this.width / 2, y: l.sy - v.y * this.height / 2 } }
  private spot = new T.Vector3()
  private towerAt(x: number) { return this.towers.length > 1 && x >= this.port(1).x ? 1 : 0 }
  pick(x: number, y: number, thumb = false): Hit | null {
    const tower = this.towerAt(x), t = this.towers[tower]; if (!t?.run) return null
    const px = 1 / (this.look ?? this.aim).scale; let best = thumb ? 22 : 13, person: number | null = null
    for (const a of t.actors) { if (!a.track.person) continue; const p = this.project(tower, a.x, a.y + .9, a.z), d = Math.max(0, Math.abs(p.x - x) - .22 * px) + Math.max(0, Math.abs(p.y - y) - .8 * px); if (d < best) { best = d; person = a.track.id } }
    let car: number | null = null; t.cars.forEach((c, i) => { const a = this.project(tower, [-2.9, 0, 2.9][i] - 1.15, c.y - .1, -4), b = this.project(tower, [-2.9, 0, 2.9][i] + 1.15, c.y + 2.5, -4), m = thumb ? 8 : 2; if (x > a.x - m && x < b.x + m && y > b.y - m && y < a.y + m) car = i })
    const base = LEVELS.findIndex((v, i) => { const a = this.project(tower, 0, v, 0).y, b = this.project(tower, 0, (LEVELS[i + 1] ?? 30.2), 0).y; return y <= a && y > b })
    return { tower, person, car, floor: base < 0 ? null : base + 1 }
  }

  // ---- the frame
  private run_ = (now: number) => {
    this.raf = requestWorldFrame(this.run_); const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : 1 / 60; this.last = now; if (!this.ready || document.hidden) return
    if (this.fine.tick(dt)) this.resize(); this.age += dt; this.slow += (strain(dt) - this.slow) * .04
    // Fewer pixels when the frames come slowly.
    if (this.age > 3 && this.slow > 1 / 44 && this.scale > .55 && !this.fine.on) { this.scale *= .86; this.slow = 1 / 60; this.age = 1; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    if (!this.towers.length) return
    if (this.playing && this.runs.length) {
      // With reduced motion the morning goes by in stills.
      let go = dt * this.pace; if (this.still) { this.pause += dt; go = 0; if (this.pause > .7) { go = this.pause * this.pace; this.pause = 0; this.towers.forEach(t => { t.jumped = true }) } }
      this.time += go; if (this.time >= this.until) { if (this.loop) this.seek(this.from); else { this.time = this.until; this.playing = false; this.onEnd() } } this.dirty = true
    }
    const k = this.still ? 1 : 1 - Math.exp(-dt * this.ease), h = this.still ? 1 : 1 - Math.exp(-dt * 12), l = this.look ??= { ...this.aim }
    for (const key of ['x', 'y', 'sx', 'sy', 'sx2'] as const) l[key] += (this.aim[key] - l[key]) * k; l.scale *= (this.aim.scale / l.scale) ** k
    for (const key of ['yaw', 'pitch', 'zoom', 'dx', 'dy'] as const) this.hand[key] += (this.held[key] - this.hand[key]) * h
    this.draw(this.still ? 0 : dt)
    this.told += dt; if (this.told > .1) { this.told = 0; this.onTime(this.time) }
  }
  /** One camera for both buildings, as if each stood in the middle of the page; every strip then shows its own part of that picture. */
  private place() {
    const c = this.camera, l = this.look!, a = this.hand, h = this.height, scale = l.scale * a.zoom, far = scale * h / 2 / HALF, yaw = a.yaw, pitch = a.pitch + .012, x = l.x + a.dx, y = l.y + a.dy, mid = -2.2
    c.clearViewOffset(); c.aspect = this.width / h; c.near = Math.max(1, far * .12); c.far = far + 1000; c.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, mid + Math.cos(yaw) * Math.cos(pitch) * far); c.lookAt(x, y, mid); c.updateProjectionMatrix(); c.updateMatrixWorld()
  }
  private draw(dt: number) {
    const r = this.renderer, n = this.towers.length, h = this.height, l = this.look!; this.dirty = false
    if (!this.solidDone) { const s = new T.Scene(); s.add(this.towers[0].building.shadow); r.setRenderTarget(this.solid); r.clear(); r.render(s, this.sun); s.clear(); this.solidDone = true }
    this.towers.forEach((t, i) => {
      t.people.fine = !this.small && (l.scale * this.hand.zoom < .034 || n === 1); t.step(this.time, this.pace, dt, this.still)
      r.setRenderTarget(t.folk); r.clear(); r.render(t.shade, this.sun); r.setRenderTarget(null)
      const { x, w } = this.port(i); this.place(); this.camera.setViewOffset(this.width, h, this.width / 2 - this.at(i, l) + x, h / 2 - l.sy, w, h); this.camera.updateProjectionMatrix()
      r.setViewport(x, 0, w, h); r.setScissor(x, 0, w, h); r.setScissorTest(true); r.clear(); r.render(t.scene, this.camera)
    })
    this.place() // the whole picture again, for everything that is placed on it
    r.setScissorTest(false); this.fine.show(r)
    for (const [el, a] of this.anchors) { const at = this.where(a); if (!at) { el.style.visibility = 'hidden'; continue } el.style.visibility = ''; el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)` }
  }
  where(a: Anchor) {
    const t = this.towers[a.tower]; if (!t) return null; if (a.at) return this.project(a.tower, ...a.at)
    if (a.car !== undefined) return t.cars[a.car] ? this.project(a.tower, [-2.9, 0, 2.9][a.car], t.cars[a.car].y + (a.dy ?? 1.2), -3.9) : null
    const who = t.actors.find(x => x.track.id === a.person); return who && who.alpha > .3 ? this.project(a.tower, who.x, who.y + (a.dy ?? 1.95) - (who.seated ? .45 : 0), who.z) : null
  }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', .92) }
  dispose() { this.gone = true; cancelWorldFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); this.towers.forEach(t => t.dispose()); this.solid?.dispose(); this.renderer.dispose() }
}
