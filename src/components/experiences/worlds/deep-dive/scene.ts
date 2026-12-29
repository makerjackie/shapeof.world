import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { ease, jellyVisible, workLight, SEDIMENT_TIME, SOURCE_X, SOURCE_Y, SOURCE_Z, stopAt, sunlight, travel, type Stop } from './model'
import { hullFragment, hullVertex } from './paint'
import { oceanFragment, planeVertex, uniformSet } from './water'
import { snow } from './snow'
import { CloseFocus } from './focus'
import { Crown } from './crown'
import { readAsset, unpack } from './unpack'
import { Cup } from './cup'
import { DiveSound } from './sound'
import { Journey, type View } from './journey'
import { clearance, fallLevel, placeCamera, slip } from './camera'
import { Flashes } from './flashes'
import { Bed } from './bed'
import { Trench } from './trench'
import { Landing } from './landing'
import { HeightComparison } from './summit'
import boatUrl from './art/fendouzhe.bin?url'

export class Dive {
  private renderer: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(36, 1, .05, 75)
  private scene = new T.Scene()
  private ocean: T.Mesh
  private boat?: T.Mesh
  private width = 1
  private height = 1
  private signal = new AbortController()
  private observer: ResizeObserver
  private detach: () => void
  private frame = 0
  private last = 0
  private active = 0
  private firstPaint = 0
  private resting = false
  private sound: DiveSound
  private trip: Journey
  private sent?: View
  private u = uniformSet()
  private crown = new Crown(this.u)
  private focus = new CloseFocus()
  private cup = new Cup(this.u)
  private lights = new Flashes(this.u)
  private bed = new Bed(this.u)
  private trench = new Trench(this.u)
  private landing = new Landing(this.u)
  private mountain = new HeightComparison(this.u)
  private loadingRelief = false
  get depth() { return this.trip.view.depth }
  private calm = worldPrefersReducedMotion()

  constructor(canvas: HTMLCanvasElement, initial: View, private moved: (view: View) => void, private failed: () => void) {
    this.trip = new Journey(initial)
    this.u.uLamp.value = initial.lamp ? 1 : 0
    this.crown.body.add(this.lights.body)
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    const screen = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3))
    this.ocean = new T.Mesh(screen, new T.ShaderMaterial({
      vertexShader: planeVertex, fragmentShader: oceanFragment, uniforms: this.u, depthWrite: false, depthTest: false,
    }))
    this.ocean.frustumCulled = false; this.ocean.renderOrder = -1
    this.scene.add(this.ocean, snow(this.u), this.cup.group, this.crown.body, this.bed.group, this.trench.body, this.landing.body)
    this.renderer.info.autoReset = false
    const resize = () => {
      this.width = Math.max(1, canvas.clientWidth); this.height = Math.max(1, canvas.clientHeight)
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1950000 / (this.width*this.height)))
      this.renderer.setPixelRatio(ratio)
      this.renderer.setSize(this.width, this.height, false)
      this.u.uFrame.value.set(canvas.width, canvas.height)
      this.u.uAspect.value = this.width / this.height
      this.invalidate()
    }
    this.sound = new DiveSound(initial,canvas.parentElement ?? canvas,this.signal.signal)
    this.observer = new ResizeObserver(resize)
    this.observer.observe(canvas)
    resize()
    document.addEventListener('visibilitychange', this.visible, { signal: this.signal.signal })
    this.detach = observeWorldReducedMotion(() => { this.calm = worldPrefersReducedMotion(); this.invalidate() })
    readAsset(boatUrl,this.signal.signal).then(unpack).then(geometry => {
      if (this.signal.signal.aborted) { geometry.dispose(); return }
      this.boat = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms: this.u, vertexShader: hullVertex, fragmentShader: hullFragment }))
      this.scene.add(this.boat)
      // The shell samples the first two complete frames before releasing the loading image.
      this.firstPaint = performance.now() + 230
      this.invalidate()
    }).catch(error => { if (!this.signal.signal.aborted) { console.error(error); failed() } })
  }

  private visible = () => {
    if (document.hidden) { cancelAnimationFrame(this.frame); this.frame = 0; this.last = 0 }
    else this.invalidate()
  }
  private invalidate() {
    this.resting = false
    this.active = performance.now() + 7500
    if (!document.hidden && !this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private send() {
    const now = this.trip.view, old = this.sent
    if (old && now.phase === old.phase && now.lamp === old.lamp && now.seen === old.seen
      && now.depth === old.depth && now.deepest === old.deepest && now.aimed === old.aimed
      && now.beam === old.beam && now.target === old.target) return
    this.sent = { ...now }
    this.moved(this.sent)
  }
  private changed() { this.send(); this.invalidate() }
  enter(id: Stop) { this.trip.enter(id); this.changed() }
  light(value: boolean) { this.trip.light(value); this.changed() }
  sample() { this.trip.sample(); this.changed() }
  aim(x?: number) { this.trip.aim(x); this.changed() }
  compare() { this.trip.compare(); this.changed() }
  ascend() { this.trip.ascend(); this.changed() }
  drag(depth: number) { this.trip.drag(depth); this.changed() }
  wake() {
    if (!jellyVisible(this.depth) || this.trip.view.lamp) return false
    this.disturb(this.width*.41,this.height*.58)
    return true
  }
  disturb(x: number,y: number) {
    this.lights.touch(x/this.width,y/this.height,this.calm)
    this.invalidate()
  }

  /** Hit the real lamp brackets or the demonstration case in the current projection. */
  onLight(x: number, y: number) {
    if (stopAt(Math.round(this.depth)) === 'surface' || !this.boat) return false
    const p = new T.Vector3()
    const hit = (px: number, py: number, pz: number, radius: number) => {
      p.set(px, py, pz).project(this.camera)
      const dx = x - (1 + p.x) * this.width / 2
      const dy = y - (1 - p.y) * this.height / 2
      return dx * dx + dy * dy < radius * radius
    }
    const r = Math.max(25, .022 * this.height)
    return hit(SOURCE_X, SOURCE_Y, SOURCE_Z, r) || hit(SOURCE_X, SOURCE_Y, -SOURCE_Z, r)
      || hit(-4.47, .58, .33, Math.max(r, .069 * Math.min(this.width, this.height)))
  }

  private tick = (time: number) => {
    this.frame = 0
    if (document.hidden || isWorldPaused() || !this.boat) return
    const dt = this.last ? Math.min(.085, Math.max(.001,(time-this.last)/1000)) : 1/60
    this.last = time
    this.trip.tick(dt, this.calm, this.mountain.prepared)
    this.sound.update(this.trip.view,this.trip.release)
    this.send()
    const u = this.u
    // The work light comes back on when leaving the jelly in either
    // direction. The colour experiment has its own independent switch.
    const lamp = this.trip.view.lamp ? 1 : stopAt(this.depth) === 'stars'
      ? workLight(this.depth) : 0
    u.uLamp.value = this.calm ? lamp : T.MathUtils.damp(u.uLamp.value,lamp,25,dt)
    if (Math.abs(u.uLamp.value-lamp)<.001) u.uLamp.value = lamp
    const still = (this.trip.view.phase === 'landing' || this.trip.view.phase === 'floor')
      && (this.calm || this.trip.touchdown >= SEDIMENT_TIME)
      && !this.trip.view.target && !this.trip.comparison
    if (!this.calm && !still) u.uTime.value += dt
    if (!this.resting || !still || time < this.firstPaint) this.render()
    this.resting = still
    if (this.trip.moving) this.active = time+5500
    if (!this.frame && (this.trip.moving || time < this.firstPaint || (!still && !this.calm && time < this.active))) {
      this.frame = requestAnimationFrame(this.tick)
    } else this.last = 0
  }

  private render() {
    const { width:w, height:h, depth:z, u, camera, trip } = this
    const view = trip.view, rising = view.phase === 'ascent' || view.phase === 'home'
    const time = this.calm ? 0 : u.uTime.value
    if (!this.loadingRelief && (z > 5300 || view.target === 'bottom')) {
      this.loadingRelief = true
      this.mountain.load(this.signal.signal).then(ok=>{ if(ok) this.invalidate() }).catch(()=>{
        if (!this.signal.signal.aborted) this.failed()
      })
    }
    const lookUp = this.mountain.prepared ? ease(0,1,trip.comparison) : 0
    u.uCompare.value = lookUp
    u.uDepth.value = z
    u.uTravel.value = travel(z)
    u.uAltitude.value = clearance(z)
    u.uImpact.value = this.calm ? -1 : trip.touchdown
    const f = placeCamera(camera,u,w,h,z,rising,lookUp,u.uImpact.value)
    u.uMacro.value = f.cup
    u.uFloor.value = f.floor
    u.uRocks.value = f.rocks
    u.uShelf.value = f.shelf
    u.uFlurry.value = f.flurry
    if (f.shelf > 0) u.uAim.value.set(-11.4-slip(z),Math.min(.76,fallLevel(z)+.51),5.54-view.beam*8.78)
    else u.uAim.value.set(-8.86,-3.19,.58+3.2*Math.sin(z*.0019))
    const gain = 1+4.8*ease(22,240,z)+20*ease(220,570,z)
    u.uDay.value.fromArray(sunlight(z)).multiplyScalar(gain)
    this.cup.update(view.deepest,time,z)
    const encounter = this.crown.update(camera,f.tall,f.jelly)
    this.lights.update(z,time)
    film({ depth:z, camera, renderer:this.renderer, scene:this.scene, state:view, impact:trip.touchdown, comparison:lookUp })
    this.renderer.info.reset()
    if (lookUp === 1) {
      this.mountain.render(this.renderer,camera,f.tall,f.low)
      return
    }
    this.bed.update(this.renderer,z)
    this.trench.update(z)
    this.landing.update(trip.release,this.calm)
    if (this.crown.body.visible) {
      const dark = u.uLamp.value === 0 && u.uDay.value.z < 2e-6
      this.focus.render(this.renderer,this.scene,camera,this.crown.body,encounter,dark)
    } else if (f.cup>.63) {
      this.focus.render(this.renderer,this.scene,camera,this.cup.group,.62*ease(.63,.985,f.cup),false)
    } else this.renderer.render(this.scene, camera)
    this.mountain.render(this.renderer,camera,f.tall,f.low)
  }

  capture(): string | null {
    if (!this.boat) return null
    this.render()
    return this.renderer.domElement.toDataURL('image/jpeg',.93)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.signal.abort(); this.observer.disconnect(); this.detach()
    this.u.uNoise.value.dispose(); this.focus.dispose(); this.bed.dispose(); this.mountain.dispose()
    this.scene.traverse(m => { if (m instanceof T.Mesh || m instanceof T.Points) { m.geometry.dispose(); m.material.dispose() } })
    this.renderer.dispose()
  }
}
