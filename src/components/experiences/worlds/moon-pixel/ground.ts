/** The Sun as a basketball on a real pitch: down in the grass, up over the city, out to the whole Earth. */
import * as T from 'three'
import { AU_KM, BODIES, clamp, mix, PROXIMA_AWAY, shrunk, smooth, VOYAGER_AU } from './model'
import { CITIES, nearest, onCircle, type Place } from './cities'
import { City, type CityFiles } from './city'
import { EarthView, HOME_PLACE, placeAt, pointOn, R } from './earth'
import { awayOf, Pitch, SPOTS, type Spot } from './pitch'
import { BEAD, lensFor, poseFor, restOf } from './stand'
import type { Frame } from './road'
import { Soft, type Pictures, type Stage } from './stage'
import type { Live } from './theatre'

export type GroundView = 'pitch' | 'rise' | 'globe'
export { SPOTS, type Spot } from './pitch'
/** The beads lie towards the north; looking back at the ball one faces the towers of Midtown, a little west of south. */
const TURNED = 188 * Math.PI / 180
/** Distance of the eye from the ball in metres while rising. */
const LOW = 420, HIGH = 1.75e7
export const eyeAway = (rise: number) => LOW * (HIGH / LOW) ** rise
export const riseFor = (metres: number) => Math.log(metres / LOW) / Math.log(HIGH / LOW)
const up = new T.Vector3(0, 1, 0), a = new T.Vector3(), b = new T.Vector3(), v = new T.Vector3()

export class Ground {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(36, 1, .002, 6000)
  readonly far = new T.PerspectiveCamera(36, 1, .01, 200)
  private pitch: Pitch
  private soft = new Soft()
  /** Radius of the discs that points out of focus turn into, in heights of the picture. */
  private blur = 0
  /** The grass is among the things out of focus. */
  private macro = false
  private city: City
  private earth: EarthView
  private frame: Frame = { width: 1, height: 1, tall: false }
  /** Where the walker is, as a place between two spots. */
  private walk = 0
  private from = 0
  private to = 0
  private step = 1
  /** From right up against the planet, 0, back to where it lies on its coin, 1. */
  private back = 1
  private rest = 0
  /** Where the walk began, wherever the eye was at that moment. */
  private left = { eye: new T.Vector3(), look: new T.Vector3() }
  private at = { eye: new T.Vector3(), look: new T.Vector3() }
  private lift = 0
  private place: Place = { ...HOME_PLACE }
  private turn = { yaw: 0, pitch: 0 }
  private press: { x: number; y: number; moved: boolean; yaw: number; pitch: number } | null = null
  private focus = new T.Vector3()
  onSpot: (way: 1 | -1) => void = () => {}
  onPlace: (place: Place) => void = () => {}
  private rolled = 0
  constructor(private pictures: Pictures, files: CityFiles & { region: string }, names: Record<string, string>, frame: Frame) {
    this.city = new City(pictures, files, frame.tall); this.pitch = new Pitch(pictures, names, frame.tall); this.earth = new EarthView(pictures, { region: files.region, e: files.e })
    this.city.group.rotation.y = TURNED; this.city.group.updateMatrixWorld(); this.scene.add(this.city.group, this.pitch.group); this.resize(frame)
  }
  resize(frame: Frame) { this.frame = frame; for (const c of [this.camera, this.far]) c.aspect = frame.width / frame.height }

  /** Beside a bead, looking back at the ball. */
  private pose(i: number, eye: T.Vector3, look: T.Vector3) {
    const id = SPOTS[i], tall = this.frame.tall
    if (id === 'sun') { eye.set(tall ? .10 : -.22, tall ? .27 : .20, tall ? 1.35 : .92); look.set(tall ? 0 : -.21, tall ? .16 : .20, -1); return }
    const p = poseFor(id, awayOf(id), this.frame, 1 - (1 - this.back) ** 3 * (1 + 3 * this.back), this.turn)
    eye.set(...p.eye); look.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)).add(eye)
  }
  update(live: Live, dt: number, time: number) {
    const { camera, far, frame } = this, spot = Math.max(0, SPOTS.indexOf(live.spot)), still = live.still
    if (spot !== this.to) { this.from = this.walk; this.to = spot; this.step = still ? 1 : 0; this.back = still ? 1 : 0; this.rest = 0; this.turn.yaw = this.turn.pitch = 0; this.left.eye.copy(this.at.eye); this.left.look.copy(this.at.look) }
    if (this.step < 1) this.step = Math.min(1, this.step + dt / (1.5 + Math.min(1.6, Math.abs(this.to - this.from) * .5)))
    const k = this.step * this.step * (3 - 2 * this.step); this.walk = this.step >= 1 ? this.to : mix(this.from, this.to, k)
    // Up against the planet for a moment, then back until the coin is in sight.
    if (this.step >= 1 && this.to && (this.rest += dt) > .7) this.back = still ? 1 : Math.min(1, this.back + dt / 2.6)
    // Walking: stand up, step back a little, and crouch again.
    this.pose(this.to, a, b); v.copy(b)
    if (this.step < 1) { const { eye: e, look: l } = this.left, hump = Math.sin(Math.PI * k), z = mix(e.z, a.z, k); a.set(mix(e.x, a.x, k) - hump * .5, mix(e.y, a.y, k) + hump * 1.15, z + hump * 1.1); v.set(mix(l.x, b.x, k), mix(l.y, b.y, k), mix(l.z, b.z, k) - hump * 1.6) }
    this.at.eye.copy(a); this.at.look.copy(v)
    const wantLift = live.view === 'pitch' ? 0 : 1; this.lift = still ? wantLift : clamp(this.lift + Math.sign(wantLift - this.lift) * dt / 1.6)
    const up_ = smooth(0, 1, this.lift), away = live.view === 'globe' ? HIGH * (frame.tall ? 1.45 : 1) : eyeAway(live.rise), tilt = mix(.60, Math.PI / 2 - .0005, smooth(Math.log(900), Math.log(26000), Math.log(away)))
    // --- the camera near the ground
    camera.fov = far.fov = mix(mix(frame.tall ? 38 : 34, lensFor(frame), clamp(this.walk)), frame.tall ? 50 : 40, up_)
    const yaw = this.turn.yaw + mix(.36, TURNED - Math.PI * 2, smooth(Math.log(700), Math.log(26000), Math.log(away)))
    this.heading = yaw; camera.up.set(0, 1, 0)
    if (up_ < 1) {
      camera.position.copy(a); camera.lookAt(v); if (!this.to) { camera.rotateOnWorldAxis(up, -this.turn.yaw * (1 - up_)); camera.rotateX(-this.turn.pitch * (1 - up_)) }
    }
    if (up_ > 0) {
      const lean = clamp(tilt - this.turn.pitch, .16, Math.PI / 2 - .0005); b.set(Math.sin(yaw) * Math.cos(lean), Math.sin(lean), Math.cos(yaw) * Math.cos(lean)).multiplyScalar(away)
      const q = camera.quaternion.clone(), p = camera.position.clone(); camera.position.copy(b); camera.up.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(lean > 1.45 ? 1 : 0).add(lean > 1.45 ? v.set(0, 0, 0) : up).normalize(); camera.lookAt(0, 0, 0)
      if (up_ < 1) { const m = up_ * up_; camera.quaternion.slerp(q, 1 - up_); camera.position.lerpVectors(p, camera.position, m) }
    }
    const end = (this.step < 1 && k < .5 ? Math.round(this.from) : this.to) > 0, fly = this.step < 1 ? Math.max(0, 1 - Math.sin(Math.PI * k) * 1.5) : 1
    this.macro = end; this.blur = (end ? .021 : .013) * fly * fly * Math.max(0, 1 - up_ * 3)
    camera.near = up_ > 0 ? Math.max(.002, camera.position.y * .02) : this.to && this.back < 1 ? .0012 : .002; camera.far = Math.max(7000, away * 4)
    this.focus.set(0, BEAD, this.to ? awayOf(SPOTS[this.to]) : .3)
    this.offset(camera, live); camera.updateMatrixWorld()
    const cu = this.city.uniforms, high = camera.position.y; cu.uRings.value = smooth(25, 130, high) * smooth(400000, 60000, high); cu.uClose.value = 1 - smooth(6, 90, high); cu.uDusk.value = 1
    this.pitch.group.visible = high < 260; if (this.pitch.group.visible) this.pitch.update(camera, this.focus, time, dt, frame.height)
    this.city.update(camera, time, up_ > .02)
    // --- the whole Earth
    const k2 = 1 - Math.exp(-dt * 4), g = live.view === 'globe' ? live.place : HOME_PLACE; pointOn(this.place, 1, a); pointOn(g, 1, b)
    const angle = a.angleTo(b); if (angle > 1e-5) { const t = still ? 1 : Math.max(k2, Math.min(1, dt * .25 / angle)); a.applyAxisAngle(v.crossVectors(a, b).normalize(), angle * Math.min(1, t)); this.place = placeAt(a) }
    this.global = smooth(52000, 84000, high)
    if (this.global > 0) {
      const star = targetsFor(this.place)[0].city; this.line = clamp(this.line + (live.view === 'globe' && angle < .02 ? dt / 2.4 : -dt * 2)); if (still && live.view === 'globe') this.line = 1
      const eye = live.view === 'globe' ? this.view(this.place, star) : this.place; pointOn(eye, 1, a); far.position.copy(a).multiplyScalar(R + high / 1e6); far.up.set(0, 1, 0); far.lookAt(0, 0, 0); far.near = high / 1e6 * .2; far.far = high / 1e6 * 4 + 30
      this.offset(far, live); far.updateMatrixWorld(); this.earth.update(far, this.place, star, smooth(0, 1, this.line), this.global, smooth(1.2e6, 6e6, high), high / 1e6)
    }
  }
  private global = 0
  private heading = 0
  private line = 0
  /** Where the eye hangs over a turned globe. */
  private view(p: Place, star: Place): Place {
    // Lean over towards the star, so that both ends of the way are in sight.
    this.leaning = mix(this.leaning, 1, .04); pointOn(p, 1, a).lerp(pointOn(star, 1, b), .38 * this.leaning); const m = placeAt(a); return { lat: clamp(m.lat + this.turn.pitch * 57, -80, 80), lon: m.lon - this.turn.yaw * 57 }
  }
  private leaning = 0
  private offset(c: T.PerspectiveCamera, live: Live) {
    const { tall } = this.frame, k = live.view === 'pitch' ? 0 : 1; c.updateProjectionMatrix()
    if (k) { c.projectionMatrix.elements[8] -= tall ? 0 : .22; c.projectionMatrix.elements[9] += (tall ? .06 : 0) + (live.view === 'globe' && !tall ? .05 : 0) }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  }
  draw(stage: Stage) {
    const { gl, light } = stage; gl.setRenderTarget(light); gl.clear()
    if (this.global < 1 && this.blur > .0011) {
      // Far things first, spread out; then what the lens is set to.
      const { city, pitch, soft } = this; pitch.fine.visible = false; pitch.rough.visible = this.macro; soft.begin(gl, light); gl.render(this.scene, this.camera); soft.end(gl, light, this.blur)
      city.group.visible = false; pitch.fine.visible = true; pitch.rough.visible = !this.macro; gl.render(this.scene, this.camera); city.group.visible = pitch.rough.visible = true
    } else if (this.global < 1) gl.render(this.scene, this.camera)
    if (this.global > 0) gl.render(this.earth.scene, this.far)
  }

  down(x: number, y: number) { this.press = { x, y, moved: false, yaw: this.turn.yaw, pitch: this.turn.pitch } }
  move(live: Live, dx: number, dy: number) {
    const p = this.press; if (!p) return
    if (Math.hypot(dx, dy) > 8) p.moved = true
    if (!p.moved) return
    const k = live.view === 'globe' ? .0042 : live.view === 'rise' ? .0045 : .0011, lim = live.view === 'pitch' ? .5 : 99
    this.turn.yaw = clamp(p.yaw + (live.view === 'pitch' ? -dx : -dx) * k, -lim, lim); this.turn.pitch = clamp(p.pitch + dy * k * (live.view === 'pitch' ? -1 : 1), live.view === 'pitch' ? -.12 : -1.2, live.view === 'pitch' ? .25 : 1.2)
  }
  up(live: Live) {
    const p = this.press; this.press = null; if (!p || p.moved || live.view !== 'globe') return
    // A tap on the globe puts the ball there.
    a.set(p.x / this.frame.width * 2 - 1, 1 - p.y / this.frame.height * 2, .5).unproject(this.far).sub(this.far.position).normalize()
    const o = this.far.position, along = o.dot(a), h = along * along - (o.lengthSq() - R * R); if (h < 0) return
    v.copy(o).addScaledVector(a, -along - Math.sqrt(h)); this.turn.yaw = this.turn.pitch = 0; const here = placeAt(v), near = nearest(here); this.onPlace(near.off < 260 ? near.city : here)
  }
  roll(live: Live, delta: number, change: (rise: number) => void) {
    if (live.view === 'rise') return change(clamp(live.rise + delta * .00045))
    if (live.view !== 'pitch') return
    this.rolled += delta; if (Math.abs(this.rolled) < 50 || this.step < .75) return; this.onSpot(this.rolled > 0 ? 1 : -1); this.rolled = 0
  }
  reset() { this.turn.yaw = this.turn.pitch = 0 }
  marks(live: Live) {
    const { width, height } = this.frame, out: { id: string; x: number; y: number; show: boolean }[] = []
    const put = (id: string, at: T.Vector3, camera: T.Camera, show = true, dy = 0) => { v.copy(at).project(camera); out.push({ id, x: (v.x + 1) * width / 2, y: (1 - v.y) * height / 2 + dy, show: show && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 }) }
    if (live.view === 'pitch' && this.step > .97) {
      if (live.spot !== 'sun') { put('b-sun', a.set(0, .24, 0), this.camera, true, live.spot === 'mercury' ? -22 : -14); if (this.back > .85) { const id = live.spot, r = restOf(id); put('b-planet', a.set(r.x, r.y + r.r, awayOf(id)), this.camera, true, -21) } if (live.spot === 'earth' && this.back > .85) put('b-moon', this.pitch.moon.group.position, this.camera, true, 14) }
    }
    if (live.view === 'rise' && this.lift > .9) {
      const h = this.camera.position.y, ring = (id: string, r: number, low: number, top: number, t = -this.heading) => { put(id, a.set(Math.sin(t) * r, 0, -Math.cos(t) * r), this.camera, h > low && h < top && this.global < .5, r ? -11 : 0) }
      ring('b-ball', 0, 0, 60000); ring('b-jupiter', 134.3, 0, 1300); ring('b-saturn', 246.1, 0, 2300); ring('b-uranus', 495.2, 240, 4600); ring('b-neptune', shrunk(BODIES.neptune.au * AU_KM), 500, 9000); ring('b-voyager', shrunk(VOYAGER_AU * AU_KM), 2600, 45000)
    }
    if (this.global > .5 && this.camera.position.y > 1.5e6) {
      const seen = (p: Place) => pointOn(p, R, a).clone().normalize().dot(b.copy(this.far.position).normalize()) > R / this.far.position.length() + .01
      put('b-ball', pointOn(this.place, R, a), this.far, seen(this.place), 0)
      this.targets(live).forEach((t, i) => put(`b-next${i}`, pointOn(t, R, a), this.far, seen(t)))
    }
    return out
  }
  /** Big cities nearest to the circle where the next star would lie. */
  targets(live: Live): Place[] { return targetsFor(live.view === 'globe' ? live.place : HOME_PLACE).map(t => t.city) }
  dispose() { this.soft.dispose(); this.city.dispose(); this.pitch.dispose(); this.earth.dispose() }
}
/** Up to three, well apart, none further than 170 km from the circle. */
export function targetsFor(from: Place) {
  const out: { city: (typeof CITIES)[number]; off: number }[] = []
  for (const t of onCircle(from, PROXIMA_AWAY / 1000)) { if (out.length > 2 || (out.length && t.off > 170)) break; if (out.every(o => pointOn(o.city, 1, a).angleTo(pointOn(t.city, 1, b)) > .35)) out.push(t) }
  return out
}
export { nearest }
