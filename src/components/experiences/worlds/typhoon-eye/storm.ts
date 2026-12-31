import {
  BufferAttribute, BufferGeometry, Camera, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter,
  NoColorSpace, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, UnsignedByteType, Vector2, Vector3, Vector4,
  WebGL3DRenderTarget, WebGLRenderTarget, type IUniform, type PerspectiveCamera, Texture, type WebGLRenderer,
} from 'three'
import { Ocean } from './ocean'
import { vortexPhase } from './vortex'
import { airFragment, cloudFragment, historyFragment, insideFragment, noiseFragment, pictureFragment, vertex, weatherFragment } from './shaders'
import { strain } from '~/lib/frame-pace'

export type StormLook = {
  /** Strongest wind, m/s. */
  wind: number
  /** Open eye 0..1 and the inner radius of the eyewall at sea level, km. */
  eye: number
  wall: number
  /** How many times taller than life. */
  tall: number
  /** Everything with z above this is cut away, km. */
  cut: number
  tint: number
  cirrus: number
  /** Haze, 1 = life. Thinned where the camera stands far back beside the sea. */
  air: number
  /** Light in the haze: dim under the cloud shield. */
  haze: number
  sun: Vector3
  sunPower: number
  exposure: number
  /** Water on the window, cloud rushing past it, and spray over the sea, each 0..1. */
  glass: number
  mist: number
  spray: number
  /** In the thick of the eyewall, 0..1. At 1 nothing else can be seen, so nothing else is drawn. */
  deep: number
  /** The simulated sea: how much of it shows, the wind over it (m/s), where that blows, and how mixed-up the waves are. */
  near: number
  gale: number
  blow: Vector2
  mixed: number
  swell: number
  /** The way the traveller is moving. */
  going: Vector3
  glow: number
  sea: number
  seaShow: number
  flash: Vector4
  /** Darkened underlay for surface tracers. */
  map: number
  /** Accelerated motion in the satellite view, slowed down near the sea. */
  speed: number
}

const maps = { storm: 'uStorm', relief: 'uRelief', near: 'uCoast', land: 'uLand', wide: 'uWide' } as const
type MapName = keyof typeof maps
const coreMaps = ['storm', 'relief'] as const
const allMaps = Object.keys(maps) as MapName[]

// In motion each history block gets one new ray. The other samples
// follow the camera and the wind. The short rays over the inner wall
// resolve more shadow layers, so stagger them over six frames.
const surveyViews = {
  look:   { desktop: 695_000, light: 465_000, height: 9 },
  detail: { desktop: 535_000, light: 408_000, height: 11 },
  tune:   { desktop: 515_000, light: 325_000, height: 12 },
}

const quadSlots = [[0, 0], [1, 1], [1, 0], [0, 1]]
const wallSlots = [[0, 0], [2, 1], [1, 0], [0, 1], [2, 0], [1, 1]]

const noiseSize = 128
const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
/** Draws the storm, sea and sky in full-screen passes. One per canvas. */
export class StormRenderer {
  private scene = new Scene()
  private flat = new Camera()
  private quad: Mesh
  private uniforms: Record<string, IUniform>
  private passes: Record<'weather' | 'clouds' | 'history' | 'inside' | 'air' | 'picture', RawShaderMaterial>
  private noise: WebGL3DRenderTarget
  private weather: WebGLRenderTarget
  private clouds: WebGLRenderTarget
  private air: WebGLRenderTarget
  private airClock = -Infinity
  private history: [WebGLRenderTarget, WebGLRenderTarget]
  private inside: [WebGLRenderTarget, WebGLRenderTarget]
  /** Frames spent in the wall without a break, and whether the storm outside it was left behind. */
  private within = 0
  private stale = false
  private ocean: Ocean | null = null
  readonly picture = new WebGLRenderTarget(2, 2, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
  private frame = 0
  private clock = 0
  private weatherWind = -1
  private downloads = new AbortController()
  private nextTry = new Map<MapName, number>()
  revision = 0
  private gpu: WebGL2RenderingContext
  private pending: WebGLSync[] = []
  private deferredTime = 0
  private stillFrames = 0
  private lastView = new Matrix4()
  private lastCam = new Vector3()
  private sweeping = false
  private view = new Matrix4()
  private size = new Vector2()
  private ahead = new Vector3()
  private close = new Matrix4()
  private spin = new Matrix4()
  /** History pixels before adjusting for the overhead views. */
  budget: number
  private steps: number
  private pace = { time: 0, frames: 0, settled: 0, slow: 0 }
  private overhead = { time: 0, frames: 0, quality: 1 }
  /** Called when fewer cloud pixels were not enough. */
  onSlow: (() => void) | null = null

  constructor(private gl: WebGLRenderer, private light: boolean) {
    this.gpu = gl.getContext() as WebGL2RenderingContext
    this.budget = light ? 500_000 : 1_300_000
    this.steps = light ? 88 : 128
    const u = (value: unknown): IUniform => ({ value })
    this.uniforms = {
      uFarAir: u(false), uTransmission: u(null), uSkyLight: u(null),
      uFocus: u(new Vector3()), uLastFocus: u(new Vector3()), uOverhead: u(0), uShield: u(0),
      uSlice: u(0), uSources: u(new Vector2()), uStorm: u(null), uRelief: u(null), uFlow: u(new Vector4()), uFlowStep: u(0), uRise: u(0), uWallTurn: u(0), uSlot: { value: new Vector2() }, uBlock: u(new Vector2()), uFull: u(new Vector2()), uLand: u(null), uCoast: u(null), uWide: u(null),
      uNoise: u(null), uWeather: u(null), uClouds: u(null), uNow: u(null), uDepth: u(null), uBefore: u(null),
      uTime: u(0), uFrame: u(0), uWind: u(75), uEye: u(1), uWall: u(9.5), uTall: u(1), uCut: u(1e5), uTint: u(0), uAir: u(1), uHaze: u(1), uWarm: u(0.012), uCirrus: u(0),
      uSun: u(new Vector3(0, 1, 0)), uSunPower: u(3), uLight: u(1), uSurface: u(null), uNear: u(0), uGlass: u(0), uMist: u(0), uSpray: u(0), uGrain: u(0.001), uGoing: u(new Vector3(0, 0, 1)), uGlow: u(0), uSea: u(29), uSeaShow: u(0), uFlash: u(new Vector4()),
      uCam: u(new Vector3()), uUnproject: u(new Matrix4()), uNudge: u(new Vector2()), uLastView: u(new Matrix4()), uLastCam: u(new Vector3()),
      uDeep: u(0), uInside: u(null), uKeep: u(0), uTexel: u(new Vector2()), uSteps: u(this.steps), uPixel: u(0.001), uSweep: u(0), uSize: u(new Vector2(1, 1)), uMap: u(0),
    }
    const pass = (fragmentShader: string) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms: this.uniforms, depthTest: false, depthWrite: false })
    this.passes = { weather: pass(weatherFragment), clouds: pass(cloudFragment), history: pass(historyFragment), inside: pass(insideFragment), air: pass(airFragment), picture: pass(pictureFragment) }
    this.quad = new Mesh(triangle, this.passes.picture)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    const target = (width: number, height: number, count = 1) => new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count })
    this.weather = target(light ? 1024 : 1536, light ? 1024 : 1536)
    this.clouds = target(2, 2, 2)
    this.clouds.textures[1].minFilter = this.clouds.textures[1].magFilter = NearestFilter
    this.history = [target(2, 2), target(2, 2)]
    this.air = target(2, 2, 2)
    this.uniforms.uTransmission.value = this.air.textures[0]
    this.uniforms.uSkyLight.value = this.air.textures[1]
    this.inside = [target(2, 2), target(2, 2)]
    this.noise = new WebGL3DRenderTarget(noiseSize, noiseSize, noiseSize, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false })
    const cube = this.noise.texture
    cube.wrapS = cube.wrapT = cube.wrapR = RepeatWrapping
    this.bakeNoise()
    this.uniforms.uNoise.value = cube
    this.uniforms.uWeather.value = this.weather.texture
  }

  /** The satellite field is one dated observation. Until it arrives we
   * generate the atlas procedurally and label it as an illustration. */
  get observed() { return Boolean(this.uniforms.uStorm.value) }
  // The orbital pass samples these very textures, with the same clock
  // and backtrace as the volume it will meet on the way down.
  get satellite() { return this.uniforms.uStorm.value as Texture | null }
  get roof() { return this.weather.texture }
  get regional() { return this.uniforms.uWide.value as Texture | null }
  get coast() { return this.uniforms.uCoast.value as Texture | null }
  get phase() { return vortexPhase(this.clock) }
  drift(seconds: number) { this.clock += seconds }

  get mapped() { return this.observed && this.weatherWind >= 0 }

  /** The globe carries both halves of the same observation at 5 km/px.
   * Never substitute a procedural vortex during a slow first connection. */
  prime(texture: Texture) {
    if (this.observed) texture.dispose()
    else this.installMap('storm', texture)
  }

  private installMap(name: MapName, texture: Texture) {
    const slot = this.uniforms[maps[name]]
    slot.value?.dispose()
    slot.value = texture
    if (name === 'storm' || name === 'relief') {
      this.uniforms.uSources.value[name === 'storm' ? 'x' : 'y'] = 1
      this.weatherWind = -1
      this.forget()
    }
    this.stillFrames = 0
    this.revision++
  }

  requestMaps(wide: boolean) {
    const now = performance.now()
    for (const name of wide ? allMaps : coreMaps) {
      if ((this.nextTry.get(name) ?? 0) > now) continue
      this.nextTry.set(name, Infinity)
      void this.loadMap(name)
    }
  }

  private async loadMap(name: MapName) {
    const { signal } = this.downloads
    try {
      const response = await fetch(`/assets/typhoon-eye/v1/${name}.webp`, { signal })
      if (!response.ok) throw new Error(String(response.status))
      const image = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' })
      if (signal.aborted) return image.close()
      const texture = new Texture(image as unknown as HTMLImageElement)
      texture.flipY = false
      texture.colorSpace = NoColorSpace
      texture.anisotropy = 8
      // At planetary scale a pixel covers tens of kilometres. The weather
      // bake still samples LOD 0 in the two halves of storm.webp.
      texture.minFilter = LinearMipmapLinearFilter
      texture.needsUpdate = true
      try { this.gl.initTexture(texture) } catch (error) {
        texture.dispose()
        throw error
      } finally { image.close() }
      this.installMap(name, texture)
    } catch {
      // The other layers, the probe and the flight keep working offline.
      if (!signal.aborted) this.nextTry.set(name, performance.now() + 12_000)
    }
  }

  private bakeNoise() {
    const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: noiseFragment, uniforms: this.uniforms, depthTest: false, depthWrite: false })
    for (let slice = 0; slice < noiseSize; slice++) {
      this.uniforms.uSlice.value = (slice + 0.5) / noiseSize
      // The last slice also builds the smaller copies used for far-away cloud.
      this.noise.texture.generateMipmaps = slice === noiseSize - 1
      this.draw(material, this.noise, slice)
    }
    material.dispose()
  }

  private draw(material: RawShaderMaterial, target: WebGLRenderTarget | WebGL3DRenderTarget | null, layer = 0) {
    this.quad.material = material
    this.gl.setRenderTarget(target, layer)
    this.gl.render(this.scene, this.flat)
  }

  /** Clouds from the last frame no longer match, for example after a jump. */
  forget() { this.frame = 0; this.within = 0; this.stillFrames = 0 }

  /** On slower GPUs the browser can queue many seconds of raymarching.
   * Keep at most two frames in flight. A zero timeout never waits on
   * the render thread. The camera, timeline and audio still advance. */
  private canSubmit() {
    const gl = this.gpu
    while (this.pending.length >= 2) {
      if (gl.clientWaitSync(this.pending[0], 0, 0) === gl.TIMEOUT_EXPIRED) return false
      gl.deleteSync(this.pending.shift()!)
    }
    return true
  }

  presented() {
    const gl = this.gpu
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) this.pending.push(fence)
  }

  get depth() { return this.clouds.textures[1] }
  get settled() { return this.stillFrames >= 36 }

  render(camera: PerspectiveCamera, look: StormLook, delta: number, stopped = false, sweeping = false, survey: keyof typeof surveyViews | null = null) {
    const { gl, uniforms: u } = this
    this.deferredTime += delta
    if (!this.canSubmit()) return false
    const interval = this.deferredTime
    this.deferredTime = 0
    gl.getDrawingBufferSize(this.size)
    this.view.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix)
    // Let the four subpixel samples converge, then leave a paused frame alone.
    if (stopped && this.frame && this.view.equals(this.lastView) && camera.position.equals(this.lastCam) && this.size.equals(u.uSize.value)) {
      if (this.settled) return false
      this.stillFrames++
    } else this.stillFrames = 0
    // A user can still pan or scrub with cloud motion paused. Keep
    // the moving budget until the camera itself comes to rest.
    const quiet = stopped && !sweeping && (!this.frame || this.stillFrames > 0)
    // Start adapting while the globe and volume are both visible.
    // Otherwise a busy GPU still gets the largest grid at touchdown.
    if (!quiet) {
      if (survey) this.keepSurveyPace(interval)
      else if (!sweeping) this.keepPace(interval)
    }
    // Render the high views on a denser grid around the projected eye.
    // Once paused, regenerate the four sample phases at full resolution.
    const area = Math.max(1, this.size.x * this.size.y)
    let pixels = this.budget
    if (survey) {
      const limit = this.light ? surveyViews[survey].light : surveyViews[survey].desktop
      pixels = quiet ? (this.light ? 760_000 : 1_950_000) : limit * this.overhead.quality
    }
    if (sweeping) pixels = Math.min(pixels, this.light ? 390_000 : 630_000)
    const share = Math.min(1, Math.sqrt(pixels / area))
    const focus: Vector3 = u.uFocus.value
    u.uLastFocus.value.copy(focus)
    if (survey) {
      focus.set(0, surveyViews[survey].height, 0).project(camera).multiplyScalar(0.5).addScalar(0.5).clampScalar(0.1, 0.9)
      focus.z = Math.min(0.49, 1 - share)
    } else focus.set(0.5, 0.5, 0)
    // When the GPU falls behind, take longer steps below the visible
    // cloud surface before sacrificing samples at the rim of the eye.
    u.uOverhead.value = survey && !quiet ? 1 + 0.8 * (1 - this.overhead.quality) : 0
    const columns = survey === 'detail' && !quiet ? 3 : 2
    const width = Math.max(2, Math.round(this.size.x * share / columns))
    const height = Math.max(2, Math.round(this.size.y * share / 2))
    if (this.clouds.width !== width || this.clouds.height !== height) {
      this.clouds.setSize(width, height)
      // Keep the previous view for reprojection when the dive eases to
      // a stop. Clearing it would expose a single coarse, unfiltered frame.
      if (!survey && this.sweeping === sweeping) this.frame = 0
    }
    this.sweeping = sweeping
    u.uSweep.value = sweeping ? 1.7 : 0
    const time = stopped ? 0 : Math.min(interval, 0.2)
    u.uMap.value = look.map
    u.uCirrus.value = look.cirrus
    u.uTime.value = (u.uTime.value + time) % 1000
    const step = time * look.speed * (look.wind / 75) * (14 / (look.wall + 4.5))
    this.clock += step
    const phase = vortexPhase(this.clock)
    u.uFlow.value.set(phase.drift, phase.shear, phase.blend, phase.outerBlend)
    u.uFlowStep.value = step
    u.uRise.value = phase.lift
    u.uWallTurn.value = phase.wall
    u.uWind.value = look.wind; u.uEye.value = look.eye; u.uWall.value = look.wall; u.uTall.value = look.tall; u.uCut.value = look.cut; u.uTint.value = look.tint; u.uAir.value = look.air; u.uHaze.value = look.haze
    u.uSun.value.copy(look.sun).normalize(); u.uSunPower.value = look.sunPower; u.uLight.value = look.exposure; u.uGlass.value = look.glass; u.uMist.value = look.mist; u.uSpray.value = look.spray; u.uGoing.value.copy(look.going); u.uGlow.value = look.glow
    u.uSea.value = look.sea; u.uSeaShow.value = look.seaShow; u.uFlash.value.copy(look.flash)
    u.uSize.value.copy(this.size)
    u.uUnproject.value.copy(this.view).invert()
    u.uCam.value.copy(camera.position)
    u.uLastView.value.copy(this.lastView); u.uLastCam.value.copy(this.lastCam)
    // Cloud microstructure follows the final pixel footprint throughout
    // the zoom, independent of how many rays we happen to trace.
    const fullHeight = survey ? this.size.y : height * 2
    u.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / fullHeight
    u.uTexel.value.set(1 / width, 1 / height)
    const auto = gl.autoClear
    gl.autoClear = false
    // The weather atlas is in material coordinates. Motion now comes
    // entirely from tracing the wind, even between atlas updates.
    // From the temperature view each texel spans about a kilometre.
    // Do not rebake a subpixel map on every change to the wind gauge.
    const far = survey === 'tune' && !quiet && camera.position.length() > 800
    const shield = survey === 'look' ? 1 : 0
    if (u.uShield.value !== shield) {
      u.uShield.value = shield
      this.weatherWind = -1
    }
    const resolution = far ? (this.light ? 768 : 1024) : (this.light ? 1024 : 1536)
    if (this.weather.width !== resolution) {
      this.weather.setSize(resolution, resolution)
      this.weatherWind = -1
    }
    // Every wind-dependent weight in weatherFragment is constant here.
    const steady = (v: number) => v >= 58 && v <= 76
    const tolerance = far ? Math.min(1.2, 0.6 / this.overhead.quality) : 0.15
    if (Math.abs(this.weatherWind - look.wind) > tolerance && !(steady(this.weatherWind) && steady(look.wind))) {
      this.draw(this.passes.weather, this.weather)
      this.weatherWind = look.wind
      this.airClock = -Infinity
    }
    u.uDeep.value = look.deep
    if (look.deep > 0) this.drawInside(); else this.within = 0
    if (look.deep < 1) this.drawOutside(camera, look, time, columns)
    else { this.stale = true; u.uNear.value = 0 }
    if (this.picture.width !== this.size.x || this.picture.height !== this.size.y) this.picture.setSize(this.size.x, this.size.y)
    // The sun is fixed over the temperature view. Reuse only the
    // atmospheric integral and soft shadows until a new weather map,
    // a camera move or a short interval of cloud drift. Coasts, water
    // and the edge of each cloud remain on the display grid.
    if (far) {
      const w = Math.ceil(this.size.x / 2), h = Math.ceil(this.size.y / 2)
      if (!u.uFarAir.value || this.air.width !== w || this.air.height !== h ||
          !this.view.equals(this.lastView) || !camera.position.equals(this.lastCam) || Math.abs(this.clock - this.airClock) >= 0.065) {
        this.air.setSize(w, h)
        this.draw(this.passes.air, this.air)
        this.airClock = this.clock
      }
    }
    u.uFarAir.value = far
    this.draw(this.passes.picture, this.picture)
    gl.setRenderTarget(null)
    gl.autoClear = auto
    this.lastView.copy(this.view); this.lastCam.copy(camera.position)
    this.frame++
    return true
  }

  /** Cloud and rain right at the window. Half the size is plenty for something this soft, and the last frames blur it with speed. */
  private drawInside() {
    const { uniforms: u } = this, scale = this.light ? 0.42 : 0.5
    const width = Math.max(2, Math.round(this.size.x * scale)), height = Math.max(2, Math.round(this.size.y * scale))
    if (this.inside[0].width !== width || this.inside[0].height !== height) { this.inside.forEach(target => target.setSize(width, height)); this.within = 0 }
    u.uNudge.value.set(0, 0)
    u.uFrame.value = this.within
    u.uSteps.value = this.light ? 14 : 20
    u.uKeep.value = this.within ? 0.5 : 0; u.uBefore.value = this.inside[0].texture
    this.draw(this.passes.inside, this.inside[1])
    this.inside.reverse()
    u.uInside.value = this.inside[0].texture
    u.uSteps.value = this.steps
    this.within++
  }

  private drawOutside(camera: PerspectiveCamera, look: StormLook, time: number, columns: number) {
    const { uniforms: u, clouds: { width, height } } = this
    // What the last frames knew about the clouds is no longer true after a stretch inside the wall.
    if (this.stale) { this.stale = false; this.frame = 0 }
    u.uFrame.value = this.frame
    this.drawSea(camera, look, time)
    const slots = columns === 3 ? wallSlots : quadSlots
    const [x, y] = slots[this.frame % slots.length]
    u.uSlot.value.set(x, y)
    u.uBlock.value.set(columns, 2)
    u.uFull.value.set(width * columns, height * 2)
    u.uNudge.value.set((x - (columns - 1) * 0.5) / (width * columns), (y - 0.5) / (height * 2))
    this.draw(this.passes.clouds, this.clouds)
    u.uNudge.value.set(0, 0)
    this.history[1].setSize(width * columns, height * 2)
    u.uKeep.value = this.frame === 0 ? 0 : this.sweeping ? 0.42 : 0.72
    u.uNow.value = this.clouds.textures[0]; u.uDepth.value = this.clouds.textures[1]; u.uBefore.value = this.history[0].texture
    this.draw(this.passes.history, this.history[1])
    this.history.reverse()
    u.uClouds.value = this.history[0].texture
  }

  /** Close to the water the sea is simulated wave by wave. */
  private drawSea(camera: PerspectiveCamera, look: StormLook, time: number) {
    const u = this.uniforms
    u.uNear.value = look.near
    u.uGrain.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.size.y
    if (look.near <= 0) return
    const ahead = camera.getWorldDirection(this.ahead)
    const pitch = Math.asin(Math.max(-1, Math.min(1, ahead.y))), tall = Math.tan((camera.fov * Math.PI) / 360), wide = tall * camera.aspect
    // No need to simulate every wave when the entire lens points at the sky.
    if (pitch > Math.atan(Math.hypot(tall, wide)) + 0.01) { u.uNear.value = 0; return }
    this.ocean ??= new Ocean(this.gl, this.light)
    this.ocean.step(time, look.gale, look.blow, look.mixed, look.swell)
    const front = Math.min(Math.cos(pitch) + tall * Math.sin(pitch), Math.cos(pitch) - tall * Math.sin(pitch))
    const half = front <= 0.05 ? Math.PI : Math.min(Math.PI, Math.atan2(wide, front) * 1.12 + 0.05)
    const height = camera.position.y + (camera.position.x ** 2 + camera.position.z ** 2) / 12742
    // The scene's own camera would clip waves closer than fifty metres.
    const scale = camera.near / 0.003
    this.close.copy(camera.projectionMatrix)
    this.close.elements[10] = -1; this.close.elements[14] = (-2 * camera.near) / scale
    this.close.multiply(this.spin.copy(camera.matrixWorldInverse).setPosition(0, 0, 0))
    const resolution = Math.min(1, Math.sqrt((this.light ? 660_000 : 1_650_000) / (this.size.x * this.size.y)))
    this.ocean.paint(this.close, camera.position, Math.atan2(ahead.x, ahead.z), half, height, Math.round(this.size.x * resolution), Math.round(this.size.y * resolution))
    u.uSurface.value = this.ocean.surface
  }

  /** Track submitted frames, including time deferred by the GPU fence. */
  private keepSurveyPace(delta: number) {
    const pace = this.overhead
    if (delta > 0.2) return
    pace.time += strain(delta); pace.frames++
    if (pace.frames < 20 && pace.time < 0.36) return
    const rate = pace.frames / pace.time
    pace.time = 0; pace.frames = 0
    const target = this.light ? 50 : 58
    if (rate < target) pace.quality = Math.max(0.44, pace.quality * (rate < target * 0.75 ? 0.64 : 0.86))
    else if (rate > target + 11) pace.quality = Math.min(1, pace.quality * 1.12)
  }

  /** Slower machines get fewer cloud pixels until the picture keeps up. */
  private keepPace(delta: number) {
    const pace = this.pace
    if (delta > 0.4) return
    pace.time += strain(delta); pace.frames++
    if (pace.frames < 30 && pace.time < 1.15) return
    const mean = pace.time / pace.frames
    pace.time = 0; pace.frames = 0
    if (pace.settled++ < 1 && mean < 0.05) return
    const [least, most] = this.light ? [210_000, 760_000] : [390_000, 1_950_000]
    pace.slow = mean > 1 / 32 && this.budget <= least ? pace.slow + 1 : 0
    if (pace.slow > 2) { pace.slow = 0; this.onSlow?.() }
    if (mean > 1 / 30 && this.budget > least) this.budget = Math.max(least, this.budget * (mean > 0.05 ? 0.57 : 0.78))
    else if (mean < 1 / 51 && this.budget < Math.min(most, this.size.x * this.size.y)) this.budget = Math.min(most, this.budget * 1.18)
  }

  dispose() {
    for (const fence of this.pending) this.gpu.deleteSync(fence)
    this.pending.length = 0
    this.ocean?.dispose()
    this.downloads.abort()
    for (const key of Object.values(maps)) this.uniforms[key].value?.dispose()
    Object.values(this.passes).forEach(material => material.dispose())
    ;[this.noise, this.weather, this.clouds, this.air, this.picture, ...this.history, ...this.inside].forEach(target => target.dispose())
  }
}
