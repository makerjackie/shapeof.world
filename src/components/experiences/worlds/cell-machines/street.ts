/** The walker on its road, carrying the parcel through the crowd. */
import * as T from 'three'
import { crowdLook, type Crowd } from './crowd'
import { FULL_RATE, MOST_PULL, STEP, Walk, rateAgainst } from './gait'
import { unpack } from './molecules'
import { airs } from './palette'
import { Parcel } from './parcel'
import type { Frame, Live, Place, View } from './place'
import { light, type Air } from './press'
import { Road } from './road'
import { Walker } from './walker'

const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const REST = new T.Vector3(-17, 80, -3)
export class Street implements Place {
  readonly scene = new T.Scene(); air: Air = airs.cell; readonly walk = new Walk(); ready = false
  walker?: Walker; parcel?: Parcel; road?: Road
  scroll = 0; rush = 0
  /** Its foot was built with a wrong letter: it lets go after a few steps. */
  weak = false; falls = 0; since = 0; private fall = 0
  /** Pull on the parcel in piconewtons, and how far the hand has drawn it. */
  pull = 0
  private hand: { x: number; y: number; dx: number; dy: number } | null = null
  private ball = REST.clone(); private ballV = new T.Vector3(); private hold = new T.Vector3(); private gone = false; private eye: T.PerspectiveCamera | null = null; private finger = new T.Raycaster(); private jolt = 0; private clear = 1; private tick = 0

  constructor(files: { road: string }, private frame: Frame, private crowd: Crowd) { void this.build(files) }
  private async build(files: { road: string }) {
    const { small } = this.frame, rest = () => new Promise(r => setTimeout(r))
    const parts = await unpack(files.road); if (this.gone) return
    this.walker = new Walker(parts, small ? 0.3 : 0.24); await rest()
    this.parcel = new Parcel(parts, small ? 22 : 40, small ? 0.6 : 0.45); await rest()
    this.road = new Road(parts.get('tubulin')!, small ? 0.5 : 0.38, [{ y: 0, z: 0, long: 24, near: 6 }, { y: -58, z: -92, long: 30, turn: 0.3 }, { y: 128, z: -128, long: 34, turn: 0.7 }])
    if (this.gone) return
    this.scene.add(this.walker.group, this.parcel.group, this.road.group); this.ready = true
  }
  /** Seconds this picture has been on show. */
  private age = 0
  aim({ started, still }: Live, { tall, width, height }: Frame): View {
    const low = height < 520 && !tall
    // It begins at the feet, then draws back until the whole parcel is in view; on a phone far enough for it to hang below the words.
    if (!started && !still && this.age < 1.7) return { yaw: 0.8, pitch: 0.06, far: tall ? 46 : 34, at: [2, 11, 0], fov: 62, x: tall ? 0 : 0.17, y: tall ? 0.1 : 0.03 }
    if (tall) return started ? { yaw: 0.62, pitch: 0.12, far: 62, at: [0, 27, 0], fov: 62, x: 0, y: height < 700 ? 0 : 0.055 } : { yaw: 0.62, pitch: 0.03, far: 212, at: [-7, 57, 0], fov: 62, x: 0, y: height < 700 ? 0.175 : 0.15 }
    return started ? { yaw: 0.56, pitch: 0.08, far: low ? 46 : 53, at: [1, low ? 25 : 29, 0], fov: 62, x: low ? 0.2 : 0.13, y: 0.02 } : { yaw: 0.62, pitch: 0.02, far: 100, at: [-6, 54, 0], fov: 62, x: width / height > 1.9 ? 0.23 : 0.19, y: 0 }
  }
  step(dt: number, time: number, live: Live, camera: T.PerspectiveCamera, frame: Frame) {
    const { walk } = this; this.frame = frame; this.age += dt; this.air = { ...airs.cell, from: Math.max(62, camera.position.length() - 12) }
    // A pull on the parcel slows the walker, stops it, and drags it back.
    if (this.hand) this.pull = mix(this.pull, clamp(-this.hand.dx / Math.max(150, Math.min(frame.width, 1100) * 0.24) * MOST_PULL, 0, MOST_PULL), 1 - Math.exp(-dt * 14)); else this.pull = mix(this.pull, 0, 1 - Math.exp(-dt * 5))
    const own = live.started ? live.rate : 1.15, share = rateAgainst(this.pull) / FULL_RATE
    walk.rate = own ? (share < 0 ? share * 30 : own * share) || 1e-3 : 0
    if (!this.weak || !live.started) this.fall = 0
    if (this.fall > 0) { this.fall += dt / 3.4; if (this.fall >= 1) { this.fall = 0; this.since = walk.walked } }
    else if (this.weak && live.started && walk.walked - this.since > 2.75) { this.fall = 1e-3; this.falls++; walk.fuel = 0 }
    const before = this.scroll; if (this.fall === 0) walk.step(dt)
    const quick = clamp(Math.abs(walk.rate) / 12), lead = walk.walked * STEP - 4; this.scroll = mix(this.scroll, lead, 1 - Math.exp(-dt * mix(3.2, 60, quick)))
    this.rush = walk.rate > 8 ? this.scroll - before : 0; light.uScroll.value = this.scroll
    // The parcel hangs back a little and sways, the way a balloon follows a child.
    const x = lead - this.scroll, drag = this.pull / MOST_PULL, jit = this.jolt * 5, want = new T.Vector3(REST.x + x * 0.6 - drag * 30 - quick * 9, REST.y - drag * 16 + Math.sin(time * 0.6) * 1.6 + (this.hand ? clamp(-this.hand.dy * 0.05, -8, 8) : 0), REST.z + Math.sin(time * 0.43) * 2.2)
    want.x += (Math.random() - 0.5) * jit; want.y += (Math.random() - 0.5) * jit; want.z += (Math.random() - 0.5) * jit
    const h = Math.min(dt, 0.04), a = want.sub(this.ball).multiplyScalar(this.jolt > 0.5 ? 60 : 9).addScaledVector(this.ballV, -(this.jolt > 0.5 ? 6 : 3.4)); this.ballV.addScaledVector(a, h); this.ball.addScaledVector(this.ballV, h)
    const grip = new T.Vector3(0.42 + drag * 0.5, -0.9 + drag * 0.25, 0.12).normalize(); this.hold.copy(this.ball).addScaledVector(grip, this.parcel!.radius + 3 + drag * 3)
    this.parcel!.group.position.copy(this.ball); this.parcel!.pull.copy(grip).multiplyScalar(3 + drag * 7); light.uShadow.value.set(this.ball.x, this.ball.y, this.ball.z, this.parcel!.radius)
    const off = Math.sin(Math.PI * clamp(this.fall)) ** 0.8, float = new T.Vector3(-6 * off, 15 * off, -9 * off + Math.sin(time * 2) * off * 2); this.walker!.group.position.copy(float); this.walker!.group.rotation.z = 0; this.hold.sub(float); this.ball.y += off * dt * 26
    this.walker!.pose(walk, this.scroll, this.hold, time, this.jolt); this.road!.update(this.scroll)
    for (const m of this.crowd.fill) m.visible = this.clear < 0.98
    const ease = 1 - Math.exp(-dt * 2.2); this.jolt = mix(this.jolt, live.real && !live.still ? 1 : 0, ease); this.clear = mix(this.clear, live.real ? 0 : 1, ease * 0.7); this.tick += dt * 22
    crowdLook.uJolt.value = this.jolt < 0.02 ? 0 : this.jolt; crowdLook.uClear.value = this.clear; crowdLook.uTick.value = Math.floor(this.tick) % 512; crowdLook.uBall.value.set(this.ball.x, this.ball.y, this.ball.z, this.parcel!.radius + 2)
    this.eye = camera
  }
  /** Whether the finger is on the parcel or on its rope. */
  over(x: number, y: number) { if (!this.eye) return false; this.finger.setFromCamera(new T.Vector2(x / this.frame.width * 2 - 1, 1 - y / this.frame.height * 2), this.eye); const { ray } = this.finger; return ray.distanceToPoint(this.ball) < this.parcel!.radius + 6 || Math.sqrt(ray.distanceSqToSegment(this.walker!.neck, this.hold)) < 7 }
  down(x: number, y: number) { if (!this.over(x, y)) return false; this.hand = { x, y, dx: 0, dy: 0 }; return true }
  move(x: number, y: number) { if (this.hand) { this.hand.dx = x - this.hand.x; this.hand.dy = y - this.hand.y } }
  up() { this.hand = null }
  get held() { return !!this.hand }
  dispose() { this.gone = true; this.walker?.dispose(); this.parcel?.dispose(); this.road?.dispose() }
}
