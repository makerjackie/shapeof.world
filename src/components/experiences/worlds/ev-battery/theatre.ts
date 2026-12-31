/** Runs the picture: which room is on, where the camera is, what the visitor's hand does. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { DEEP, GAP, Grains, HALF, LAYERS, STACK } from './grains'
import { depthOf, still, viewOf, type Live, type View } from './lab'
import type { Spot } from './labels'
import { EDGE, Lattice, LONG, NM, WIRE } from './lattice'
import { ageing, plugged, stranded, WARM, COLD, flow } from './model'
import { cellAt, moduleAt, Pack } from './pack'
import { incomingAmps } from './recovery'
import { Roll } from './roll'
import { air, clamp, ease, mix, mixAir, Studio, stuff, type Stuff } from './studio'

/** What the camera looks at: a middle, a direction, and how much of the world has to fit into the free part of the page. */
type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; w: number; h: number; /** Half sizes of the thing itself. With them the camera goes exactly as far back as it takes to show all of it. */ half?: [number, number, number]; /** Corners that stick out of that box. */ out?: Array<[number, number, number]> }
/** The free part of the page, as shares of it. */
type Room = { x: number; y: number; w: number; h: number }
type Eye = { x: number; y: number; z: number; yaw: number; pitch: number; away: number; sx: number; sy: number }
export type MarkSet = '' | 'layers' | 'home' | 'move' | 'winter' | 'fast' | 'age'

const FOV = 24, HALF_TAN = Math.tan(FOV * Math.PI / 360)
const AIR = {
  pack: air('#f3f7fa', '#c3ced7', '#ffffff'), roll: air('#fbf7f1', '#dccfc0', '#fffdf8'), grains: air('#f6f3ee', '#cfc8be', '#fffefb'), lattice: air('#f5f8fa', '#ccd6de', '#ffffff'),
  ice: air('#dbeaf4', '#8fb2ca', '#f2f9fd'), gold: air('#fbf3e2', '#dcc08c', '#fffaf0'), old: air('#f1efea', '#c5c0b6', '#fcfbf8'),
}
const KEYS: Array<(d: number, tall: boolean) => Pose> = [
  // The whole car. Its floor hangs a hand above the road, and that is where the battery is.
  (_, tall) => ({ x: .02, y: .56, z: 0, yaw: tall ? .5 : .84, pitch: tall ? .56 : .38, w: 1, h: 1, half: [tall ? 2.12 : 2.32, .66, .88] }),
  (_, tall) => ({ x: tall ? -.1 : -.17, y: .06, z: tall ? .04 : .1, yaw: tall ? .4 : .74, pitch: tall ? .8 : .62, w: 1, h: 1, half: [tall ? .95 : .92, .05, tall ? .56 : .5] }),
  (d, tall) => { const [x, y, z] = moduleAt(Math.min(2, Math.max(d, 1.9))); return { x: x + (tall ? .4 : .02), y: y - .02, z, yaw: tall ? .84 : 1.02, pitch: tall ? .56 : .46, w: 1, h: 1, half: [tall ? .66 : 1.06, .07, .16] } },
  (d) => { const [x, y, z] = cellAt(Math.min(3, Math.max(d, 2.9))); return { x, y: y + .036, z, yaw: 1.13, pitch: .2, w: .068, h: .098 } },
  (_, tall) => { const [x, y, z] = cellAt(3); return { x: x + (tall ? .104 : .11), y: y + .032, z: z + .012, yaw: tall ? 1.08 : 1.3, pitch: tall ? .62 : .58, w: 1, h: 1, half: [tall ? .104 : .122, .036, .036] } },
]
const DIVE = (): Pose => { const [x, y, z] = cellAt(3); return { x: x + .0042, y: y + .0656, z: z + .0032, yaw: 1.3, pitch: .72, w: .0011, h: .0008 } }

export class Theatre {
  readonly studio: Studio
  readonly camera = new T.PerspectiveCamera(FOV, 1, .05, 900)
  private stuff: Stuff
  private _pack?: Pack
  private _roll?: Roll
  private _grains?: Grains
  private _lattice?: Lattice
  /** A white place for the single cell. */
  private table?: T.Scene
  private lamp?: T.DirectionalLight
  private get pack() { if (!this._pack) { this._pack = new Pack(this.stuff, this.light); this.studio.backdrop.into(this._pack.scene) } return this._pack }
  private get roll() { return this._roll ??= new Roll(this.stuff, this.light) }
  private get grains() { if (!this._grains) { this._grains = new Grains(this.stuff, this.light); this.studio.backdrop.into(this._grains.scene) } return this._grains }
  private get lattice() { if (!this._lattice) { this._lattice = new Lattice(this.stuff, this.light); this.studio.backdrop.into(this._lattice.scene) } return this._lattice }

  onTick: (delta: number) => void = () => {}
  onHand: () => void = () => {}
  onFrame: (delta: number) => void = () => {}
  onPanel: (open: boolean) => void = () => {}
  onPlace: (set: MarkSet, spots: Spot[]) => void = () => {}
  /** How wide the picture is where the camera looks, in metres, on the way down. */
  onScale: (metres: number) => void = () => {}
  /** How many ions got home since the page last asked, and how busy the wire is. */
  arrived = 0
  busy = 0
  seconds = 0
  depth: number
  private light: boolean
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private fine = new Fine()
  private wide = 1
  private tall = 1
  private closed = false
  private bare = false
  private panelOpen = false
  private room: Room = { x: .6, y: .5, w: .7, h: .7 }
  /** Where `room` is heading: a title that grows by a line must not jolt the camera. */
  private wanted: Room | null = null
  private eye: Eye | null = null
  private spin = still()
  private view: View | '' = ''
  private turn = 1
  private soft = { charge: 0, temp: WARM, kw: 0, soc: 0, years: 0 }
  private tint = air('#ffffff', '#ffffff', '#ffffff')
  private focus = 1
  private open = 0
  private scale = 0
  private wasDeep = -1
  private warmTimer = 0
  private watch: ResizeObserver
  private overlays?: MutationObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.studio = new Studio(canvas, 4); this.stuff = stuff(this.studio.room)
    this.depth = depthOf(live); this.spin = { ...live.hand }; this.soft = { charge: live.charge, temp: live.temp, kw: 0, soc: plugged(live.minutes).soc, years: live.years }
    this.watch = new ResizeObserver(() => { this.fit(); this.invalidate() }); this.watch.observe(host)
    const page = host.closest('.experience-page')
    if (page) {
      const look = () => {
        // The guide keeps its title even with the other controls hidden.
        this.bare = page.getAttribute('data-overlays-hidden') === 'true' && page.getAttribute('data-guide-autoplay') !== 'true'
        const open = page.getAttribute('data-panel-open') === 'true'; this.layout()
        if (open !== this.panelOpen) { this.panelOpen = open; this.onPanel(open); this.visibility() } else this.invalidate()
      }
      this.overlays = new MutationObserver(look); this.overlays.observe(page, { attributes: true, attributeFilter: ['data-overlays-hidden', 'data-guide-autoplay', 'data-panel-open'] }); look()
    }
    this.stopHands = this.hands(); this.fit()
    this.warmTimer = window.setTimeout(() => void this.warm(), 1500)
    document.addEventListener('visibilitychange', this.visibility); this.invalidate()
  }

  /** A still view needs one frame for a new input, a resize, or a changed name. */
  invalidate() { if (!this.raf && !this.closed && !this.panelOpen && !document.hidden) this.raf = requestAnimationFrame(this.frame) }
  private visibility = () => { this.last = 0; if (document.hidden || this.panelOpen) { cancelAnimationFrame(this.raf); this.raf = 0 } else this.invalidate() }
  private frame = (now: number) => {
    this.raf = 0; if (this.closed || document.hidden || this.panelOpen) return
    this.step(now); if (!this.live.still || this.live.playing || '__film' in globalThis) this.invalidate(); else this.last = 0
  }
  /** Builds the rooms that come next, one at a time, once the first picture is up. */
  private async warm() {
    for (const make of [() => this.pack.scene, () => { const s = this.place(); return s }, () => this.grains.scene, () => this.lattice.scene]) {
      if (this.closed || document.hidden) return
      await this.studio.gl.compileAsync(make(), this.camera).catch(() => {}); await new Promise(r => setTimeout(r, 120))
    }
  }
  /** The table for the single cell. */
  private place() {
    if (!this.table) {
      const s = this.table = new T.Scene(); this.studio.backdrop.into(s)
      const sun = this.lamp = new T.DirectionalLight(0xfff9f0, 2.4); sun.shadow.autoUpdate = false; sun.position.set(-.1, .22, .13); sun.castShadow = true; sun.shadow.mapSize.setScalar(this.light ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .0002
      Object.assign(sun.shadow.camera, { left: -.2, right: .3, top: .2, bottom: -.2, near: .02, far: .7 }); const [x, y, z] = cellAt(3); sun.position.add(new T.Vector3(x + .05, y, z)); sun.target.position.set(x + .05, y, z); s.add(sun, sun.target)
      const floor = new T.Mesh(new T.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: 0x4a3f34, opacity: .36 })); floor.position.set(x, y - .0004, z); floor.receiveShadow = true; s.add(floor)
    }
    return this.table
  }

  get narrow() { return this.wide / this.tall < .99 }
  /** Finds the part of the page that no control covers. */
  layout() {
    this.invalidate(); const root = this.host.parentElement, W = this.wide, H = this.tall
    if (!root || this.bare) { this.wanted = { x: .5, y: .5, w: .92, h: .86 }; return }
    const box = this.host.getBoundingClientRect(), at = (q: string) => { const e = root.querySelector<HTMLElement>(q), r = e?.getBoundingClientRect(); return r && r.width > 2 ? { l: (r.left - box.left) / W, r: (r.right - box.left) / W, t: (r.top - box.top) / H, b: (r.bottom - box.top) / H } : null }
    const title = at('.wk-title'), rail = at('.wk-transport') ?? (this.narrow ? at('.wk-hint') : null) ?? at('.wk-steps'), low = rail ? rail.t - .012 : .86, head = 52 / H, card = at('.wk-card')
    if (this.narrow) { const top = card && card.t < .4 ? card.b + .01 : title ? title.b + .012 : head; const floor = card && card.t >= .4 ? Math.min(low, card.t - .01) : low; this.wanted = { x: .5, y: (top + floor) / 2, w: .97, h: Math.max(.2, floor - top) } }
    else { const left = title ? title.r + .008 : .06, right = card ? card.l - .01 : .985; this.wanted = { x: (left + right) / 2, y: (head + low) / 2 + .005, w: Math.max(.25, right - left), h: low - head } }
  }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; this.layout(); const budget = (this.light ? 1.5e6 : 3.1e6) * this.quality
    this.studio.resize(box.width, box.height, this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))))
  }
  private step(now: number) {
    const delta = this.last ? Math.min(.1, (now - this.last) / 1000) : 1 / 60; if (delta <= 0) return
    if (this.last) {
      if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
      this.slow = mix(this.slow || strain(delta), strain(delta), .05)
      if (++this.counted > 90 && this.slow > .0225 && this.quality > .3) { if (this.studio.soft && this.quality < .8) this.studio.soft = false; else this.quality *= .72; this.counted = 0; this.slow = 0; this.fit() }
    }
    this.last = now; this.onTick(delta); this.paint(delta); this.fine.show(this.studio.gl); this.onFrame(delta)
  }

  /** The camera for a pose, in the free part of the page. */
  private aim(p: Pose, room = this.room): Eye {
    const aspect = this.wide / this.tall; if (p.half) return this.whole(p, p.half, room, p.out); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, away: Math.max(p.w / (2 * HALF_TAN * aspect * room.w), p.h / (2 * HALF_TAN * room.h)), sx: room.x * 2 - 1, sy: 1 - room.y * 2 }
  }
  /** The nearest camera that still sees every corner of a box inside the free part of the page. */
  private whole({ x, y, z, yaw, pitch }: Pose, [hx, hy, hz]: [number, number, number], room: Room, out: Array<[number, number, number]> = []): Eye {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), tan = HALF_TAN * this.wide / this.tall, points: Array<[number, number, number]> = []
    const add = (a: number, b: number, c: number) => points.push([a * sy - c * cy, -a * sp * cy + b * cp - c * sp * sy, a * cy * cp + b * sp + c * sy * cp]); for (const a of [-hx, hx]) for (const b of [-hy, hy]) for (const c of [-hz, hz]) add(a, b, c); for (const p of out) add(...p)
    let away = 4 * Math.hypot(hx, hy, hz) / Math.min(1, this.wide / this.tall), u = 0, v = 0
    for (let k = 0; k < 9; k++) {
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity; for (const [px, py, deep] of points) { const d = Math.max(away * .1, away - deep), qx = (px - u) / d, qy = (py - v) / d; l = Math.min(l, qx); r = Math.max(r, qx); b = Math.min(b, qy); t = Math.max(t, qy) }
      u += (l + r) / 2 * away; v += (b + t) / 2 * away; away *= Math.max((r - l) / 2 / (tan * room.w), (t - b) / 2 / (HALF_TAN * room.h))
    }
    return { x: x + u * sy - v * sp * cy, y: y + v * cp, z: z - u * cy - v * sp * sy, yaw, pitch, away, sx: room.x * 2 - 1, sy: 1 - room.y * 2 }
  }
  /** From one place to a much smaller one: every second brings the camera nearer by the same factor. */
  private between(a: Eye, b: Eye, t: number): Eye {
    const near = b.away / a.away, w = Math.abs(near - 1) < .02 ? t : (1 - near ** t) / (1 - near), s = t * t * (3 - 2 * t)
    return { x: mix(a.x, b.x, w), y: mix(a.y, b.y, w), z: mix(a.z, b.z, w), yaw: mix(a.yaw, b.yaw, s), pitch: mix(a.pitch, b.pitch, s), away: a.away * near ** t, sx: mix(a.sx, b.sx, s), sy: mix(a.sy, b.sy, s) }
  }
  private look(e: Eye, hand = 1, near = .04) {
    const c = this.camera, s = this.spin, away = e.away / s.zoom, yaw = e.yaw + s.yaw * hand, pitch = clamp(e.pitch + s.pitch * hand, -.1, 1.45); c.aspect = this.wide / this.tall; c.near = away * near; c.far = away * 14
    c.position.set(e.x + Math.cos(yaw) * Math.cos(pitch) * away, e.y + Math.sin(pitch) * away, e.z + Math.sin(yaw) * Math.cos(pitch) * away); c.lookAt(e.x, e.y, e.z); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -e.sx; c.projectionMatrix.elements[9] = -e.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); this.focus = away
  }

  private paint(delta: number) {
    if (this.closed) return
    const l = this.live, quick = l.still, view = viewOf(l), k = (rate: number) => quick ? 1 : 1 - Math.exp(-delta * rate); this.seconds += quick ? 0 : delta
    if (this.wanted) { const q = this.view && delta ? k(5) : 1; for (const key of ['x', 'y', 'w', 'h'] as const) this.room[key] = mix(this.room[key], this.wanted[key], q) }
    const s = this.spin, e = k(10); s.yaw = mix(s.yaw, l.hand.yaw, e); s.pitch = mix(s.pitch, l.hand.pitch, e); s.zoom = mix(s.zoom, l.hand.zoom, e)
    // Going deeper has its own clock: lifting a car off and unrolling a foil take the time they take.
    const goal = depthOf(l), far = Math.abs(goal - this.depth)
    if (view === 'dive' && (this.view !== 'dive' || far > 1.6) && (this.view !== '' || quick)) { if (this.view) { this.studio.keep(); this.turn = 0 } this.depth = goal; this.eye = null }
    else if (view !== this.view && this.view) { this.studio.keep(); this.turn = 0; this.eye = null }
    this.view = view; if (view === 'dive') this.depth = quick ? goal : l.held ? mix(this.depth, goal, k(9)) : this.depth + clamp(goal - this.depth, -delta * .95, delta * .62) * Math.min(1, .25 + far * 5); else this.depth = goal
    this.turn = quick ? 1 : Math.min(1, this.turn + delta / .5)
    const soft = this.soft; soft.charge = mix(soft.charge, l.charge, k(9)); soft.temp = mix(soft.temp, l.temp, k(6)); soft.years = mix(soft.years, l.years, k(7)); const at = plugged(l.minutes); soft.kw = mix(soft.kw, at.kw, k(5)); soft.soc = mix(soft.soc, at.soc, k(8))
    if (view === 'dive') { this.dive(this.depth, delta); const now = 2 * this.focus * HALF_TAN * this.wide / this.tall * (this.depth < 4.62 ? 1 : this.depth < 5.6 ? 1e-6 : NM * 1e-9), q = this.scale ? k(6) : 1; this.scale = Math.exp(mix(Math.log(this.scale || now), Math.log(now), q)); this.onScale(this.scale) } else if (view === 'grains') this.fast(delta); else this.move(view, delta)
    if (this.turn < 1) this.studio.melt(1 - ease(0, 1, this.turn))
    film({ theatre: this, live: l, seconds: this.seconds, eye: this.eye })
    this.studio.show(this.camera, this.focus, this.open); this.name(view); if (this.canvas.dataset.ready !== 'true') this.canvas.dataset.ready = 'true'
  }
  private drift(e: Eye, much = .035) { return this.live.still ? e : { ...e, yaw: e.yaw + Math.sin(this.seconds * .23) * much } }
  private backdrop(a = this.tint) { this.studio.backdrop.set(a, this.room.x * 2 - 1, 1 - this.room.y * 2, this.wide / this.tall) }
  private render(scene: T.Scene) { this.studio.begin(); this.studio.gl.render(scene, this.camera) }

  /** From the whole battery to the space between two sheets of graphite, in one move. */
  private dive(d: number, delta: number) {
    const tall = this.narrow, { gl } = this.studio
    if (d < 4.62) {
      const k = Math.min(4, Math.floor(d)), low = this.tall < 480 ? .13 : .2, /* On a short screen the far cells would run into the words. */ pose = (n: number) => this.aim(n > 4 ? DIVE() : n === 3 ? { ...KEYS[3](d, tall), pitch: low } : KEYS[n](d, tall)), t = d - k, eye = this.drift(this.between(pose(k), pose(k + 1), k === 4 ? ease(0, 1, t / .62) : ease(0, 1, t)), d > 3.4 ? .05 : .045), bare = ease(3.12, 3.72, d), out = ease(3.36, 3.99, d)
      this.eye = eye; this.look(eye, 1 - .8 * ease(4.1, 4.5, d)); mixAir(this.tint, AIR.pack, AIR.roll, ease(2.9, 3.7, d)); this.backdrop(); this.open = mix(mix(mix(3, 5, ease(.4, 1, d)), 10, ease(1.4, 2, d)), 30, ease(2.4, 3, d)); if (d > 3.2) this.open = mix(20, 9, ease(3.4, 4, d))
      const { group } = this.roll, [x, y, z] = cellAt(d); group.position.set(x, y, z); group.scale.setScalar(.001); this.roll.set(bare, out); const white = ease(3.02, 3.26, d)
      if (white < 1) { this.pack.set(d); if (group.parent !== this.pack.scene) this.pack.scene.add(group); const alone = ease(.1, .46, d); this.pack.dress(alone < 1); this.render(this.pack.scene); if (alone > 0 && alone < 1) { this.studio.keep(); this.pack.dress(false); this.render(this.pack.scene); this.studio.melt(1 - alone) } }
      if (white > 0) { if (white < 1) this.studio.keep(); const table = this.place(); if (group.parent !== table) { table.add(group); this.wasDeep = -1 } if (this.lamp && this.wasDeep !== d) { this.lamp.shadow.needsUpdate = true; this.wasDeep = d } this.render(table); if (white < 1) this.studio.melt(1 - white) }
      return void gl
    }
    if (d < 5.6) {
      const apart = ease(4.68, 5, d) * (1 - .5 * ease(5.05, 5.5, d)), g = this.grains; g.set(apart); g.paint(.04 * ease(5.2, 5.5, d), 0); g.tick(this.live.still ? 0 : delta, 0, 0)
      const wide = (STACK.aluminium[1] - STACK.copper[0]) + 4 * GAP * apart, from = this.aim({ x: 8, y: 0, z: -40, yaw: 1.3, pitch: .5, w: 900, h: 700 }), here = this.aim({ x: (STACK.aluminium[1] + STACK.copper[0]) / 2, y: 0, z: -DEEP / 2, yaw: tall ? 2.02 : 1.9, pitch: tall ? .42 : .3, w: 1, h: 1, half: [wide / 2, HALF + 6, DEEP / 2] }), flake = this.aim({ x: g.middle('graphite') + 24, y: 12, z: -3, yaw: 1.72, pitch: .16, w: 15, h: 12 })
      const eye = this.drift(d < 5 ? this.between(from, here, ease(4.55, 5, d)) : this.between(here, flake, ease(0, 1, (d - 5) / .6))); this.eye = eye; this.look(eye); mixAir(this.tint, AIR.roll, AIR.grains, ease(4.6, 4.9, d)); this.backdrop(); this.open = mix(5, 14, ease(5.1, 5.5, d)); this.render(g.scene); return
    }
    this.home(d, delta)
  }
  /** Between the sheets. */
  private home(d: number, delta: number) {
    const arrive = ease(5.6, 6, d), l = this.lattice, still = this.live.still; l.show('sheets')
    l.tick(still ? 0 : delta, { soc: mix(.03, .66, ease(5.78, 5.96, d)), pace: 1, cold: 0, lost: 0, stream: 0, many: 0 }, still || this.view !== 'dive'); this.took(l)
    const eye = this.drift(this.between(this.aim({ x: -EDGE - 7, y: 2, z: 4, yaw: 1.72, pitch: .16, w: 210, h: 160 }), this.aim({ x: -EDGE - LONG / 2, y: 0, z: 0, yaw: 1.3, pitch: .2, w: 1, h: 1, half: this.narrow ? [LONG * .4, 17, 8] : [LONG / 2 + 1, 16.5, 11] }), arrive), .06); this.eye = eye; this.look(eye); mixAir(this.tint, AIR.grains, AIR.lattice, arrive); this.backdrop(); this.open = 9; this.render(l.scene)
  }
  private took(l: Lattice) { this.arrived += l.arrived; l.arrived = 0; this.busy = l.moving }

  /** The way across, and what cold and age do to it. */
  private move(view: View, delta: number) {
    const l = this.lattice, { soft, live, narrow } = this, dt = live.still ? 0 : Math.min(delta, .05), cold = view === 'winter' ? clamp((WARM - soft.temp) / (WARM - COLD)) : 0, lost = view === 'age' ? 1 - ageing(soft.years) : 0; let soc = soft.charge, stream = 0, many = 0, pace = 1
    if (view === 'winter') { soc = stranded(soft.temp); stream = 1; many = 16; pace = flow(soft.temp) }
    if (view === 'age') soc = live.still ? .55 : .5 + .44 * Math.sin(this.seconds * .62)
    if (view === 'regen' && live.recovery) { const { peak } = live.recovery.selected, amps = incomingAmps(peak); soc = peak.soc; stream = amps > 0 ? -1 : 0; many = Math.ceil(amps / 11); pace = clamp(.45 + amps / 190, .4, 1.4) }
    l.show(view === 'age' ? 'door' : 'all'); l.tick(dt, { soc, pace, cold, lost, stream, many }, live.still || !this.eye); this.took(l); if (view === 'move' && live.still) l.way = live.way
    const whole: Pose = { x: -.8, y: 5.4, z: 0, yaw: Math.PI / 2 - (narrow ? .16 : .24), pitch: .16, w: 1, h: 1, half: [EDGE + LONG + 5, 36, narrow ? 4 : 9] }, near: Pose = { x: narrow ? -EDGE - 5 : -EDGE - 9, y: 0, z: 0, yaw: 1.28, pitch: .17, w: 1, h: 1, half: narrow ? [15, 17.5, 8] : [22, 17.5, 10] }
    const to = this.aim(view === 'age' ? near : whole), a = this.eye ??= to, q = live.still ? 1 : 1 - Math.exp(-delta * 4.2); for (const key of Object.keys(to) as Array<keyof Eye>) a[key] = mix(a[key], to[key], q)
    this.look(this.drift(a, .05)); mixAir(this.tint, AIR.lattice, view === 'age' ? AIR.old : AIR.ice, view === 'age' ? ease(0, 10, soft.years) : cold); this.backdrop(); this.open = 3.5; this.render(l.scene)
  }
  /** Plugged in: the front of the graphite is full long before the back is. */
  private fast(delta: number) {
    const g = this.grains, { soft, live, narrow } = this; g.set(0); g.paint(soft.soc, clamp(soft.kw / 190)); g.tick(live.still ? 0 : Math.min(delta, .05), soft.soc, clamp(soft.kw / 250, .035, 1))
    const to = this.aim(narrow ? { x: -34, y: 2, z: -20, yaw: 1.5, pitch: .24, w: 1, h: 1, half: [70, HALF + 8, 20] } : { x: (STACK.aluminium[1] + STACK.copper[0]) / 2, y: 2, z: -DEEP / 2, yaw: 1.44, pitch: .22, w: 1, h: 1, half: [(STACK.aluminium[1] - STACK.copper[0]) / 2, HALF + 8, DEEP / 2] }), a = this.eye ??= to, q = live.still ? 1 : 1 - Math.exp(-delta * 4.2); for (const key of Object.keys(to) as Array<keyof Eye>) a[key] = mix(a[key], to[key], q)
    this.look(this.drift(a, .045)); mixAir(this.tint, AIR.grains, AIR.gold, soft.soc * .85); this.backdrop(); this.open = 6; this.render(g.scene)
  }

  private spot = new T.Vector3()
  private at(x: number, y: number, z: number, seen = true, side = 0): Spot { const p = this.spot.set(x, y, z).project(this.camera); return [(p.x + 1) * .5 * this.wide, (1 - p.y) * .5 * this.tall, seen && p.z > -1 && p.z < 1 && Math.abs(p.x) <= 1.02 && Math.abs(p.y) <= 1.02, side] }
  private name(view: View) {
    if (this.turn < .75 || this.bare) return this.onPlace('', [])
    if (view === 'dive') {
      if (this.depth > 4.86 && this.depth < 5.12) { const g = this.grains; return this.onPlace('layers', LAYERS.map(k => { const pile = k === 'graphite' || k === 'cathode'; if (pile && this.narrow) return this.at(g.middle(k), -HALF + 3, 0, true, 1); const top = this.at(g.middle(k), HALF + (pile ? 0 : 5), -DEEP + 6); return top[1] < 86 ? this.at(g.middle(k), HALF * .45, 0) : top })) }
      if (this.depth > 5.93) return this.onPlace('home', [this.at(...this.lattice.spot('lithium')), this.at(...this.lattice.spot('sheet'))]); return this.onPlace('', [])
    }
    if (view === 'grains') return this.onPlace('fast', [this.at(STACK.graphite[1] - 14, HALF, -DEEP * .6), this.at(STACK.graphite[0] + 14, HALF, -DEEP * .6), this.at(0, HALF + 7, -DEEP * .6, !this.narrow)])
    const l = this.lattice, s = this.soft
    if (view === 'winter') return this.onPlace('winter', [this.at(...l.spot('stuck'), stranded(s.temp) > .035), this.at(...l.spot('liquid'), s.temp < 8)])
    if (view === 'age') return this.onPlace('age', [this.at(...l.spot('crust'), s.years > .8), this.at(...l.spot('caught'), s.years > 2, 2)])
    this.onPlace('move', [this.at(-EDGE - LONG / 2, -17.5, 10, true, 1), this.at(EDGE + LONG / 2, -22, 10, true, 1), this.at(-24, WIRE, 0)])
  }

  /** The picture without the page, for a shared card. */
  snapshot() {
    const { bare, eye } = this, room = { ...this.room }
    try { this.bare = true; this.eye = null; this.layout(); this.paint(0); return this.canvas.toDataURL('image/jpeg', .92) }
    finally { this.bare = bare; this.eye = eye; this.room = room; this.layout(); this.paint(0); this.fine.show(this.studio.gl) }
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0
    const down = (e: PointerEvent) => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return; const dx = e.clientX - was.x, dy = e.clientY - was.y
      if (held.size === 1) { l.hand.yaw = clamp(l.hand.yaw + dx / this.tall * 2.4, -3.2, 3.2); l.hand.pitch = clamp(l.hand.pitch + dy / this.tall * 1.6, -.6, 1) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 2) { const [p, q] = [...held.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (gap) l.hand.zoom = clamp(l.hand.zoom * d / gap, .6, 3.5); gap = d }
      this.invalidate()
    }
    const up = (e: PointerEvent) => { if (held.delete(e.pointerId)) { gap = 0; this.onHand() } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * .0014), .6, 3.5); this.invalidate(); this.onHand() }
    const list: Array<[string, (e: never) => void]> = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['lostpointercapture', up], ['wheel', wheel]]; for (const [name, f] of list) c.addEventListener(name, f as EventListener, name === 'wheel' ? { passive: false } : undefined)
    return () => { for (const [name, f] of list) c.removeEventListener(name, f as EventListener) }
  }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); clearTimeout(this.warmTimer); document.removeEventListener('visibilitychange', this.visibility); this.watch.disconnect(); this.overlays?.disconnect(); this.stopHands()
    this._roll?.group.removeFromParent(); this._roll?.dispose(); this._pack?.dispose(); this._grains?.dispose(); this._lattice?.dispose(); this.table?.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); if (o.material instanceof T.ShadowMaterial) o.material.dispose() } if (o instanceof T.DirectionalLight) o.shadow.dispose() }); this.stuff.dispose(); this.studio.dispose()
  }
}
