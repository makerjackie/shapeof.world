import {
  BufferAttribute, BufferGeometry, Camera, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter,
  NoColorSpace, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, UnsignedByteType, Vector2, Vector3, Vector4,
  WebGL3DRenderTarget, WebGLRenderTarget, type IUniform, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three'
import { Ocean } from './ocean'
import { cloudFragment, historyFragment, noiseFragment, pictureFragment, vertex, weatherFragment } from './shaders'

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
  /** Speed of the turning pattern, 1 = about sixty times life. */
  speed: number
}

const noiseSize = 128
const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
/** Draws the storm, sea and sky in full-screen passes. One per canvas. */
export class StormRenderer {
  private scene = new Scene()
  private flat = new Camera()
  private quad: Mesh
  private uniforms: Record<string, IUniform>
  private passes: Record<'weather' | 'clouds' | 'history' | 'picture', RawShaderMaterial>
  private noise: WebGL3DRenderTarget
  private weather: WebGLRenderTarget
  private clouds: WebGLRenderTarget
  private history: [WebGLRenderTarget, WebGLRenderTarget]
  private ocean: Ocean | null = null
  private frame = 0
  private lastView = new Matrix4()
  private lastCam = new Vector3()
  private view = new Matrix4()
  private size = new Vector2()
  private ahead = new Vector3()
  private close = new Matrix4()
  private spin = new Matrix4()
  /** Pixels in the cloud picture. A quarter of them are traced each frame, the rest are carried over. */
  budget: number
  private steps: number
  private pace = { time: 0, frames: 0, settled: 0, slow: 0 }
  /** Called when fewer cloud pixels were not enough. */
  onSlow: (() => void) | null = null

  constructor(private gl: WebGLRenderer, textures: { storm: Texture; relief: Texture; land: Texture; near: Texture; wide: Texture }, private light: boolean) {
    this.budget = light ? 500_000 : 1_300_000
    this.steps = light ? 88 : 128
    for (const texture of Object.values(textures)) {
      texture.flipY = false
      texture.colorSpace = NoColorSpace
      texture.anisotropy = 8
      texture.minFilter = texture === textures.storm ? LinearFilter : LinearMipmapLinearFilter
      texture.generateMipmaps = texture !== textures.storm
      texture.needsUpdate = true
    }
    const u = (value: unknown): IUniform => ({ value })
    this.uniforms = {
      uSlice: u(0), uStorm: u(textures.storm), uRelief: u(textures.relief), uSpin: u(0), uTurned: u(0), uSlot: { value: new Vector2() }, uFull: u(new Vector2()), uLand: u(textures.land), uCoast: u(textures.near), uWide: u(textures.wide),
      uNoise: u(null), uWeather: u(null), uClouds: u(null), uNow: u(null), uDepth: u(null), uBefore: u(null),
      uPhase: u(0.2), uTwist: u(2.6), uRot: u(0), uTime: u(0), uFrame: u(0), uWind: u(75), uEye: u(1), uWall: u(9.5), uTall: u(1), uCut: u(1e5), uTint: u(0), uAir: u(1), uHaze: u(1), uWarm: u(0.012),
      uSun: u(new Vector3(0, 1, 0)), uSunPower: u(3), uLight: u(1), uSurface: u(null), uNear: u(0), uGlass: u(0), uMist: u(0), uSpray: u(0), uGrain: u(0.001), uGoing: u(new Vector3(0, 0, 1)), uGlow: u(0), uSea: u(29), uSeaShow: u(0), uFlash: u(new Vector4()),
      uCam: u(new Vector3()), uUnproject: u(new Matrix4()), uNudge: u(new Vector2()), uLastView: u(new Matrix4()), uLastCam: u(new Vector3()),
      uKeep: u(0), uTexel: u(new Vector2()), uSteps: u(this.steps), uPixel: u(0.001), uSize: u(new Vector2(1, 1)), uHide: u(0),
    }
    const pass = (fragmentShader: string) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms: this.uniforms, depthTest: false, depthWrite: false })
    this.passes = { weather: pass(weatherFragment), clouds: pass(cloudFragment), history: pass(historyFragment), picture: pass(pictureFragment) }
    this.quad = new Mesh(triangle, this.passes.picture)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
    const target = (width: number, height: number, count = 1) => new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, count })
    this.weather = target(light ? 1024 : 1536, light ? 1024 : 1536)
    this.clouds = target(2, 2, 2)
    this.clouds.textures[1].minFilter = this.clouds.textures[1].magFilter = NearestFilter
    this.history = [target(2, 2), target(2, 2)]
    this.noise = new WebGL3DRenderTarget(noiseSize, noiseSize, noiseSize, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false })
    const cube = this.noise.texture
    cube.wrapS = cube.wrapT = cube.wrapR = RepeatWrapping
    this.bakeNoise()
    this.uniforms.uNoise.value = cube
    this.uniforms.uWeather.value = this.weather.texture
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
  forget() { this.frame = 0 }

  get depth() { return this.clouds.textures[1] }

  render(camera: PerspectiveCamera, look: StormLook, delta: number) {
    const { gl, uniforms: u } = this
    gl.getDrawingBufferSize(this.size)
    this.keepPace(delta)
    const share = Math.min(1, Math.sqrt(this.budget / Math.max(1, this.size.x * this.size.y)))
    const width = Math.max(2, Math.round((this.size.x * share) / 2)), height = Math.max(2, Math.round((this.size.y * share) / 2))
    if (this.clouds.width !== width || this.clouds.height !== height) {
      this.clouds.setSize(width, height)
      this.history.forEach(target => target.setSize(width * 2, height * 2))
      this.frame = 0
    }
    const time = Math.min(delta, 0.1)
    u.uTime.value = (u.uTime.value + time) % 1000
    u.uPhase.value = (u.uPhase.value + time * 0.085 * look.speed) % 1
    u.uRot.value += time * 0.05 * look.speed
    const spun = time * 0.22 * look.speed
    u.uSpin.value = (u.uSpin.value + spun) % (Math.PI * 2); u.uTurned.value = spun
    u.uWind.value = look.wind; u.uEye.value = look.eye; u.uWall.value = look.wall; u.uTall.value = look.tall; u.uCut.value = look.cut; u.uTint.value = look.tint; u.uAir.value = look.air; u.uHaze.value = look.haze
    u.uSun.value.copy(look.sun).normalize(); u.uSunPower.value = look.sunPower; u.uLight.value = look.exposure; u.uGlass.value = look.glass; u.uMist.value = look.mist; u.uSpray.value = look.spray; u.uGoing.value.copy(look.going); u.uGlow.value = look.glow
    u.uSea.value = look.sea; u.uSeaShow.value = look.seaShow; u.uFlash.value.copy(look.flash)
    u.uSize.value.copy(this.size)
    this.view.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix)
    u.uUnproject.value.copy(this.view).invert()
    u.uCam.value.copy(camera.position)
    u.uLastView.value.copy(this.lastView); u.uLastCam.value.copy(this.lastCam)
    u.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / (height * 2)
    u.uTexel.value.set(1 / width, 1 / height)
    u.uFrame.value = this.frame
    const auto = gl.autoClear
    gl.autoClear = false
    this.draw(this.passes.weather, this.weather)
    this.drawSea(camera, look, time)
    const slot = [[0, 0], [1, 1], [1, 0], [0, 1]][this.frame % 4]
    u.uSlot.value.set(slot[0], slot[1]); u.uFull.value.set(width * 2, height * 2)
    u.uNudge.value.set((slot[0] - 0.5) / (width * 2), (slot[1] - 0.5) / (height * 2))
    this.draw(this.passes.clouds, this.clouds)
    u.uNudge.value.set(0, 0)
    u.uKeep.value = this.frame === 0 ? 0 : 0.72
    u.uNow.value = this.clouds.textures[0]; u.uDepth.value = this.clouds.textures[1]; u.uBefore.value = this.history[0].texture
    this.draw(this.passes.history, this.history[1])
    this.history.reverse()
    u.uClouds.value = this.history[0].texture
    this.draw(this.passes.picture, null)
    gl.autoClear = auto
    this.lastView.copy(this.view); this.lastCam.copy(camera.position)
    this.frame++
  }

  /** Close to the water the sea is simulated wave by wave. */
  private drawSea(camera: PerspectiveCamera, look: StormLook, time: number) {
    const u = this.uniforms
    u.uNear.value = look.near
    u.uGrain.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.size.y
    if (look.near <= 0) return
    this.ocean ??= new Ocean(this.gl, this.light)
    this.ocean.step(time, look.gale, look.blow, look.mixed, look.swell)
    const ahead = camera.getWorldDirection(this.ahead)
    const pitch = Math.asin(Math.max(-1, Math.min(1, ahead.y))), tall = Math.tan((camera.fov * Math.PI) / 360), wide = tall * camera.aspect
    const front = Math.min(Math.cos(pitch) + tall * Math.sin(pitch), Math.cos(pitch) - tall * Math.sin(pitch))
    const half = front <= 0.05 ? Math.PI : Math.min(Math.PI, Math.atan2(wide, front) * 1.12 + 0.05)
    const height = camera.position.y + (camera.position.x ** 2 + camera.position.z ** 2) / 12742
    // The scene's own camera would clip waves closer than fifty metres.
    const scale = camera.near / 0.003
    this.close.copy(camera.projectionMatrix)
    this.close.elements[10] = -1; this.close.elements[14] = (-2 * camera.near) / scale
    this.close.multiply(this.spin.copy(camera.matrixWorldInverse).setPosition(0, 0, 0))
    this.ocean.paint(this.close, camera.position, Math.atan2(ahead.x, ahead.z), half, height, Math.round(this.size.x), Math.round(this.size.y))
    u.uSurface.value = this.ocean.surface
  }

  /** Slower machines get fewer cloud pixels until the picture keeps up. */
  private keepPace(delta: number) {
    const pace = this.pace
    if (delta > 0.4) return
    pace.time += delta; pace.frames++
    if (pace.frames < 45) return
    const mean = pace.time / pace.frames
    pace.time = 0; pace.frames = 0
    if (pace.settled++ < 1) return
    const [least, most] = this.light ? [220_000, 760_000] : [420_000, 2_400_000]
    pace.slow = mean > 1 / 32 && this.budget <= least ? pace.slow + 1 : 0
    if (pace.slow > 2) { pace.slow = 0; this.onSlow?.() }
    if (mean > 1 / 34 && this.budget > least) this.budget = Math.max(least, this.budget * 0.72)
    else if (mean < 1 / 57 && this.budget < most && pace.settled < 12) this.budget = Math.min(most, this.budget * 1.15)
  }

  dispose() {
    this.ocean?.dispose()
    Object.values(this.passes).forEach(material => material.dispose())
    ;[this.noise, this.weather, this.clouds, ...this.history].forEach(target => target.dispose())
  }
}
