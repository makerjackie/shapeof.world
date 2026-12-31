/** Runs the picture: which view is on, where the camera stands, what the visitor's hand does, and the clock of a quake. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { CELLS, Fault, LONG, METRES, TALL, YEARS, type Break } from './fault'
import { heightAt, Land, loadMap, patches, type Map } from './land'
import { HYPO, LARGER, TOWN_Y, TOWN_Z, world, X0, Z0, Z1 } from './shade'
import { count, Field, worth } from './field'
import { House, LOUD, PLACES } from './house'
import { Fill, Stage } from './stage'
import { call, sway, Town } from './town'
import { shotFor, type Shot } from './view'
import { ALERT, arrival, motion, source, VS } from './waves'

export type ModeId = 'push' | 'race' | 'towers' | 'size'
/** What the hand has hold of. */
export type Grip = 'plate' | 'town' | 'table' | 'view'
export type Live = {
  mode: ModeId
  opening: boolean
  /** Where the town stands: kilometres to the right of the fault. */
  town: number
  /** Magnitude on the last view. */
  size: number
  still: boolean
  /** The halves of the block are pulled apart to show the fault. */
  apart: boolean
}
export type Quake = { magnitude: number; years: number; metres: number; size: number }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const near = (a: number, b: number, rate: number, delta: number) => mix(b, a, Math.exp(-rate * delta))
export const FOV = 21, TOWN_MIN = 9, TOWN_MAX = 90
/** A metre of hand movement moves the drawn table as far, but counts for less, or no building would stand it. */
const HAND = 1 / LOUD
/** Kilometres of drawn bending for one unit of load: 4,000 times the real metres. */
const BEND = 32
/** Epicentral distance of the town in kilometres. */
export const across = (town: number) => Math.hypot(town, 35 - TOWN_Z)

export class Theatre {
  readonly stage: Stage
  readonly camera = new T.PerspectiveCamera(FOV, 1, 5, 2400)
  readonly fault = new Fault()
  map: Map | null = null
  land: Land | null = null
  town: Town | null = null
  field: Field | null = null
  readonly house = new House()
  /** The magnitude shown, easing towards the one asked for. */
  sized = 7
  /** Turn and lift given by the visitor's hand. */
  readonly hand = { yaw: 0, pitch: 0, zoom: 1 }
  /** Seconds since the break in the race, or -1. */
  clock = -1
  onTick: (delta: number) => void = () => {}
  onQuake: (quake: Quake) => void = () => {}
  onTremor: (magnitude: number) => void = () => {}
  onTown: (town: number, done: boolean) => void = () => {}
  onReady: () => void = () => {}
  onGrab: (what: Grip | null) => void = () => {}
  /** Pixels for the labels: the town, the break, the plate to pull, and the three roofs. */
  onPlace: (places: Array<[number, number] | null>) => void = () => {}
  private scene = new T.Scene()
  private back = new Fill(/* glsl */`uniform vec2 uShape; uniform float uDim; varying vec2 vUv; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main() { vec2 p = (vUv - vec2(.6, .56)) * uShape; float d = length(p * vec2(1., 1.25)); vec3 c = mix(vec3(.235, .138, .074), vec3(.024, .0145, .0105), smoothstep(.0, .74, d)); float weave = (h(floor(vec2(gl_FragCoord.x * .5, gl_FragCoord.y * .06))) + h(floor(vec2(gl_FragCoord.x * .06, gl_FragCoord.y * .5)) + 7.) - 1.) * .1; gl_FragColor = vec4(c * (1. + weave) * mix(1., .42, uDim), .9); }`, { uShape: { value: new T.Vector2(1, 1) }, uDim: world.uDim })
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  private tries = 0
  wide = 1
  tall = 1
  readonly light: boolean
  private bare = false
  private closed = false
  private shot: Shot | null = null
  private watch: ResizeObserver
  private stopHands: () => void
  seconds = 0
  // The hand on the plate.
  private pushed = 0
  private want = 0
  private slipped = 0
  private shown = 0
  private base = 0
  private since = 0
  private wave = { t: -1, power: 0, rate: 3 }
  private rest = 0
  private moved = -9
  /** Where the last break began on the wall. */
  private start = HYPO.clone()
  private broke: Break | null = null
  private brokeAt = 0
  private steps = 0
  private glide: { town: number } = { town: 60 }
  /** Four simple pendulums stand for buildings of 4, 12, 25 and 45 floors. */
  private swing = [0.4, 1.2, 2.5, 4.4].map(period => ({ w: 6.2832 / period, x: 0, v: 0 }))
  private grab: Grip | null = null
  over: Grip = 'view'

  constructor(canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live) {
    this.want = this.pushed; this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, 2); this.scene.add(this.back.behind()); this.house.scene.add(this.back.behind()); this.glide.town = live.town; this.showing = live.mode
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(canvas); this.fit()
    loadMap().then(map => { if (this.closed) return; this.map = map; this.land = new Land(map); this.town = new Town(map, this.light); this.scene.add(this.land.group, this.town.group, this.town.overlay); this.stage.gl.compile(this.scene, this.camera); this.onReady() }).catch(error => console.error(error))
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.5e6 : 3e6) * this.quality, ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1.25, 2), Math.sqrt(budget / (box.width * box.height))))
    this.stage.resize(box.width, box.height, ratio); this.back.material.uniforms.uShape.value.set(Math.max(1, box.width / box.height), Math.max(1, box.height / box.width)); call.uShape.value = box.width / box.height
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.74; this.counted = 0; this.slow = 0; this.fit() }
    // A passing hiccup should not cost sharpness for good, so it is tried again, twice.
    else if (this.counted > 600 && this.quality < 1 && this.slow < 0.0178 && this.tries < 2) { this.tries++; this.quality = Math.min(1, this.quality / 0.74); this.counted = 0; this.fit() }
    if (!this.map) return
    this.seconds += delta; const { mode } = this.live; if (mode === 'towers') this.house.step(delta); if (mode === 'size' && !this.field) { this.field = new Field(this.map, this.light); this.field.scene.add(this.back.behind()) }
    this.sized = Math.abs(this.live.size - this.sized) < 0.004 ? this.live.size : near(this.sized, this.live.size, 1.9, delta); count.uMany.value = Math.max(1, worth(this.sized)); count.uEdge.value = near(count.uEdge.value, clamp(Math.abs(this.live.size - this.sized) * 25), 6, delta); count.uSmall.value = Math.min(1, Math.cbrt(worth(this.sized)))
    this.push(delta); this.run(delta); this.onTick(delta); this.paint(delta); this.fine.show(this.stage.gl)
  }

  /** Metres the rock is bent right now, and the years of plate motion that took. */
  get strain() { const l = this.fault.mean; return { metres: l * METRES, years: l * YEARS } }
  /** True while the hand is actually moving the plate. */
  get pulling() { return this.grab === 'plate' && this.seconds - this.moved < 0.18 }
  /** Shaking of the whole block after a break, 0 to 1. */
  get shaking() { const t = this.wave.t; return t < 0 ? 0 : Math.min(1, (this.wave.power / LARGER / 160) * Math.exp(-t / 9)) }
  /** `amount` of push in units of load; negative does nothing, the plates only go one way. */
  pull(amount: number) { if (this.rest > 0) return; this.want = Math.min(this.want + Math.max(0, amount), this.pushed + 0.12) }
  private push(delta: number) {
    if (this.rest > 0) { this.rest -= delta; this.want = this.pushed }
    let left = Math.max(0, Math.min(this.want - this.pushed, delta * 0.6)); if (left > 1e-5) this.moved = this.seconds
    for (let n = 0; left > 1e-6 && n < 40; n++) {
      const o = this.fault.push(left); this.pushed += left - o.left; this.since += left - o.left; left = o.left
      if (!o.broke) break
      const b = o.broke, big = b.magnitude >= 6
      if (big || b.size > 1 || n === 0) { this.broke = b; this.brokeAt = this.seconds; this.steps = 0 }
      if (big) {
        this.onQuake({ magnitude: b.magnitude, years: this.since * YEARS, metres: (b.drop * METRES * CELLS) / b.size, size: b.size }); this.since = 0; this.rest = 1.5; this.want = this.pushed; left = 0
        this.start.set(0, -0.4 - ((Math.floor(b.start / LONG) + 0.5) / TALL) * 15, Z0 + (((b.start % LONG) + 0.5) / LONG) * (Z1 - Z0)); this.wave = { t: 0, power: LARGER * Math.exp(source(b.magnitude)), rate: 3.2 }
      } else this.onTremor(b.magnitude)
    }
    // The bend follows the hand; what the fault lets go of snaps across.
    const gone = this.pushed - this.fault.mean + this.first; this.slipped = near(this.slipped, gone, this.broke && this.broke.magnitude >= 6 ? 13 : 5, delta); this.shown = near(this.shown, this.pushed + this.first, 16, delta)
    const goal = this.resetting ? this.slipped * BEND : this.base; this.base = near(this.base, goal, 4, delta); if (this.resetting && Math.abs(goal - this.base) < 0.05) this.resetting = false
    if (this.live.mode === 'push') { world.uPush.value = this.shown * BEND - this.base; world.uSlip.value = this.slipped * BEND - this.base } else { world.uPush.value = near(world.uPush.value, 0, 4, delta); world.uSlip.value = near(world.uSlip.value, 0, 4, delta) }
    if (this.wave.t >= 0) { this.wave.t += delta * this.wave.rate; if (this.wave.t > 70) this.wave.t = -1 }
    const b = this.broke; if (b) { const speed = b.magnitude >= 6 ? b.steps / 1.1 : 30; this.steps += delta * speed; if (b.magnitude >= 6) world.uHot.value = Math.max(world.uHot.value, 1 - smooth(0.4, 1.4, this.seconds - this.brokeAt)); if (this.steps > b.steps + 60) this.broke = null }
    world.uHot.value = near(world.uHot.value, 0, 1.7, delta); world.uScar.value = near(world.uScar.value, this.live.mode === 'push' && this.slipped * BEND - this.base > 0.6 ? 1 : 0, 2, delta)
    this.wallpaper()
  }
  private first = this.fault.mean
  private resetting = false
  /** Slides the land back once it has moved too far to show. */
  mend() { if (this.slipped * BEND - this.base > 24) this.resetting = true }
  private wallpaper() {
    const land = this.land; if (!land) return; const { load, strength } = this.fault, b = this.broke
    for (let i = 0; i < CELLS; i++) {
      const x = i % LONG, y = (i - x) / LONG, o = (y * LONG + x) * 4, went = b ? b.when[i] : -1; 
      const old = land.face[o], held = went >= 0 && this.steps < went ? old : clamp(load[i] / strength[i]) * 255; land.face[o] = held
      land.face[o + 1] = went >= 0 ? Math.min(255, went) : 0; land.face[o + 2] = went >= 0 && b ? 255 : 0; land.face[o + 3] = 255
    }
    patches.uStep.value = this.steps; patches.uFault.value!.needsUpdate = true
  }

  /** Starts the race: the rock breaks now. */
  go() { this.clock = 0; for (const s of this.swing) s.x = s.v = 0 }
  stop() { this.clock = -1 }
  private run(delta: number) {
    const { live } = this, racing = live.mode === 'race'; this.glide.town = this.grab === 'town' ? live.town : near(this.glide.town, live.town, 7, delta); if (Math.abs(this.glide.town - live.town) < 0.01) this.glide.town = live.town; this.showing = live.mode
    world.uTown.value = this.glide.town; world.uHypo.value.copy(live.mode === 'push' ? this.start : HYPO)
    if (racing && this.clock >= 0) {
      const from = this.clock; this.clock += delta; const d = across(live.town), n = Math.max(1, Math.ceil(delta / 0.004)), h = delta / n
      for (let i = 0; i < n; i++) { const t = from + i * h, a = (motion(d, live.town, t + 0.01).speed - motion(d, live.town, t - 0.01).speed) / 0.02; for (const s of this.swing) { s.v += (-a - s.w * s.w * s.x - 2 * 0.04 * s.w * s.v) * h; s.x += s.v * h } }
    } else for (const s of this.swing) { s.x = near(s.x, 0, 3, delta); s.v = 0 }
    sway.uSway.value.set(...(this.swing.map(s => clamp(s.x * LARGER, -1.5, 1.5)) as [number, number, number, number]))
    if (racing) { world.uT.value = this.clock; world.uPower.value = LARGER * Math.exp(source()) } else { world.uT.value = this.wave.t; world.uPower.value = this.wave.power * (1 - smooth(20, 45, this.wave.t)) }
    world.uAlarm.value = racing && this.clock >= ALERT ? this.clock - ALERT : -1; call.uCall.value = racing && this.clock >= ALERT - 0.35 ? (this.clock - ALERT + 0.35) / 0.35 : -1
    this.town?.tick(delta, racing && this.clock > ALERT && this.clock < arrival(across(live.town), VS) + 30)
    world.uDim.value = near(world.uDim.value, live.mode === 'towers' ? 0.72 : live.mode === 'size' ? mix(0.42, 0.86, smooth(7.4, 9, this.sized)) : racing ? (this.clock >= 0 ? 0.82 : 0.6) : live.mode === 'push' && !live.opening ? 0.2 : 0.36, 2.2, delta)
    world.uBlind.value = near(world.uBlind.value, racing ? (this.grab === 'town' || this.clock < 0 || this.clock > ALERT ? 1 : 0.25) : 0, 3, delta); world.uLines.value = near(world.uLines.value, live.mode === 'push' && !live.opening ? 1 : 0, 2.5, delta)
    const apart = live.mode === 'push' && live.apart; world.uOpen.value = near(world.uOpen.value, apart ? 74 : 0, 2.6, delta); patches.uFaceOn.value = near(patches.uFaceOn.value, apart ? 1 : 0, 3, delta); world.uTime.value = this.seconds
  }

  /** From shortly before the slow wave reaches the city until the shaking dies down. */
  get close() { const { live, clock } = this, slow = arrival(across(live.town), VS); return live.mode === 'race' && !live.still && clock > slow - 3.4 && clock < slow + 17 }
  private paint(delta: number) {
    const { stage, live: asked, camera } = this, { gl } = stage, stands = (m: ModeId) => m === 'towers' || m === 'size'
    // From one model to another the light goes down on the old one first.
    if (this.showing !== asked.mode) { if (!stands(this.showing) && !stands(asked.mode)) this.showing = asked.mode; else if (stage.fade < 0.12) { this.showing = asked.mode; this.shot = null; this.counted = 0; this.slow = 0 } }
    const live = this.showing === asked.mode ? asked : { ...asked, mode: this.showing }, leaving = live !== asked, aim = shotFor(live, this.narrow, this.tall <= 510 && !this.narrow, this.bare, this.sized, this.close)
    const s = this.shot
    if (!s || !this.shot || live.still && !this.settled) { this.shot = { ...aim }; this.settled = true } else for (const k of Object.keys(aim) as Array<keyof Shot>) s[k] = near(s[k], aim[k], live.still ? 30 : live.opening ? 2 : live.mode === 'race' && this.clock > 0 ? 1.15 : 2.4, delta)
    const v = this.shot!, drift = live.still ? 0 : Math.sin(this.seconds * 0.13) * v.sway, yaw = v.yaw + this.hand.yaw + drift, pitch = clamp(v.pitch + this.hand.pitch, 0.09, 1.35), half = Math.tan((FOV * Math.PI) / 360), aspect = this.wide / this.tall
    const away = Math.max(v.tall / (2 * half * v.h), v.span / (2 * half * aspect * v.w)) * this.hand.zoom
    camera.aspect = aspect; camera.position.set(v.x + Math.sin(yaw) * Math.cos(pitch) * away, v.y + Math.sin(pitch) * away, v.z + Math.cos(yaw) * Math.cos(pitch) * away); camera.lookAt(v.x, v.y, v.z)
    camera.setViewOffset(this.wide, this.tall, (0.5 - v.cx) * this.wide, (0.5 - v.cy) * this.tall, this.wide, this.tall); camera.near = Math.max(1, away * 0.1); camera.far = away * 6 + (live.mode === 'size' ? 16000 : 1500); count.uFar.value = Math.max(2600, Math.min(9000, away * 3.6))
    const now = { camera, time: this.seconds, theatre: this, fov: FOV }; film(now); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
    world.uEye.value.copy(camera.position); world.uFocus.value.set(camera.position.distanceTo(new T.Vector3(v.x, v.y, v.z)) - v.near, v.soft / away)
    this.town?.shadows(gl); gl.setRenderTarget(stage.light); gl.clear(true, true, false); gl.render(live.mode === 'towers' ? this.house.scene : live.mode === 'size' && this.field ? this.field.scene : this.scene, camera)
    stage.fade = near(stage.fade, leaving ? 0 : 1, leaving ? 11 : 3.4, delta); stage.show(mix(0.014, 0.024, world.uDim.value)); this.place()
  }
  private settled = false
  private showing: ModeId
  private point = new T.Vector3()
  /** A place in the model as pixels on the page. */
  spot(x: number, y: number, z: number): [number, number] | null { const p = this.point.set(x, y, z).project(this.camera); return p.z > 1 ? null : [((p.x + 1) / 2) * this.wide, ((1 - p.y) / 2) * this.tall] }
  private place() {
    if (this.showing !== this.live.mode) { this.onPlace([null, null, null, null, null, null]); return }
    const { mode, opening, apart } = this.live, race = mode === 'race', roofs = mode === 'towers' ? PLACES.map((p, i) => this.spot(p.x + this.house.table.x * LOUD, p.y + (i === 2 ? 6.5 : 0), 0)) : [null, null, null]
    this.onPlace([race && !this.close ? this.spot(world.uTown.value, 11.5, TOWN_Z) : null, race ? this.spot(0, heightAt(this.map!, 0, 34) + 0.5, 34.6) : null, mode === 'push' && !opening && !apart ? this.spot(-15, 9, 14 + world.uPush.value * 0.8) : null, ...roofs])
  }

  /** Page pixels to a place on level ground. */
  private ground(x: number, y: number, level: number) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x / this.wide) * 2 - 1, 1 - (y / this.tall) * 2), this.camera); const { origin: o, direction: d } = r.ray, t = (level - o.y) / d.y; return t > 0 ? { x: o.x + d.x * t, z: o.z + d.z * t } : null }
  /** Page pixels to a place on the upright plane through the buildings. */
  private upright(x: number, y: number) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2((x / this.wide) * 2 - 1, 1 - (y / this.tall) * 2), this.camera); const { origin: o, direction: d } = r.ray, t = (8 - o.z) / d.z; return t > 0 ? { x: o.x + d.x * t, y: o.y + d.y * t } : null }
  private under(x: number, y: number): Grip {
    const { live } = this
    if (live.mode === 'race') { const s = this.spot(world.uTown.value, 2, TOWN_Z), e = this.spot(world.uTown.value + 8, 2, TOWN_Z); if (s && e && Math.hypot(x - s[0], (y - s[1]) * 1.25) < Math.max(46, Math.hypot(e[0] - s[0], e[1] - s[1]) * 1.15)) return 'town' }
    if (live.mode === 'towers') { const g = this.upright(x, y); return g && g.y > -6 && g.y < 95 && Math.abs(g.x) < 62 ? 'table' : 'view' }
    if (live.mode === 'push') { if (live.apart) return 'plate'; const g = this.ground(x, y, 2); if (g && g.x < 5 && g.x > X0 - 6 && Math.abs(g.z) < 62) return 'plate' }
    return 'view'
  }
  private hands(canvas: HTMLCanvasElement) {
    const fingers = new globalThis.Map<number, { x: number; y: number }>(); let gap = 0, dx = 0
    const at = (e: PointerEvent | WheelEvent) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
    const down = (e: PointerEvent) => {
      if (e.button > 0) return; const p = at(e); fingers.set(e.pointerId, p); canvas.setPointerCapture(e.pointerId)
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); this.grab = 'view'; this.onGrab('view'); return }
      this.grab = this.under(p.x, p.y); if (this.grab === 'plate') this.mend(); if (this.grab === 'town') { this.stop(); const g = this.ground(p.x, p.y, TOWN_Y); dx = g ? g.x - this.live.town : 0 } if (this.grab === 'table') { const g = this.upright(p.x, p.y); dx = g ? g.x - this.house.table.x * LOUD : 0; this.house.table.hold = this.house.table.x } this.onGrab(this.grab)
    }
    const move = (e: PointerEvent) => {
      const p = at(e), old = fingers.get(e.pointerId); if (!old) { if (e.pointerType === 'mouse') { this.over = this.under(p.x, p.y); canvas.style.cursor = this.over === 'view' ? '' : this.over === 'town' || this.over === 'table' ? 'ew-resize' : 'ns-resize' } return }
      fingers.set(e.pointerId, p); const mx = p.x - old.x, my = p.y - old.y
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); this.hand.zoom = clamp(this.hand.zoom * (gap / Math.max(20, d)), 0.45, 1.5); gap = d; return }
      if (this.grab === 'plate') this.pull((my * 0.95 - mx * 0.25) / this.tall)
      else if (this.grab === 'table') { const g = this.upright(p.x, p.y); if (g) this.house.table.hold = 9 * Math.tanh((g.x - dx) / 9) * HAND }
      else if (this.grab === 'town') { const g = this.ground(p.x, p.y, TOWN_Y); if (g) { this.live.town = clamp(g.x - dx, TOWN_MIN, TOWN_MAX); this.onTown(this.live.town, false) } }
      else if (this.grab) { this.hand.yaw = clamp(this.hand.yaw - mx * 0.0042, -1.1, 1.1); this.hand.pitch = clamp(this.hand.pitch + my * 0.0032, -0.5, 0.75) }
    }
    const up = (e: PointerEvent) => { if (!fingers.delete(e.pointerId)) return; const was = this.grab; if (fingers.size) return; this.grab = null; this.house.table.hold = null; if (was === 'town') this.onTown(this.live.town, true); this.onGrab(null) }
    const wheel = (e: WheelEvent) => { e.preventDefault(); this.hand.zoom = clamp(this.hand.zoom * Math.exp(e.deltaY * 0.0011), 0.45, 1.5) }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('wheel', wheel) }
  }
  recentre() { this.hand.yaw = this.hand.pitch = 0; this.hand.zoom = 1 }
  snapshot() { this.paint(0.0001); return this.stage.gl.domElement.toDataURL('image/jpeg', 0.9) }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.town?.dispose(); this.field?.dispose(); this.house.dispose(); this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose() }); world.uColor.value?.dispose(); world.uLight.value?.dispose(); patches.uFault.value?.dispose(); this.back.dispose(); this.stage.dispose() }
}
