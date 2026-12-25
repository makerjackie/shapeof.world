/** The two pages where a star flies past by itself: a Sun thrown at a hole of a million Suns, all to scale, and holes from ten thousand to ten thousand million Suns. */
import { bright, BEFORE, coast, DAY, EVEN, firstBack, holds, holeRadius, lost, Orbit, PEAK, tearRadius, wayOf } from './orbit'
import type { Swarm, Values } from './swarm'
import { pullAt, type Env, type V3 } from './tide'

export const VIEWS = ['tear', 'throw', 'heavy'] as const
export type View = (typeof VIEWS)[number]
/**
 * aim: the star waits. fly: it passes. spread: days go by and the pieces fly apart. glow: the first ones are back and shine.
 * away: it got off. gone: it fell in.
 */
export type Phase = 'aim' | 'fly' | 'spread' | 'glow' | 'away' | 'gone'
export type Eye = { yaw: number; pitch: number; far: number; fov: number; shift: [number, number]; at: V3 }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
/** Turns to the nearer side. */
const swing = (from: number, to: number, k: number) => { const d = ((((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; return from + d * k }

export const MILLION = 1e6
/** Closest and farthest throw, in radii of the Sun. */
export const NEAR = [0, 175] as const
/** Where a star waits that will pass at `near`: the farther out it aims, the farther out and to the side it stands. */
export const stand = (near: number): V3 => [-132 - Math.max(0, near - 100) * 0.9, 0, near / 9]
/** The disc is computed at the size of the first page, where the hole is 0.1; this brings it back to true lengths. */
const DISC = holeRadius(MILLION) / 0.1
/** The tearing line of the page of holes, in star radii: the star is drawn far too large there. */
const LINE = 12
const RING = 24
/** When the first pieces are back, in units of time. */
const BACK = firstBack(MILLION) * DAY
export type Stops = { pull: number; rs: number; line: number; near: number; swallowed: boolean }
/** How a hole of so many Suns is drawn there: the hole and the tearing line keep their true ratio, and the picture shrinks once the hole would fill it. */
export function drawn(suns: number): Stops {
  const x = holeRadius(suns) / tearRadius(suns), k = Math.min(1, 0.42 / x), line = LINE * k, rs = line * x, swallowed = suns >= EVEN
  return { pull: line ** 3, rs, line, near: swallowed ? rs * 1.5 : Math.max(line * 0.5, rs * 2.12), swallowed }
}

export class Flight {
  phase: Phase = 'aim'
  view: View = 'throw'
  readonly env: Env = { hole: [130, 0, 0], pull: MILLION, rs: holeRadius(MILLION), mass: 1, body: 1, axis: [0, 1, 0], spin: 0, core: 6, free: true }
  readonly eye: Eye = { yaw: 0, pitch: 0.7, far: 430, fov: 27, shift: [0, 0], at: [0, 0, 0] }
  orbit = new Orbit(MILLION, holeRadius(MILLION))
  /** Closest distance asked for, in radii of the Sun. */
  near = 54
  suns = MILLION
  /** The visitor's own turn of the view, added to the camera's. */
  turn: [number, number] = [0, 0]
  closer = 1
  held = false
  /** Units of star time since the closest point (before it: below zero), and seconds in this phase. */
  after = -9
  seconds = 0
  /** Share of the star that is lost in the end. */
  share = 0
  flash = 0
  star = 1
  /** Fades the gas: 1 is full. */
  dim = 1
  way = wayOf(MILLION, holeRadius(MILLION), [-130, 0, 36], 54, 190)
  private starV: V3 = [0, 0, 0]
  private torn = 0
  /** Which way the star is drawn out. Gas cannot follow the hole at once, so a ring of pieces near the surface shows the way. */
  along: V3 = [1, 0, 0]
  private ring: { p: V3; v: V3 }[] = []
  /** Two pieces that are followed to put a name to them: one that flies off, one that comes back. */
  ends: { p: V3; v: V3 }[] = []
  /** Set by hand by a film: the camera is then left alone. */
  guided = true
  narrow = false
  clock = 0
  /** Less moving about: no chase, no flash. */
  calm = false
  /** The aim the camera is set up for. It holds still while the star is in the hand, and is off the star by `slip`. */
  private framed = 54
  private slip: V3 = [0, 0, 0]
  /** For the calm way: the phase the camera was last put up for, and its direction then. */
  private shot: [Phase | '', number] = ['', 0]

  private post(): V3 { return this.view === 'throw' ? stand(this.near) : [-(this.narrow ? 30 : 38), 0, drawn(this.suns).near * 0.7] }
  private get line() { return this.view === 'throw' ? tearRadius(MILLION) : drawn(this.suns).line }
  get tearing() { return this.line }
  enter(view: View, swarm: Swarm) { this.view = view; this.turn = [0, 0]; this.closer = 1; this.framed = this.near; this.reset(swarm); this.settle() }
  /** Puts the camera where it belongs at once. */
  settle() { if (this.view === 'throw') this.follow(99); this.look(99) }
  reset(swarm: Swarm) {
    const h = this.view === 'heavy' ? drawn(this.suns) : null; if (h) this.near = h.near; swarm.reset(); this.phase = 'aim'; this.seconds = 0; this.after = -9; this.torn = 0; this.star = 0; this.dim = 1; this.flash = 0
    Object.assign(this.env, { pull: h ? h.pull : MILLION, rs: h ? h.rs : holeRadius(MILLION), mass: 1, body: 1, free: true }); this.aim()
  }
  /** Works out the way again after the aim or the hole has changed. */
  aim() {
    if (this.view === 'heavy') { const h = drawn(this.suns); this.near = h.near; Object.assign(this.env, { pull: h.pull, rs: h.rs }) }
    const { pull, rs } = this.env; this.orbit = new Orbit(pull, rs).launch(this.post(), this.near); this.way = wayOf(pull, rs, this.post(), this.near, this.view === 'throw' ? 330 : 60); this.env.hole = scale(this.orbit.p, -1); this.along = scale(this.env.hole, 1 / this.orbit.r); this.ring = Array.from({ length: RING }, (_, i) => ({ p: [0.9 * Math.cos((i / RING) * 2 * Math.PI), 0, 0.9 * Math.sin((i / RING) * 2 * Math.PI)] as V3, v: [0, 0, 0] as V3 }))
    this.share = this.view === 'heavy' ? (drawn(this.suns).swallowed ? 0 : 1) : lost(tearRadius(MILLION) / Math.max(1, this.way.closest))
  }
  go() { if (this.phase !== 'aim') return; this.phase = 'fly'; this.seconds = 0; this.after = -this.way.when }
  /** Hours or days since the closest point. */
  get days() { return this.after / DAY }

  /** Moves everything on. Returns the uniforms for drawing. */
  update(delta: number, swarm: Swarm, physics: () => Values) {
    if (this.calm) { delta *= 0.75; this.flash = 0 }
    this.seconds += delta; this.star = Math.min(1, this.star + delta / 0.7); this.flash *= Math.exp(-delta * 2.2); const e = this.env
    if (this.phase === 'aim') { this.clock += delta * 0.6; if (this.view === 'heavy' && !this.held && this.seconds > 1.1) this.go() }
    else if (this.phase === 'fly') this.fly(delta, swarm, physics)
    else if (this.phase === 'spread') this.scatter(delta, swarm)
    else if (this.phase === 'glow') this.glow(delta, swarm, physics)
    else { this.clock += delta * 0.6; if (this.phase === 'away') { this.after += delta * 0.8; this.orbit.step(delta * 0.8); e.hole = scale(this.orbit.p, -1); this.dim = Math.max(0, 1 - this.seconds * 0.5) } if (this.view === 'heavy' && this.seconds > 2.4) this.reset(swarm) }
    this.follow(delta); if (this.guided) this.look(delta)
  }
  private follow(delta: number) {
    if (this.view !== 'throw' || this.phase !== 'aim') { this.slip = scale(this.slip, Math.exp(-delta * 2.2)); return }
    if (!this.held) this.framed = mix(this.framed, this.near, 1 - Math.exp(-delta * 6)); this.slip = [0, 0, stand(this.framed)[2] - this.orbit.p[2]]
  }
  private fly(delta: number, swarm: Swarm, physics: () => Values) {
    const e = this.env, o = this.orbit, { pull, rs } = e, own = Math.sqrt(o.r ** 3 / pull), wide = this.view === 'heavy'
    // Time runs so that the passage can be followed: slower where everything happens fast.
    const rate = wide ? own * mix(1.0, 0.62, ease(3, 1.2, o.r / this.near)) : clamp(0.62 * own ** 0.62, 0.2, 0.75), span = rate * delta, parts = clamp(Math.ceil(span / 0.0115), 1, 6), dt = span / parts, tears = this.share > 0.002
    for (let i = 0; i < parts; i++) {
      o.step(dt); e.hole = scale(o.p, -1); this.after += dt; this.clock += dt
      // How much comes off in the end is known from gas simulations; here it comes off over about one swing.
      if (tears && (o.r < Math.max(this.line * (wide ? 0.95 : 0.62), this.near * 1.06) || this.after > 0)) this.torn = Math.min(1, this.torn + dt / (wide ? 1.7 * Math.sqrt(this.near ** 3 / pull) : 0.62))
      e.mass = Math.max(0, 1 - this.share * ease(0, 1, this.torn)); e.body = e.mass > 0.02 ? Math.max(0.05, holds(e.mass, e.core)) : 0.02; if (e.mass < 0.02) e.mass = 0
      this.turnStar(dt)
      if (tears) swarm.step(physics(), dt)
    }
    // Light from close to the hole grows red and dim, and then there is none.
    const deep = ease(1.5 * rs, 3 * rs, o.r); if (o.r < 3 * rs) this.star = Math.min(this.star, deep)
    if (o.r < 1.2 * rs) { this.dim = Math.max(0, this.dim - delta * 0.6); this.star = 0; if (this.seconds > 1 && this.dim <= 0.02) { this.phase = 'gone'; this.seconds = 0 } return }
    const end = wide ? 46 : this.calm ? 150 : 265
    if (o.out && o.r > end) { this.seconds = 0; if (wide || this.share < 0.004) this.phase = 'away'; else this.cut(swarm) }
  }
  /** The long axis of the ring once it is drawn out; before that, the way to the hole. */
  private turnStar(dt: number) {
    const e = this.env, a: V3 = [0, 0, 0]; let xx = 0, zz = 0, xz = 0
    for (const { p, v } of this.ring) { pullAt(a, p, v, 0.9, e); const l = Math.hypot(...p), calm = l < 1.2 * e.body ? Math.exp(-2.4 * dt) : 1; for (let j = 0; j < 3; j++) { v[j] = (v[j] + a[j] * dt) * calm; p[j] += v[j] * dt } const k = Math.min(1, 2.2 / l) ** 2 / RING; xx += p[0] * p[0] * k; zz += p[2] * p[2] * k; xz += p[0] * p[2] * k }
    const way = 0.5 * Math.atan2(2 * xz, xx - zz), long = Math.hypot(2 * xz, xx - zz) / (xx + zz), toHole = Math.atan2(e.hole[2], e.hole[0]), old = Math.atan2(this.along[2], this.along[0]), sure = ease(0.02, 0.12, long)
    // Of the two ends, the one nearer to where it pointed before.
    const own = Math.cos(way - old) < 0 ? way + Math.PI : way, to = swing(toHole, own, sure), next = swing(old, to, 1 - Math.exp(-dt * 14)); this.along = [Math.cos(next), 0, Math.sin(next)]
  }
  /** From here on the pieces only fall. */
  private cut(swarm: Swarm) {
    const { env: e, orbit: o } = this, k = Math.sqrt((o.r - e.rs) / o.r); this.starV = scale(o.v, k)
    swarm.spread({ uHole: e.hole, uStarV: o.v, uNextV: this.starV, uPull: e.pull, uRs: e.rs, uMost: 106, uTypical: 0.42 * e.pull / this.way.closest ** 2, uKeep: e.mass > 0 ? 1.3 * e.body : 0 }); this.phase = 'spread'
    const at: V3 = [...o.p], pace = Math.hypot(...this.starV); this.ends = [101, -99].map(E => ({ p: [...at] as V3, v: scale(this.starV, Math.sqrt(2 * (E + e.pull / o.r)) / pace) }))
  }
  private scatter(delta: number, swarm: Swarm) {
    const e = this.env, span = Math.min(BACK * 1.02 - this.after, this.after * (Math.exp(delta * 0.86) - 1)), p: V3 = [...this.orbit.p], before = this.starV; this.clock += delta * 0.6
    const next: V3 = [...before]; coast(p, next, e.pull, span); swarm.coast({ uHole: e.hole, uNext: scale(p, -1), uStarV: before, uNextV: next, uPull: e.pull, uEat: 30 }, span); this.orbit.p = p; this.orbit.v = this.starV = next; e.hole = scale(p, -1); this.after += span; for (const x of this.ends) coast(x.p, x.v, e.pull, span)
    if (this.after >= BACK) this.light(swarm)
  }
  /** The first pieces are back: a flash, and the disc grows close to the hole. */
  light(swarm: Swarm) { this.phase = 'glow'; this.seconds = 0; this.flash = 1; this.after = BACK; swarm.reset(false); Object.assign(this.env, { hole: [0, 0, 0], pull: 3, rs: 0.1, mass: 0, body: 0.02, free: false }); this.star = 0; Object.assign(this.pose, { lead: 0, ride: 0, side: 0, pitch: 0.55, far: Math.log(30) }) }
  /** Days on the light curve of AT2019qiz, counted from its brightest. */
  get curve() { return this.phase === 'glow' ? Math.min(180, -BEFORE + ease(0, 5, this.seconds) * BEFORE * 0.9 + Math.max(0, this.seconds - 3.2) * 9) : -BEFORE }
  private glow(delta: number, swarm: Swarm, physics: () => Values) {
    const span = delta * 1.15, parts = clamp(Math.ceil(span / 0.0115), 1, 6), dt = span / parts, light = bright(this.curve) / PEAK
    // Under the flash the first gas quickly comes near.
    for (let i = 0; i < parts + (this.seconds < 0.55 ? 7 : 0); i++) { this.clock += dt; swarm.step(physics(), i < parts ? dt : 0.0115) } this.dim = 0.10 + 0.9 * light ** 0.45; this.after = BACK + (this.curve + BEFORE) * DAY
  }
  /** Extra uniforms for the disc: gas comes in along the way the star once took. */
  inlet(): Values {
    if (this.phase !== 'glow') return { uInlet: [0, 0, 0, 0], uInletV: [0, 0, 0], uFeed: 0 }
    const near = Math.max(12, this.way.closest) / DISC, o = new Orbit(3, 0.1).launch([-8, 0, 2.2], near); return { uInlet: [...o.p, 0.10], uInletV: o.v, uFeed: 0.1 + 0.5 * (bright(this.curve) / PEAK) ** 0.6 }
  }
  /** Light of each speck. All of a star seen from far away is a small bright spot; once it is spread out it must not fade from sight. */
  gleam(size: number) { if (this.phase === 'glow') return this.dim; const near = (this.dim * (1 + 1.4 * ease(0.2, 1.4, this.after))) / (size * size); return this.phase === 'spread' ? Math.exp(mix(Math.log(near + 1e-9), Math.log(0.03), ease(0, 2, this.seconds))) : near }
  get reach() { return this.phase === 'glow' ? 2.3 : 1e-3 }

  private home() { return this.narrow ? -1.2 : 0 }
  /** How the picture is framed: how far along the line from the hole to the star it looks, and how much its side follows the star. */
  private pose = { lead: 1, ride: 1, side: 0.3, pitch: 0.2, far: Math.log(40), x: -0.2, y: -0.2 }
  /** Moves the eye towards where it belongs. */
  private look(delta: number) {
    const { eye, orbit: o, pose } = this, slim = this.narrow, want = { lead: 1, ride: 1, side: slim ? 0.13 : 0.3, pitch: slim ? 0.38 : 0.29, far: slim ? 34 : 38, x: slim ? -0.42 : -0.2, y: slim ? -0.24 : -0.36 }; let quick = 1.7
    if (this.view === 'heavy') Object.assign(want, { lead: 0, ride: 0, side: 0, far: 96, pitch: 0.6, x: slim ? 0 : 0.16, y: slim ? -0.14 : 0.02 })
    else if (this.phase === 'fly' || this.phase === 'away') {
      // The camera rides along just outside the star, so that the hole is always behind it.
      const out = ease(0.9, 2.8, this.after); Object.assign(want, { lead: 1 - Math.min(0.3, mix(9, 1, out) / o.r), ride: 1, side: mix(0.36, 1.1, out), pitch: mix(0.24, 0.6, out), far: mix(0.16 * o.r + 26, 0.5 * o.r, out), x: slim ? 0 : mix(0.12, 0.04, out), y: slim ? 0 : 0.04 }); quick = mix(0.9, 3.2, ease(0, 1.5, this.seconds))
    } else if (this.phase === 'spread') { Object.assign(want, { lead: mix(1, 0.86, ease(0, 5, this.seconds)), ride: 1, side: slim ? 0.35 : 1.25, pitch: slim ? 1.1 : 0.72, far: mix(0.5, slim ? 2.4 : 2.6, ease(0, 6, this.seconds)) * o.r, x: slim ? 0 : 0.06 }); quick = 3 }
    else if (this.phase === 'glow') Object.assign(want, { lead: 0, ride: 0, side: 0.25 + this.seconds * 0.012, pitch: 0.2, far: slim ? 13 : 10, x: slim ? 0 : 0.04, y: slim ? 0.06 : -0.02 })
    // The calm way: one still picture of the whole passage, then one of the pieces.
    if (this.calm && this.view === 'throw' && (this.phase === 'fly' || this.phase === 'away')) Object.assign(want, { lead: 0, ride: 0, side: 0, pitch: 0.75, far: slim ? 420 : 270, x: slim ? 0 : 0.06, y: 0.2 })
    const cut = this.calm && this.shot[0] !== this.phase && delta < 9, k = cut ? 1 : 1 - Math.exp(-delta * quick); want.pitch = clamp(want.pitch + this.turn[1], 0.04, 1.45); want.far = Math.log(want.far * this.closer); for (const key in pose) pose[key as keyof typeof pose] = mix(pose[key as keyof typeof pose], want[key as keyof typeof pose], k)
    const home = this.home(), seat = [o.p[0] + this.slip[0], 0, o.p[2] + this.slip[2]] as V3, now = Math.atan2(seat[0], seat[2]); if (cut || !this.calm || this.phase === 'aim') this.shot = [this.phase, now]; const along = this.shot[1]; eye.yaw = swing(home, along, pose.ride) + pose.side + this.turn[0]; eye.pitch = pose.pitch; eye.far = Math.exp(pose.far); eye.at = this.phase === 'glow' ? [0, 0, 0] : scale(seat, pose.lead); eye.shift = [pose.x, pose.y]
  }
}
