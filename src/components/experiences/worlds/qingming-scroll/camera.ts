import * as T from 'three'
import type { Ground, Spot } from './ground'
import { deckHeight, footing, onBridge, WIDE } from './land'

/** Where the eye goes: a point, a bearing (0 looks north), a height angle and a distance. */
export type Shot = { at: readonly [number, number, number]; yaw: number; pitch: number; dist: number; fov: number; /** Screen shift of the subject, as a share of the picture. */ shift?: readonly [number, number]; sway?: number; near?: number }
export type View = 'air' | 'foot' | 'boat'
/** The eye turns round `at`, `dist` metres away. Seen from inside, the same numbers describe a person looking ahead. */
export type Pose = { at: T.Vector3; yaw: number; pitch: number; dist: number; fov: number }
/** Someone standing: here a growing yaw turns left and a growing pitch looks up. */
export type Foot = { x: number; z: number; y: number; yaw: number; pitch: number }
type Fly = { t: number; seconds: number; from: Pose; to: () => Pose }

export const EYES = 1.58
/** Coming closer than this from the air sets the visitor down in the street. */
const LANDING = 12
const FAR = 200, ARM = 6
/** On foot a drag pulls the picture along, as on a map; −1 would turn the head after the hand, as in a shooting game. */
const GRAB = 1
const { clamp, damp, degToRad: rad } = T.MathUtils
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const copy = (p: Pose): Pose => ({ ...p, at: p.at.clone() })
const ahead = (yaw: number, pitch: number) => new T.Vector3(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
const eyeOf = (p: Pose) => p.at.clone().addScaledVector(ahead(p.yaw, p.pitch), -p.dist)

/**
 * The one eye of the picture. It is led along the scroll until the visitor
 * touches it; from then on it is theirs, in the air, in the street or on the
 * boat, and all three run into each other.
 */
export class Eye {
  readonly camera = new T.PerspectiveCamera(30, 1, 0.3, 900)
  readonly now: Pose; private aim: Pose; shot: Shot
  foot: Foot | null = null; aboard: number | null = null
  /** The visitor has taken over from the tour. */
  free = false
  /** False while the bridge is in pieces: there is no street to come down to. */
  grounded = true
  /** The bridge lies on the workbench: there the hand turns it. Everywhere else the hand takes hold of the town and pulls it along. */
  bench = false
  /** Asks for no swaying, gliding or coasting. */
  calm = false
  /** Keys held down: ahead, back, left, right, turnleft, turnright, shift, in, out. */
  readonly keys = new Set<string>(); stick = { x: 0, y: 0 }
  /** People and animals close by that one cannot walk through. */
  round: { x: number; z: number; r: number }[] = []
  /** Is someone standing here? Nobody wants to land in front of a stranger's nose. */
  busy: (x: number, z: number) => boolean = () => false
  /** How much there is to see from here in this direction, 0 to about 1. */
  lively: (x: number, z: number, yaw: number) => number = () => 0
  /** Where the eyes are of someone standing at `p` on the deck of a boat, and which way her bow points. */
  seat: (i: number, p: Spot) => { at: T.Vector3; yaw: number } = () => ({ at: new T.Vector3(), yaw: 0 })
  /** Is there room to stand at `p` on this deck? */
  room: (i: number, p: Spot) => boolean = () => true
  /** The visitor's place on the deck: metres to the side and towards the bow. */
  deck: Spot = { x: 0, z: 0 }; private bow = 0
  onChange: (() => void) | null = null
  private fly: Fly | null = null; private landing: Foot | null = null
  private pull = { yaw: 0, pitch: 0 }; private spin = { yaw: 0, pitch: 0 }; private held = false; private owe = { yaw: 0, pitch: 0 }
  private lens = 52; private push = 1; private clock = 0; private zoomed = -9; private deaf = 0; private grip: { g: T.Vector3; x: number; y: number } | null = null
  /** The place the hand has taken hold of and where the hand is now; `null` for the sky, which cannot be held. */
  private rope: { g: T.Vector3; x: number; y: number } | null | undefined; private went = new T.Vector2(); private flung = new T.Vector2()
  private way: Spot[] = []; private glance = false; private hurry = 1; private stuck = 0; private squeeze = 0; private speed = new T.Vector2(); private turning = 0; private bob = 0; private lift = 0; /** Extra height angle that keeps roofs out of the line of sight. */ private crane = 0
  private shift = new T.Vector2(); private goal = new T.Vector2(); private told = ''
  constructor(first: Shot, public ground: Ground) { this.shot = first; this.now = this.pose(first); this.aim = copy(this.now) }

  get gliding() { return this.fly !== null }
  get view(): View { return this.aboard !== null ? 'boat' : this.walking ? 'foot' : 'air' }
  /** On foot, on the boat, or on the way there. */
  private get walking(): boolean { return this.foot !== null || this.landing !== null }
  /** Where the visitor is walking to, for the mark on the ground. */
  get goingTo(): Spot | null { return this.way[this.way.length - 1] ?? null }
  private get tall(): boolean { return this.camera.aspect < 0.9 }
  private get wide(): number { return this.camera.aspect < 0.8 ? 66 : 52 }
  private pose(s: Shot): Pose { return { at: new T.Vector3(...s.at), yaw: s.yaw, pitch: s.pitch, dist: s.dist * (this.tall ? Math.min(2.1, 1.15 / this.camera.aspect) : 1), fov: s.fov } }
  private tell(): void { const s = `${this.view} ${this.free}`; if (s !== this.told) { this.told = s; this.onChange?.() } }
  /** The present picture as a point to turn round, `dist` metres ahead. */
  private seen(dist: number): Pose { const d = new T.Vector3(); this.camera.updateMatrixWorld(); this.camera.getWorldDirection(d); return { at: this.camera.position.clone().addScaledVector(d, dist), yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(clamp(-d.y, -1, 1)), dist, fov: this.camera.fov } }
  private still(): void { this.spin.yaw = this.spin.pitch = this.pull.yaw = this.pull.pitch = this.owe.yaw = this.owe.pitch = this.turning = 0; this.speed.set(0, 0); this.way = []; this.grip = null; this.rope = undefined; this.push = 1; this.crane = 0 }
  private start(to: () => Pose, seconds: number): void { this.fly = { t: 0, seconds: this.calm ? 0 : seconds, from: this.foot || this.landing ? this.seen(ARM) : copy(this.now), to } }

  // ---- Being led.
  /** Back to a chosen view, or on to the next one. */
  go(shot: Shot, seconds = 3.2): void {
    this.shot = shot; this.start(() => this.led(), seconds); this.foot = this.landing = this.aboard = null; this.free = false; this.still(); this.tell()
  }
  private led(): Pose { const p = this.pose(this.shot); if (!this.calm) p.yaw += (this.shot.sway ?? 0.045) * Math.sin(this.clock * 0.12); return p }
  /** Down in the street, looking along `yaw`. */
  walk(x: number, z: number, yaw: number, pitch = 0, seconds = 0): void { this.down({ x, z, yaw, pitch, y: footing(x, z) + EYES }, null, seconds) }
  /** On a boat, which carries the visitor along. */
  ride(i: number, p: Spot, seconds = 0): void { this.deck = { x: p.x, z: p.z }; const { at, yaw } = this.seat(i, this.deck); this.bow = yaw; this.down({ x: at.x, y: at.y, z: at.z, yaw, pitch: -0.02 }, i, seconds) }
  private down(to: Foot, boat: number | null, seconds: number): void {
    this.start(() => {
      const f = this.landing!; if (this.aboard !== null) { const { at } = this.seat(this.aboard, this.deck); f.x = at.x; f.y = at.y; f.z = at.z }
      return { at: new T.Vector3(f.x, f.y, f.z).addScaledVector(ahead(f.yaw, -f.pitch), ARM), yaw: f.yaw, pitch: -f.pitch, dist: ARM, fov: this.wide }
    }, seconds)
    this.landing = to; this.foot = null; this.aboard = boat; this.free = true; this.still(); this.lens = this.wide; this.tell()
  }
  /** The visitor's hand is on the picture: the tour lets go where it is. */
  private take(): void { if (this.free) return; this.free = true; this.fly = null; this.aim = copy(this.now); this.tell() }
  /** Takes the picture as it is, craning included, before something else moves it. */
  private settle(): void { if (!this.crane) return; this.aim.pitch += this.crane; this.now.pitch += this.crane; this.crane = 0 }

  // ---- What the hand asks for.
  /** A drag over the picture, in pixels; `at` is where the hand is now. The picture goes where the hand goes. `other` is the right button, or two fingers. */
  drag(dx: number, dy: number, height: number, finger: boolean, other: boolean, at?: readonly [number, number]): void { if (this.walking || this.bench !== other) this.turn(dx, dy, height, finger); else this.pan(dx, dy, height, finger, at) }
  /** Turns the head on foot, and the town from the air: its near side comes along with the hand. */
  turn(dx: number, dy: number, height: number, finger = false): void {
    if (this.walking) { const k = rad(this.camera.fov) / height * (finger ? 1.6 : 1.3) * GRAB; this.pull.yaw += dx * k; this.pull.pitch += dy * k; this.glance = true; return }
    this.take(); if (Math.abs(dy) > Math.abs(dx)) this.settle(); const k = Math.PI * 2 / height * 0.62; this.pull.yaw -= dx * k; this.pull.pitch += dy * k
  }
  /** Finger or button down: a view that is still coasting stops under it. */
  hold(on: boolean): void {
    this.held = on; this.rope = undefined; if (on) { this.spin.yaw = this.spin.pitch = 0; this.flung.set(0, 0); if (!this.walking) this.speed.set(0, 0); return }
    if (this.walking || this.calm) return; const { x, y } = this.flung.clampLength(0, this.aim.dist * 1.2), c = Math.cos(this.aim.yaw), s = Math.sin(this.aim.yaw); if (Math.hypot(x, y) > 1) this.speed.set(c * x - s * y, -s * x - c * y)
  }
  /** The place under the hand stays under the hand. */
  pan(dx: number, dy: number, height: number, finger = false, at?: readonly [number, number]): void {
    if (this.walking) { this.turn(dx, dy, height, finger); return }
    this.take(); const p = this.aim
    if (at && !this.fly) {
      if (this.rope === undefined) { const x = at[0] - dx * 2 / (height * this.camera.aspect), y = at[1] + dy * 2 / height, g = this.pick(x, y); this.rope = this.ray(x, y).direction.y < -0.07 && g.distanceTo(this.camera.position) < p.dist * 3 + 20 ? { g, x, y } : null }
      if (this.rope) { this.rope.x = at[0]; this.rope.y = at[1]; return }
    }
    const k = 2 * p.dist * Math.tan(rad(p.fov) / 2) / height, a = dy * k / Math.max(0.35, Math.sin(p.pitch + this.crane)), X = -Math.cos(p.yaw) * dx * k - Math.sin(p.yaw) * a, Z = Math.sin(p.yaw) * dx * k - Math.cos(p.yaw) * a; this.carry(X, Z); this.went.x += X; this.went.y += Z
  }
  /** Brings the place that is held back under the hand. */
  private haul(): void {
    const r = this.rope; if (!r || this.walking || this.fly) return; const { origin: o, direction: d } = this.ray(r.x, r.y), t = Math.max(0, (r.g.y - o.y) / Math.min(d.y, -0.05)), X = r.g.x - o.x - d.x * t, Z = r.g.z - o.z - d.z * t, l = Math.hypot(X, Z), k = l ? Math.min(1, this.aim.dist * 0.3 / l) : 0
    this.carry(X * k, Z * k); this.went.x += X * k; this.went.y += Z * k
  }
  /** Two fingers that turn on the picture turn the town under them, clockwise for a growing angle. */
  twist(a: number, nx: number, ny: number): void {
    if (this.walking || this.fly) return; this.take(); const { g } = this.grip ??= { g: this.pick(nx, ny), x: nx, y: ny }, c = Math.cos(a), s = Math.sin(a)
    for (const p of [this.aim, this.now]) { const x = p.at.x - g.x, z = p.at.z - g.z; p.at.x = g.x + x * c + z * s; p.at.z = g.z + z * c - x * s; p.yaw += a }
  }
  private carry(x: number, z: number): void { const a = this.aim.at, X = clamp(a.x + x, -312, 256) - a.x, Z = clamp(a.z + z, -92, 92) - a.z; for (const p of [a, this.now.at]) { p.x += X; p.z += Z } }
  /** Closer or further (below or above 1), towards a place in the picture: −1..1 across and up. */
  zoom(f: number, nx = 0, ny = 0): void {
    const rest = this.clock - this.zoomed; this.zoomed = this.clock; if (rest > 0.3) { this.deaf = 0; this.grip = null } if (rest > 1.5) this.push = 1
    // The tail of the movement that has just brought us here.
    if (this.deaf && f < 1 === this.deaf < 0) return
    if (this.walking) {
      if (this.landing) { if (f > 1) this.rise(); return }
      const was = this.lens, next = clamp(was * f, 9, this.wide); if (f > 1 && was > this.wide - 0.01) { if ((this.push *= f) > 1.2) this.rise(); return }
      // Whatever is under the hand stays under it.
      const a = Math.tan(rad(was) / 2), b = Math.tan(rad(next) / 2), w = this.camera.aspect; this.owe.yaw -= Math.atan(nx * a * w) - Math.atan(nx * b * w); this.owe.pitch += Math.atan(ny * a) - Math.atan(ny * b); this.lens = next; this.push = 1; this.glance = true; return
    }
    this.take(); this.settle(); if (this.fly) { this.aim.dist = clamp(this.aim.dist * f, LANDING, FAR); return }
    if (!this.grip || Math.hypot(this.grip.x - nx, this.grip.y - ny) > 0.05) this.grip = { g: this.pick(nx, ny), x: nx, y: ny }
    const g = this.grip.g; for (const p of [this.aim, this.now]) this.pivot(p, g); const p = this.aim, k = clamp(p.dist * f, this.grounded ? 4 : 9, FAR) / p.dist
    p.at.sub(g).multiplyScalar(k).add(g); p.dist *= k; p.at.x = clamp(p.at.x, -318, 262); p.at.z = clamp(p.at.z, -98, 98)
    if (this.grounded && f < 1 && p.dist < LANDING) this.land(g)
  }
  /** Same picture, but turning round something as far away as `g`. */
  private pivot(p: Pose, g: T.Vector3): void { const d = ahead(p.yaw, p.pitch), e = eyeOf(p), far = Math.max(4, g.clone().sub(e).dot(d)); p.at.copy(e).addScaledVector(d, far); p.dist = far }
  private ray(nx: number, ny: number): T.Ray { const r = new T.Raycaster(); this.camera.updateMatrixWorld(); r.setFromCamera(new T.Vector2(nx, ny), this.camera); return r.ray }
  /** What lies under this part of the picture. */
  pick(nx: number, ny: number): T.Vector3 { const { origin: o, direction: d } = this.ray(nx, ny), h = this.ground.cast(o, d, 420, this.walking); return h ? new T.Vector3(h.x, h.y, h.z) : o.clone().addScaledVector(d, Math.max(30, this.aim.dist)) }
  /** Two quick taps: fly up to the place, and from close by down into the street. On foot: hurry there. */
  dive(nx: number, ny: number): void {
    const g = this.pick(nx, ny); if (this.foot) { if (this.aboard === null) this.walkTo(g.x, g.z, true); return } if (this.landing) return
    this.take(); this.settle(); const e = eyeOf(this.now), far = e.distanceTo(g); if (this.grounded && far < 34) { this.land(g); return }
    this.aim = { at: g.clone(), yaw: this.now.yaw, pitch: clamp(this.now.pitch, 0.3, 0.8), dist: clamp(far * 0.36, this.grounded ? 20 : 14, 60), fov: this.now.fov }; this.start(() => this.aim, 1.3)
  }
  /** Sets the visitor down close to `g`: with room to move, in the middle of the deck if that is the bridge, and looking at something. */
  private land(g: T.Vector3): void {
    const e = eyeOf(this.now), dx = e.x - g.x, dz = e.z - g.z, l = Math.hypot(dx, dz), was = this.now.yaw, u = l > 0.5 ? dx / l : Math.sin(was), v = l > 0.5 ? dz / l : Math.cos(was), G = this.ground
    const b = onBridge(g.x, g.z), deck = Math.abs(b.s) < 20 && Math.abs(b.t) < WIDE / 2 + 2.5 && g.y > deckHeight(b.s) - 1.2, level = deck ? 0 : footing(g.x, g.z)
    const right = (x: number, z: number) => { if (!G.roomy(x, z)) return false; const q = onBridge(x, z); return deck ? Math.abs(q.t) < 1.7 && Math.abs(q.s) < 19 : level < 1 || Math.abs(footing(x, z) - level) < 1.2 }
    const p = G.near(g.x, g.z, u, v, 2.4, (x, z) => this.busy(x, z) || !right(x, z)) ?? G.near(g.x, g.z, u, v, 2.4, (x, z) => !right(x, z)) ?? G.near(g.x, g.z, u, v, 2.4, (x, z) => !G.roomy(x, z)) ?? G.near(g.x, g.z, u, v, 2.4); if (!p) return
    // Look on in the same direction if there is something to see and nothing in the way; otherwise turn as little as possible.
    const far = Math.hypot(g.x - p.x, g.z - p.z), to = far > 1 ? Math.atan2(p.x - g.x, p.z - g.z) : was; let yaw = was, best = -9
    for (let i = -15; i <= 15; i++) { const a = was + i * 0.2, off = Math.abs(i) * 0.2, open = G.run(p.x, p.z, a, 9), value = Math.min(1, open / 7) * 2.2 - (open < 3 ? 2.5 : 0) + this.lively(p.x, p.z, a) + (Math.abs(wrap(a - to)) < 0.3 ? 0.4 : 0) - off * 0.75 - (off > 0.9 ? 0.6 : 0); if (value > best) { best = value; yaw = a } }
    this.walk(p.x, p.z, yaw, deck ? -0.02 : clamp(Math.atan2(g.y - footing(p.x, p.z) - EYES, Math.max(4, far)) * (Math.abs(wrap(yaw - to)) < 0.4 ? 1 : 0), -0.1, 0.16), 1.15); this.deaf = -1
  }
  /** Comes down in the street under the middle of the picture. */
  descend(): void { if (this.walking || !this.grounded) return; this.take(); this.settle(); this.land(this.pick(0, 0)) }
  /** Up from the street, still looking the same way. */
  rise(): void {
    if (!this.walking) return
    this.start(() => this.aim, 1.4); const from = this.fly!.from, e = eyeOf(from); this.foot = this.landing = this.aboard = null; this.free = true; this.still(); this.now.at.copy(from.at); Object.assign(this.now, { yaw: from.yaw, pitch: from.pitch, dist: from.dist, fov: from.fov })
    this.aim = { at: e.addScaledVector(ahead(from.yaw, 0), 9), yaw: from.yaw, pitch: 0.52, dist: 30, fov: 38 }; this.aim.at.y = this.ground.floor(e.x, e.z) + 1; this.deaf = 0; this.tell()
  }
  /** Walks there, round whatever is in the way. */
  walkTo(x: number, z: number, hurry = false): void {
    const f = this.foot; if (!f || this.aboard !== null) return; const to = this.ground.stand(x, z) ? { x, z } : this.ground.near(x, z, 0, 0); if (!to) return
    this.way = this.ground.path(f, to); this.glance = false; this.stuck = 0; this.hurry = hurry ? 1.8 : 1; this.spin.yaw = this.spin.pitch = 0
  }
  /** Over the deck to another place on it. */
  pace(p: Spot): void { if (this.foot && this.aboard !== null) this.way = [{ x: p.x, z: p.z }] }
  /** Off the boat, onto the bank. False if there is no place to stand near there. */
  ashore(x: number, z: number): boolean { const f = this.foot, p = f && this.aboard !== null ? this.ground.near(x, z, 0, 0, 0, this.busy) ?? this.ground.near(x, z) : null; if (!f || !p || Math.hypot(p.x - x, p.z - z) > 6) return false; this.walk(p.x, p.z, Math.hypot(p.x - f.x, p.z - f.z) > 2 ? Math.atan2(f.x - p.x, f.z - p.z) : f.yaw, 0, 1.3); return true }
  stop(): void { this.way = [] }

  // ---- Every frame.
  update(dt: number): void {
    this.clock += dt; this.hands(dt)
    if (this.fly) this.glide(dt); else if (this.foot) this.stroll(dt); else this.hover(dt)
    const cam = this.camera, n = this.now
    if (this.foot) {
      const f = this.foot, k = 1 - Math.exp(-dt * 11); this.lens = Math.min(this.lens, this.wide); cam.fov += (this.lens - cam.fov) * (this.calm ? 1 : k); f.yaw += this.owe.yaw * k; f.pitch = clamp(f.pitch + this.owe.pitch * k, -1.25, 1.25); this.owe.yaw *= 1 - k; this.owe.pitch *= 1 - k
      if (this.aboard !== null) { const q = this.seat(this.aboard, this.deck).at; cam.position.lerp(q, 1 - Math.exp(-dt * 6)); f.x = cam.position.x; f.y = cam.position.y; f.z = cam.position.z }
      else cam.position.set(f.x, f.y + (this.calm ? 0 : Math.sin(this.bob) * 0.02), f.z)
      cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); this.goal.set(0, 0); this.lift = 0
    } else {
      { const up = this.free && !this.landing ? this.over(n) : 0; this.crane = this.free && !this.landing ? damp(this.crane, up, this.calm ? 60 : up > this.crane ? 5 : 1.1, dt) : 0 } if (this.crane < 1e-4) this.crane = 0
      cam.fov = n.fov; cam.position.copy(eyeOf({ ...n, pitch: n.pitch + this.crane })); const { x, y, z } = cam.position, floor = this.landing ? 0 : Math.max(this.free ? 2.4 : 0.6, this.ground.floor(x, z) + 0.5, this.free ? this.ground.over(x, z) : 0), up = Math.max(0, floor - y) * (this.landing && this.fly ? 1 - this.fly.t : 1)
      // The tour's own views may start low; a visitor's view glides up and over what it meets.
      this.lift = this.free && !this.calm ? damp(this.lift, up, up > this.lift ? 9 : 3.5, dt) : up; cam.position.y += this.lift; cam.lookAt(n.at)
      if (!this.free) this.goal.set(this.tall ? 0 : this.shot.shift?.[0] ?? 0, this.tall ? 0.06 : this.shot.shift?.[1] ?? 0); else if (this.landing) this.goal.set(0, 0)
    }
    this.shift.x = damp(this.shift.x, this.goal.x, 3, dt); this.shift.y = damp(this.shift.y, this.goal.y, 3, dt)
    cam.near = this.foot ? 0.13 : this.free ? clamp(Math.min(n.dist * 0.03, (cam.position.y - this.ground.top(cam.position.x, cam.position.z)) * 0.3), 0.3, 6) : Math.max(0.3, n.dist * 0.03); cam.far = this.foot ? 620 : 560 + n.dist
    cam.setViewOffset(1000 * cam.aspect, 1000, -this.shift.x * 1000 * cam.aspect, -this.shift.y * 1000, 1000 * cam.aspect, 1000); cam.updateMatrixWorld()
  }
  /** How much higher the eye has to look down from to see the place it turns round over the roofs between. */
  private over(n: Pose): number { return Math.max(this.above(n, 0), this.above(n, 0.14), this.above(n, -0.14)) }
  /** The same for an eye that has gone on round by `side`: rising starts before the roof is there. */
  private above(m: Pose, side: number): number {
    const n = { ...m, yaw: m.yaw + side }
    for (let more = 0; more < 0.9 && n.pitch + more < 1.3; more += 0.05) {
      const e = eyeOf({ ...n, pitch: n.pitch + more }); let open = true
      for (let u = 0; u < 0.72 && open; u += 0.05) open = e.y + (n.at.y - e.y) * u > this.ground.top(e.x + (n.at.x - e.x) * u, e.z + (n.at.z - e.z) * u) + 0.4
      if (open) return more
    }
    return 0
  }
  /** A place close by where nobody stands. */
  space(x: number, z: number): Spot { while (this.ground.read()); return this.ground.near(x, z, 0, 0, 0, this.busy) ?? this.ground.near(x, z) ?? { x, z } }
  /** Drags, coasting after them, and the keys that turn. */
  private hands(dt: number): void {
    this.haul(); if (this.held && dt > 0) this.flung.lerp(this.went.divideScalar(dt), 1 - Math.exp(-dt * 20)); this.went.set(0, 0)
    const { pull, spin, keys } = this; let yaw = pull.yaw, pitch = pull.pitch; pull.yaw = pull.pitch = 0
    if (this.calm) spin.yaw = spin.pitch = 0
    else if (this.held) { if (dt > 0) { const k = 1 - Math.exp(-dt * 20); spin.yaw += (clamp(yaw / dt, -4, 4) - spin.yaw) * k; spin.pitch += (clamp(pitch / dt, -3, 3) - spin.pitch) * k } }
    else { const k = Math.exp(-dt * 6.5); spin.yaw *= k; spin.pitch *= k; if (Math.hypot(spin.yaw, spin.pitch) < 0.03) spin.yaw = spin.pitch = 0; yaw += spin.yaw * dt; pitch += spin.pitch * dt }
    // The right key turns to the right, wherever one is.
    const want = (keys.has('turnleft') ? 1 : 0) - (keys.has('turnright') ? 1 : 0); if (want) { if (!this.walking) this.take(); this.glance = true }
    this.turning = this.calm ? want * 1.5 : damp(this.turning, want * 1.7, want ? 7 : 11, dt); if (Math.abs(this.turning) < 0.004) this.turning = 0; yaw += this.turning * dt
    if (keys.has('in') !== keys.has('out')) this.zoom(Math.exp((keys.has('in') ? -1.4 : 1.4) * dt))
    if (!yaw && !pitch) return
    const f = this.foot ?? this.landing; if (f) { f.yaw += yaw; f.pitch = clamp(f.pitch + pitch, -1.25, 1.25); return }
    if (this.free) for (const p of this.fly ? [this.aim] : [this.aim, this.now]) { p.yaw += yaw; p.pitch = clamp(p.pitch + pitch, 0.03, 1.46) }
  }
  /** Which way keys and stick push: ahead and to the right, up to 1 together. */
  private drive(): T.Vector2 {
    const k = this.keys, on = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0), s = Math.hypot(this.stick.x, this.stick.y) < 0.12 ? { x: 0, y: 0 } : this.stick
    const v = new T.Vector2(on('right', 'left') + s.x, on('ahead', 'back') - s.y); return v.length() > 1 ? v.normalize() : v
  }
  private glide(dt: number): void {
    const f = this.fly!, n = this.now; f.t = f.seconds > 0 ? Math.min(1, f.t + dt / f.seconds) : 1; const e = ease(f.t), a = f.from, b = f.to(), D = a.at.distanceTo(b.at), hop = Math.sin(Math.PI * e)
    n.at.lerpVectors(a.at, b.at, e); n.yaw = a.yaw + wrap(b.yaw - a.yaw) * e; n.pitch = a.pitch + (b.pitch - a.pitch) * e + hop * Math.min(1, D / 160) * 0.12
    // Distance follows the width of the picture, so a change of lens does not lurch.
    const p = a.dist * Math.tan(rad(a.fov) / 2), q = b.dist * Math.tan(rad(b.fov) / 2); n.fov = a.fov + (b.fov - a.fov) * e; n.dist = Math.exp(Math.log(p) + (Math.log(q) - Math.log(p)) * e) * (1 + hop * Math.min(1, D / 160) * 0.5) / Math.tan(rad(n.fov) / 2)
    // From street to street one goes over the roofs.
    const over = Math.max(0, Math.min(70, D * 0.5) - Math.max(a.dist, b.dist)) * hop; if (over) { n.dist += over; n.pitch += (0.62 - n.pitch) * Math.min(1, over / 24) }
    if (f.t < 1) return; this.fly = null; if (!this.landing) { if (this.free) this.aim = copy(b); return }
    this.foot = this.landing; this.landing = null; this.lens = this.wide; this.camera.fov = this.wide; if (this.aboard !== null) this.camera.position.copy(this.seat(this.aboard, this.deck).at); this.tell()
  }
  private hover(dt: number): void {
    const n = this.now
    if (!this.free) { const s = this.led(), k = 1 - Math.exp(-dt * 6); n.yaw += (s.yaw - n.yaw) * k; n.pitch += (s.pitch - n.pitch) * k; n.dist += (s.dist - n.dist) * k; n.fov += (s.fov - n.fov) * k; n.at.lerp(s.at, k) }
    const d = this.drive(), p = this.aim; if (d.lengthSq() > 0 && !this.free) this.take()
    if (!this.free) return
    const v = clamp(p.dist * 0.6, 7, 80) * (this.keys.has('shift') ? 2 : 1), k = this.calm ? 1 : 1 - Math.exp(-dt * (d.lengthSq() ? 7 : 4)); this.speed.x += (d.x * v - this.speed.x) * k; this.speed.y += (d.y * v - this.speed.y) * k
    if (this.speed.lengthSq() > 0.001) this.carry((Math.cos(p.yaw) * this.speed.x - Math.sin(p.yaw) * this.speed.y) * dt, (-Math.sin(p.yaw) * this.speed.x - Math.cos(p.yaw) * this.speed.y) * dt)
    const q = this.calm ? 1 : 1 - Math.exp(-dt * 10); n.yaw += (p.yaw - n.yaw) * q; n.pitch += (p.pitch - n.pitch) * q; n.dist += (p.dist - n.dist) * q; n.fov += (p.fov - n.fov) * q; n.at.lerp(p.at, q)
  }
  private stroll(dt: number): void {
    const f = this.foot!; if (this.aboard !== null) { this.sail(f, this.aboard, dt); return }
    // Someone who ended up inside something is led out by the shortest way.
    if (!this.ground.stand(f.x, f.z)) { const p = this.ground.near(f.x, f.z); if (p) { const x = p.x - f.x, z = p.z - f.z, l = Math.hypot(x, z), s = Math.min(1, 4 * dt / (l || 1)); f.x += x * s; f.z += z * s; f.y = damp(f.y, footing(f.x, f.z) + EYES, 9, dt); return } }
    const d = this.drive(); let vx = 0, vz = 0
    if (d.lengthSq() > 0) { this.way = []; const v = this.keys.has('shift') ? 5.6 : 3; vx = (Math.cos(f.yaw) * d.x - Math.sin(f.yaw) * d.y) * v; vz = (-Math.sin(f.yaw) * d.x - Math.cos(f.yaw) * d.y) * v }
    else if (this.way.length) {
      // First turn towards the place, then go, looking ahead. A drag on the way gives the head back to the visitor.
      while (this.way.length && Math.hypot(this.way[0]!.x - f.x, this.way[0]!.z - f.z) < (this.way.length > 1 ? 0.7 : 0.15)) this.way.shift()
      const p = this.way[0]; if (p) {
        const dx = p.x - f.x, dz = p.z - f.z, l = Math.hypot(dx, dz), off = wrap(Math.atan2(-dx, -dz) - f.yaw); let go = 1, rest = l; for (let i = 1; i < this.way.length; i++) rest += Math.hypot(this.way[i]!.x - this.way[i - 1]!.x, this.way[i]!.z - this.way[i - 1]!.z)
        if (!this.glance && l > 0.35) { if (this.calm) f.yaw += off; else { this.spin.yaw = 0; f.yaw += clamp(off * (1 - Math.exp(-dt * 5)), -2.4 * dt, 2.4 * dt); go = 1 - T.MathUtils.smoothstep(Math.abs(off), 0.3, 1) } f.pitch = damp(f.pitch, -0.03, 1.6, dt) }
        const v = clamp(2.4 + rest * 0.16, 2.4, 5.4) * this.hurry * go * Math.min(1, 0.25 + rest); vx = dx / l * v; vz = dz / l * v
      }
    }
    const k = this.calm ? 1 : 1 - Math.exp(-dt * 10); this.speed.x += (vx - this.speed.x) * k; this.speed.y += (vz - this.speed.y) * k; const v = this.speed.length(), want = v * dt, x = f.x, z = f.z
    if (v > 0.02) this.ground.step(f, this.speed.x * dt, this.speed.y * dt)
    // People are walked round, not through; whoever pushes on in a crowd gets past in the end.
    for (const p of this.round) { const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz), r = p.r * (1 - this.squeeze); if (l < r) { const c = l > 0.01 ? 1 / l : 0, s = Math.min(r - l, 3.4 * dt), X = f.x + (c ? dx * c : 1) * s, Z = f.z + (c ? dz * c : 0) * s; if (this.ground.stand(X, Z)) { f.x = X; f.z = Z } } }
    const got = Math.hypot(f.x - x, f.z - z), slow = v > 0.5 && got < want * 0.35; this.squeeze = clamp(this.squeeze + (slow ? dt * 2.2 : -dt * 0.9), 0, 1); this.stuck = slow ? this.stuck + dt : 0; if (this.stuck > 1.6) { this.way = []; this.stuck = 0 }
    if (v > 0.3) { this.bob += dt * Math.min(9, 4 + v * 1.4); if (v > 1.5 && this.lens < this.wide) this.lens = Math.min(this.wide, damp(this.lens, this.wide + 2, 1.6, dt)) }
    f.y = damp(f.y, footing(f.x, f.z) + EYES, 9, dt)
  }
  /** A few steps on the deck, while the boat carries and turns the visitor. */
  private sail(f: Foot, boat: number, dt: number): void {
    const bow = this.seat(boat, this.deck).yaw; f.yaw += wrap(bow - this.bow); this.bow = bow
    const d = this.drive(), p = this.way[0], a = bow - Math.PI, c = Math.cos(a), s = Math.sin(a); let x = 0, z = 0
    if (d.lengthSq() > 0) { this.way = []; const v = 2.2, X = (Math.cos(f.yaw) * d.x - Math.sin(f.yaw) * d.y) * v, Z = (-Math.sin(f.yaw) * d.x - Math.cos(f.yaw) * d.y) * v; x = X * c - Z * s; z = Z * c + X * s }
    else if (p) { const X = p.x - this.deck.x, Z = p.z - this.deck.z, l = Math.hypot(X, Z), v = Math.min(2, l * 4); if (l < 0.12) this.way = []; else { x = X / l * v; z = Z / l * v } }
    const k = this.calm ? 1 : 1 - Math.exp(-dt * 10); this.speed.x += (x - this.speed.x) * k; this.speed.y += (z - this.speed.y) * k; if (this.speed.length() < 0.02) return
    const q = this.deck, step = [[1, 1], [0, 1], [1, 0]].map(([u, w]) => ({ x: q.x + this.speed.x * dt * u!, z: q.z + this.speed.y * dt * w! })).find(e => this.room(boat, e)); if (step) this.deck = step; else this.way = []
  }
}
