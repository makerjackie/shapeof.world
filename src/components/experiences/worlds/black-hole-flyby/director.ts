/** Runs the picture: which camera, how it moves, what the visitor drags. React only passes wishes in and reads numbers out. */
import { aim, blend, clamp, closest, ease, mix, place, seen, viewFrom, type Pose } from './camera'
import { GasRenderer, type GasView, type V3 } from './engine'
import { Galaxy } from './galaxy'
import { drift, fall, fallClock, hoverClock, inSpace, letGo, onTrack, pass, shadowAngle, speedOf, trackPass, weightAt, type Fall } from './orbit'
import { findSpots, type Spots } from './trace'
import { film } from '~/components/experiences/world-kit/film'

export const modes = ['photo', 'ring', 'sky', 'ship'] as const
export type ModeId = (typeof modes)[number]
export const spots = ['near', 'far'] as const
export const legs = ['hover', 'drift', 'pass'] as const
export type Leg = (typeof legs)[number]
export const looks = ['front', 'side', 'above', 'ahead', 'behind'] as const
export type Look = (typeof looks)[number]

/** What the visitor wants to see. */
export type Wish = {
  mode: ModeId
  spot: (typeof spots)[number]
  tint: boolean
  leg: Leg
  hover: number
  playing: boolean
  pace: number
  look: Look
  rocket: boolean
  colourShift: boolean
  warmth: number
  gone: boolean
  /** The large first title is on screen, so the picture moves aside. */
  opening: boolean
}

/** What moves by itself or under a slider. */
export type Dials = {
  /** Photo: 0 as blurred as the 2019 picture, 1 sharp and seen from the side. */
  at: number
  /** Ring: 1 light bends as it should, 0 light goes straight. */
  bend: number
  /** Ship: how far along the pass, 0 to 1. */
  along: number
}

export type News = Dials & {
  /** What was playing has come to its end. */
  ended: boolean
  /** Distance to the centre in black-hole radii, share of light speed, pull of the engine, pace of far-away clocks. */
  r: number; speed: number; weight: number; clock: number
  /** Black-hole time that passes in one second on screen, in radii of light travel. */
  rate: number
  spots: Spots | null
}

/** The gas goes round at about one day per second for a black hole like the one in M87. */
export const GAS_RATE = 1.35
export const HOVER = { min: 1.1, max: 40 } as const
const HOVER_EL = 8.6
/** Blur of the 2019 picture: a beam of 20 millionths of an arc second against a black hole 7.6 wide. */
const SMEAR = 1.117

/** The camera is told how wide the picture has to be, so a phone held upright sees the same thing. */
const across = (degrees: number, aspect: number, tallest = 88) => Math.min(tallest, 2 * Math.atan(Math.tan(degrees * Math.PI / 360) / aspect) * 180 / Math.PI)

export function photoPose(at: number, aspect: number): Pose {
  const swing = ease(.36, 1, at), upright = aspect < .9
  const wide = upright ? across(44, aspect) : 40, close = upright ? across(28, aspect) : 31
  return { R: 34, el: mix(73, 7.2, swing), az: mix(-22, 20, swing), yaw: 0, pitch: 0, roll: mix(80, upright ? -14 : -3.5, swing), fov: mix(close, wide, swing), exposure: 1 }
}
export function ringPose(spot: 'near' | 'far', aspect: number): Pose {
  if (spot === 'far') return photoPose(1, aspect)
  return aspect < .9
    ? { R: 12.2, el: 8.6, az: 11, yaw: -3, pitch: 5, roll: -3, fov: across(38, aspect, 70), exposure: .74 }
    : { R: 11.81, el: 7.88, az: 11, yaw: -9.5, pitch: 5.7, roll: -3.2, fov: Math.min(37.5, across(62, aspect)), exposure: .7 }
}

const track = trackPass()
export const passHours = track.hours
export const passNearest = track.nearest
const passPeak = onTrack(track.track, track.nearest).angle
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const looking: Record<Look, { yaw: number; pitch: number; x: number; y: number; away: number }> = {
  front: { yaw: 0, pitch: 0, x: .44, y: -.34, away: 30 },
  side: { yaw: -19.6, pitch: 7.3, x: .12, y: -.3, away: 21 },
  above: { yaw: 14, pitch: 17, x: .2, y: -.12, away: 34 },
  ahead: { yaw: 0, pitch: 0, x: .3, y: -.36, away: 27 },
  behind: { yaw: 0, pitch: 0, x: .3, y: -.36, away: 27 },
}

export class Director {
  readonly gas: GasRenderer
  galaxy: Galaxy | null = null
  wish: Wish
  onNews: (news: News) => void = () => {}
  onSky: (state: 'waiting' | 'shown' | 'failed') => void = () => {}
  /** No motion of its own: the picture changes only when the visitor changes something. */
  calm = false
  /** Extra frames to draw while everything stands still. */
  private due = 90
  private readonly dials: Dials
  private bendGoal: number | null = null
  private flight: Fall = letGo(drift.r, drift.speed, drift.off)
  private pose: Pose
  private from: { pose: Pose; view: GasView; t: number; time: number } | null = null
  private off = { az: 0, el: 0, zoom: 1, yaw: 0, pitch: 0, vaz: 0, vel: 0 }
  private shift: [number, number] = [0, 0]
  private readonly soft = { tint: 0, colourShift: 1, rocket: 0, gone: 0, warmth: 1, dim: 1 }
  private last: GasView
  private spotsAt = 0
  private newsAt = 0
  private news: News
  private width = 1; private height = 1
  private lit = false
  private readonly held = new Map<number, [number, number]>()
  private spread = 0
  private readonly stop = new AbortController()

  constructor(gasCanvas: HTMLCanvasElement, private readonly skyCanvas: HTMLCanvasElement, wish: Wish, dials: Dials, private readonly folder: string, private readonly small: boolean) {
    this.wish = wish
    this.gas = new GasRenderer(gasCanvas, small)
    this.dials = { ...dials }
    this.news = { ...dials, ended: false, r: 34, speed: 0, weight: 0, clock: 1, rate: GAS_RATE, spots: null }
    this.pose = this.goal(0).pose
    this.last = viewFrom(this.pose)
    this.soft.tint = wish.tint ? 1 : 0; this.soft.warmth = wish.warmth
    this.listen(gasCanvas)
  }

  private get aspect() { return this.width / this.height }
  private get upright() { return this.aspect < .9 }

  resize(width: number, height: number) {
    this.width = Math.max(2, width); this.height = Math.max(2, height)
    if (this.gas.compiled && this.lit) this.gas.resize(this.width, this.height)
    this.galaxy?.resize(this.width, this.height)
    this.wake()
  }

  wake(frames = 60) { this.due = Math.max(this.due, frames) }

  /** Sets a dial by hand. */
  dial(next: Partial<Dials>) { Object.assign(this.dials, next); this.bendGoal = null; this.wake() }
  /** Lets the light straighten out, or bend again, at an even pace. */
  bendTo(goal: 0 | 1) { if (this.calm) { this.dials.bend = goal; this.gas.cut() } else this.bendGoal = goal; this.wake() }

  /** Takes over new wishes. Changing the mode or the place starts a camera flight. */
  tell(next: Wish) {
    const was = this.wish
    this.wish = next
    const moved = next.mode !== was.mode || (next.mode === 'ring' && next.spot !== was.spot) || (next.mode === 'ship' && (next.leg !== was.leg || next.look !== was.look))
    if (moved && next.mode !== 'sky') {
      if (next.mode === 'ship' && (was.mode !== 'ship' || next.leg !== was.leg)) { this.flight = letGo(drift.r, drift.speed, drift.off); this.dials.along = 0 }
      const long = next.mode !== was.mode || next.leg !== was.leg || next.spot !== was.spot
      if (was.mode === 'sky') { this.from = null; this.gas.cut() } else this.from = this.calm ? null : { pose: this.pose, view: this.last, t: 0, time: long ? 2.6 : 1.3 }
      if (this.calm) this.gas.cut()
      this.off = { az: 0, el: 0, zoom: 1, yaw: 0, pitch: 0, vaz: 0, vel: 0 }
    }
    if (next.mode === 'ring' && was.mode !== 'ring') { this.dials.bend = 1; this.bendGoal = null }
    if (next.mode === 'photo' && was.mode !== 'photo') this.dials.at = 1
    if (next.mode === 'ship') void this.gas.fetchShip().then(() => this.wake(), error => console.warn('spaceship', error))
    if (next.mode === 'sky' && was.mode !== 'sky') this.openSky()
    this.wake()
  }

  /** Puts the camera back where the visitor found it. */
  home() {
    if (this.wish.mode === 'sky') { this.galaxy?.restart(); this.wake(); return }
    this.from = this.calm ? null : { pose: this.pose, view: this.last, t: 0, time: 1.2 }
    this.off = { az: 0, el: 0, zoom: 1, yaw: 0, pitch: 0, vaz: 0, vel: 0 }
    this.wake()
  }

  private openSky() {
    try {
      if (!this.galaxy) {
        const galaxy = this.galaxy = new Galaxy(this.skyCanvas, this.small)
        galaxy.calm = this.calm; galaxy.onHold = () => this.wake()
        galaxy.resize(this.width, this.height)
        galaxy.load(this.folder).then(() => { galaxy.restart(); this.wake(); if (this.wish.mode === 'sky') this.onSky('shown') }, () => { this.galaxy = null; galaxy.dispose(); if (this.wish.mode === 'sky') this.onSky('failed') })
        this.onSky('waiting')
      } else if (this.galaxy.ready) { this.galaxy.restart(); this.onSky('shown') } else this.onSky('waiting')
    } catch { this.onSky('failed') }
  }

  /** The camera the current wishes ask for. `away`: how far the picture makes room for the words at its left. */
  private goal(delta: number): { pose: Pose; rest: Partial<GasView>; away: number } {
    const { wish, aspect, off } = this
    if (wish.mode === 'ship') return this.fly(delta)
    const pose = wish.mode === 'ring' ? ringPose(wish.spot, aspect) : photoPose(wish.mode === 'photo' ? this.dials.at : 1, aspect)
    const near = wish.mode === 'ring' && wish.spot === 'near'
    pose.R = clamp(pose.R * off.zoom, near ? 8 : 15, near ? 22 : 90)
    pose.az += off.az
    const el = near ? clamp(pose.el + off.el, 4.5, 70) : clamp(pose.el + off.el, -80, 85)
    off.el = el - pose.el; pose.el = el
    if (wish.mode !== 'photo') return { pose, rest: { mass: wish.mode === 'ring' ? this.dials.bend ** 2 : 1 }, away: 0 }
    const blur = 1 - smooth(.02, .4, this.dials.at)
    return { pose, rest: { mass: 1, smear: SMEAR * blur, photo: smooth(0, .75, blur), photoExposure: 1.7 }, away: 0 }
  }

  private fly(delta: number) {
    const { wish, off } = this, upright = this.upright
    let p: V3, beta: V3 = [0, 0, 0], nose: V3, engine = 1
    const n = this.news
    if (wish.leg === 'hover') {
      p = place(wish.hover, HOVER_EL, 24)
      nose = [p[0] / wish.hover, p[1] / wish.hover, p[2] / wish.hover]
      n.r = wish.hover; n.speed = 0; n.weight = weightAt(wish.hover); n.clock = hoverClock(wish.hover); n.rate = GAS_RATE
    } else {
      engine = 0
      const run = wish.playing && !this.from
      let f: Fall
      if (wish.leg === 'drift') {
        n.rate = 13 * wish.pace
        if (run) this.flight = fall(this.flight, n.rate * delta)
        f = this.flight
      } else {
        const { dials } = this, now = onTrack(track.track, dials.along)
        n.rate = 6.5 * (now.r / 8) ** .75 * wish.pace
        if (run) { dials.along = Math.min(1, dials.along + n.rate * delta / track.track[track.track.length - 1].time); if (dials.along >= 1) n.ended = true }
        f = onTrack(track.track, dials.along)
      }
      const there = wish.leg === 'drift' ? inSpace(f, drift.tilt, .9, drift.start) : inSpace(f, pass.tilt, passPeak, 30)
      p = there.p; beta = there.beta
      const v = speedOf(f)
      n.r = f.r; n.speed = Math.hypot(v.out, v.around); n.weight = 0; n.clock = fallClock(f)
      nose = [beta[0] / n.speed, beta[1] / n.speed, beta[2] / n.speed]
    }
    const R = Math.hypot(...p), view = looking[wish.look], to: V3 = [-p[0] / R, -p[1] / R, -p[2] / R]
    const facing = wish.look === 'ahead' ? nose : wish.look === 'behind' ? [-nose[0], -nose[1], -nose[2]] as V3 : seen(to, beta)
    const turned = aim(p, facing)
    // close in, the shadow fills more than half the sky: look up along its edge, where the light is left
    const close = wish.leg === 'hover' ? 1 - smooth(1.1, 4.5, R) : 0, last = wish.leg === 'hover' ? 1 - smooth(1.1, 1.4, R) : 0
    const edge = wish.leg === 'hover' && wish.look !== 'behind' ? Math.max(0, shadowAngle(R) * 180 / Math.PI + mix(-17, 28, close) + 15 * last) * .97 : 0
    const s = Math.sqrt(1 - 1 / R)
    const pose: Pose = {
      R, el: Math.asin(clamp(p[2] / R, -1, 1)) * 180 / Math.PI, az: Math.atan2(p[1], p[0]) * 180 / Math.PI,
      yaw: turned.yaw + view.yaw * (upright ? .5 : 1) + off.yaw, pitch: turned.pitch + edge + view.pitch + off.pitch, roll: 0,
      fov: clamp(((upright ? 66 : 48) + 26 * close + 35 * last) / off.zoom, 18, 128), exposure: mix(.72, 1, smooth(12, 30, R)) * s ** 2.6,
    }
    const ship = this.gas.ship
    if (ship) ship.stand = { nose, up: [0, 0, 1], x: upright ? view.x * .55 : view.x, y: upright ? view.y - .06 + .2 * (1 - smooth(640, 760, this.height)) : view.y, away: view.away * (upright ? 1.45 : 1), engine }
    return { pose, rest: { beta, mass: 1 }, away: last }
  }

  /** One frame. `ms`: time since the last one. */
  frame(ms: number) {
    const { gas, wish, soft } = this
    if (!this.lit) {
      if (!gas.compiled) return false
      gas.prepare(); gas.resize(this.width, this.height); this.lit = true
      if (wish.mode === 'ship') void gas.fetchShip().then(() => this.wake(), error => console.warn('spaceship', error))
      if (wish.mode === 'sky') this.openSky()
    }
    const delta = clamp(ms, 0, 60) / 1000
    if (this.calm && this.due <= 0 && !this.held.size && !this.galaxy?.held) return true
    this.due--
    const settle = this.calm ? 1 : 1 - Math.exp(-delta * 5)
    const toward = (key: keyof typeof soft, value: number) => { soft[key] += (value - soft[key]) * settle; if (Math.abs(value - soft[key]) < .002) soft[key] = value }

    if (wish.mode === 'sky' && this.galaxy?.ready) {
      const galaxy = this.galaxy
      // taking the hole away changes its mass, so every step on the way is a true picture too
      if (this.calm) soft.gone = wish.gone ? 1 : 0; else soft.gone = clamp(soft.gone + (wish.gone ? delta : -delta) / 2.4, 0, 1)
      galaxy.gone = soft.gone * soft.gone * (3 - 2 * soft.gone)
      galaxy.calm = this.calm
      film({ director: this, galaxy, delta })
      galaxy.step(delta); galaxy.draw(); galaxy.pace(ms)
      return true
    }

    toward('tint', wish.mode === 'ring' && wish.tint ? 1 : 0)
    toward('colourShift', wish.mode === 'ship' && !wish.colourShift ? 0 : 1)
    toward('rocket', wish.mode === 'ship' && wish.rocket ? 1 : 0)
    toward('warmth', wish.mode === 'ship' ? wish.warmth : 1)
    this.run(delta)
    this.inertia(delta)

    const { pose: aimed, rest, away } = this.goal(delta)
    let pose = aimed, mixed: Partial<GasView> = rest
    if (this.from) {
      this.from.t = Math.min(1, this.from.t + delta / this.from.time)
      const t = ease(0, 1, this.from.t), a = { ...this.from.pose }, v = this.from.view, now = viewFrom(aimed, rest)
      for (const key of ['az', 'yaw', 'roll'] as const) a[key] = closest(a[key], aimed[key])
      pose = blend(a, aimed, t)
      const b = (i: 0 | 1 | 2) => mix(v.beta[i], now.beta[i], t)
      mixed = { ...rest, beta: [b(0), b(1), b(2)], mass: mix(Math.sqrt(v.mass), Math.sqrt(now.mass), t) ** 2, smear: mix(v.smear, now.smear, t), photo: mix(v.photo, now.photo, t), photoExposure: now.photoExposure }
      if (this.from.t >= 1) this.from = null
    }
    this.pose = pose
    const wide = !this.upright, wanted: [number, number] = wide ? (wish.opening ? [.3, .02] : [away * .2, .04]) : [0, wish.mode === 'ship' ? .06 : wish.mode === 'ring' && wish.spot === 'far' ? -.1 : -.02]
    if (this.calm || this.newsAt === 0) this.shift = wanted
    else { const k = 1 - Math.exp(-delta * 2.2); this.shift = [mix(this.shift[0], wanted[0], k), mix(this.shift[1], wanted[1], k)] }
    const view = viewFrom(pose, { ...mixed, shift: this.shift, tint: soft.tint, colourShift: soft.colourShift, cloud: smooth(1.9, 3.8, pose.R) * (1 - smooth(17, 27, pose.R)), ship: soft.rocket })
    film({ director: this, view, viewFrom, delta })
    gas.warmth = soft.warmth
    gas.streak = mix(1, .5, smooth(15, 60, Math.abs(pose.el)))
    this.last = view
    const flying = wish.mode === 'ship' && wish.leg !== 'hover'
    gas.render(view, this.calm && !(flying && wish.playing) ? 0 : (flying ? (wish.playing ? this.news.rate : 0) : GAS_RATE) * delta)
    gas.fine.show(gas.gl)
    if (!this.calm) gas.pace(ms)
    this.tellNews(view, ms)
    return true
  }

  /** Moves the dials that play by themselves. */
  private run(delta: number) {
    const { dials, wish, news } = this
    if (wish.mode === 'photo' && wish.playing) { dials.at = Math.min(1, dials.at + delta / 9); if (dials.at >= 1) news.ended = true }
    if (this.bendGoal !== null) {
      const step = delta / 3.6, gap = this.bendGoal - dials.bend
      if (Math.abs(gap) <= step) { dials.bend = this.bendGoal; this.bendGoal = null } else dials.bend += Math.sign(gap) * step
    }
  }

  private tellNews(view: GasView, ms: number) {
    this.newsAt += ms
    if (this.newsAt < 60) return
    this.newsAt = 1
    const n = this.news, still = !this.from && this.wish.mode === 'ring' && this.wish.spot === 'far'
    if (still) { if (++this.spotsAt % 3 === 0 || !n.spots) n.spots = findSpots(view, this.aspect) } else n.spots = null
    this.onNews({ ...n, ...this.dials })
    n.ended = false
  }

  private inertia(delta: number) {
    const { off } = this
    if (this.held.size) return
    const slow = Math.exp(-delta * 2.6)
    if (Math.abs(off.vaz) + Math.abs(off.vel) > .02) { off.az += off.vaz * delta; off.el += off.vel * delta; off.vaz *= slow; off.vel *= slow; this.wake(20) }
    // scrubbing the opening brings the camera back to its own path
    if (this.wish.mode === 'photo' && this.wish.playing) { const k = Math.exp(-delta * 2); off.az *= k; off.el *= k; off.zoom = off.zoom ** k }
  }

  /** Turns the view by so many degrees: the hole in most modes, the gaze on board the ship. */
  turn(x: number, y: number) {
    const { off } = this
    if (this.wish.mode === 'ship') { const k = this.pose.fov / 48; off.yaw -= x * k; off.pitch = clamp(off.pitch + y * k, -80, 80) } else { off.az -= x; off.el += y }
    this.wake()
  }
  zoom(k: number) {
    if (this.wish.mode === 'sky') this.galaxy?.zoomBy(k)
    else if (this.wish.mode === 'ship') this.off.zoom = clamp(this.off.zoom * k, .55, 2.6)
    else this.off.zoom = clamp(this.off.zoom / k, .45, 2.4)
    this.wake()
  }

  private listen(canvas: HTMLCanvasElement) {
    const { signal } = this.stop
    const spot = (event: PointerEvent): [number, number] => [event.clientX, event.clientY]
    const apart = () => { const [a, b] = [...this.held.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
    let moved = 0
    canvas.addEventListener('pointerdown', event => { canvas.setPointerCapture(event.pointerId); this.held.set(event.pointerId, spot(event)); this.off.vaz = this.off.vel = 0; this.spread = this.held.size === 2 ? apart() : 0; moved = event.timeStamp }, { signal })
    canvas.addEventListener('pointermove', event => {
      const was = this.held.get(event.pointerId)
      if (!was) return
      const now = spot(event)
      this.held.set(event.pointerId, now)
      if (this.held.size === 2) { const d = apart(); if (this.spread) this.zoom(d / this.spread); this.spread = d; return }
      const k = 90 / Math.max(420, Math.min(this.width, this.height)), x = (now[0] - was[0]) * k, y = (now[1] - was[1]) * k, dt = Math.max(8, event.timeStamp - moved) / 1000
      moved = event.timeStamp
      const mode = this.wish.mode
      this.turn(mode === 'ship' ? x * .55 : x, mode === 'ship' ? y * .55 : y * .6)
      if (mode !== 'ship' && !this.calm) { this.off.vaz = mix(this.off.vaz, clamp(-x / dt, -160, 160), .4); this.off.vel = mix(this.off.vel, clamp(y * .6 / dt, -90, 90), .4) }
    }, { signal })
    const drop = (event: PointerEvent) => { this.held.delete(event.pointerId); this.spread = 0; if (event.timeStamp - moved > 80) this.off.vaz = this.off.vel = 0; this.wake() }
    canvas.addEventListener('pointerup', drop, { signal }); canvas.addEventListener('pointercancel', drop, { signal })
    canvas.addEventListener('wheel', event => { event.preventDefault(); this.zoom(Math.exp(-event.deltaY * .0012)) }, { passive: false, signal })
  }

  /** Draws the current frame again so that it can be read back for a share card. */
  snapshot() {
    const sky = this.wish.mode === 'sky' && this.galaxy?.ready ? this.galaxy : null
    if (sky) sky.draw(); else if (this.lit) this.gas.render(this.last, 0); else return null
    return (sky ? this.skyCanvas : this.gas.canvas).toDataURL('image/jpeg', .9)
  }

  dispose() { this.stop.abort(); this.gas.dispose(); this.galaxy?.dispose() }
}
