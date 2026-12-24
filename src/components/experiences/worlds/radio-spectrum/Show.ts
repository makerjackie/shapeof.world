/** Holds what is being looked at: which eyes, where from, what stands where. The page talks to this, and it draws. */
import * as T from 'three'
import { EYES, HIGH, LOW, mixAt, nearest, PLACE, type Eye } from './eyes'
import facts from './facts.json'
import { loadHouse, type Model } from './load'
import { Paint, type Glance, type Size } from './Paint'
import { leak, REAL_HOLE, ROUTER_WATTS } from './physics'
import { dry, START, type Things } from './plan'
import type { Player } from './Stage'

export const MODES = ['eyes', 'router', 'phone', 'oven'] as const
export type Mode = (typeof MODES)[number]
export const SPOTS = ['same', 'wall', 'floor'] as const
export type Spot = (typeof SPOTS)[number]
/** Where the phone starts: the same room, behind the brick wall, above the concrete floor. */
export const PHONE_AT: Record<Spot, readonly [number, number]> = { same: [6.72, 1.12], wall: [1.62, 1.44], floor: [4.86, 6.1] }
export const ROOMS = [['kitchen', 1.5, 2.15], ['living', 6.6, 2.05], ['bath', 1.35, 4.55], ['child', 4.4, 4.72], ['bed', 7.4, 4.72]] as const
export type Carried = 'router' | 'tank' | 'mirror'
/** Where the camera looks (house coordinates), from how far, how many metres fit in the height, and where on the picture that point sits. */
type Shot = { x: number; y: number; z: number; far: number; tall: number; az: number; el: number; cx: number; cy: number }
const mix = (a: number, b: number, k: number) => a + (b - a) * k, hold = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const OVEN = facts.oven.hole, OVEN_AT = [(OVEN[0] + OVEN[1]) / 2, (OVEN[2] + OVEN[3]) / 2] as const

export class Show implements Player {
  id = 'house'; readonly camera = new T.PerspectiveCamera(21, 1, 0.3, 120); mode: Mode = 'eyes'; paint: Paint | null = null; model: Model | null = null; failed = false
  /** Place on the scale, wanted and shown, and how quickly one follows the other. */
  want = PLACE.wifi; at = PLACE.wifi; rate = 5; time = 0; things: Things = START; show: readonly [number, number] = [1, 0.26]; private shown: [number, number] = [1, 0.26]
  /** The first look: the ordinary house, then the line of light passes. 0…1, or 1 when it is over. */
  intro = 1; phone: [number, number] = [...PHONE_AT.same]; hole = REAL_HOLE; private plate = 0; private gaze: [number, number] = [...PHONE_AT.same]
  /** Turned, brought closer and shifted by hand. */
  az = 0; el = 0; zoom = 1; ox = 0; oz = 0; closeTo: readonly [number, number, number, number] | null = null
  onDraw: (dt: number) => void = () => {}; private shot: Shot | null = null; private open = 0; private turn = 0; private ask = false; private size: Size = { width: 1, height: 1, dpr: 1, tall: false }; private view = { az: 0, el: 0, zoom: 1, ox: 0, oz: 0 }
  constructor(readonly small: boolean, readonly still: boolean) {}
  get ready() { return !!this.model }
  private load() { if (this.ask) return; const turn = ++this.turn; this.ask = true; this.failed = false; loadHouse().then(m => { if (turn !== this.turn) m.dispose(); else this.model = m }, () => { if (turn !== this.turn) return; this.failed = true; setTimeout(() => { if (turn === this.turn) this.ask = false }, 4000) }) }
  furnish(t: Things) { this.things = t; this.paint?.furnish(t, this.lamp()) }
  private lamp() { return this.mode === 'oven' ? { x: OVEN_AT[0], z: OVEN_AT[1], gain: leak(this.hole) / ROUTER_WATTS } : null }
  enter(mode: Mode) { if (mode === this.mode) return; this.mode = mode; this.level(); this.furnish(this.things) }
  drill(d: number) { this.hole = d; this.paint?.furnish(this.things, this.lamp()) }
  level() { this.az = this.el = this.ox = this.oz = 0; this.zoom = 1; this.closeTo = null }
  /** On to another pair of eyes. To a far one straight away: rushing through all those in between would only flicker. */
  turnTo(e: Eye, rate: number) {
    const l = this.leap, now = l ? (l.t < 0.5 ? l.a : l.b) : nearest(this.at); this.want = PLACE[e]; this.rate = rate; this.leap = null
    if (!this.still && Math.abs(EYES.indexOf(e) - EYES.indexOf(now)) > 1) this.leap = { a: now, b: e, from: this.at, t: 0 }
  }
  leap: { a: Eye; b: Eye; from: number; t: number } | null = null
  // ---------- camera
  private wanted(s: Size): Shot {
    const a = s.width / s.height, low = s.height < 520 && a > 1, side = !s.tall && a > 1.2
    if (this.mode === 'phone') { const rx = side ? 0.24 : 0.10, rz = 0.14; this.gaze = [hold(this.gaze[0], this.phone[0] - rx, this.phone[0] + rx), hold(this.gaze[1], this.phone[1] - rz, this.phone[1] + rz)] }
    if (this.mode === 'phone') return { x: this.gaze[0], y: 0, z: this.gaze[1], far: 5, tall: s.tall ? 0.5 / a : Math.max(low ? 0.62 : 0.86, 1.2 / a), az: 0, el: 0.03, cx: side ? 0.20 : 0, cy: s.tall ? -0.12 : 0.04 }
    if (this.mode === 'oven') return { x: OVEN_AT[0] + 0.07, y: 3.1, z: OVEN_AT[1] + 0.02, far: 6, tall: s.tall ? 0.98 / a : Math.max(low ? 0.72 : 0.94, 1.5 / a), az: 0.05, el: 0.05, cx: side ? 0.22 : 0, cy: s.tall ? -0.08 : 0.06 }
    if (this.closeTo) { const [x, y, z, tall] = this.closeTo; return { x, y, z, far: 9, tall: s.tall ? tall * 1.25 : tall, az: -0.04, el: 0.09, cx: side ? 0.26 : 0, cy: s.tall ? -0.12 : 0.05 } }
    if (s.tall) return { x: 4.8, y: 1.2, z: 3.8, far: 27, tall: Math.max(10.9 / a, 15), az: 0, el: 0.15, cx: 0, cy: -0.15 }
    return { x: 4.8, y: 1.2, z: 3.7, far: 26, tall: Math.max(low ? 15.4 : 12.2, 17.8 / a), az: -0.10, el: 0.148, cx: side ? (low ? 0.36 : 0.31) : 0.08, cy: low ? 0.26 : 0.10 }
  }
  private aim(size: Size, dt: number) {
    const w = this.wanted(size), first = !this.shot, s = this.shot ??= { ...w }, slow = this.still || !dt || first ? 1 : 1 - Math.exp(-dt * (this.mode === 'phone' ? 5 : 3.4)), quick = this.still || !dt ? 1 : 1 - Math.exp(-dt * 12), v = this.view
    // Distances shrink in equal ratios, so a long flight does not end with a jolt.
    for (const k of ['x', 'y', 'z', 'az', 'el', 'cx', 'cy'] as const) s[k] = mix(s[k], w[k], slow); s.far *= (w.far / s.far) ** slow; s.tall *= (w.tall / s.tall) ** slow; for (const k of ['az', 'el', 'zoom', 'ox', 'oz'] as const) v[k] = mix(v[k], this[k], quick)
    const c = this.camera, sway = this.still ? 0 : 0.010 * Math.sin(this.time * 0.21), az = s.az + v.az + sway, el = hold(s.el + v.el, 0, 0.62), x = s.x + v.ox, z = s.z + v.oz; c.position.set(x + s.far * Math.sin(az) * Math.cos(el), z + s.far * Math.sin(el), -(s.y - s.far * Math.cos(az) * Math.cos(el))); c.up.set(0, 1, 0); c.lookAt(x, z, -s.y)
    c.fov = 2 * Math.atan(s.tall / v.zoom / 2 / s.far) * 180 / Math.PI; c.aspect = size.width / size.height; c.near = Math.max(0.2, s.far - 14); c.far = s.far + 14; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -s.cx; c.projectionMatrix.elements[9] = -s.cy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld()
  }
  /** Where a point of the house lands on the page. */
  where(p: ArrayLike<number>) { const q = new T.Vector3(p[0], p[2], -p[1]).project(this.camera); return { x: (q.x * 0.5 + 0.5) * this.size.width, y: (0.5 - q.y * 0.5) * this.size.height } }
  /** The point of an upright plane, `y` metres behind the cut, under a point of the page. */
  under(px: number, py: number, y: number): [number, number] { const c = this.camera, q = new T.Vector3(px / this.size.width * 2 - 1, 1 - py / this.size.height * 2, 0.5).unproject(c).sub(c.position), t = (-y - c.position.z) / q.z; return [c.position.x + q.x * t, c.position.y + q.y * t] }
  closer(by: number, px?: number, py?: number) {
    const before = this.zoom, next = this.zoom = hold(this.zoom * Math.exp(by), this.mode === 'eyes' || this.mode === 'router' ? 1 : 0.8, this.mode === 'eyes' || this.mode === 'router' ? 7 : 2); if (px === undefined || py === undefined || this.mode === 'phone') return
    const [x, z] = this.under(px, py, 1.6), s = this.shot; if (!s) return; const k = 1 - before / next; this.ox += (x - s.x - this.ox) * k; this.oz += (z - s.z - this.oz) * k; const room = 1 - 1 / next; this.ox = hold(this.ox, -6 * room, 6 * room); this.oz = hold(this.oz, -5 * room, 5 * room)
  }
  /** Pixels to a metre at the cut. */
  get scale() { return this.size.height / ((this.shot?.tall ?? 10) / this.zoom) }
  /** Pushes the phone about; the view follows once it nears the edge. */
  slide(dx: number, dy: number) { const k = 1 / this.scale; this.phone = [hold(this.phone[0] + dx * k, 0.35, 9.25), hold(this.phone[1] - dy * k, 0.15, 6.6)] }
  rotate(dx: number, dy: number) { const k = 1 / this.zoom ** 0.6; this.az = hold(this.az - dx * 0.0022 * k, -0.42, 0.42); this.el = hold(this.el + dy * 0.0020 * k, -0.15, 0.34) }
  pan(dx: number, dy: number) { const k = (this.shot?.tall ?? 10) / this.zoom / this.size.height, room = 1 - 1 / this.zoom; this.ox = hold(this.ox - dx * k, -6 * room, 6 * room); this.oz = hold(this.oz + dy * k, -5 * room, 5 * room) }
  // ---------- hands
  /** What can be picked up near this point of the page. */
  near(px: number, py: number, reach: number): Carried | null {
    if (this.mode !== 'router') return null; let best: Carried | null = null, least = reach; const [rx, rz] = this.things.router, m = this.things.mirror
    const spots: [Carried, ArrayLike<number>][] = [['tank', [this.things.tank, 2.95, 0.93]]]; if (m !== null) spots.push(['mirror', [m, 1.35, 0.95]], ['mirror', [m, 1.35, 1.5]]); if (!this.things.boxed) spots.push(['router', [rx, 3.24, rz]])
    for (const [id, p] of spots) { const q = this.where(p), d = Math.hypot(q.x - px, q.y - py) * (id === 'router' ? 0.7 : 1); if (d < least) { least = d; best = id } } return best
  }
  /** Carries a thing to this point of the page, as far as the walls allow. */
  carry(id: Carried, px: number, py: number): Things {
    const t = this.things, [x, z] = this.under(px, py, id === 'mirror' ? 1.35 : 3.0); if (id === 'tank') { const tank = hold(x, 3.6, 8.95); return { ...t, tank, router: t.boxed ? t.router : dry(t.router, tank) } } if (id === 'mirror') return { ...t, mirror: hold(x, 3.35, 9.1) }
    return { ...t, boxed: false, router: dry([hold(x, 0.36, 9.24), hold(z, 0.2, x > 2.4 && x < 7.4 ? 6.7 : 5.05)], t.tank) }
  }
  // ---------- picture
  draw(gl: T.WebGLRenderer, size: Size, dt: number) {
    this.size = size; this.load(); if (!this.model) { gl.setRenderTarget(null); gl.setClearColor('#03050a'); gl.clear(); this.onDraw(dt); return }
    const p = this.paint ??= new Paint(gl, this.model, this.small, this.things); if (p.fresh) { p.rooms = ROOMS.map(r => [r[1], r[2] - 0.6]); p.furnish(this.things, this.lamp()); p.fresh = false } if (!this.still) this.time += dt; this.open = this.still || !dt ? 1 : Math.min(1, this.open + dt * 1.6); if (this.intro < 1 && this.open >= 1) this.intro = Math.min(1, this.intro + dt / 3.3)
    const l = this.leap; if (l) { l.t = Math.min(1, l.t + dt / 1.2); this.at = mix(l.from, this.want, l.t * l.t * (3 - 2 * l.t)); if (l.t >= 1) this.leap = null } else this.at = mix(this.at, this.want, dt && !this.still ? 1 - Math.exp(-dt * this.rate) : 1); if (Math.abs(this.at - this.want) < 1e-4) this.at = this.want
    for (const i of [0, 1] as const) this.shown[i] = mix(this.shown[i], this.show[i], dt ? 1 - Math.exp(-dt * 6) : 1)
    this.aim(size, dt); if (this.mode === 'oven') { this.plate += dt * 0.6; const [x, y] = facts.spots.plate; p.put('plate', new T.Matrix4().makeTranslation(x, 0, -y).multiply(new T.Matrix4().makeRotationY(this.plate)).multiply(new T.Matrix4().makeTranslation(-x, 0, y))) }
    let { a, b, k } = mixAt(this.at); if (l && this.leap) { const q = l.t * l.t * (3 - 2 * l.t), up = EYES.indexOf(l.b) > EYES.indexOf(l.a); a = up ? l.a : l.b; b = up ? l.b : l.a; k = up ? q : 1 - q } if (this.intro < 1) { const q = hold((this.intro - 0.32) / 0.68, 0, 1); a = 'light'; b = 'wifi'; k = q * q * (3 - 2 * q) }
    const glance = { a, b, k, along: this.intro < 1 ? 0.3 : (this.at - LOW) / (HIGH - LOW), camera: this.camera, time: this.time, fine: this.mode === 'phone' ? 2.2 : 1, show: this.shown, star: this.mode === 'phone' ? 0 : this.mode === 'oven' ? hold((10 * Math.log10(leak(this.hole) / ROUTER_WATTS) + 4) / 40, 0, 1.3) : 1, lamps: 1, bloom: 0.1, shut: this.open, hole: this.mode === 'oven' ? this.hole : 0, probe: this.phone } as const
    p.frame(size, glance, dt); this.rest(p, dt, k, glance); this.onDraw(dt)
  }
  /** While nothing moves, the other eyes are made ready one by one, so that turning the dial does not stumble. */
  private rest(p: Paint, dt: number, k: number, g: Glance) { this.idle = dt > 0 && (k < 0.001 || k > 0.999) && this.intro >= 1 ? this.idle + dt : 0; if (this.idle < 0.9) return; const next = (['mm', 'cell', 'heat', 'radio', 'ir', 'light', 'uv', 'xray', 'wifi'] as const).find(e => !p.has(e)); if (next) { p.warm(next, g); this.idle = 0.6 } }
  private idle = 0
  /** Fewer steps of the wave to a picture: the light spreads more slowly, everything else stays smooth. */
  slower() { if (this.paint) this.paint.pace = Math.max(4, this.paint.pace * 0.8) }
  get eye(): Eye { const { a, b, k } = mixAt(this.want); return k < 0.5 ? a : b }
  dispose() { this.turn++; this.ask = false; this.paint?.dispose(); this.model?.dispose(); this.paint = null; this.model = null }
}
