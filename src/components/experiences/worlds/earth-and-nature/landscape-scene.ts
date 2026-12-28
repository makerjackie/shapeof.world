/**
 * 雨后清晨的山地：一块地形铺满画面，远处融进雾里。
 * 单位是公里，y 朝上。高度在画面上放大 TALL 倍，读数和计算都用真实高度。
 */
import * as THREE from 'three'

import { Fine } from '~/lib/fine-screen'

import { CELL_M, GRID } from './landscape-model'
import { LAND, LAND_VERTEX, LIGHT, MIX, NOISE, RAIN, RAIN_VERTEX, RELIEF, SCREEN, SKY } from './shaders'
import type { Frame } from './simulation'

/** 垂直方向放大的倍数。 */
export const TALL = 1.35
/** 地块的宽度（公里）。 */
export const SPAN_KM = ((GRID - 1) * CELL_M) / 1000
const RAINDROPS = 900

/** 镜头：看着地块上的哪一点（公里），从哪个方向（度，0 是正南往北看），俯角（度），离多远（公里）。 */
export type Shot = { x: number; z: number; y: number; turn: number; down: number; far: number }

export type SceneView = {
  shot: Shot
  /** 控件占掉的上下左右（CSS 像素），画面往空的地方让。 */
  inset: { top: number; bottom: number; left: number }
  /** 0 雨停了，1 正在下。 */
  storm: number
  /** 降雨倍数，决定雨丝多密。 */
  rain: number
  /** 圆圈画在哪个格点，显示多少。 */
  hand: readonly [number, number] | null
  handShow: number
  handRadiusKm: number
  lines: number
  /** 把河画得更清楚。 */
  flow: number
  still: boolean
  /** 山顶在哪个格点；画面往下让，它离上边至少这么多像素，好放得下读数。 */
  peak: readonly [number, number] | null
  headroom: number
}

/** 地块的网格：中间一格一格，外面一圈平的海一直铺到天边。 */
function landGeometry(cells: number): THREE.BufferGeometry {
  const steps: number[] = [-60, -12, -3, -1, -0.3, -0.06]
  for (let k = 0; k <= cells; k += 1) steps.push(k / cells)
  steps.push(1.06, 1.3, 2, 4, 13, 61)
  const side = steps.length
  const position = new Float32Array(side * side * 3)
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const u = steps[x]
      const v = steps[y]
      position.set([u, v, u >= 0 && v >= 0 && u <= 1 && v <= 1 ? 1 : 0], (y * side + x) * 3)
    }
  }
  const index = new Uint32Array((side - 1) * (side - 1) * 6)
  let at = 0
  for (let y = 0; y < side - 1; y += 1) {
    for (let x = 0; x < side - 1; x += 1) {
      const a = y * side + x
      // 对角线一格一换，山脊不会总朝一边斜。
      if ((x + y) % 2) index.set([a, a + side, a + 1, a + 1, a + side, a + side + 1], at)
      else index.set([a, a + side, a + side + 1, a, a + side + 1, a + 1], at)
      at += 6
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  return geometry
}

type Uniforms = Record<string, THREE.IUniform>

export class LandscapeScene {
  private renderer: THREE.WebGLRenderer
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 6000)
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private world = new THREE.Scene()
  private bench = new THREE.Scene()
  private sheet: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>
  private passes: Record<'mix' | 'relief' | 'light', THREE.RawShaderMaterial>
  private targets: Record<'mix' | 'relief' | 'light', THREE.WebGLRenderTarget>
  private uniforms: Uniforms
  private rain: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>
  private tables: THREE.DataTexture[]
  private river: THREE.DataTexture
  private frames: Frame[] = []
  private blend = 1
  private interval = 0.05
  private sinceFrame = 0
  private stale = true
  private viewport = { width: 1, height: 1 }
  private fine = new Fine(0.6)
  private touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  private scale = 1
  private slow = 0
  private shot: Shot | null = null
  private shift = { x: 0, y: 0 }
  private nudge = 0
  private storm = 0
  private time = 0
  private drawNoise: () => void
  private disposables: Array<{ dispose: () => void }> = []

  constructor(canvas: HTMLCanvasElement, private giveBack: (frame: Frame) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.autoClear = false
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    const { touch } = this
    const wide = touch ? 768 : 1280

    const table = () => {
      const texture = new THREE.DataTexture(new Float32Array(GRID * GRID * 4), GRID, GRID, THREE.RGBAFormat, THREE.FloatType)
      texture.minFilter = texture.magFilter = THREE.NearestFilter
      texture.needsUpdate = true
      this.disposables.push(texture)
      return texture
    }
    this.tables = [table(), table()]
    this.river = table()
    const target = (size: number, filter: THREE.MagnificationTextureFilter, mips: boolean) => {
      const made = new THREE.WebGLRenderTarget(size, size, {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        magFilter: filter,
        minFilter: mips ? THREE.LinearMipmapLinearFilter : filter,
        generateMipmaps: mips,
        depthBuffer: false,
      })
      this.disposables.push(made)
      return made
    }
    this.targets = { mix: target(GRID, THREE.NearestFilter, false), relief: target(wide, THREE.LinearFilter, true), light: target(wide, THREE.LinearFilter, false) }

    const noise = new THREE.WebGLRenderTarget(512, 512, {
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      magFilter: THREE.LinearFilter,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
      anisotropy: 4,
      depthBuffer: false,
    })
    this.disposables.push(noise)
    // 太阳在左前方，低低的：影子拉得长，河面反着光。
    const sun = new THREE.Vector3(-0.86, 0.40, -0.22).normalize()
    this.uniforms = {
      uBefore: { value: this.tables[0] },
      uAfter: { value: this.tables[1] },
      uBlend: { value: 1 },
      uLand: { value: this.targets.mix.texture },
      uRiver: { value: this.river },
      uRelief: { value: this.targets.relief.texture },
      uLight: { value: this.targets.light.texture },
      uNoise: { value: noise.texture },
      uSize: { value: GRID },
      uWide: { value: wide },
      uCell: { value: CELL_M },
      uSpan: { value: SPAN_KM },
      uTall: { value: TALL },
      uGully: { value: 1 },
      uReach: { value: touch ? 30 : 44 },
      uSun: { value: sun },
      uCam: { value: new THREE.Vector3() },
      uLook: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uStorm: { value: 0 },
      uMist: { value: 1 },
      uHaze: { value: 0.019 },
      uKey: { value: 3.5 },
      uFill: { value: 0.62 },
      uHand: { value: new THREE.Vector4() },
      uLines: { value: 0 },
      uFlow: { value: 0 },
      uLod: { value: touch ? 1.2 : 0.8 },
      uShow: { value: 0 },
      uAspect: { value: 1 },
      uSlant: { value: 0.09 },
    }
    const material = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => {
      const made = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: this.uniforms, ...more })
      this.disposables.push(made)
      return made
    }
    const cover = new THREE.BufferGeometry()
    cover.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const plain = { depthTest: false, depthWrite: false }
    this.passes = { mix: material(SCREEN, MIX, plain), relief: material(SCREEN, RELIEF, plain), light: material(SCREEN, LIGHT, plain) }
    this.sheet = new THREE.Mesh(cover, this.passes.mix)
    this.sheet.frustumCulled = false
    this.bench.add(this.sheet)
    this.drawNoise = () => {
      const made = material(SCREEN, NOISE, plain)
      made.uniforms = { uWide: { value: 512 } }
      this.sheet.material = made
      this.renderer.setRenderTarget(noise)
      this.renderer.render(this.bench, this.flat)
      this.renderer.setRenderTarget(null)
    }
    this.drawNoise()

    const sky = new THREE.Mesh(cover, material(SCREEN, SKY, plain))
    sky.frustumCulled = false
    sky.renderOrder = -1
    const geometry = landGeometry(touch ? 288 : 512)
    const land = new THREE.Mesh(geometry, material(LAND_VERTEX, LAND))
    land.frustumCulled = false

    const drops = new THREE.InstancedBufferGeometry()
    drops.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
    drops.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: RAINDROPS * 4 }, () => Math.random()), 4))
    this.rain = new THREE.Mesh(drops, material(RAIN_VERTEX, RAIN, { ...plain, transparent: true, side: THREE.DoubleSide }))
    this.rain.frustumCulled = false
    this.rain.renderOrder = 2
    this.world.add(sky, land, this.rain)
    this.disposables.push(cover, geometry, drops)
    canvas.addEventListener('webglcontextrestored', this.redo)
  }

  private redo = () => {
    this.drawNoise()
    this.stale = true
  }

  resize(width: number, height: number) {
    if (width < 2 || height < 2) return
    this.viewport = { width, height }
    const usual = Math.min(window.devicePixelRatio || 1, this.touch ? 1.7 : 1.5) * this.scale
    this.renderer.setPixelRatio(this.fine.ratio(width, height, usual))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
  }

  /** 收到新的一张地形。 */
  receive(frame: Frame) {
    const newest = this.frames.at(-1)
    if (this.frames.length > 1) this.giveBack(this.frames.shift()!)
    // 换了一块地，也从旧的样子慢慢变过去。
    this.frames.push(frame)
    const [before, after] = this.tables
    before.image.data = (newest ?? frame).land
    after.image.data = frame.land
    this.river.image.data = frame.river
    before.needsUpdate = after.needsUpdate = this.river.needsUpdate = true
    const jump = newest !== undefined && newest.ground !== frame.ground
    this.interval = jump ? 0.9 : Math.max(0.03, Math.min(0.2, this.interval * 0.7 + this.sinceFrame * 0.3))
    this.sinceFrame = 0
    this.blend = newest ? 0 : 1
    this.stale = true
  }

  get newest(): Frame | undefined { return this.frames.at(-1) }

  /** 准备好高低和光影：只在地形变了以后做。 */
  private prepare() {
    const { renderer, targets } = this
    this.uniforms.uBlend.value = this.blend
    for (const name of ['mix', 'relief', 'light'] as const) {
      this.sheet.material = this.passes[name]
      renderer.setRenderTarget(targets[name])
      renderer.render(this.bench, this.flat)
    }
    renderer.setRenderTarget(null)
  }

  private aim(view: SceneView, seconds: number) {
    const { width, height } = this.viewport
    const { camera } = this
    const ease = view.still ? 1 : 1 - Math.exp(-seconds * 3.2)
    if (!this.shot) this.shot = { ...view.shot }
    for (const key of ['x', 'y', 'z', 'turn', 'down', 'far'] as const) this.shot[key] += (view.shot[key] - this.shot[key]) * ease
    const { x, y, z, turn, down, far } = this.shot
    const tilt = THREE.MathUtils.degToRad(down)
    const round = THREE.MathUtils.degToRad(turn)
    camera.fov = width / height < 0.8 ? 40 : 30
    camera.position.set(x + Math.sin(round) * Math.cos(tilt) * far, y + Math.sin(tilt) * far, z + Math.cos(round) * Math.cos(tilt) * far)
    camera.lookAt(x, y, z)
    const { left, top, bottom } = view.inset
    this.shift.x += (-left / 2 - this.shift.x) * ease
    this.shift.y += ((bottom - top) / 2 - this.shift.y) * ease
    camera.updateMatrixWorld()
    camera.setViewOffset(width, height, this.shift.x, this.shift.y, width, height)
    const over = view.peak ? view.headroom - this.project(...view.peak).y : 0
    this.nudge += (Math.max(0, Math.min(height * 0.3, over)) - this.nudge) * ease
    if (this.nudge > 0.5) camera.setViewOffset(width, height, this.shift.x, this.shift.y - this.nudge, width, height)
    // 雾从山的背后开始：手机上镜头离得远，山也不会发白。
    this.uniforms.uHaze.value = 0.42 / far
    this.uniforms.uCam.value.copy(camera.position)
    this.uniforms.uLook.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
  }

  render(view: SceneView, seconds: number) {
    const { uniforms } = this
    this.sinceFrame += seconds
    if (!view.still) this.time += seconds
    if (this.blend < 1) {
      this.blend = view.still ? 1 : Math.min(1, this.blend + seconds / this.interval)
      this.stale = true
    }
    const tweak = (globalThis as unknown as { __ean?: { u?: Record<string, number | number[]>; shot?: Partial<Shot> } }).__ean // DEBUG
    if (tweak?.shot) view = { ...view, shot: { ...view.shot, ...tweak.shot } } // DEBUG
    this.aim(view, seconds)
    this.storm += (view.storm - this.storm) * (view.still ? 1 : 1 - Math.exp(-seconds * (view.storm > this.storm ? 3 : 1.1)))
    uniforms.uTime.value = this.time
    uniforms.uStorm.value = this.storm * 0.82
    uniforms.uMist.value = 1 + this.storm * 0.6
    uniforms.uLines.value = view.lines
    uniforms.uFlow.value += (view.flow - uniforms.uFlow.value) * (view.still ? 1 : 1 - Math.exp(-seconds * 1.6))
    if (view.hand) uniforms.uHand.value.set((view.hand[0] / (GRID - 1) - 0.5) * SPAN_KM, (view.hand[1] / (GRID - 1) - 0.5) * SPAN_KM, view.handRadiusKm, view.handShow)
    else uniforms.uHand.value.w = view.handShow
    uniforms.uShow.value = view.still ? this.storm * 0.6 : this.storm
    uniforms.uAspect.value = this.viewport.width / this.viewport.height
    this.rain.visible = this.storm > 0.02
    this.rain.geometry.instanceCount = Math.round(RAINDROPS * Math.min(1, 0.16 + view.rain * 0.28))
    if (tweak?.u) for (const [key, value] of Object.entries(tweak.u)) { if (Array.isArray(value)) uniforms[key].value.fromArray(value).normalize(); else uniforms[key].value = value } // DEBUG
    if (this.stale && this.frames.length > 0) {
      this.stale = false
      this.prepare()
    }
    this.renderer.setRenderTarget(null)
    this.renderer.clear()
    this.renderer.render(this.world, this.camera)
    this.fine.show(this.renderer)
    if (this.fine.tick(seconds)) this.resize(this.viewport.width, this.viewport.height)
    this.keepUp(seconds)
  }

  /** 画不过来的设备，少画一些像素。 */
  private keepUp(seconds: number) {
    if (this.fine.on || seconds > 0.2) return
    this.slow = this.slow * 0.97 + (seconds > 0.024 ? 0.03 : 0)
    if (this.slow < 0.5 || this.scale < 0.6) return
    this.scale *= 0.84
    this.slow = 0
    this.resize(this.viewport.width, this.viewport.height)
  }

  /** 画面上这一点的地面在海拔多少（公里，已放大）。 */
  private ground(x: number, z: number): number {
    const land = this.newest?.land
    if (!land) return 0
    const gx = (x / SPAN_KM + 0.5) * (GRID - 1)
    const gy = (z / SPAN_KM + 0.5) * (GRID - 1)
    if (gx < 0 || gy < 0 || gx > GRID - 1 || gy > GRID - 1) return 0
    return Math.max(0, land[(Math.round(gy) * GRID + Math.round(gx)) * 4]) * TALL * 0.001
  }

  /** 屏幕坐标（相对画布）→ 格点坐标；没点到地块时返回 null。 */
  pick(x: number, y: number): readonly [number, number] | null {
    const { width, height } = this.viewport
    const ray = new THREE.Vector3((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(this.camera).sub(this.camera.position).normalize()
    if (ray.y > -0.01) return null
    const at = this.camera.position.clone()
    const stride = 0.12
    for (let k = 0; k < 900; k += 1) {
      at.addScaledVector(ray, stride)
      if (at.y > this.ground(at.x, at.z)) continue
      const gx = (at.x / SPAN_KM + 0.5) * (GRID - 1)
      const gy = (at.z / SPAN_KM + 0.5) * (GRID - 1)
      const inside = (v: number) => Math.max(GRID * 0.12, Math.min(GRID * 0.88, v))
      if (gx < -10 || gy < -10 || gx > GRID + 10 || gy > GRID + 10) return null
      return [inside(gx), inside(gy)]
    }
    return null
  }

  /** 格点 → 屏幕坐标。 */
  project(gx: number, gy: number, lift = 0): { x: number; y: number } {
    const x = (gx / (GRID - 1) - 0.5) * SPAN_KM
    const z = (gy / (GRID - 1) - 0.5) * SPAN_KM
    const point = new THREE.Vector3(x, this.ground(x, z) + lift, z).project(this.camera)
    return { x: ((point.x + 1) / 2) * this.viewport.width, y: ((1 - point.y) / 2) * this.viewport.height }
  }

  /** 分享卡片要的当前画面：重画一次，马上读出来。 */
  capture(): string | null {
    this.renderer.render(this.world, this.camera)
    return this.renderer.domElement.toDataURL('image/jpeg', 0.9)
  }

  dispose() {
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.redo)
    for (const item of this.disposables) item.dispose()
    this.renderer.dispose()
  }
}
