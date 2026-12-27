/** Runs the picture: which camera, how it moves, what the visitor drags. React only passes wishes in and reads numbers out. */
import { aim, clamp, mix, place, seen, viewFrom, type Pose } from './camera'
import { GasRenderer, type GasView } from './engine'
import { centred, HOVER, zoomRange, type Dials, type Position, type Wish } from './journey'
import { edgeOfShadow } from './lens'
import { drift, fall, hoverClock, inSpace, letGo, onTrack, pass, trackPass, weightAt, type Fall } from './orbit'
import { enginePan, exposureAt, firstShot, fly, photoLook, photoPose, ringPose, stand, throughWindow, type Shot } from './shots'
import { SkyWalk } from './sky-walk'
import { findSpots, type Source, type Spot, type Spots } from './trace'
import { locate, pick, sampleSource, type ImagePath, type Pick } from './ray'
import { apply, cross, dot, flip, sum, unit, type V3 } from './turns'
import { film } from '~/components/experiences/world-kit/film'

export type Ring = {
  spot: Wish['spot']
  source?: Source
  sample: Source
  path: ImagePath | null
  spots?: Spots
}

export type News = Dials & {
  position: Position
  /** What was playing has come to its end. */
  ended: boolean
  /** Distance to the centre in black-hole radii, share of light speed, pull of the engine, pace of far-away clocks. */
  r: number; speed: number; weight: number; clock: number
  /** Black-hole time that passes in one second on screen, in radii of light travel. */
  rate: number
  /** For the sound: how far the eye is from the centre, how fast the camera is swinging over to another view, how far the engine is open, and how much the walls of the ship are round the ear. */
  away: number; rush: number; engine: number; inside: number; pan: number; lens: number
  ring: Ring | null
}

/** The gas goes round at about one day per second for a black hole like the one in M87. */
export const GAS_RATE = 1.35
const HOVER_EL = 8.6
/** The window through which the crew looks out, in metres along the ship. */
const WINDOW = 36

const track = trackPass()
export const passHours = track.hours
export const passNearest = track.nearest
const passPeak = onTrack(track.track, track.nearest).angle
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const still = () => ({ az: 0, el: 0, zoom: 1, yaw: 0, pitch: 0, vaz: 0, vel: 0 })

export class Director {
  readonly gas: GasRenderer
  readonly walk = new SkyWalk()
  wish: Wish
  onNews: (news: News) => void = () => {}
  onPick: (selection: Pick) => void = () => {}
  onSky: (state: 'waiting' | 'shown' | 'failed') => void = () => {}
  onMissing: (asset: 'ship' | 'cabin') => void = () => {}
  /** No motion of its own: the picture changes only when the visitor changes something. */
  private calm = false
  /** Extra frames to draw while everything stands still. */
  private due = 90
  private readonly dials: Dials
  private bendGoal: number | null = null
  private flight: Fall = letGo(drift.r, drift.speed, drift.off)
  private from: { shot: Shot; t: number; time: number } | null = null
  private off = still()
  private readonly soft = { tint: 0, colourShift: 1, gone: 0, warmth: 1, aboard: 0, room: 0 }
  /** Seconds since the start, for everything that sways. */
  private time = 0
  private motion = 0
  private round = 0
  private last: Shot
  private ringKey = ''
  private newsAt = 0
  private news: News
  private width = 1; private height = 1
  private lit = false
  private requestedCabin = false
  private loadingSky = false
  private readonly held = new Map<number, [number, number]>()
  private spread = 0
  private readonly stop = new AbortController()

  constructor(canvas: HTMLCanvasElement, wish: Wish, dials: Dials, private readonly folder: string, small: boolean, position = centred(), calm = false) {
    this.wish = wish
    this.calm = calm
    const { az, el, zoom, yaw, pitch } = position
    this.off = { ...still(), az, el, zoom, yaw, pitch }
    this.round = position.round
    if (position.age > 0) this.flight = fall(this.flight, position.age)
    this.gas = new GasRenderer(canvas, small)
    this.dials = { ...dials }
    this.news = { ...dials, position, ended: false, r: 34, speed: 0, weight: 0, clock: 1, rate: GAS_RATE, away: 34, rush: 0, engine: 0, inside: 0, pan: 0, lens: 1, ring: null }
    this.walk.calm = calm
    this.walk.restart()
    if (position.sky) this.walk.restore(position.sky)
    this.last = this.goal(0)
    this.soft.tint = wish.tint ? 1 : 0
    this.soft.gone = wish.gone ? 1 : 0
    this.soft.colourShift = wish.colourShift ? 1 : 0
    this.soft.warmth = wish.warmth
    this.listen(canvas)
  }

  private get aspect() { return this.width / this.height }
  private get upright() { return this.aspect < .9 }
  /** A phone on its side: the words and sliders leave room only on the right. */
  private get low() { return this.height <= 510 && this.width > this.height }

  /** A preference change can arrive halfway through a camera move or a
   * lens demonstration. Settle at the destination without leaving a fade. */
  setCalm(calm: boolean) {
    if (calm === this.calm) return
    this.calm = this.walk.calm = calm
    if (calm) {
      this.from = null
      this.off.vaz = this.off.vel = this.motion = 0
      if (this.bendGoal !== null) { this.dials.bend = this.bendGoal; this.bendGoal = null }
      this.gas.cut()
    }
    this.wake()
  }

  resize(width: number, height: number) {
    this.width = Math.max(2, width); this.height = Math.max(2, height)
    this.walk.resize(this.width, this.height)
    if (this.gas.compiled && this.lit) this.gas.resize(this.width, this.height)
    this.wake()
  }

  wake(frames = 60) { this.due = Math.max(this.due, frames) }

  /** The distance slider replaces any previous wheel or pinch multiplier. */
  useDistanceSlider() { this.off.zoom = 1; this.wake() }

  /** Sets a dial by hand. */
  dial(next: Partial<Dials>) { Object.assign(this.dials, next); this.bendGoal = null; this.wake() }
  /** Lets the light straighten out, or bend again, at an even pace. */
  bendTo(goal: 0 | 1) { if (this.calm) { this.dials.bend = goal; this.gas.cut() } else this.bendGoal = goal; this.wake() }

  /** Enter a guide stop from the actual picture, even in mid-flight. */
  cue(next: Wish, dials: Dials) {
    this.walk.drop()
    this.held.clear()
    this.news.ring = null
    this.flight = letGo(drift.r, drift.speed, drift.off)
    this.dial(dials)
    this.tell(next, true)
  }

  /** Takes over new wishes. Changing the mode or the place starts a camera flight. */
  tell(next: Wish, restart = false) {
    const was = this.wish
    this.wish = next
    const other = next.mode !== was.mode || next.opening !== was.opening, leg = next.mode === 'ship' && next.leg !== was.leg, look = next.mode === 'ship' && next.look !== was.look
    if (restart || other || leg || look || (next.mode === 'ring' && next.spot !== was.spot)) {
      if (next.mode === 'ship' && (was.mode !== 'ship' || leg)) { this.flight = letGo(drift.r, drift.speed, drift.off); this.dials.along = 0 }
      this.news.ended = false
      const boarding = !!this.last.room !== (next.mode === 'ship' && next.look === 'cabin')
      const passage = this.last.view.fade < .999 ? .9 : 2.7
      this.leave(boarding ? passage : look && !leg ? 1.8 : 2.6)
    }
    // the slider takes over from the wheel
    if (next.hover !== was.hover) this.off.zoom = 1
    if (next.mode === 'sky' && (restart || was.mode !== 'sky')) { this.walk.calm = this.calm; this.walk.restart(); if (this.lit) this.fetchSky() }
    this.wake()
  }

  /** Starts a flight from what is on screen now to wherever the wishes point. */
  private leave(time: number) {
    this.from = this.calm ? null : { shot: this.last, t: 0, time }
    if (this.calm) this.gas.cut()
    this.off = still(); this.round = 0
  }

  /** Puts the camera back where the visitor found it. */
  home() { if (this.wish.mode === 'sky') this.walk.restart(); this.leave(1.4); this.wake() }

  /** Take a first orbit under the disc for someone who has not steered yet. */
  dive() {
    this.leave(3.8)
    this.off.az = 108
    this.off.el = -39
    this.off.zoom = .75
    this.wake()
  }

  fetchSky() {
    const { backdrop } = this.gas
    if (backdrop.complete) { this.onSky('shown'); return }
    if (this.loadingSky) return
    this.loadingSky = true
    this.onSky(backdrop.ready ? 'shown' : 'waiting')
    this.gas.fetchSky(this.folder, () => {
      this.wake()
      if (backdrop.ready) this.onSky('shown')
    }).catch(error => {
      if (this.stop.signal.aborted) return
      console.warn('sky', error)
      if (!backdrop.ready) this.onSky('failed')
    }).finally(() => { this.loadingSky = false })
  }

  /** The set-up the current wishes ask for. */
  private goal(delta: number): Shot {
    const { wish, aspect, off } = this, wide = !this.upright
    this.news.rate = GAS_RATE
    if (wish.mode === 'sky') return this.wander(delta)
    if (wish.mode === 'ship') return wish.opening ? firstShot(aspect, this.time, wide ? .16 : 0, off, this.low) : this.board(delta)
    const near = wish.mode === 'ring' && wish.spot === 'near', pose = wish.mode === 'ring' ? ringPose(wish.spot, aspect) : photoPose(this.dials.at, aspect)
    // In Ring both faces have fixed names and colours, so keep the eye
    // above the plane. Free flight lets the visitor fly underneath it.
    this.orbit(pose, near ? 8 : 15, near ? 22 : 90, wish.mode === 'ring')
    const shift: [number, number] = wide ? [0, .04] : [0, wish.mode === 'ring' && !near ? -.1 : -.02]
    if (this.low && !near) {
      // Leave the left half for the caption and keep the bottom arc above
      // the controls, even on an older 568 × 320 phone.
      shift[0] = .37
      shift[1] = .18
      pose.fov *= wish.mode === 'photo' ? mix(1.48, 1.3, this.dials.at) : 1.3
    }
    return { view: viewFrom(pose, { shift, ...(wish.mode === 'ring' ? { mass: this.dials.bend ** 2 } : photoLook(this.dials.at)) }), craft: null, room: null }
  }

  /** What the visitor's hand adds to a camera that goes round the hole. */
  private orbit(pose: Pose, low: number, high: number, above: boolean) {
    const { off } = this
    off.zoom = clamp(off.zoom, low / pose.R, high / pose.R)
    pose.R *= off.zoom
    pose.az += off.az
    const el = above ? clamp(pose.el + off.el, 4.5, 70) : clamp(pose.el + off.el, -80, 85)
    off.el = el - pose.el; pose.el = el
  }

  private wander(delta: number): Shot {
    const { walk } = this, turn = this.gas.turnOfSky
    walk.step(delta)
    // out of the frame of the sky into that of the disc
    const here = (v: V3): V3 => sum([v[0], turn[0]], [v[1], turn[1]], [v[2], turn[2]]), hole = here(walk.hole)
    const view = { ...viewFrom({ R: walk.r, el: 0, az: 0, yaw: 0, pitch: 0, roll: 0, fov: 50, exposure: 1 }, { gas: 0, shift: this.low ? [.32, .13] : [0, 0] }), p: [-hole[0] * walk.r, -hole[1] * walk.r, -hole[2] * walk.r] as V3, r: here(apply(walk.eye, [1, 0, 0])), u: here(apply(walk.eye, [0, 1, 0])), f: here(apply(walk.eye, [0, 0, -1])), tanY: walk.tan[1] }
    return { view, craft: null, room: null }
  }

  /** Where the ship is, how it moves, and what the numbers say. */
  private sail(delta: number): { p: V3; beta: V3; nose: V3; engine: number } {
    const { wish, news: n } = this, leg = wish.look === 'free' ? 'hover' : wish.leg
    if (leg === 'hover') {
      const p = place(wish.hover, HOVER_EL, 24)
      // it takes a push straight away from the hole to stay
      return { p, beta: [0, 0, 0], nose: unit(p), engine: 1 }
    }
    const run = wish.playing && !this.from
    let f: Fall
    if (leg === 'drift') {
      n.rate = 13 * wish.pace
      if (run) this.flight = fall(this.flight, n.rate * delta)
      f = this.flight
    } else {
      const { dials } = this, now = onTrack(track.track, dials.along)
      n.rate = 6.5 * (now.r / 8) ** .75 * wish.pace
      if (run) { dials.along = Math.min(1, dials.along + n.rate * delta / track.track[track.track.length - 1].time); if (dials.along >= 1) n.ended = true }
      f = onTrack(track.track, dials.along)
    }
    const { p, beta } = leg === 'drift' ? inSpace(f, drift.tilt, .9, drift.start) : inSpace(f, pass.tilt, passPeak, 30)
    return { p, beta, nose: unit(beta), engine: 0 }
  }

  private board(delta: number): Shot {
    const { wish, off, upright, aspect } = this, { p, beta, nose, engine } = this.sail(delta), hover = engine > 0, free = wish.look === 'free'
    const base = Math.hypot(...p)
    const R = free ? clamp(base * off.zoom, HOVER.min, HOVER.max) : base, to = hover ? flip(nose) : seen(unit(flip(p)), beta), turned = aim(p, to)
    // close in, the shadow fills more than half the sky: look up along its edge, where the light is left
    const close = hover ? 1 - smooth(1.1, 4.5, R) : 0, last = hover ? 1 - smooth(1.1, 1.4, R) : 0
    const edge = hover ? Math.max(0, edgeOfShadow(R) * 180 / Math.PI + mix(-17, 28, close) + 15 * last) * .97 : 0
    const sway = this.calm ? 0 : Math.sin(this.time * .23), bob = this.calm ? 0 : Math.sin(this.time * .31 + 1)
    const pose: Pose = { R, el: Math.asin(clamp(p[2] / base, -1, 1)) * 180 / Math.PI, az: Math.atan2(p[1], p[0]) * 180 / Math.PI, yaw: turned.yaw + off.yaw, pitch: turned.pitch + edge + off.pitch, roll: 0, fov: 0, exposure: exposureAt(R) }
    const angle = (degrees: number) => clamp((degrees + 26 * close + 35 * last) / off.zoom, 18, 128)
    const shift: [number, number] = this.low ? [.31, .12] : [0, .04]
    if (free) {
      pose.R = base; pose.pitch = turned.pitch + edge; pose.fov = clamp((upright ? 66 : 46) + 26 * close + 35 * last, 18, 128)
      this.orbit(pose, HOVER.min, HOVER.max, false)
      return { view: viewFrom(pose, { shift }), craft: null, room: null }
    }
    if (wish.look === 'cabin') {
      pose.fov = (upright ? 92 : 66) / off.zoom
      const window = viewFrom({ ...pose, yaw: turned.yaw, pitch: turned.pitch + edge }, { beta, ship: 1, shift: this.low ? shift : [0, 0] })
      const { r, u, f } = window
      return { view: throughWindow(window, aspect, off), craft: { nose, up: this.upOf(nose), engine, eye: [0, 0, WINDOW] }, room: { window: { x: r, y: u, z: f }, push: 0, sway: [.5 * sway, .4 * bob] } }
    }
    if (wish.look === 'round') return this.circle(p, beta, { nose, up: this.upOf(nose), engine }, pose)
    pose.fov = angle(upright ? 74 : 56)
    // the ship keeps room ahead of its nose
    const side = !hover && dot(nose, cross(unit([-p[0], -p[1], 0]), [0, 0, 1])) < 0 ? -1 : 1
    if (hover) { pose.yaw -= upright ? 4 : 15; pose.pitch -= upright ? 2 : 9 }
    // The normal hover framing already has a rightward yaw. At the
    // horizon the gaze turns back, so restore the landscape offset.
    if (this.low && hover) shift[0] *= close
    const view = viewFrom(pose, { beta, ship: 1, shift })
    const x = upright ? hover ? -.085 : .02 : this.low ? .55 - .13 * close : hover ? -.365 : -.34 * side
    const y = upright ? -.245 : this.low ? -.06 : -.305
    const away = this.low ? 151 + 26 * close : upright ? 151 : 126
    const craft = stand(view, aspect, { nose, up: this.upOf(nose), engine }, x + .008 * sway, y + .01 * bob, away)
    return { view, craft, room: null }
  }

  private upOf(nose: V3): V3 { return Math.abs(nose[2]) > .95 ? [1, 0, 0] : [0, 0, 1] }

  /** The camera swings to and fro behind the ship, so that the hole keeps passing by beyond it. A hand can take it all the way round. */
  private circle(p: V3, beta: V3, lie: { nose: V3; up: V3; engine: number }, pose: Pose): Shot {
    const { off, upright } = this, out = unit([p[0], p[1], 0]), right: V3 = cross(flip(out), [0, 0, 1]), swing = (Math.sin(this.round * .11 + .5) * 42 + off.az) * Math.PI / 180, lift = clamp(13 + off.el, -80, 80) * Math.PI / 180
    off.el = lift * 180 / Math.PI - 13
    const eye = sum([Math.cos(swing) * Math.cos(lift), out], [Math.sin(swing) * Math.cos(lift), right], [Math.sin(lift), [0, 0, 1]]), away = clamp((upright ? 170 : this.low ? 162 : 104) / off.zoom, 52, 420)
    const { yaw, pitch } = aim(p, flip(eye))
    const view = viewFrom({ ...pose, yaw, pitch, fov: upright ? 62 : 46 }, { beta, ship: 1 })
    return { view, craft: stand(view, this.aspect, lie, upright ? 0 : this.low ? .36 : -.1, upright ? -.08 : this.low ? .04 : -.14, away), room: null }
  }

  /** One frame. `ms`: time since the last one. */
  frame(ms: number) {
    const { gas, wish, soft } = this
    if (!this.lit) {
      if (!gas.compiled) return false
      gas.prepare(); gas.resize(this.width, this.height); this.lit = true
      this.fetchSky()
    }
    if (wish.mode === 'ship' && wish.look !== 'free' && !gas.ship) {
      gas.fetchShip(() => this.wake()).catch(error => {
        if (!this.stop.signal.aborted) { console.warn('spaceship', error); this.onMissing('ship') }
      })
    }
    const delta = clamp(ms, 0, 100) / 1000
    const flying = wish.mode === 'ship' && wish.leg !== 'hover' && wish.look !== 'free' && !wish.opening
    const playing = wish.playing && (flying || wish.mode === 'photo')
    if (this.calm && !playing && this.due <= 0 && !this.held.size) return true
    this.due--
    if (!this.calm) { this.time += delta; if (!this.held.size && !this.from) this.round += delta }
    this.walk.calm = this.calm
    const settle = this.calm ? 1 : 1 - Math.exp(-delta * 5)
    const toward = (key: keyof typeof soft, value: number, step = settle) => { soft[key] += (value - soft[key]) * step; if (Math.abs(value - soft[key]) < .002) soft[key] = value }
    toward('tint', wish.mode === 'ring' && wish.tint ? 1 : 0)
    toward('colourShift', wish.mode === 'ship' && !wish.colourShift ? 0 : 1)
    toward('warmth', wish.mode === 'ship' ? wish.warmth : 1)
    if (gas.ship?.ready) toward('aboard', 1, this.calm ? 1 : 1 - Math.exp(-delta * 2.5))
    if (gas.ship?.cabin.ready) toward('room', 1, this.calm ? 1 : 1 - Math.exp(-delta * 4))
    // taking the hole away changes its mass, so every step on the way is a true picture too
    soft.gone = this.calm ? (wish.gone ? 1 : 0) : clamp(soft.gone + (wish.gone && wish.mode === 'sky' ? delta : -delta) / 2.4, 0, 1)
    this.run(delta)
    this.inertia(delta)

    let shot = this.goal(delta)
    if (this.from) {
      this.from.t = Math.min(1, this.from.t + delta / this.from.time)
      shot = fly(this.from.shot, shot, this.from.t)
      if (this.from.t >= 1) this.from = null
    }
    const was = this.last.view
    this.last = shot
    const { p } = shot.view, R = Math.hypot(...p), el = Math.asin(p[2] / R) * 180 / Math.PI
    const view: GasView = { ...shot.view, tint: soft.tint, colourShift: soft.colourShift, cloud: smooth(1.9, 3.8, R) * (1 - smooth(17, 27, R)) * mix(1, smooth(1.5, 5, Math.abs(el)), smooth(11, 14.5, R)), ship: shot.view.ship * (shot.room ? soft.room : soft.aboard), mass: shot.view.mass * Math.exp(-13 * smooth(0, 1, soft.gone)) }
    if (gas.ship) {
      gas.ship.time = this.time; gas.ship.inside = shot.room; if (shot.craft) gas.ship.stand = shot.craft
      if (!this.requestedCabin && gas.ship.ready && wish.mode === 'ship' && !wish.opening && wish.look !== 'free') {
        this.requestedCabin = true
        gas.ship.cabin.load().then(() => this.wake(), error => {
          if (!this.stop.signal.aborted) { console.warn('cabin', error); this.onMissing('cabin') }
        })
      }
    }
    film({ director: this, view, viewFrom, delta })
    gas.warmth = soft.warmth
    gas.streak = mix(1, .5, smooth(15, 60, Math.abs(el)))
    gas.render(view, this.calm && !(flying && wish.playing) ? 0 : (flying ? (wish.playing ? this.news.rate : 0) : GAS_RATE) * delta)
    gas.fine.show(gas.gl)
    if (!this.calm) gas.pace(ms)
    // The clock and the sound follow the moving camera, not its destination.
    this.news.r = R
    this.news.speed = Math.hypot(...view.beta)
    this.news.clock = hoverClock(R) / Math.sqrt(1 - this.news.speed ** 2)
    this.news.weight = weightAt(R) * (shot.craft?.engine ?? 0)
    const angle = Math.sqrt(Math.max(0, 2 - 2 * dot(was.f, view.f)))
    const push = Math.abs(Math.log(R / this.news.away)) + .5 * Math.abs(Math.log(was.tanY / view.tanY))
    const lens = Math.sqrt(view.mass) * (1 - .65 * view.photo)
    const change = .26 * angle + .65 * push + .66 * Math.abs(lens - this.news.lens)
    this.motion = this.calm ? 0 : Math.max(this.motion * Math.exp(-delta * 4), .65 * Math.min(1, change / Math.max(delta, .01)))
    this.news.engine = (shot.craft?.engine ?? 0) * view.ship
    this.news.inside = shot.room ? view.ship : 0
    this.news.away = R
    this.news.pan = enginePan(shot, this.aspect)
    this.news.lens = lens
    this.news.rush = Math.max(this.motion, this.from ? Math.sin(Math.PI * this.from.t) : 0)
    this.tellNews(view, ms)
    return true
  }

  /** Moves the dials that play by themselves. */
  private run(delta: number) {
    const { dials, wish, news } = this
    if (wish.mode === 'photo' && wish.playing && !this.from) { dials.at = Math.min(1, dials.at + delta / 9); if (dials.at >= 1) news.ended = true }
    if (!this.from && this.bendGoal !== null) {
      const step = delta / 3.6, gap = this.bendGoal - dials.bend
      if (Math.abs(gap) <= step) { dials.bend = this.bendGoal; this.bendGoal = null } else dials.bend += Math.sign(gap) * step
    }
  }

  private tellNews(view: GasView, ms: number) {
    this.newsAt += ms
    if (this.newsAt < 60) return
    this.newsAt = 1
    const n = this.news
    n.ring = !this.from && this.wish.mode === 'ring' ? this.inspect(view) : null
    const { az, el, zoom, yaw, pitch } = this.off, { hole, eye, r } = this.walk
    const sky = this.wish.mode === 'sky' ? { hole, eye, r } : undefined
    const position = { az, el, zoom, yaw, pitch, age: this.flight.time, round: this.round, sky }
    this.onNews({ ...n, ...this.dials, position })
    n.ended = false
  }

  /** Geometry stays put while the gas swirls. Recompute only when the lens,
   * source or camera changes, including changes of aspect on a phone. */
  private inspect(view: GasView): Ring {
    const { spot, source } = this.wish
    const key = [this.aspect, ...view.p, ...view.f, ...view.shift, view.tanY, view.mass].join(',')
    const last = this.news.ring
    if (last && last.spot === spot && last.source === source && key === this.ringKey) return last
    this.ringKey = key
    const sample = sampleSource(Math.atan2(view.p[1], view.p[0]))
    const spots = spot === 'far' && !source ? findSpots(view, this.aspect) : undefined
    const path = spots ? null : locate(view, this.aspect, source ?? sample)
    return { spot, source, sample, path, spots }
  }

  /** A tap uses the displayed frame, even while the slider is moving. */
  choose(at: Spot) {
    if (this.wish.mode !== 'ring' || this.from || !this.lit) return
    this.off.vaz = this.off.vel = 0
    this.bendGoal = null
    this.onPick(pick(this.last.view, this.aspect, at))
    this.wake()
  }

  private inertia(delta: number) {
    const { off } = this
    if (this.held.size) return
    const slow = Math.exp(-delta * 2.6)
    if (Math.abs(off.vaz) + Math.abs(off.vel) > .02) { off.az += off.vaz * delta; off.el += off.vel * delta; off.vaz *= slow; off.vel *= slow; this.wake(20) }
    // scrubbing the opening brings the camera back to its own path
    if (this.wish.mode === 'photo' && this.wish.playing) { const k = Math.exp(-delta * 2); off.az *= k; off.el *= k; off.zoom = off.zoom ** k }
  }

  /** True where a drag turns the head; elsewhere it carries the camera round the hole or the ship. */
  private get gazing() { return !this.wish.opening && this.wish.mode === 'ship' && (this.wish.look === 'front' || this.wish.look === 'cabin') }

  /** Turns the view by so many degrees. */
  turn(x: number, y: number) {
    const { off } = this, { wish } = this
    if (wish.mode === 'sky') { this.walk.nudge(x * .3, -y * .5); this.wake(); return }
    if (this.gazing) {
      const k = this.last.view.tanY / .45
      off.yaw -= x * k
      off.pitch = clamp(off.pitch + y * k, -80, 80)
    } else { off.az -= x; off.el += y }
    this.wake()
  }
  zoom(k: number) {
    if (!(k > 0) || !Number.isFinite(k)) return
    if (this.wish.mode === 'sky') this.walk.zoomBy(k)
    else {
      const telescope = this.wish.mode === 'ship' && this.wish.look !== 'free'
      this.off.zoom = clamp(this.off.zoom * (telescope ? k : 1 / k), ...zoomRange(this.wish))
    }
    this.wake()
  }

  private listen(canvas: HTMLCanvasElement) {
    const { signal } = this.stop
    const spot = (event: PointerEvent): [number, number] => [event.clientX, event.clientY]
    const part = ([x, y]: [number, number]): [number, number] => {
      const box = canvas.getBoundingClientRect(), { shift } = this.last.view
      return [(x - box.left) / box.width * 2 - 1 - shift[0], 1 - (y - box.top) / box.height * 2 - shift[1]]
    }
    const apart = () => { const [a, b] = [...this.held.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
    let moved = 0, tap: [number, number] | null = null
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId); this.held.set(event.pointerId, spot(event)); this.off.vaz = this.off.vel = 0; this.spread = this.held.size === 2 ? apart() : 0; moved = event.timeStamp
      tap = this.wish.mode === 'ring' && !this.from && this.held.size === 1 && event.button === 0 ? spot(event) : null
      if (this.wish.mode === 'sky') { if (this.held.size === 1) this.walk.grab(...part(spot(event)), this.gas.backdrop.ring); else this.walk.drop() }
    }, { signal })
    canvas.addEventListener('pointermove', event => {
      const was = this.held.get(event.pointerId)
      if (!was) return
      const now = spot(event)
      if (tap && Math.hypot(tap[0] - now[0], tap[1] - now[1]) <= 6) return
      tap = null
      this.held.set(event.pointerId, now)
      if (this.held.size > 1) {
        const d = apart()
        if (this.spread) this.zoom(d / this.spread)
        this.spread = d
        return
      }
      if (this.wish.mode === 'sky') { this.walk.pull(...part(now)); this.wake(); return }
      const k = 90 / Math.max(420, Math.min(this.width, this.height)), x = (now[0] - was[0]) * k, y = (now[1] - was[1]) * k, dt = Math.max(8, event.timeStamp - moved) / 1000, gazing = this.gazing
      moved = event.timeStamp
      this.turn(gazing ? x * .55 : x, gazing ? y * .55 : y * .6)
      if (!gazing && !this.calm) { this.off.vaz = mix(this.off.vaz, clamp(-x / dt, -160, 160), .4); this.off.vel = mix(this.off.vel, clamp(y * .6 / dt, -90, 90), .4) }
    }, { signal })
    const drop = (event: PointerEvent) => {
      if (!this.held.delete(event.pointerId)) return
      if (event.type === 'pointerup' && tap && Math.hypot(tap[0] - event.clientX, tap[1] - event.clientY) <= 6) {
        const box = canvas.getBoundingClientRect()
        this.choose({ x: (event.clientX - box.left) / box.width * 2 - 1, y: 1 - (event.clientY - box.top) / box.height * 2 })
      }
      tap = null
      this.spread = this.held.size === 2 ? apart() : 0
      if (!this.held.size) this.walk.drop()
      // A pinch can turn into a one-finger drag without a fresh pointerdown.
      else if (this.held.size === 1 && this.wish.mode === 'sky') {
        this.walk.grab(...part([...this.held.values()][0]), this.gas.backdrop.ring)
      }
      if (event.type !== 'pointerup' || event.timeStamp - moved > 80) this.off.vaz = this.off.vel = 0
      this.wake()
    }
    canvas.addEventListener('pointerup', drop, { signal }); canvas.addEventListener('pointercancel', drop, { signal }); canvas.addEventListener('lostpointercapture', drop, { signal })
    const cancel = () => {
      tap = null
      this.held.clear()
      this.walk.drop()
      this.off.vaz = this.off.vel = 0
    }
    window.addEventListener('blur', cancel, { signal })
    document.addEventListener('visibilitychange', cancel, { signal })
    canvas.addEventListener('wheel', event => { tap = null; event.preventDefault(); this.zoom(Math.exp(-event.deltaY * .0012)) }, { passive: false, signal })
  }

  /** Draws the current frame again so that it can be read back for a share card. */
  snapshot() {
    if (!this.lit) return null
    this.gas.again()
    return this.gas.canvas.toDataURL('image/jpeg', .9)
  }

  dispose() { this.stop.abort(); this.onPick = () => {}; this.onNews = () => {}; this.onSky = () => {}; this.onMissing = () => {}; this.gas.dispose() }
}
