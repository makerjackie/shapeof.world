/** Draws the chart, the ships and the gates, and moves the camera over them. Knows nothing about words or steps. */
import {
  AlwaysDepth, BufferAttribute, BufferGeometry, CanvasTexture, ClampToEdgeWrapping, DataTexture, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LessDepth,
  LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Mesh, NoBlending, NoColorSpace, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, Texture,
  Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform,
} from 'three'
import { bar, hull, posts } from './hulls'
import { along, EDGES, GATES, latitude, mercator, SHEETS, type Cargo, type Closed, type GateId, type Spot, type Voyage } from './network'
import { Fleet, type Scale } from './fleet'
import * as glsl from './shaders'
import { strain } from '~/lib/frame-pace'

const files = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' })
const RAD = Math.PI / 180
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }
/** Fast at first, then slow. */
const ease = (t: number) => 1 - (1 - Math.min(1, t)) ** 3.2

/** The middle of the picture in chart degrees, and how many pixels one degree takes. */
export type View = { x: number; y: number; ppu: number }
/** Part of the chart to show, in longitude and latitude, and the space the controls leave free, in pixels from each side. */
export type Frame = { w: number; e: number; s: number; n: number; left?: number; right?: number; top?: number; bottom?: number; fill?: boolean; roof?: number }
export type Word = { text: string; lon: number; lat: number; wide: number; turn?: number }

export const GATE_SPOT = Object.fromEntries(EDGES.filter(edge => edge.gate).map(edge => {
  const spot = along(edge, edge.gateAt, { x: 0, y: 0, dx: 1, dy: 0, room: 0 })
  return [edge.gate!, { ...spot, edge }]
})) as Record<GateId, Spot & { edge: (typeof EDGES)[number] }>
const STUCK = { lean: 27 * RAD, edge: GATE_SPOT.suez.edge, s: GATE_SPOT.suez.edge.gateAt }

function noise(seed: number, size = 256) {
  let n = seed
  const random = () => { n = n * 16807 % 2147483647; return n / 2147483647 }
  const out = new Float32Array(size * size)
  for (const [cells, weight] of [[8, .36], [16, .27], [32, .2], [64, .11], [128, .06]] as const) {
    const grid = Float32Array.from({ length: cells * cells }, random), step = size / cells
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = x / step, gy = y / step, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = smooth(gx - x0), fy = smooth(gy - y0), at = (i: number, j: number) => grid[j % cells * cells + i % cells]
      out[y * size + x] += weight * ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy)
    }
  }
  return out
}
function grainTexture() {
  const size = 256, layers = [noise(11), noise(5023), noise(90211)], data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.max(0, Math.min(255, ((layers[k][i] - .5) * 1.9 + .5) * 255)); data[i * 4 + 3] = 255 }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping; texture.magFilter = LinearFilter; texture.minFilter = LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true
  return texture
}

/** An engraved compass rose: sixteen points, half of each in ink. */
function roseTexture(ink: string, red: string) {
  const canvas = document.createElement('canvas'), size = canvas.width = canvas.height = 720, c = canvas.getContext('2d')!, m = size / 2
  c.translate(m, m); c.strokeStyle = c.fillStyle = ink; c.lineJoin = 'round'
  for (const [r, w] of [[250, 2.6], [240, 1.2], [196, 1.4], [120, 1.2]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke() }
  for (let i = 0; i < 360; i += 5) { const a = i * RAD, r = i % 45 ? i % 15 ? 233 : 226 : 218; c.lineWidth = i % 15 ? 1 : 1.8; c.beginPath(); c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.lineTo(Math.cos(a) * 240, Math.sin(a) * 240); c.stroke() }
  const point = (angle: number, length: number, waist: number, colour: string) => {
    c.save(); c.rotate(angle); c.lineWidth = 1.6
    c.fillStyle = colour; c.beginPath(); c.moveTo(0, -length); c.lineTo(waist, -waist); c.lineTo(0, 0); c.closePath(); c.fill(); c.stroke()
    c.fillStyle = '#fbf3df'; c.beginPath(); c.moveTo(0, -length); c.lineTo(-waist, -waist); c.lineTo(0, 0); c.closePath(); c.fill(); c.stroke()
    c.restore()
  }
  for (let i = 0; i < 8; i++) point((i * 45 + 22.5) * RAD, 132, 15, ink)
  for (let i = 0; i < 4; i++) point((i * 90 + 45) * RAD, 190, 27, ink)
  for (let i = 0; i < 4; i++) point(i * 90 * RAD, 246, 33, red)
  c.fillStyle = '#fbf3df'; c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fill(); c.stroke()
  // North
  c.fillStyle = red; c.beginPath(); c.moveTo(0, -330); c.bezierCurveTo(26, -300, 22, -286, 6, -274); c.lineTo(6, -258); c.lineTo(-6, -258); c.lineTo(-6, -274); c.bezierCurveTo(-22, -286, -26, -300, 0, -330); c.fill()
  return picture(canvas)
}
function picture(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = NoColorSpace; texture.premultiplyAlpha = true; texture.minFilter = LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4
  return texture
}
function wordTexture(text: string, font: string, ink: string) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, size = 84, gap = size * (/[\u4e00-\u9fff]/.test(text) ? .62 : .26)
  const set = () => { c.font = `${/[\u4e00-\u9fff]/.test(text) ? '500' : 'italic 500'} ${size}px ${font}`; c.textBaseline = 'middle'; c.fillStyle = ink }
  set()
  const wide = [...text].reduce((sum, letter) => sum + c.measureText(letter).width + gap, -gap)
  canvas.width = Math.ceil(wide + 40); canvas.height = Math.ceil(size * 1.6); set()
  let x = 20
  for (const letter of text) { c.fillText(letter, x, canvas.height / 2); x += c.measureText(letter).width + gap }
  return { texture: picture(canvas), ratio: canvas.height / canvas.width }
}

type Craft = { cargo: Cargo; at: InstancedBufferAttribute; way: InstancedBufferAttribute; geometry: InstancedBufferGeometry }

export class Stage {
  readonly fleet: Fleet
  /** Called when the picture first stands, and each time the view settles on another scale. */
  onReady: (() => void) | null = null
  onScale: ((scale: Scale) => void) | null = null
  private renderer: WebGLRenderer
  private camera = new PerspectiveCamera(26, 1, 1, 4000)
  private scene = new Scene()
  private uniforms: Record<string, IUniform>
  private width = 1; private height = 1; private dpr = 1; private phone = false
  /** How far down the page the top edge of the chart may come, in pixels: as far as the slip of paper on a phone reaches. */
  private roof = 150
  private view: View = { x: 48, y: 14, ppu: 6 }
  private move: { from: View; to: View; t: number; seconds: number } | null = null
  private crafts: Craft[] = []
  private wake: InstancedBufferGeometry
  private gateBar: InstancedBufferGeometry
  private gatePosts: InstancedBufferGeometry
  private ever: { geometry: InstancedBufferGeometry; shown: number; want: number; free: number; km: number }
  private sheets = new Map<string, Texture | 'loading'>()
  private patch: string | null = null
  private closed: Closed = new Set()
  private swing = Object.fromEntries(GATES.map(gate => [gate, 0])) as Record<GateId, number>
  private speed = Object.fromEntries(GATES.map(gate => [gate, 0])) as Record<GateId, number>
  private seen = Object.fromEntries(GATES.map(gate => [gate, 0])) as Record<GateId, number>
  /** The gates that stand on the chart now. */
  gates: readonly GateId[] = []
  private jolt = 0
  private courses: { mesh: Mesh<BufferGeometry, ShaderMaterial>; length: number; drawn: number; alpha: number; want: number }[] = []
  private words: { mesh: Mesh<PlaneGeometry, ShaderMaterial>; near: number }[] = []
  private pins = new Map<HTMLElement, { x: number; y: number; lift: number }>()
  private raf = 0; private last = 0; private clock = 0; private slow = 0; private fade = 1; private wantFade = 1
  private calm = false
  private scale: Scale = { ppu: 6, length: 22, rate: 1 }
  private shared: IUniform[] = []
  private ready = false
  private gone = false

  constructor(private canvas: HTMLCanvasElement, ships: number) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = LinearSRGBColorSpace
    this.renderer.setClearColor(0xf3ead6, 1)
    this.camera.up.set(0, 0, -1)
    const grain = grainTexture(), world = SHEETS.world
    this.uniforms = {
      uWorld: { value: null }, uPatch: { value: null }, uGrain: { value: grain }, uWorldBox: { value: new Vector4(world.w, world.s, world.e, world.n) }, uPatchBox: { value: new Vector4(0, 0, 1, 1) },
      uWorldReach: { value: world.reach }, uPatchReach: { value: 1 }, uPatchOn: { value: 0 }, uPpu: { value: 6 }, uTime: { value: 0 }, uCalm: { value: 1 }, uRhumb: { value: 1 }, uRose: { value: new Vector2(84, mercator(-37)) }, uView: { value: new Vector2(1, 1) },
    }
    const chart = new Mesh(new PlaneGeometry(900, 700).rotateX(-Math.PI / 2), new ShaderMaterial({ vertexShader: glsl.chartVertex, fragmentShader: glsl.chartFragment, uniforms: this.uniforms, depthWrite: false, depthTest: false }))
    chart.renderOrder = 0; chart.frustumCulled = false; chart.name = 'chart'
    this.scene.add(chart)

    this.fleet = new Fleet(ships)
    const room = Math.ceil(ships * 1.4) + 40, fadeOf = { value: 1 }
    this.shared.push(fadeOf)
    const time = this.uniforms.uTime, calm = this.uniforms.uCalm
    const solid = new ShaderMaterial({ vertexShader: glsl.shipVertex, fragmentShader: glsl.shipFragment, uniforms: { uTime: time, uCalm: calm, uShadow: { value: 0 }, uFade: fadeOf }, side: DoubleSide, transparent: true })
    const shade = new ShaderMaterial({ vertexShader: glsl.shipVertex, fragmentShader: glsl.shipFragment, uniforms: { uTime: time, uCalm: calm, uShadow: { value: 1 }, uFade: fadeOf }, side: DoubleSide, transparent: true, depthFunc: LessDepth })
    const instanced = (base: BufferGeometry, count: number) => {
      const geometry = new InstancedBufferGeometry()
      geometry.index = base.index
      for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute)
      for (const name of ['at', 'way']) { const attribute = new InstancedBufferAttribute(new Float32Array(count * 4), 4); attribute.setUsage(DynamicDrawUsage); geometry.setAttribute(name, attribute) }
      geometry.instanceCount = 0
      return geometry
    }
    const add = (geometry: BufferGeometry, material: ShaderMaterial, order: number) => { const mesh = new Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = order; this.scene.add(mesh); return mesh }
    for (const cargo of ['container', 'crude', 'lng', 'grain'] as const) {
      const geometry = instanced(hull(cargo), room)
      this.crafts.push({ cargo, geometry, at: geometry.getAttribute('at') as InstancedBufferAttribute, way: geometry.getAttribute('way') as InstancedBufferAttribute })
      add(geometry, shade, 5); add(geometry, solid, 7)
    }
    this.wake = instanced(new PlaneGeometry(1, 1), room * 2)
    add(this.wake, new ShaderMaterial({ vertexShader: glsl.wakeVertex, fragmentShader: glsl.wakeFragment, uniforms: { uGrain: this.uniforms.uGrain, uTime: time, uFade: fadeOf }, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide }), 4)
    const still = { uTime: time, uCalm: { value: 0 }, uFade: { value: 1 } }
    const gateSolid = new ShaderMaterial({ vertexShader: glsl.shipVertex, fragmentShader: glsl.shipFragment, uniforms: { ...still, uShadow: { value: 0 } }, side: DoubleSide, transparent: true })
    const gateShade = new ShaderMaterial({ vertexShader: glsl.shipVertex, fragmentShader: glsl.shipFragment, uniforms: { ...still, uShadow: { value: 1 } }, side: DoubleSide, transparent: true, depthFunc: LessDepth })
    this.gateBar = instanced(bar(), GATES.length * 2); this.gatePosts = instanced(posts(), GATES.length * 2)
    for (const geometry of [this.gatePosts, this.gateBar]) { add(geometry, gateShade, 6); add(geometry, gateSolid, 8) }
    const large = instanced(hull('container', true), 1)
    add(large, shade, 5); add(large, solid, 7)
    this.ever = { geometry: large, shown: 0, want: 0, free: 0, km: 0 }

    const rose = this.decal(roseTexture('#4a3a30', '#b4432c'), 34, 34, 84, mercator(-37), .74, 2)
    rose.name = 'rose'
    this.resize()
    void this.sheet('world').then(texture => { if (this.gone) return; this.uniforms.uWorld.value = texture; this.ready = true; this.onReady?.() })
  }

  private decal(texture: Texture, wide: number, high: number, x: number, y: number, alpha: number, order: number) {
    const material = new ShaderMaterial({ vertexShader: glsl.decalVertex, fragmentShader: glsl.decalFragment, uniforms: { uMap: { value: texture }, uAlpha: { value: alpha } }, transparent: true, depthWrite: false, depthTest: false })
    const mesh = new Mesh(new PlaneGeometry(wide, high).rotateX(-Math.PI / 2), material)
    mesh.position.set(x, 0, -y); mesh.renderOrder = order
    this.scene.add(mesh)
    return mesh
  }
  /** Names lying on the water. `wide` is their length in chart degrees. */
  write(words: readonly Word[], font: string) {
    for (const { mesh } of this.words) { mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material.uniforms.uMap.value as Texture).dispose(); mesh.material.dispose() }
    this.words = words.flatMap(({ text, lon, lat, wide, turn = 0 }) => [0, 360, -360].map(shift => {
      const { texture, ratio } = wordTexture(text, font, '#2b6170'), mesh = this.decal(texture, wide, wide * ratio, lon + shift, mercator(lat), 0, 3)
      mesh.rotation.y = turn * RAD
      return { mesh, near: 460 / wide }
    }))
  }

  private async sheet(id: string) {
    const known = this.sheets.get(id)
    if (known && known !== 'loading') return known
    this.sheets.set(id, 'loading')
    const parts = await Promise.all(['shore', 'tone', 'light'].map(async part => {
      const image = new Image()
      image.decoding = 'async'; image.crossOrigin = 'anonymous'; image.src = files[`./art/${id}-${part}.webp`]
      await image.decode()
      const texture = new Texture(image)
      texture.colorSpace = NoColorSpace; texture.generateMipmaps = false; texture.minFilter = texture.magFilter = LinearFilter; texture.needsUpdate = true
      return texture
    }))
    const { width, height } = parts[0].image as HTMLImageElement
    const target = new WebGLRenderTarget(width, height, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: id === 'world' ? RepeatWrapping : ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, anisotropy: 4 })
    if (!this.gone) {
      const scene = new Scene(), material = new ShaderMaterial({ vertexShader: glsl.packVertex, fragmentShader: glsl.packFragment, uniforms: { uShore: { value: parts[0] }, uTone: { value: parts[1] }, uLight: { value: parts[2] } }, blending: NoBlending, depthFunc: AlwaysDepth, depthWrite: false })
      const quad = new Mesh(new PlaneGeometry(2, 2), material)
      quad.frustumCulled = false; scene.add(quad)
      this.renderer.setRenderTarget(target); this.renderer.render(scene, new OrthographicCamera()); this.renderer.setRenderTarget(null)
      material.dispose(); quad.geometry.dispose()
    }
    for (const part of parts) part.dispose()
    this.sheets.set(id, target.texture)
    return target.texture
  }

  /* ------------------------------------------------------------- the camera -- */
  resize() {
    const { clientWidth, clientHeight } = this.canvas
    this.width = Math.max(1, clientWidth); this.height = Math.max(1, clientHeight)
    this.phone = this.width < 720 || this.height < 480
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, this.dpr > 1 && this.slow < 0 ? this.dpr : 2)
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / this.height
    this.uniforms.uView.value.set(this.width * this.dpr, this.height * this.dpr)
  }
  get tilt() { return (this.phone ? 12 : 21) * RAD }
  /** The view that shows this part of the chart in the free space. */
  fit({ w, e, s, n, left = 0, right = 0, top = 0, bottom = 0, fill = false, roof = 150 }: Frame): View {
    const across = this.width - left - right, down = (this.height - top - bottom) / Math.cos(this.tilt), low = mercator(s), high = mercator(n)
    const ppu = Math[fill ? 'max' : 'min'](across / (e - w), down / (high - low))
    this.roof = Math.max(150, roof)
    return this.keep({ x: (w + e) / 2 - (left - right) / 2 / ppu, y: (low + high) / 2 + (top - bottom) / 2 / ppu / Math.cos(this.tilt), ppu })
  }
  private keep(view: View): View {
    const { s, n } = SHEETS.world, least = Math.max(this.width / 372, this.phone ? this.height * (this.roof > 150 ? .55 : .62) / (n - s) : this.height * .76 / (n - s)), ppu = Math.min(300, Math.max(least, view.ppu))
    const half = this.height / 2 / ppu / Math.cos(this.tilt), low = s - 150 / ppu + half, high = n + this.roof / ppu - half
    return { x: view.x, y: low > high ? view.y + ((low + high) / 2 - view.y) * .8 : Math.min(high, Math.max(low, view.y)), ppu }
  }
  look(to: View, seconds = 1.35) {
    const from = { ...this.view }
    // The nearer way round the world.
    while (to.x - from.x > 180) from.x += 360
    while (to.x - from.x < -180) from.x -= 360
    if (this.calm || seconds <= 0) { this.view = { ...to }; this.move = null; return }
    this.move = { from, to, t: 0, seconds: seconds + Math.min(.7, Math.abs(Math.log(to.ppu / from.ppu)) * .22) }
  }
  drag(dx: number, dy: number) {
    this.move = null
    this.view = this.keep({ x: this.view.x - dx / this.view.ppu, y: this.view.y + dy / this.view.ppu / Math.cos(this.tilt), ppu: this.view.ppu })
  }
  zoom(factor: number, px: number, py: number) {
    this.move = null
    const before = this.at(px, py), view = this.keep({ ...this.view, ppu: this.view.ppu * factor }), old = this.view
    this.view = view; this.aim()
    const after = this.at(px, py)
    this.view = Math.abs(view.ppu - old.ppu) < 1e-4 ? old : this.keep({ x: view.x + before.x - after.x, y: view.y + before.y - after.y, ppu: view.ppu })
  }
  /** The place on the chart under a point of the picture. */
  at(px: number, py: number) {
    const ray = new Vector3(px / this.width * 2 - 1, 1 - py / this.height * 2, .5).unproject(this.camera).sub(this.camera.position), t = -this.camera.position.y / ray.y
    return { x: this.camera.position.x + ray.x * t, y: -(this.camera.position.z + ray.z * t) }
  }
  get now() { return this.view }
  private aim() {
    const { x, y, ppu } = this.view, far = this.height / 2 / ppu / Math.tan(this.camera.fov / 2 * RAD), { camera, tilt } = this
    camera.position.set(x, far * Math.cos(tilt), -y + far * Math.sin(tilt)); camera.near = far * .35; camera.far = far * 3
    const drop = this.jolt * Math.sin(this.jolt * 9) * 5 / ppu
    camera.position.z += drop
    camera.lookAt(x, 0, -y + drop); camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  }

  /* ---------------------------------------------------------------- what is on it -- */
  setCalm(calm: boolean) { this.calm = calm; this.uniforms.uCalm.value = calm ? 0 : 1 }
  shut(closed: Closed) { this.closed = closed; this.fleet.set(closed, this.phone ? 7 : 9) }
  /** Starts the sea afresh with these gates shut, out of sight, and brings it back. */
  restart(closed: Closed, hold = false, days = 0) {
    const run = () => {
      this.closed = closed; this.fleet.reset(); this.fleet.hold = hold; this.fleet.set(closed, hold ? 16 : 8)
      // The line is laid out for the view the camera is on its way to.
      if (days) this.fleet.settle(days, this.scaleAt((this.move?.to ?? this.view).ppu))
      this.wantFade = 1
    }
    if (this.calm || !this.ready) this.fade = 0
    this.wantFade = 0; this.after = run
  }
  private after: (() => void) | null = null
  stick(on: boolean, freed = false) { this.ever.want = on ? 1 : 0; if (on) { this.ever.free = freed ? 1 : 0; this.ever.km = 0 } else if (freed) this.ever.free = Math.max(this.ever.free, .001) }
  /** The courses drawn in pencil: the usual one, and the one that is left. */
  course(usual: Voyage | null, now: Voyage | null) {
    for (const old of this.courses) old.want = 0
    const ink = (voyage: Voyage, colour: [number, number, number], alpha: number, dash: number, wide: number, at: number) => {
      const { geometry, length } = this.ribbon(voyage)
      const material = new ShaderMaterial({ vertexShader: glsl.courseVertex, fragmentShader: glsl.courseFragment, transparent: true, depthWrite: false, depthTest: false, side: DoubleSide,
        uniforms: { uPpu: this.uniforms.uPpu, uGrain: this.uniforms.uGrain, uWide: { value: wide }, uDrawn: { value: at }, uAlpha: { value: 0 }, uDash: { value: dash }, uInk: { value: new Vector3(...colour) } } })
      const mesh = new Mesh(geometry, material)
      mesh.renderOrder = 3; mesh.frustumCulled = false; this.scene.add(mesh)
      this.courses.push({ mesh, length, drawn: at, alpha: 0, want: alpha })
    }
    if (usual) ink(usual, [.16, .30, .37], now === usual ? .8 : .55, now === usual ? 0 : 11, now === usual ? 1.9 : 1.5, 1e4)
    if (now && now !== usual) ink(now, [.79, .22, .13], .92, 0, 2.6, this.calm ? 1e4 : 0)
  }
  private ribbon({ legs }: Voyage) {
    const xs: number[] = [], ys: number[] = [], spot: Spot = { x: 0, y: 0, dx: 1, dy: 0, room: 0 }
    let shift = 0
    for (const { edge, dir } of legs) {
      const n = Math.max(6, Math.round(edge.km / 60))
      for (let i = xs.length ? 1 : 0; i <= n; i++) {
        along(edge, (dir > 0 ? i : n - i) / n * edge.km, spot)
        if (xs.length && i <= 1) { while (spot.x + shift - xs.at(-1)! > 180) shift -= 360; while (spot.x + shift - xs.at(-1)! < -180) shift += 360 }
        xs.push(spot.x + shift); ys.push(spot.y)
      }
    }
    const n = xs.length, position = new Float32Array(n * 6), across = new Float32Array(n * 4), side = new Float32Array(n * 2), run = new Float32Array(n * 2), index: number[] = []
    let length = 0
    for (let i = 0; i < n; i++) {
      if (i) length += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = xs[b] - xs[a], dy = ys[b] - ys[a], l = Math.hypot(dx, dy) || 1
      for (let k = 0; k < 2; k++) { position.set([xs[i], 0, -ys[i]], (i * 2 + k) * 3); across.set([-dy / l, dx / l], (i * 2 + k) * 2); side[i * 2 + k] = k ? 1 : -1; run[i * 2 + k] = length }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3)); geometry.setAttribute('across', new BufferAttribute(across, 2)); geometry.setAttribute('side', new BufferAttribute(side, 1)); geometry.setAttribute('run', new BufferAttribute(run, 1)); geometry.setIndex(index)
    return { geometry, length }
  }
  /** Keeps an element of the page over a place on the chart. */
  pin(element: HTMLElement, lon: number, lat: number, lift = 0) { this.pins.set(element, { x: lon, y: mercator(lat), lift }); return () => { this.pins.delete(element) } }

  /* ---------------------------------------------------------------------- frames -- */
  start() { this.last = performance.now(); const frame = (now: number) => { this.raf = requestAnimationFrame(frame); this.frame(now) }; this.raf = requestAnimationFrame(frame) }
  private frame(now: number) {
    const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1000)), real = (now - this.last) / 1000
    this.last = now
    if (!this.ready) return
    // A phone that cannot keep up gets fewer pixels, not fewer ships.
    this.slow += (strain(real) > .024 ? real : -real * .5); this.slow = Math.max(0, this.slow)
    if (this.slow > 1.6 && this.dpr > 1 && !document.hidden) { this.slow = 0; this.dpr = Math.max(1, this.dpr - .35); this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.width, this.height, false); this.uniforms.uView.value.set(this.width * this.dpr, this.height * this.dpr) }
    this.advance(dt); this.draw()
  }
  /** One second is a day at sea; close up time runs slower, so that ships cross the picture at the same speed. */
  private scaleAt(ppu: number): Scale { return { ppu, rate: Math.min(1, 9.5 / ppu), length: Math.min(150, (this.phone ? 18.5 : 24) * (ppu / 4) ** .4) } }
  private advance(dt: number) {
    this.clock += dt
    if (this.move) {
      const { from, to } = this.move
      this.move.t += dt / this.move.seconds
      const k = ease(this.move.t), ppu = Math.exp(Math.log(from.ppu) + Math.log(to.ppu / from.ppu) * k), ratio = Math.abs(Math.log(to.ppu / from.ppu))
      // Zooming in, the place itself stays put on the picture; at one scale the sheet simply slides.
      const slide = ratio < .02 ? 1 - k : (1 / ppu - 1 / to.ppu) / (1 / from.ppu - 1 / to.ppu), mix = Math.min(1, ratio / .6), left = slide * mix + (1 - k) * (1 - mix)
      this.view = { x: to.x + (from.x - to.x) * left, y: to.y + (from.y - to.y) * left, ppu }
      if (this.move.t >= 1) { this.view = { ...to }; this.move = null }
    }
    const { ppu } = this.view
    const before = this.scale.rate
    this.scale = this.scaleAt(ppu)
    const { rate } = this.scale
    if (Math.abs(Math.log(rate / before)) > .001 || this.clock === dt) this.onScale?.(this.scale)
    this.fade += Math.sign(this.wantFade - this.fade) * Math.min(Math.abs(this.wantFade - this.fade), dt / .22)
    if (this.fade <= 0 && this.after) { const { after } = this; this.after = null; after() }
    this.fleet.step(dt, this.calm ? { ...this.scale, rate: rate * .35 } : this.scale)
    for (const gate of GATES) { const want = this.closed.has(gate) && !(gate === 'suez' && this.ever.want) ? 1 : 0; 
      this.seen[gate] += ((this.gates.includes(gate) ? 1 : 0) - this.seen[gate]) * (1 - Math.exp(-dt / .16))
      if (!want || this.calm) { this.swing[gate] += (want - this.swing[gate]) * (1 - Math.exp(-dt / .16)); this.speed[gate] = 0; continue }
      // The bar falls, strikes the post and bounces a little.
      this.speed[gate] += 26 * dt; this.swing[gate] += this.speed[gate] * dt
      if (this.swing[gate] >= 1) { if (this.speed[gate] > 3 && this.seen[gate] > .5) this.jolt = 1; this.swing[gate] = 1; this.speed[gate] *= this.speed[gate] > 1 ? -.32 : 0 }
    }
    this.jolt *= Math.exp(-dt / .11)
    const { ever } = this
    ever.shown += (ever.want - ever.shown) * (1 - Math.exp(-dt / .25))
    if (ever.free > 0) { ever.free = Math.min(1, ever.free + dt / 1.5); if (ever.free >= 1) { ever.km += dt * rate * 420; if (ever.km > 150) ever.want = 0 } }
    for (const course of [...this.courses]) {
      course.alpha += (course.want - course.alpha) * (1 - Math.exp(-dt / .22)); course.drawn = Math.max(course.drawn, 0) + course.length * dt / 1.7
      course.mesh.material.uniforms.uAlpha.value = course.alpha; course.mesh.material.uniforms.uDrawn.value = course.drawn
      if (!course.want && course.alpha < .01) { course.mesh.removeFromParent(); course.mesh.geometry.dispose(); course.mesh.material.dispose(); this.courses.splice(this.courses.indexOf(course), 1) }
    }
    this.findPatch(dt)
  }
  /** Close up, a finer sheet of the strait is laid over the world. */
  private findPatch(dt: number) {
    const { x, y, ppu } = this.view, lon = ((x + 180) % 360 + 360) % 360 - 180
    let best: string | null = null, nearest = Infinity
    if (ppu > 17) for (const [id, box] of Object.entries(SHEETS)) {
      if (id === 'world') continue
      const dx = Math.max(box.w - lon, 0, lon - box.e), dy = Math.max(box.s - y, 0, y - box.n), away = Math.hypot(dx, dy) * 9 + Math.hypot((box.w + box.e) / 2 - lon, (box.s + box.n) / 2 - y)
      if (Math.max(dx, dy) * ppu < this.width * .5 && away < nearest) { nearest = away; best = id }
    }
    const on = this.uniforms.uPatchOn, texture = best ? this.sheets.get(best) : null
    if (best && !texture) void this.sheet(best)
    if (this.patch !== best) {
      on.value = Math.max(0, on.value - dt / .2)
      if (on.value <= 0 && best && texture && texture !== 'loading') { const box = SHEETS[best]; this.patch = best; this.uniforms.uPatch.value = texture; this.uniforms.uPatchBox.value.set(box.w, box.s, box.e, box.n); this.uniforms.uPatchReach.value = box.reach }
      else if (on.value <= 0 && !best) this.patch = null
    } else if (best) on.value = Math.min(1, on.value + dt / .3)
  }
  private draw() {
    this.aim()
    const { ppu, x: middle } = this.view, half = this.width / 2 / ppu * 1.35 + 6, unit = this.scale.length / ppu
    this.uniforms.uPpu.value = ppu; this.uniforms.uTime.value = this.clock
    this.shared[0].value = this.fade
    let wakes = 0
    const wakeAt = this.wake.getAttribute('at') as InstancedBufferAttribute, wakeWay = this.wake.getAttribute('way') as InstancedBufferAttribute
    for (const craft of this.crafts) {
      let n = 0
      const most = craft.at.count
      for (const ship of this.fleet.ships) {
        if (ship.cargo !== craft.cargo || ship.size < .02) continue
        for (let x = ship.x + Math.ceil((middle - half - ship.x) / 360) * 360; x < middle + half && n < most && wakes < wakeAt.count; x += 360) {
          craft.at.setXYZW(n, x, ship.y, ship.heading, unit); craft.way.setXYZW(n++, ship.pace, ship.size, ship.seed, 0)
          wakeAt.setXYZW(wakes, x, ship.y, ship.heading, unit); wakeWay.setXYZW(wakes++, Math.max(0, ship.pace), ship.size, ship.seed, 0)
        }
      }
      craft.geometry.instanceCount = n; craft.at.needsUpdate = craft.way.needsUpdate = true
    }
    const { ever } = this
    if (ever.shown > .02) {
      const spot = along(STUCK.edge, STUCK.s + ever.km, { x: 0, y: 0, dx: 1, dy: 0, room: 0 }), at = ever.geometry.getAttribute('at') as InstancedBufferAttribute, way = ever.geometry.getAttribute('way') as InstancedBufferAttribute
      at.setXYZW(0, spot.x, spot.y, Math.atan2(spot.dy, spot.dx) - STUCK.lean * (1 - smooth(ever.free)), unit * 1.5); way.setXYZW(0, 0, ever.shown, .37, 0)
      at.needsUpdate = way.needsUpdate = true
      wakeAt.setXYZW(wakes, spot.x, spot.y, Math.atan2(spot.dy, spot.dx), unit * 1.5); wakeWay.setXYZW(wakes++, ever.free >= 1 ? 1 : 0, ever.shown, .37, 0)
    }
    ever.geometry.instanceCount = ever.shown > .02 ? 1 : 0
    this.wake.instanceCount = wakes; wakeAt.needsUpdate = wakeWay.needsUpdate = true
    const long = Math.min(120, (this.phone ? 40 : 52) * (this.gates.length > 1 ? .84 : 1) * (ppu / 4) ** .26) / ppu
    let n = 0
    for (const gate of GATES) {
      const spot = GATE_SPOT[gate], across = Math.atan2(spot.dy, spot.dx) + Math.PI / 2, open = 1 - this.swing[gate], show = this.seen[gate] * (gate === 'suez' ? 1 - ever.shown : 1)
      if (show > .02) for (let x = spot.x + Math.ceil((middle - half - spot.x) / 360) * 360; x < middle + half && n < GATES.length * 2; x += 360, n++) {
        const hx = x - Math.cos(across) * long / 2, hy = spot.y - Math.sin(across) * long / 2
        for (const [geometry, angle] of [[this.gateBar, across + open * 1.75], [this.gatePosts, across]] as const) {
          ;(geometry.getAttribute('at') as InstancedBufferAttribute).setXYZW(n, hx, hy, angle, long); (geometry.getAttribute('way') as InstancedBufferAttribute).setXYZW(n, 0, show, 0, geometry === this.gateBar ? open * .45 : 1e-3)
        }
      }
    }
    for (const geometry of [this.gateBar, this.gatePosts]) { geometry.instanceCount = n; geometry.getAttribute('at').needsUpdate = geometry.getAttribute('way').needsUpdate = true }
    for (const { mesh, near } of this.words) mesh.material.uniforms.uAlpha.value = .62 * smooth((ppu - 2) / 1) * (1 - smooth((ppu - near * .55) / (near * .5)))
    this.renderer.render(this.scene, this.camera)
    const at = new Vector3()
    for (const [element, { x, y, lift }] of this.pins) {
      at.set(x + Math.round((middle - x) / 360) * 360, 0, -y).project(this.camera)
      const px = (at.x + 1) / 2 * this.width, py = (1 - at.y) / 2 * this.height - lift, seen = px > -30 && px < this.width + 30 && py > -30 && py < this.height + 30
      element.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`; element.style.visibility = seen ? '' : 'hidden'
    }
  }
  /** Draws once more and reads the picture before the browser clears it. */
  capture() { if (!this.ready) return null; this.draw(); return this.canvas.toDataURL('image/jpeg', .9) }
  latitudeNow() { return latitude(this.view.y) }
  dispose() {
    this.gone = true
    cancelAnimationFrame(this.raf)
    this.scene.traverse(item => { if (item instanceof Mesh) { item.geometry.dispose(); (item.material as ShaderMaterial).dispose() } })
    for (const texture of this.sheets.values()) if (texture !== 'loading') texture.dispose()
    this.uniforms.uGrain.value.dispose(); this.renderer.dispose()
  }
}
