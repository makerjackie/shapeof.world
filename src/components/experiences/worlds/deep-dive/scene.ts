import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { depthAt, ease, SOURCE_X, SOURCE_Y, SOURCE_Z, stopAt, sunlight, travel } from './model'
import { hullFragment, hullVertex } from './paint'
import { oceanFragment, planeVertex, uniformSet } from './water'
import { snow } from './snow'
import { CloseFocus } from './focus'
import { Crown } from './crown'
import { unpack } from './unpack'
import boatUrl from './art/fendouzhe.bin?url'

async function fetchBoat(signal: AbortSignal) {
  const response = await fetch(boatUrl, { signal })
  if (!response.ok) throw new Error('Fendouzhe ' + response.status)
  const data = new Uint8Array(await response.arrayBuffer())
  const bytes = data[0] === 31 && data[1] === 139
    ? new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    : data
  return unpack(bytes)
}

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
  private lamp = false
  private flight?: { begin: number; start: number; end: number }
  private u = uniformSet()
  private crown = new Crown(this.u)
  private focus = new CloseFocus(this.crown.body)
  depth = 0
  private calm = worldPrefersReducedMotion()

  constructor(canvas: HTMLCanvasElement, private moved: (depth: number) => void, failed: () => void) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    const screen = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3))
    this.ocean = new T.Mesh(screen, new T.ShaderMaterial({
      vertexShader: planeVertex, fragmentShader: oceanFragment, uniforms: this.u, depthWrite: false, depthTest: false,
    }))
    this.ocean.frustumCulled = false; this.ocean.renderOrder = -1
    this.scene.add(this.ocean, snow(this.u))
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
    this.observer = new ResizeObserver(resize)
    this.observer.observe(canvas)
    resize()
    document.addEventListener('visibilitychange', this.visible, { signal: this.signal.signal })
    this.detach = observeWorldReducedMotion(() => { this.calm = worldPrefersReducedMotion(); this.invalidate() })
    fetchBoat(this.signal.signal).then(geometry => {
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
    this.active = performance.now() + 7500
    if (!document.hidden && !this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  light(value: boolean) {
    if (value === this.lamp) return
    this.lamp = value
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

  seek(depth: number, glide = false) {
    if (glide && !this.calm && this.depth !== depth) {
      this.flight = { begin: performance.now(), start: travel(this.depth), end: travel(depth) }
    } else {
      this.flight = undefined
      this.depth = depth
      this.moved(depth)
    }
    this.invalidate()
  }

  private tick = (time: number) => {
    this.frame = 0
    if (document.hidden || isWorldPaused() || !this.boat) return
    const dt = this.last ? Math.min(.05, (time - this.last) / 1000) : 1/60
    this.last = time
    if (this.flight) {
      const { begin, start, end } = this.flight, t = this.calm ? 1 : ease(0, 1240, time - begin)
      this.depth = depthAt(start + (end-start) * t)
      if (t === 1) this.flight = undefined
      this.moved(this.depth)
    }
    const u = this.u, lit = this.lamp ? 1 : 0
    u.uLamp.value = this.calm ? lit : T.MathUtils.damp(u.uLamp.value, lit, 24, dt)
    if (Math.abs(u.uLamp.value-lit)<.001) u.uLamp.value = lit
    if (!this.calm) u.uTime.value += dt
    this.render()
    if (!this.frame && (this.flight || time < this.firstPaint || (!this.calm && time < this.active))) this.frame = requestAnimationFrame(this.tick)
  }

  private render() {
    const { width: w, height: h, depth: z, u, camera } = this
    const aspect = w/h, tall = aspect < .95 || (w <= 720 && h > 510), low = h <= 510
    const close = ease(.29,17,z) * (1 - ease(45,230,z))
    const submerged = ease(0,6,z)
    const bob = .038 * Math.sin(1.2 * u.uTime.value) * (1 - submerged)
    const aim = new T.Vector3(-.34 - (tall ? 2.987 : 2.58)*close, 2.05 - (tall ? .536 : .399)*close + bob, 0)
    // On the way down, let the port approach the outer fringe of the forward lamp.
    const approach = ease(165,795,z)
    aim.lerp(new T.Vector3(SOURCE_X, SOURCE_Y, SOURCE_Z), approach)
    const angle = T.MathUtils.lerp((tall ? 38 : 53) - close*(tall ? 11 : 5), 22, approach)
    const elevation = T.MathUtils.lerp(.177 + .096*close + .025*submerged,-.116,approach)
    const d = T.MathUtils.degToRad(angle)
    const look = new T.Vector3(-Math.cos(d), elevation, Math.sin(d)).normalize()
    const proportion = tall ? .907 : low ? .536 : .565
    const span = tall ? 7.54 : 8.82
    // Keep both the lid and the lamps clear of the caption and the bottom rail.
    const fitWidth = (span - (tall ? 3.44 : 2.06)*close) / (proportion*aspect)
    const fitHeight = tall ? 10.10 : (5.24 - .561*close)/(low ? .596 : .648)
    const frustum = Math.max(fitWidth, fitHeight)
    camera.aspect = aspect
    const half = Math.tan(T.MathUtils.degToRad(camera.fov*.5))
    const range = T.MathUtils.lerp(frustum / (2*half), tall ? 15.2 : 10.25, approach)
    camera.position.copy(aim).addScaledVector(look, range)
    camera.lookAt(aim)
    const regularX = tall ? .54 - .044*close*ease(635,800,h) : .657 - .055*submerged - .065*close
    const cx = T.MathUtils.lerp(regularX, tall ? .374 : low ? .467 : .337, approach)
    const release = ease(0,1,z)*(1 - submerged)
    const regularY = (tall ? .566 + .028*close : low ? .482 : .52) + (low ? .017 : .037)*release - .004*close
    const cy = T.MathUtils.lerp(regularY, tall ? .374 : .335, approach)
    camera.setViewOffset(w,h,(.5-cx)*w,(.5-cy)*h,w,h)
    camera.updateMatrixWorld()
    film({ depth: z, camera, renderer: this.renderer, scene: this.scene })
    u.uRight.value.setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar(2*half*aspect)
    u.uUp.value.setFromMatrixColumn(camera.matrixWorld,1).multiplyScalar(2*half)
    u.uRay.value.setFromMatrixColumn(camera.matrixWorld,2).negate()
      .addScaledVector(u.uRight.value,.5-cx).addScaledVector(u.uUp.value,cy-.5)
    u.uTravel.value = travel(z)
    u.uBalance.value = range - .1
    u.uDepth.value = z
    const waterline = tall ? .658 - .024*(1 - ease(620,820,h)) : low ? .828 : .798
    u.uLine.value = waterline + Math.min(1.35, z*.229)
    const gain = 1 + 4.8 * ease(22,240,z) + 20*ease(220,570,z)
    u.uDay.value.fromArray(sunlight(z)).multiplyScalar(gain)
    this.crown.update(camera, z, tall)
    this.renderer.info.reset()
    if (this.crown.body.visible) {
      const dark = u.uLamp.value === 0 && u.uDay.value.z < 2e-6
      this.focus.render(this.renderer, this.scene, camera, ease(500,715,z), dark)
    } else this.renderer.render(this.scene, camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.signal.abort(); this.observer.disconnect(); this.detach()
    this.u.uNoise.value.dispose(); this.focus.dispose()
    this.scene.traverse(m => { if (m instanceof T.Mesh || m instanceof T.Points) { m.geometry.dispose(); m.material.dispose() } })
    this.renderer.dispose()
  }
}
