import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { Assembly } from './assembly'
import { Faults, type Face } from './faults'
import { StageRoom, type Room } from './frame'
import { hands } from './gesture'
import { Labels } from './labels'
import { surroundings } from './light'
import { Mining, type MiningFiles } from './mining'
import { clamp, ease, mix, type Live, type OpticPart, type Stop } from './model'
import { Phone } from './phone'
import { glassCoat, Screen, touchCoat } from './screen'
import { Stage } from './stage'
import { FitPhone, LENS, Pickup, Studio } from './studio'
import type { PartId } from './words'

export type Files = MiningFiles & { phone: string; paint: string }
export type Loading = 'loading' | 'ready' | 'error' | 'materials'

export class Theatre {
  readonly stage: Stage
  readonly phone = new Phone()
  readonly screen = new Screen()
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(26, 1, .02, 80000)
  readonly rig = new T.Group()
  faults?: Faults
  private assembly?: Assembly
  private mining?: Mining
  private studio = new Studio(this.scene)
  private room: StageRoom
  private labels: Labels
  private lens = new FitPhone()
  private target = new T.Vector3()
  private words: Face = { caller: '', calling: '', missed: '', lost: '', charging: '', stopped: '' }
  private last = 0
  private seconds = 0
  private key = ''
  private pickup?: Pickup
  private dissolve = .31
  private resting = ''
  private restingRoom?: Room
  private inspecting = false
  private closed = false
  private failed = false
  private fine: boolean
  private low: boolean
  private quality = 1
  private slow = 0
  private counted = 0
  private before = 0
  private wide = 1
  private tall = 1
  private apart = 0
  private raf = 0
  private env: T.WebGLRenderTarget | null
  private watch: ResizeObserver
  private stopHands: () => void
  private status: Loading = 'loading'
  get ready() { return this.status === 'ready' }
  private report(status: Loading) {
    if (status === this.status) return
    this.status = status
    this.onState(status)
  }
  focus: PartId | null = null
  onTick: (delta: number) => void = () => {}
  onVisit: (part: Stop) => void = () => {}
  onChange: () => void = () => {}
  onStop: () => void = () => {}
  onDemo: () => void = () => {}
  onDiagnose: () => void = () => {}
  onProbe: (part: OpticPart) => void = () => {}
  onSound: () => void = () => {}
  onState: (state: Loading) => void = () => {}
  onRefresh: () => void = () => {}
  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, private files: Files, readonly live: Live, marks: ReadonlyMap<string, HTMLElement>) {
    this.low = navigator.hardwareConcurrency <= 4
    this.fine = !this.low && !window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) >= 600
    this.stage = new Stage(canvas, this.low ? 0 : this.fine ? 4 : 2)
    this.stage.fade = live.mode === 'rock' ? 1 : 0
    this.env = this.stage.hdr ? surroundings(this.stage.gl) : null
    this.scene.environment = this.env?.texture ?? null
    if (!this.env) {
      this.scene.add(new T.HemisphereLight(0xbcd9ff, 0xffba86, .9))
      const softbox = new T.DirectionalLight(0xffe2b1, 1.8)
      softbox.position.set(.6, .15, 1)
      this.scene.add(softbox)
    }
    this.scene.add(this.rig); this.rig.add(this.phone.group)
    this.room = new StageRoom(host)
    this.labels = new Labels(this.camera, marks)
    this.watch = new ResizeObserver(() => this.fit())
    this.watch.observe(host); this.fit()
    this.stopHands = hands(canvas, live, this.camera, this.phone, {
      stop: () => this.onStop(), change: () => this.onChange(), focus: id => { this.focus = id },
      mine: () => this.mining,
      visit: s => { if (this.ready) this.onVisit(s) }, demo: () => { if (this.ready) this.onDemo() },
      diagnose: () => { if (this.ready) this.onDiagnose() },
      lens: ray => {
        const part = this.ready && this.assembly?.probe(ray)
        if (part) this.onProbe(part)
      },
      draw: (x, y) => {
        if (live.part === 'touch') {
          live.tried = true
          this.screen.touch(x, y)
          this.assembly?.touch(x, y)
          if (this.faults) this.faults.heard.tap++
        } else this.faults?.poke(x, y)
      },
    })
    canvas.addEventListener('webglcontextlost', this.lost)
    canvas.addEventListener('webglcontextrestored', this.restore)
    void this.open().catch(this.issue)
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }
  private issue = (error: unknown) => {
    if (this.closed || this.failed) return
    if (import.meta.env.DEV) console.warn('phone-elements', error)
    this.failed = true
    cancelAnimationFrame(this.raf)
    this.report('error')
  }
  private lost = (e: Event) => { e.preventDefault(); this.issue('context lost') }
  private restore = () => { if (!this.closed && this.failed) this.onRefresh() }
  private async open() {
    const { files, phone, screen } = this
    // Start the rock mesh, skin and ground maps alongside the phone.
    // The weighing bench still waits for its own chapter.
    if (this.live.mode === 'rock' || this.live.mode === 'weigh') {
      this.mining = new Mining(files, this.scene.environment, this.fine)
      this.mining.prepare(this.live.mode)
    }
    await phone.open(files.phone, files.paint, this.fine)
    if (this.closed || this.failed) return
    const p = phone.parts, env = this.scene.environment, glass = glassCoat(env)
    p.screen.mesh.material = screen.material
    p.glass.mesh.material = glass; p.glass.mesh.renderOrder = 5
    p.touch.mesh.material = touchCoat(); p.touch.mesh.renderOrder = 4
    this.faults = new Faults(phone, screen, glass, env, this.words)
    phone.group.add(this.faults.group)
    this.assembly = new Assembly(phone, screen, !!env)
  }
  name(words: Face) { this.words = words; this.faults?.name(words) }
  private fit() {
    const { width, height } = this.host.getBoundingClientRect()
    if (width < 2 || height < 2) return
    this.resting = ''
    this.wide = width; this.tall = height
    const budget = (this.low ? .94e6 : this.fine ? 3.1e6 : 1.7e6) * this.quality
    const dpr = clamp(window.devicePixelRatio || 1, this.fine ? 1.25 : 1, this.low ? 1.55 : 2.25)
    this.stage.resize(width, height, Math.min(dpr, Math.sqrt(budget / (width * height))))
  }
  /** Test a smaller render target once if drawing costs multiple frames. If
   * the bottleneck is elsewhere restore full resolution, even on a slow GPU. */
  private adapt(dt: number) {
    this.slow = mix(this.slow || strain(dt), strain(dt), .05); this.counted++
    if (this.counted < 100 || this.stage.fade < 1 || this.stage.keep > 0) return
    if (this.before && this.slow > this.before * .92) {
      this.quality /= .75; this.before = 0; this.counted = -1800; this.fit()
    } else if (this.slow > .028 && this.quality > .5) {
      this.before = this.slow; this.quality *= .75; this.counted = 0; this.slow = 0; this.fit()
    }
  }
  private loop = (now: number) => {
    if (this.closed || this.failed) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = clamp((now - this.last) * .001, 0, .1)
    this.last = now
    if (dt <= 0 || document.hidden || isWorldPaused() || !this.assembly) return
    try {
      if (this.live.mode === 'rock' || this.live.mode === 'weigh') {
        this.mining ??= new Mining(this.files, this.scene.environment, this.fine)
        if (!this.mining.group.parent) this.scene.add(this.mining.group)
        const prepared = this.mining.prepare(this.live.mode)
        if (prepared !== 'ready') {
          this.report(prepared)
          return
        }
      }
      this.onTick(dt)
      const l = this.live, room = this.room.room
      const still = l.mode === 'rock' && !('__film' in window)
        ? [l.opening, l.rock, l.ore, l.phones, l.hand.yaw, l.hand.pitch, l.hand.zoom].join() : ''
      if (still && this.ready && this.restingRoom === room && this.resting === still) {
        // Muting and resuming the wind do not require a new picture.
        this.onSound()
        return
      }
      this.adapt(dt)
      this.stage.fade = this.live.still ? 1 : Math.min(1, this.stage.fade + dt * 3.1)
      if (!this.live.still && !this.live.held) this.seconds += dt
      this.paint(this.live.held ? 0 : dt)
      this.restingRoom = room
      this.resting = this.stage.keep === 0 && this.stage.fade === 1 && this.mining?.settled ? still : ''
      this.onSound()
      this.report('ready')
    } catch (e) { this.issue(e) }
  }
  private place(room: Room, dt: number, book: number, instant: boolean) {
    const { live: l, rig, phone, target, stage, assembly: a } = this
    if (!a) return
    const f = a.facing
    phone.group.position.copy(f.centre).negate()
    const sway = l.still || l.part || l.mode === 'pull' ? 0 : Math.sin(this.seconds * .39) * .034
    rig.visible = true; rig.position.set(0, 0, 0)
    rig.rotation.set(f.pitch + l.hand.pitch, f.yaw + l.hand.yaw + sway, f.roll, 'YXZ')
    if (l.mode === 'pull') {
      target.set(room.tall ? -1.18 : book ? 10.49 : 6.22, room.tall ? -9.45 : 3.2, .6)
      this.faults!.step(dt, l.pull, l.gone, target, a.front, a.rear, stage.gl.domElement.height / LENS / 2, l.still)
      a.extra.setFromCenterAndSize(target, this.padding)
    }
    this.lens.measure(l.part === 'chip' ? [] : a.meshes, f, a.extra)
    // Short landscape screens have room alongside the layers, but very
    // little above the glass or below the motor. Leave those side lanes clear.
    const sideGap = room.low && !room.full && !room.guide && !l.part && l.mode === 'open' && !l.closing
      ? 112 * ease(.34, .84, this.apart) : 0
    const strip = l.af && !room.guide && !room.full ? Math.min(room.low ? 30 : 41, room.height * .32) : 0
    const fit = strip ? { ...room, height: room.height - strip, y: room.y + strip / 2 }
      : sideGap ? { ...room, width: Math.max(room.width * .56, room.width - sideGap) } : room
    this.lens.frame(this.camera, fit, this.wide, this.tall, f.fill, l.hand.zoom, dt, instant)
  }
  private padding = new T.Vector3(2.4, 2.5, 1.1)
  private paint(dt: number) {
    const { live: l, stage, camera, rig, mining, faults, assembly } = this
    if (!assembly || !faults) return
    const room = this.room.room, gl = stage.gl, studio = l.mode === 'open' || l.mode === 'pull'
    const key = l.mode === 'rock' && l.opening ? 'pit' : l.mode === 'pull' ? 'pull-' + l.pull : l.part || l.mode
    const switched = this.key !== key
    const returnToCall = this.inspecting && key === 'pull-nd' && l.gone
    this.inspecting = !!l.af
    if (switched) {
      this.dissolve = key === 'pit' || this.key === 'pit' ? .9 : .31
      this.pickup = undefined
      this.studio.backdrop()
      if (!l.still && this.key === 'pit' && key === 'open' && !l.closing && mining) {
        // Save just the sunlit ground and heap. Including the handset in
        // the dissolve would leave a second phone standing in the sand.
        const q = mining.quarry
        rig.visible = q.block.visible = false
        q.set.uFoot.value.set(10000, 10000, 1, 0)
        q.shadows(gl, q.heap.position, 62, 'pickup')
        gl.setRenderTarget(stage.light); gl.clear(); gl.render(this.scene, camera)
        this.pickup = new Pickup(camera, rig, stage.cut())
        stage.keep = 0
      } else if (this.key && !l.still) stage.cut()
      else stage.keep = 0
      this.key = key; this.focus = null
      if (returnToCall) faults.restoreMissedCall()
      else faults.rest()
      this.screen.clearTouches()
      this.studio.set(studio)
    }
    if (mining) mining.group.visible = !studio
    stage.edge = room.full ? .55 : .15
    stage.glowing = studio ? .71 : 1
    stage.keep = Math.max(0, stage.keep - dt / this.dissolve)
    this.screen.step(dt, l.still || !studio)
    const book = l.mode === 'pull' && !['in', 'ir', 'k'].includes(l.pull) ? 1 : 0
    this.apart = mix(this.apart, l.mode === 'open' ? l.apart : 0, l.still || switched ? 1 : 1 - Math.exp(-dt * 16))
    assembly.update(l, this.apart, book, this.seconds, dt, room, this.focus)
    if (studio) {
      camera.zoom = 1
      this.studio.update(room, this.wide, this.tall, gl.domElement.width, gl.domElement.height, this.seconds)
      this.place(room, dt, book, l.still || switched)
      if (this.pickup) {
        const left = this.pickup.move(camera, rig, l.still ? 2 : dt)
        this.studio.backdrop(this.pickup.background, left * left)
        if (!left) this.pickup = undefined
      }
    } else mining?.draw(l, room, gl, camera, rig, this.wide, this.tall, dt, switched)
    film({ live: l, theatre: this, camera, delta: dt })
    gl.setRenderTarget(stage.light); gl.clear(); gl.render(this.scene, camera); stage.show(camera, studio)
    this.labels.draw(l, room, this.wide, this.tall, stage.fade > .6 && stage.keep < .29, this.apart, this.phone, faults, mining, assembly.opticAnchors, assembly.specimens)
  }
  /** The shared MomentCard takes a centred 1080 by 918 crop. Render the
   * current pose inside that crop, independent of the title's screen offset.
   * Repaint the live camera before the browser can present another frame. */
  snapshot() {
    if (!this.ready || this.closed || !this.assembly) return null
    const { stage, assembly, camera, wide, tall, live: l } = this
    const { gl, keep, fade } = stage
    const aspect = 1080 / 918, width = Math.min(wide, tall * aspect), height = width / aspect
    const room = { ...this.room.room, x: wide / 2, y: tall / 2 - height * .05, width, height, full: true }
    const card = camera.clone(), studio = l.mode === 'open' || l.mode === 'pull'
    try {
      if (studio) {
        const lens = new FitPhone(), turn = this.rig.rotation
        lens.measure(l.part === 'chip' ? [] : assembly.meshes, { ...assembly.facing, yaw: turn.y, pitch: turn.x, roll: turn.z }, assembly.extra)
        lens.frame(card, room, wide, tall, .83, clamp(l.hand.zoom, .9, 1.16), 0, true)
        this.studio.update(room, wide, tall, gl.domElement.width, gl.domElement.height, this.seconds)
      } else {
        const scale = Math.max(this.room.room.width / width, this.room.room.height / height)
        card.fov = 2 * Math.atan(LENS * scale * 1.04) * 180 / Math.PI
        card.setViewOffset(wide, tall, 0, height * .05, wide, tall)
      }
      stage.keep = 0; stage.fade = 1
      gl.setRenderTarget(stage.light); gl.clear(); gl.render(this.scene, card)
      stage.show(card, studio)
      return this.canvas.toDataURL('image/jpeg', .93)
    } catch { return null }
    finally {
      stage.keep = keep; stage.fade = fade
      this.paint(0)
    }
  }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf)
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.removeEventListener('webglcontextrestored', this.restore)
    this.watch.disconnect(); this.room.dispose(); this.stopHands()
    this.faults?.dispose(); this.assembly?.dispose(); this.mining?.dispose()
    this.phone.dispose(); this.studio.dispose(); this.screen.dispose()
    this.env?.dispose(); this.stage.dispose()
  }
}
