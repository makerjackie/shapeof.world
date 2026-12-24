/** Runs the picture: which act is on, where the eye is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Bench, SLAB } from './bench'
import { Faults, type Face } from './faults'
import { skyGlsl, SUN, surroundings } from './light'
import { HEAPS } from './numbers'
import { OldPhones } from './old'
import { Quarry, type RockTable } from './quarry'
import { PARTS, Phone, type PartName } from './phone'
import { glassCoat, Screen, touchCoat } from './screen'
import { Stage } from './stage'
import type { PartId, PullId, RockId } from './words'

export type ModeId = 'open' | 'pull' | 'weigh' | 'rock'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** The big title is on screen, on the left. */
  opening: boolean
  /** 0 whole, 1 taken apart. While `intro` is on, the phone opens by itself. */
  apart: number
  intro: boolean
  part: PartId | null
  pull: PullId
  gone: boolean
  /** How far along the slab, 0 all of it, 1 the grain of gold. */
  walk: number
  playing: boolean
  rock: RockId
  hand: Hand
  still: boolean
}
export type Files = { phone: string; paint: string; rocks: string; skin: string; one: string; row: string; heaps: string; table: RockTable }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c) }, LENS = Math.tan(13 * Math.PI / 180)

/** How far each thing travels when the phone comes apart, in centimetres, when it starts and stops, and whether it goes with the screen when the phone is opened like a book. */
const LAYERS: Record<PartName, { to: [number, number, number]; from?: number; until?: number; turn?: [number, number, number]; front?: true }> = {
  glass: { to: [0, 0, 13.6], front: true }, border: { to: [0, 0, 13.6], front: true }, touch: { to: [0, 0, 11.6], front: true }, screen: { to: [0, 0, 9.6], front: true }, oled: { to: [0, 0, 9.6], front: true }, frame: { to: [0, 0, 5.6], front: true },
  screws: { to: [0, 0, 2.6], from: 0.2 }, cable: { to: [0, 0, 1.0], from: 0.25 }, shield: { to: [0, 0, 2.5], from: 0.3 }, board: { to: [0, 0, 0] }, chips: { to: [0, 0, 0] }, bits: { to: [0, 0, 0] }, port: { to: [0, 0, 0] }, battery: { to: [0, 0, -.6], from: 0.1 },
  speaker: { to: [0, 0, 0] }, speakercone: { to: [0, 0, 0.9], from: 0.4 }, motor: { to: [0, 0, 0] }, mass: { to: [0, 0, 0.65], from: 0.4 }, motorlid: { to: [0, 0, 1.3], from: 0.35 }, camera: { to: [0, 0, 2.0], from: 0.2, turn: [0, Math.PI, 0] }, lens: { to: [0, 0, 2.9], from: 0.3, turn: [0, Math.PI, 0] },
  coil: { to: [0, 0, -4.4] }, back: { to: [0, 0, -7.6] },
}
/** What a tap on a part is about. */
const ABOUT: Record<PartName, PartId> = { glass: 'glass', border: 'glass', touch: 'touch', screen: 'screen', oled: 'screen', frame: 'frame', battery: 'battery', board: 'board', chips: 'chip', bits: 'board', shield: 'board', camera: 'magnet', lens: 'magnet', motor: 'magnet', mass: 'magnet', motorlid: 'magnet', speaker: 'magnet', speakercone: 'magnet', port: 'board', cable: 'board', coil: 'coil', back: 'back', screws: 'frame' }
const LIT = PARTS.reduce((all, n) => { (all[ABOUT[n]] ??= []).push(n); return all }, {} as Record<PartId, PartName[]>)
/** Where an element's little square is tied to the phone, and on which side it stands: over or under a wide picture, left or right of a tall one. */
const TIES: { id: PartId; part: PartName; at: [number, number, number]; low?: true; left?: true }[] = [
  { id: 'glass', part: 'glass', at: [2.4, 7.4, .4] }, { id: 'touch', part: 'touch', at: [2.0, 7.2, .32] }, { id: 'screen', part: 'screen', at: [1.6, 7.2, .3] }, { id: 'frame', part: 'frame', at: [-.4, 7.5, 0] },
  { id: 'chip', part: 'chips', at: [2.88, 5.9, .15], left: true }, { id: 'board', part: 'board', at: [-2.7, 6.9, .05], left: true }, { id: 'magnet', part: 'motorlid', at: [2.22, -6.1, .1], low: true, left: true }, { id: 'battery', part: 'battery', at: [-1.4, -4.1, .1], low: true, left: true }, { id: 'coil', part: 'coil', at: [-2.4, -3.2, -.27], low: true, left: true },
]
type View = { x: number; y: number; z: number; yaw: number; pitch: number; reach: number; sx: number; sy: number; rx: number; ry: number; rz: number; ryaw: number; rpitch: number; book: number }
const HOME = new T.Vector3(-6, 0, -74)

export class Theatre {
  readonly stage: Stage
  readonly phone = new Phone()
  readonly screen = new Screen()
  readonly quarry: Quarry
  readonly bench: Bench
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(26, 1, 3, 80000)
  faults?: Faults
  onTick: (delta: number) => void = () => {}
  onPick: (part: PartId | null) => void = () => {}
  ready = false
  /** The place on the slab the eye is at: 0 is all of it. */
  stop = 0
  private old: OldPhones
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private before = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private seconds = 0
  private moved = 0
  private key = ''
  private closed = false
  private light: boolean
  private env: T.WebGLRenderTarget
  readonly rig = new T.Group()
  private watch: ResizeObserver
  private stopHands: () => void
  private sky: T.Mesh
  private v?: View
  private sorted = 0
  private grown = 1
  private front = new T.Vector3()
  private rear = new T.Vector3()
  private lumpTo = new T.Vector3()
  private words: Face = { caller: '', calling: '', missed: '', lost: '', charging: '' }

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live, private marks: ReadonlyMap<string, HTMLElement>) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600; const fine = !this.light
    this.stage = new Stage(canvas, 4); this.stage.fade = 0
    this.env = surroundings(this.stage.gl); const env = this.env.texture; this.scene.environment = env
    const sun = new T.DirectionalLight(0xffb27a, 3.4); sun.position.copy(SUN).multiplyScalar(100); const fill = new T.DirectionalLight(0xfff4ea, 2.0); fill.position.set(-60, 70, 80); this.scene.add(sun, fill)
    this.sky = new T.Mesh(new T.SphereGeometry(70000, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vD;${skyGlsl} void main() { vec3 d = normalize(vD); gl_FragColor = vec4(d.y > 0. ? skyAt(d) : mix(airAt(vec3(d.x, 0., d.z)) * .55, vec3(.05, .035, .03), smoothstep(0., -.2, d.y)), 1.); }` }))
    this.quarry = new Quarry(fine); this.quarry.heap.position.copy(HOME); this.bench = new Bench(this.quarry, env, fine); this.old = new OldPhones(this.quarry, env); this.sky.frustumCulled = false; this.scene.add(this.sky, this.quarry.group, this.bench.group, this.old.group, this.rig); this.rig.add(this.phone.group)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    void this.bench.open(files.heaps).catch(() => {})
    void Promise.all([this.phone.open(files.phone, files.paint, fine), this.quarry.open(files, files.table, fine)]).then(() => {
      if (this.closed) return; const p = this.phone.parts, glass = glassCoat(env); p.screen.mesh.material = this.screen.material; p.glass.mesh.material = glass; p.glass.mesh.renderOrder = 5; p.touch.mesh.material = touchCoat(); p.touch.mesh.renderOrder = 4
      this.faults = new Faults(this.phone, this.screen, glass, env); this.faults.words = this.words; this.phone.group.add(this.faults.group); this.ready = true
    })
    this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  name(words: Face) { this.words = words; if (this.faults) this.faults.words = words }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  get short() { return this.tall <= 510 && this.wide > this.tall }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.light ? 1.4e6 : 2.9e6) * this.quality; this.stage.resize(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1.25, 2), Math.sqrt(budget / (box.width * box.height))))
    this.camera.aspect = box.width / box.height
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    this.slow = mix(this.slow || delta, delta, 0.05); this.counted++
    // A machine that cannot keep up gets a softer picture instead of a jerky one. If that does not help, the sharp picture comes back.
    if (this.counted > 90 && this.stage.fade > 0.99) {
      if (this.before && this.slow > this.before * 0.92) { this.quality /= 0.75; this.before = 0; this.counted = -1500; this.fit() }
      else if (this.slow > 0.0215 && this.quality > 0.45) { this.before = this.slow; this.quality *= 0.75; this.counted = 0; this.slow = 0; this.fit() }
    }
    this.onTick(delta); this.seconds += delta; this.stage.fade = Math.min(1, this.stage.fade + (this.ready ? delta * 1.6 : 0)); this.paint(delta)
  }

  /** With the words and buttons hidden there is nothing to make room for: the picture moves to the middle and fills the page. */
  private aim(): View {
    const v = this.goal(), bare = !!this.host.closest('[data-overlays-hidden="true"]'); this.stage.edge = bare ? 0.62 : 0; if (!bare) return v; const { mode, opening } = this.live
    v.sx = 0; v.sy = mode === 'open' ? 0 : v.sy * 0.4; if (mode === 'open') v.reach *= this.narrow ? (opening ? 0.95 : 1.14) : 0.86; return v
  }
  /** Where the eye and the phone belong right now. */
  private goal(): View {
    const { live: l, narrow, short } = this, h = l.hand, A = this.wide / this.tall, fit = (half: number) => half / A
    if (l.mode === 'open') {
      const beside = l.opening && !narrow, card = !!l.part && !narrow && !l.opening // the card stands on the right, so the phone steps aside
      return narrow ? { x: 0, y: 24, z: 0, yaw: 0, pitch: 0.12, reach: Math.max(17, mix(fit(6.4), fit(9.6), l.apart)) * (l.opening ? 1.2 : 1) / h.zoom, sx: 0, sy: l.opening ? 0.155 : 0.045, rx: 0, ry: 24, rz: 0, ryaw: mix(0.42, 0.66, l.apart) + h.yaw, rpitch: mix(-0.10, -0.98, l.apart) + h.pitch, book: 0 }
        : { x: 0, y: 24, z: 0, yaw: 0, pitch: 0.012, reach: (short ? 12.6 : card ? 13.8 : beside ? 12.5 : 12) / h.zoom, sx: beside ? 0.165 : card ? 0.005 : 0.10, sy: beside ? 0 : card ? -0.045 : -0.03, rx: 0, ry: 24, rz: 0, ryaw: mix(0.42, 0.80, l.apart) + h.yaw, rpitch: 0.10 + h.pitch, book: 0 }
    }
    if (l.mode === 'pull') {
      const single = l.pull === 'in' || l.pull === 'ir' || l.pull === 'k', yaw = single ? 0.16 : 0.10
      if (l.pull === 'sn' && !narrow) return { x: 0.5, y: 26, z: 0, yaw: 0, pitch: 0.012, reach: 8.4 / h.zoom, sx: 0.085, sy: 0.03, rx: 0, ry: 24, rz: 0, ryaw: yaw + h.yaw, rpitch: -0.03 + h.pitch, book: 1 }
      return { x: 0, y: 24, z: 0, yaw: 0, pitch: 0.012, reach: (narrow ? fit(8.7) : short ? 10.4 : 11.2) / h.zoom, sx: narrow ? 0 : short ? 0.04 : 0.085, sy: narrow ? 0.052 : l.pull === 'co' ? -0.02 : 0.015, rx: 0, ry: 24, rz: 0, ryaw: yaw + h.yaw, rpitch: -0.03 + h.pitch, book: single ? 0 : 1 }
    }
    if (l.mode === 'weigh') {
      const { stops, half } = this.bench, n = HEAPS.length, f = clamp(l.walk) * n, i = Math.floor(f), k = ease((f - i - 0.22) / 0.56), last = n
      const at = (j: number): [number, number, number, number, number] => { if (j <= 0 || !stops.length) return [0, 0.4, narrow ? 1.6 : 0.9, (narrow ? Math.max(half.y * 1.36, fit(half.x * 1.16)) : Math.max(half.y * 1.02, fit(half.x * 1.36))), narrow ? 0.86 : 0.70]; const s = stops[Math.min(j, last) - 1], end = j >= last; return [s.at.x + (end ? 0.07 : 0), s.tall * 0.35, s.at.z + (end ? -0.03 : 0), end ? (narrow ? fit(0.72) : 0.62) : Math.max(narrow ? fit(s.reach * 1.5) : s.reach * 1.75, 0.42), end ? 0.5 : 0.44] }
      const a = at(i), b = at(Math.min(last, i + 1)), reach = Math.exp(mix(Math.log(a[3]), Math.log(b[3]), k)) / h.zoom; this.stop = Math.round(f)
      return { x: SLAB.x + mix(a[0], b[0], k), y: SLAB.y + mix(a[1], b[1], k), z: SLAB.z + mix(a[2], b[2], k), yaw: h.yaw * 0.6 + (narrow ? 0 : -0.12), pitch: clamp(mix(a[4], b[4], k) + h.pitch * 0.6, 0.12, 1.3), reach, sx: narrow ? 0 : 0.13, sy: narrow ? mix(0.025, 0.075, clamp(l.walk * n)) : -0.02, rx: SLAB.x + (narrow ? 0 : half.x - 5.2), ry: SLAB.y + 0.42, rz: SLAB.z + (narrow ? -half.y - 70 : -1), ryaw: -0.10, rpitch: -Math.PI / 2, book: 0 }
    }
    const phone = { rx: narrow ? 17 : 25, ry: 7.42, rz: -26, ryaw: -0.18, rpitch: -0.16, book: 0 }, turn = h.yaw * 0.6, tip = (p: number) => clamp(p + h.pitch * 0.6, 0.02, 1.3)
    if (l.rock === 'one') return { ...phone, x: narrow ? 2 : 2, y: 13, z: -62, yaw: turn - 0.10, pitch: tip(0.11), reach: (narrow ? fit(41) : 34) / h.zoom, sx: narrow ? 0 : 0.10, sy: narrow ? 0.10 : 0.05 }
    if (l.rock === 'sort') return { ...phone, rx: narrow ? -84 : -90, rz: narrow ? -28 : -38, x: narrow ? -78 : -46, y: 12, z: -70, yaw: turn + (narrow ? -0.95 : -0.62), pitch: tip(narrow ? 0.24 : 0.135), reach: (narrow ? fit(42) : 50) / h.zoom, sx: narrow ? 0 : 0.14, sy: narrow ? 0.06 : 0.07 }
    return { ...phone, rx: 34, rz: narrow ? 30 : 6, x: narrow ? 4 : 10, y: 26, z: -40, yaw: turn - 0.05, pitch: tip(narrow ? 0.17 : 0.10), reach: (narrow ? fit(66) : 70) / h.zoom, sx: narrow ? 0 : 0.10, sy: narrow ? 0.12 : 0.07 }
  }
  /** Puts every layer where the slider wants it. */
  private spread(apart: number, book: number) {
    this.front.set(-3.95 * book, 0, 0.3 * book); this.rear.set(3.95 * book, 0, 0)
    for (const [name, l] of Object.entries(LAYERS) as [PartName, (typeof LAYERS)[PartName]][]) {
      const p = this.phone.parts[name]; if (!p) continue; const k = ease((apart - (l.from ?? 0)) / ((l.until ?? 1) - (l.from ?? 0))), m = p.mesh, side = l.front ? this.front : this.rear
      m.position.set(l.to[0] * k, l.to[1] * k, l.to[2] * k).add(side); m.rotation.set(0, 0, 0); if (l.turn) { const c = this.phone.parts.camera.middle; m.rotation.set(0, l.turn[1] * k, 0); m.position.x += c.x - Math.cos(l.turn[1] * k) * c.x; m.position.z += Math.sin(l.turn[1] * k) * c.x }
    }
  }
  private paint(delta: number) {
    const { live: l, camera: c, quarry: q, stage, narrow } = this, gl = stage.gl; this.screen.step(l.still ? 0 : delta); if (!this.ready) return
    if (l.mode === 'weigh') this.bench.lay(narrow)
    const key = `${l.mode}`, goal = this.aim(); if (key !== this.key) { if (this.key && (key === 'weigh' || this.key === 'weigh' || l.still)) { stage.cut(); this.v = undefined } this.key = key; this.moved = 0; if (l.mode !== 'pull') this.faults?.rest() }
    stage.keep = Math.max(0, stage.keep - delta / 0.6); this.moved += delta
    // The eye follows softly: it starts slowly, then settles.
    const v = this.v ??= { ...goal }, rate = l.still ? 1 : 1 - Math.exp(-delta * (l.mode === 'weigh' ? 7 : 3.4) * Math.min(1, 0.12 + this.moved * 1.3)); for (const k of Object.keys(goal) as (keyof View)[]) v[k] = k === 'reach' ? Math.exp(mix(Math.log(v[k]), Math.log(goal[k]), rate)) : mix(v[k], goal[k], rate)
    const apart = l.mode === 'open' ? l.apart : 0; this.now = l.still ? apart : mix(this.now, apart, 1 - Math.exp(-delta * 9))
    this.spread(this.now, v.book); const g = this.rig; g.position.set(v.rx, v.ry, v.rz); this.phone.group.position.set(0, 0, -3 * this.now); this.phone.group.rotation.set(0, 0, 0); g.rotation.set(v.rpitch, v.ryaw + (l.still || l.mode === 'weigh' || l.mode === 'rock' ? 0 : Math.sin(this.seconds * 0.4) * 0.025), 0, 'YXZ')
    { const m = this.phone.parts.touch.mesh.material as T.ShaderMaterial; m.uniforms.uOn.value = 0.18 + 0.82 * this.now }
    if (l.mode === 'open') { g.position.y += l.still ? 0 : Math.sin(this.seconds * 0.7) * 0.12; for (const [id, names] of Object.entries(LIT) as [PartId, PartName[]][]) for (const n of names) { const u = this.phone.coats.get(n)?.marks.uLit; if (u) u.value = mix(u.value, l.part === id ? 0.55 : 0, 1 - Math.exp(-delta * 8)) } }
    if (l.mode === 'pull' && this.faults) { const single = v.book < 0.5; this.lumpTo.set(narrow ? -2.6 : single ? 7.2 : l.pull === 'sn' ? 8.3 : this.short ? 9.2 : 10.4, narrow ? -9.4 : 3.2, 0.6); this.faults.step(delta, l.pull, l.gone, this.lumpTo, this.front, this.rear, gl.domElement.height / LENS / 2, l.still) }

    // Stones: one heap, or sorted by the metal they were dug for, or a heap of plain gold ore.
    const sort = l.mode === 'rock' && l.rock === 'sort' ? 1 : 0, big = l.mode === 'rock' && l.rock === 'old' ? 2 : 1; this.sorted = l.still ? sort : clamp(this.sorted + Math.sign(sort - this.sorted) * delta / 2.6); if (Math.abs(this.sorted - sort) < 0.01) this.sorted = sort; this.grown = l.still ? big : mix(this.grown, big, 1 - Math.exp(-delta * 3)); if (Math.abs(this.grown - big) < 0.002) this.grown = big
    const s = q.set; s.uSort.value = this.sorted; s.uName.value = Math.max(ease(this.sorted * 1.4 - 0.3), (this.grown - 1) * 0.0); s.uBig.value = 10 * this.grown; q.heap.scale.setScalar(this.grown); q.heap.position.set(HOME.x - (narrow ? 8 : 62) * (this.grown - 1), 0, HOME.z - (narrow ? 60 : 26) * (this.grown - 1)); this.old.group.visible = this.grown > 1.02; this.old.group.position.set(narrow ? 2 : 58, 0, (narrow ? 22 : -34) - (narrow ? 0 : 90) * (2 - this.grown)); this.bench.group.visible = l.mode === 'weigh'

    // The camera.
    const far = v.reach / LENS, cp = Math.cos(v.pitch); c.position.set(v.x + Math.sin(v.yaw) * cp * far, v.y + Math.sin(v.pitch) * far, v.z + Math.cos(v.yaw) * cp * far); c.position.y = Math.max(c.position.y, 1); c.lookAt(v.x, v.y, v.z); c.near = Math.max(0.05, far * 0.04); c.setViewOffset(this.wide, this.tall, -v.sx * this.wide, -v.sy * this.tall, this.wide, this.tall); c.updateProjectionMatrix(); c.updateMatrixWorld()
    film({ live: l, theatre: this, camera: c, delta })

    // The sun's shadows, drawn again only when something moved.
    const b = q.block; b.visible = this.now < 0.3 && v.book < 0.3; b.position.copy(g.position); b.quaternion.setFromEuler(g.rotation); const pose = [v.rx, v.ry, v.rz].map(n => n.toFixed(0)).join()
    if (l.mode === 'weigh') { const r = 2 ** (Math.ceil(Math.log2(Math.max(0.5, v.reach) * 2.4) * 1) / 1), step = r * 0.35, mx = Math.round(v.x / step) * step, mz = Math.round(v.z / step) * step; q.shadows(gl, new T.Vector3(mx, SLAB.y, mz), r, `w${r}${mx}${mz}${narrow}${pose}`, [this.bench.casters]) }
    else if (this.old.group.visible) q.shadows(gl, new T.Vector3(0, 0, -60), 175, `o${this.grown.toFixed(3)}${pose}`, [this.old.group])
    else { const spread = this.sorted > 0; q.shadows(gl, q.heap.position, spread ? 150 : 62, `h${this.sorted.toFixed(3)}${b.visible ? pose : ''}`) }
    gl.setRenderTarget(stage.light); gl.clear(); gl.render(this.scene, c); stage.show(); this.label()
  }
  private now = 0
  private p = new T.Vector3()
  /** Pixels on the page of a place in the pit. */
  private spot(at: T.Vector3) { const p = this.p.copy(at).project(this.camera); return [(p.x * 0.5 + 0.5) * this.wide, (0.5 - p.y * 0.5) * this.tall, p.z] as const }
  private put(id: string, x: number, y: number, on: number, tie?: readonly [number, number]) {
    const el = this.marks.get(id); if (!el) return; const show = on * (this.stage.fade > 0.6 ? 1 : 0) * (this.stage.keep < 0.3 ? 1 : 0); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; el.style.opacity = show.toFixed(2); el.style.visibility = show > 0.02 ? 'visible' : 'hidden'
    if (tie) { const line = el.querySelector<HTMLElement>('i'); if (line) { const dx = tie[0] - x, dy = tie[1] - y; line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`; line.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)` } }
  }
  /** Names and little squares that ride along with the picture. */
  private label() {
    const { live: l, narrow, wide, tall } = this, v = this.v!, w = new T.Vector3()
    if (l.mode === 'open') {
      const on = l.opening && narrow ? 0 : ease((this.now - 0.55) / 0.35), ties = TIES.map(t => { const [x, y] = this.spot(this.phone.parts[t.part].mesh.localToWorld(w.set(...t.at))); return { ...t, x, y, to: 0 } }), step = narrow ? 47 : this.short ? 40 : 50
      for (const group of narrow ? [ties.filter(t => t.left), ties.filter(t => !t.left)] : [ties.filter(t => t.low), ties.filter(t => !t.low)]) {
        const along = narrow ? 'y' : 'x'; group.sort((a, b) => a[along] - b[along]); group.forEach(t => { t.to = t[along] }); for (let n = 0; n < 24; n++) for (let i = 1; i < group.length; i++) { const over = step - (group[i].to - group[i - 1].to); if (over > 0) { group[i].to += over / 2; group[i - 1].to -= over / 2 } }
        if (narrow) { const down = Math.max(0, 226 - group[0].to); if (!group[0].left) for (const t of group) t.to += down }
        const edge = narrow ? (group[0].left ? 30 : wide - 30) : group[0].low ? Math.min(tall - (this.short ? 122 : 178), Math.max(...group.map(t => t.y)) + 44) : Math.max(this.short ? 68 : 92, Math.min(...group.map(t => t.y)) - 46); for (const t of group) this.put(`tile-${t.id}`, narrow ? edge : t.to, narrow ? t.to : edge, on, [t.x, t.y])
      }
    } else if (l.mode === 'pull' && this.faults) { const [x, y] = this.spot(this.phone.group.localToWorld(w.copy(this.faults.lumpAt))); this.put('lump', x, y, ease((this.faults.out - 0.7) / 0.25)) }
    else if (l.mode === 'weigh') this.bench.stops.forEach((s, i) => {
      const near = Math.abs(clamp(l.walk) * HEAPS.length - i - 1), over = this.stop === 0; if (i >= 15 && over) { this.put(`heap-${s.id}`, 0, 0, 0); return }
      const [x, y] = this.spot(w.set(SLAB.x + s.at.x, SLAB.y, SLAB.z + s.at.z + s.reach * 0.95)), size = s.reach / v.reach * tall; this.put(`heap-${s.id}`, x, y + 5, (over || near < 2.6) && size > (narrow ? 22 : 15) && y < tall * (this.short ? 0.74 : 0.86) && y > tall * (narrow ? 0.25 : 0.1) ? 1 : 0)
    })
    else if (l.mode === 'rock') {
      const t = this.quarry.table, h = this.quarry.heap; if (!t) return
      // From the largest heap on; a name that would cover the one before it waits until the view turns.
      let past = -1e4; t.at.forEach((x, i) => { const [a, b] = this.spot(w.set(h.position.x + x * 10, t.reach[i] * 7.4 + 1, h.position.z)), free = a < wide + 24 && a > past + 90; if (free) past = a; this.put(`ore-${i}`, Math.min(a, wide - 50), b - 34, l.rock === 'sort' && free ? ease((this.sorted - 0.8) / 0.2) : 0) })
      const on = l.rock === 'old' ? ease((this.grown - 1.9) / 0.1) : 0; { const [a, b] = this.spot(w.set(h.position.x, 47, h.position.z)); this.put('old-ore', a, b - 34, on) } { const o = this.old.group.position, [a, b] = this.spot(w.set(o.x, 22, o.z)); this.put('old-phones', a, b - 40, on) }
    }
  }
  /** The part under a point of the page. */
  private pick(x: number, y: number) {
    const ray = this.ray(x, y); const seen = ray.intersectObjects(PARTS.map(n => this.phone.parts[n]?.mesh).filter(Boolean), false).find(hit => hit.object.name !== 'border'); return seen ? ABOUT[seen.object.name as PartName] : null
  }
  private ray(x: number, y: number) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2(x / this.wide * 2 - 1, 1 - y / this.tall * 2), this.camera); return r }
  /** Where on the glass a finger lands, 0 to 1 across and up, or nothing. */
  private onGlass(x: number, y: number) {
    const m = this.phone.parts.screen?.mesh; if (!m) return null; const r = this.ray(x, y).ray, into = new T.Matrix4().copy(m.matrixWorld).invert(); r.applyMatrix4(into); const t = (0.305 - r.origin.z) / r.direction.z; if (!(t > 0)) return null
    const u = (r.origin.x + r.direction.x * t) / 6.7 + 0.5, v = (r.origin.y + r.direction.y * t) / 14.5 + 0.5; return u > 0 && u < 1 && v > 0 && v < 1 ? [u, v] as const : null
  }
  snapshot() { this.paint(0); try { return this.canvas.toDataURL('image/jpeg', 0.9) } catch { return null } }
  private hands() {
    const el = this.canvas, down = new Map<number, [number, number]>(); let gap = 0, gone = 0, drawing = false
    const at = (e: PointerEvent) => { const b = this.host.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const }
    const press = (e: PointerEvent) => { down.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); gap = 0; if (down.size === 1) { gone = 0; const l = this.live, on = l.mode === 'pull' && l.pull === 'in' ? this.onGlass(...at(e)) : null; drawing = !!on; if (on) this.faults?.poke(...on) } }
    const move = (e: PointerEvent) => {
      const was = down.get(e.pointerId); if (!was) return; const h = this.live.hand, dx = e.clientX - was[0], dy = e.clientY - was[1]; gone += Math.abs(dx) + Math.abs(dy); down.set(e.pointerId, [e.clientX, e.clientY])
      if (down.size === 1 && drawing) { const on = this.onGlass(...at(e)); if (on) this.faults?.poke(...on) } else if (down.size === 1) { const orbit = this.live.mode === 'weigh' || this.live.mode === 'rock'; h.yaw += dx * 0.007 * (orbit ? -1 : 1); h.pitch = clamp(h.pitch + dy * 0.005, -1.2, 1.2) }
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) h.zoom = clamp(h.zoom * d / gap, 0.6, 3); gap = d }
    }
    const lift = (e: PointerEvent) => { if (down.delete(e.pointerId) && e.type === 'pointerup' && gone < 7 && this.live.mode === 'open' && !this.live.opening && this.ready) this.onPick(this.pick(...at(e))); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); this.live.hand.zoom = clamp(this.live.hand.zoom * Math.exp(-e.deltaY * 0.0012), 0.6, 3) }
    el.addEventListener('pointerdown', press); el.addEventListener('pointermove', move); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', press); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift); el.removeEventListener('wheel', wheel) }
  }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.faults?.dispose(); this.phone.dispose(); this.bench.dispose(); this.old.dispose(); this.quarry.dispose(); this.screen.dispose(); this.env.dispose(); this.stage.dispose() }
}
